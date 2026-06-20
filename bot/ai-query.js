/**
 * ai-query.js — Telegram bot uchun tabiiy tildagi savol-javob engine
 *
 * Oqim: foydalanuvchi matni (yoki ovozdan chiqgan matn)
 *   → AI (OpenAI-compatible) intent + parametrlarni JSON sifatida ajratadi
 *   → rol bo'yicha ruxsat tekshiriladi
 *   → tegishli ma'lumot bazadan olinib, formatlanган javob qaytariladi
 *   → tushunilmasa: "tushunmadim" + rolga mos buyruqlar ro'yxati
 *
 * AI sozlamalari botning admin paneldagi shaxsiy sozlamalaridan keladi
 * ({ apiKey, baseUrl, model }); bo'lmasa .env (AI_API_KEY, AI_BASE_URL, AI_MODEL);
 * umuman bo'lmasa — kalit so'z (keyword) fallback ishlaydi.
 */
const store = require('../store');
const hisobot = require('./hisobot');
const log = require('../utils/logger')('bot:ai-query');

function fmtNum(n) {
  return new Intl.NumberFormat('ru-RU').format(Math.round(Number(n) || 0));
}

function clean(s) {
  return String(s == null ? '' : s).trim();
}

// Telegram (legacy Markdown) maxsus belgilarini ekranlaydi — firma/mahsulot nomlarida
// `_`, `*`, `` ` ``, `[` bo'lsa xabar "can't parse entities" bilan buzilmasligi uchun.
function mdEsc(s) {
  return clean(s).replace(/([_*`\[])/g, '\\$1');
}

function isBoss(user) {
  return hisobot.isBoshliqRole(user);
}

// ─── Valyuta (USD) kursi — O'zbekiston Markaziy banki (CBU) ───
let _usdCache = { rate: null, ts: 0 };
async function getUsdRate() {
  const now = Date.now();
  if (_usdCache.rate && now - _usdCache.ts < 60 * 60 * 1000) return _usdCache.rate; // 1 soat cache
  try {
    const resp = await fetch('https://cbu.uz/uz/arkhiv-kursov-valyut/json/USD/', {
      signal: AbortSignal.timeout(8000)
    });
    if (!resp.ok) return _usdCache.rate;
    const data = await resp.json();
    const row = Array.isArray(data) ? (data.find(d => d.Ccy === 'USD') || data[0]) : null;
    const rate = row ? Number(row.Rate) : null;
    if (rate) _usdCache = { rate, ts: now };
    return rate || _usdCache.rate;
  } catch (e) {
    log.warn('USD kurs olishda xato', { error: e.message });
    return _usdCache.rate;
  }
}
function usdFmt(n) {
  return new Intl.NumberFormat('en-US', { maximumFractionDigits: 0 }).format(Math.round(Number(n) || 0));
}
// so'm summasiga "(≈ $X)" qo'shimchasi (kurs bo'lmasa — bo'sh)
function usdTag(som, rate) {
  if (!rate || !som) return '';
  return ` _(≈ $${usdFmt(Number(som) / rate)})_`;
}

function userObyektList(user) {
  let o = user.obyekt || ['Barchasi'];
  if (typeof o === 'string') {
    try { o = JSON.parse(o); } catch (e) { o = [o]; }
  }
  if (!Array.isArray(o)) o = [o];
  return o.length ? o : ['Barchasi'];
}

// Foydalanuvchi hamma obyektni ko'ra oladimi?
function seesAllObyekt(user) {
  if (['admin', 'owner'].includes(user.role)) return true;
  return userObyektList(user).includes('Barchasi');
}

// Jurnalni foydalanuvchining obyektlari bo'yicha filtrlaydi (boshliq/admin — hammasi)
function filterByUserObyekt(jurnal, user) {
  if (seesAllObyekt(user)) return jurnal;
  const allowed = userObyektList(user).map(o => o.toLowerCase());
  return jurnal.filter(r => allowed.includes(clean(r.obyekt).toLowerCase()));
}

// ─── Sana yordamchilari ───
function bugunSana() {
  return new Date().toLocaleDateString('uz-UZ');
}
function sanaUz(d) {
  return d.toLocaleDateString('uz-UZ');
}
// AI qaytargan sana belgisini saqlangan formatga (uz-UZ) aylantiradi
function resolveSana(sanaTok) {
  const t = clean(sanaTok).toLowerCase();
  if (!t || t === 'today' || t === 'bugun' || t === 'null') return { kun: bugunSana(), label: 'Bugun' };
  if (t === 'yesterday' || t === 'kecha') {
    const d = new Date(); d.setDate(d.getDate() - 1);
    return { kun: sanaUz(d), label: 'Kecha' };
  }
  // YYYY-MM-DD
  const m = t.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (m) {
    const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
    if (!isNaN(d.getTime())) return { kun: sanaUz(d), label: sanaUz(d) };
  }
  // DD.MM.YYYY yoki DD/MM/YYYY — bevosita ishlatamiz
  const m2 = t.match(/^(\d{1,2})[.\/](\d{1,2})[.\/](\d{4})$/);
  if (m2) {
    const d = new Date(Number(m2[3]), Number(m2[2]) - 1, Number(m2[1]));
    if (!isNaN(d.getTime())) return { kun: sanaUz(d), label: sanaUz(d) };
  }
  return { kun: bugunSana(), label: 'Bugun' };
}

// Saqlangan sana matnini (DD.MM.YYYY yoki DD/MM/YYYY) Date'ga aylantiradi
function parseSana(s) {
  const m = clean(s).match(/^(\d{1,2})[.\/-](\d{1,2})[.\/-](\d{2,4})$/);
  if (!m) return null;
  let y = Number(m[3]); if (y < 100) y += 2000;
  const dt = new Date(y, Number(m[2]) - 1, Number(m[1]));
  return isNaN(dt.getTime()) ? null : dt;
}
function dayStart(d) { const x = new Date(d); x.setHours(0, 0, 0, 0); return x; }
function ymdToDate(s) {
  const m = clean(s).match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
  if (!m) return null;
  const dt = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  return isNaN(dt.getTime()) ? null : dt;
}

// Davr (period) ni aniqlaydi → { from, to, label } (from/to = Date, kun boshi/oxiri)
// q: { davr, dan, gacha, sana }; defaultToday=true bo'lsa hech narsa bo'lmasa bugun
function resolveDavr(q, defaultToday) {
  const today = dayStart(new Date());
  const mk = (from, to, label) => ({ from: dayStart(from), to: dayStart(to), label });

  // Aniq oraliq: dan/gacha (YYYY-MM-DD)
  const dan = ymdToDate(q.dan), gacha = ymdToDate(q.gacha);
  if (dan || gacha) {
    const f = dan || gacha, t = gacha || dan;
    return mk(f, t, `${sanaUz(f)} — ${sanaUz(t)}`);
  }

  const d = clean(q.davr).toLowerCase();
  if (/oy|month/.test(d) && /otgan|o'tgan|gan|last|prev/.test(d)) {
    const f = new Date(today.getFullYear(), today.getMonth() - 1, 1);
    const t = new Date(today.getFullYear(), today.getMonth(), 0);
    return mk(f, t, "O'tgan oy");
  }
  if (/oy|month/.test(d)) {
    const f = new Date(today.getFullYear(), today.getMonth(), 1);
    return mk(f, today, 'Bu oy');
  }
  if (/hafta|week/.test(d)) {
    const f = new Date(today); f.setDate(f.getDate() - 6);
    return mk(f, today, "So'nggi 7 kun");
  }
  if (/yil|year/.test(d)) {
    const f = new Date(today.getFullYear(), 0, 1);
    return mk(f, today, 'Bu yil');
  }
  if (/kecha|yesterday/.test(d) || clean(q.sana).toLowerCase() === 'yesterday' || clean(q.sana).toLowerCase() === 'kecha') {
    const y = new Date(today); y.setDate(y.getDate() - 1);
    return mk(y, y, 'Kecha');
  }

  // Yagona sana (today/YYYY-MM-DD/DD.MM.YYYY)
  const st = clean(q.sana).toLowerCase();
  if (st && st !== 'today' && st !== 'bugun' && st !== 'null') {
    const single = ymdToDate(st) || parseSana(st);
    if (single) return mk(single, single, sanaUz(single));
  }
  if (st === 'today' || st === 'bugun' || defaultToday) return mk(today, today, 'Bugun');
  return null; // davr ko'rsatilmagan (masalan aks-sverka — butun davr)
}

// Jurnal qatori davr ichidami?
function inDavr(row, davr) {
  if (!davr) return true;
  const d = parseSana(row.sana);
  if (!d) return false;
  const ds = dayStart(d).getTime();
  return ds >= davr.from.getTime() && ds <= davr.to.getTime();
}

// ─── Buyruqlar ro'yxati (rolga qarab) ───
function commandList(user) {
  const boss = isBoss(user);
  const lines = [
    '• «Bugungi kirimni ko\'rsat» — bugungi kirimlar statistikasi',
    '• «Bugungi chiqim» — bugungi chiqimlar statistikasi',
    '• «Kechagi kirim» / «kechagi chiqim»',
    '• «Qoldiqni ko\'rsat» / «Sement qoldig\'i qancha»',
    '• «Shu oy chiqim» / «o\'tgan oy kirim» / «1-iyundan 15-iyungacha»',
    '• «Eng ko\'p sotilgan mahsulotlar» — top mahsulotlar',
    '• «Falon brigada hisoboti» — brigada bo\'yicha sarf',
    '• «Qoldiqni ko\'rsat» / «Sement qoldig\'i qancha»',
    '• «Statistika», «Firmalar/Mahsulotlar/Obyektlar ro\'yxati»',
    '• «Dollar kursi qancha» — bugungi kurs; «...ni dollarda ko\'rsat»'
  ];
  if (boss) {
    lines.push(
      '• «Kunlik hisobot» — to\'liq kunlik hisobot',
      '• «Moliya hisoboti» / «Qarzlar» — debitor/kreditor',
      '• «Falon firma aks sverkasi» — firma bilan hisob-kitob',
      '• «...aks sverkasini excel qil» — Excel akt fayli'
    );
  }
  return lines.join('\n');
}

function helpText(user) {
  return `🤖 *Men nimalarni qila olaman:*\n\n${commandList(user)}\n\n` +
    `_Shunchaki savolingizni o'zbekcha yozing yoki ovozli xabar yuboring._`;
}

function unknownText(user, matn) {
  let t = '🤷 Kechirasiz, savolingizni tushunmadim';
  if (matn) t += `: «${mdEsc(clean(matn).slice(0, 80))}»`;
  t += `.\n\n*Mendagi mavjud buyruqlar:*\n${commandList(user)}`;
  return t;
}

// ─── Handler: Kirim / Chiqim statistikasi ───
async function kirimChiqimSummary(user, tur, davr, usdRate) {
  const d = davr || resolveDavr({}, true);
  const label = d.label;
  const jurnal = filterByUserObyekt(await store.getJurnal(), user);
  // Chiqim = Kirim bo'lmagan hamma narsa (Vozvrat ham chiqim hisoblanadi)
  const rows = jurnal.filter(r => {
    if (!inDavr(r, d)) return false;
    return tur === 'Kirim' ? r.tur === 'Kirim' : r.tur !== 'Kirim';
  });

  const emoji = tur === 'Kirim' ? '➕' : '➖';
  const nom = tur === 'Kirim' ? 'KIRIM' : 'CHIQIM';
  if (!rows.length) {
    return `${emoji} *${nom}* — ${label}\n\n_Bu davrda${seesAllObyekt(user) ? '' : ' (sizning obyektingizda)'} hech qanday ${tur === 'Kirim' ? 'kirim' : 'chiqim'} bo'lmagan._`;
  }

  const firms = new Set();
  const mahsulotlar = new Set();
  const obyektlar = new Set();
  let summa = 0;
  for (const r of rows) {
    const t = clean(r.tomon);
    if (t) firms.add(t.toLowerCase());
    const m = clean(r.mahsulot);
    if (m) mahsulotlar.add(m.toLowerCase());
    const o = clean(r.obyekt);
    if (o) obyektlar.add(o);
    summa += Number(r.summa) || 0;
  }

  const davrTxt = (d.from.getTime() === d.to.getTime()) ? sanaUz(d.from) : `${sanaUz(d.from)} — ${sanaUz(d.to)}`;
  let txt = `${emoji} *${nom}* — ${label} (${davrTxt})\n\n`;
  txt += `🧾 Jami yozuv: *${rows.length} ta*\n`;
  if (tur === 'Kirim') txt += `🏢 Firmalar: *${firms.size} xil*\n`;
  else if (firms.size) txt += `👤 Kontragentlar: *${firms.size} xil*\n`;
  txt += `📦 Mahsulotlar: *${mahsulotlar.size} xil*\n`;
  txt += `💰 Jami summa: *${fmtNum(summa)} so'm*${usdTag(summa, usdRate)}\n`;

  // Firma bo'yicha taqsimot (faqat kirim uchun foydali) — top 8
  if (tur === 'Kirim') {
    const byFirm = new Map();
    for (const r of rows) {
      const key = clean(r.tomon) || '(noma\'lum)';
      byFirm.set(key, (byFirm.get(key) || 0) + (Number(r.summa) || 0));
    }
    const top = [...byFirm.entries()].sort((a, b) => b[1] - a[1]).slice(0, 8);
    if (top.length) {
      txt += `\n🏢 *Firmalar bo'yicha:*\n`;
      top.forEach(([f, s], i) => { txt += `${i + 1}. ${mdEsc(f)} — ${fmtNum(s)} so'm\n`; });
    }
  } else {
    // Chiqim — obyekt bo'yicha taqsimot (agar bir nechta bo'lsa)
    if (obyektlar.size > 1) {
      const byOb = new Map();
      for (const r of rows) {
        const key = clean(r.obyekt) || '—';
        byOb.set(key, (byOb.get(key) || 0) + (Number(r.summa) || 0));
      }
      txt += `\n🏢 *Obyektlar bo'yicha:*\n`;
      [...byOb.entries()].sort((a, b) => b[1] - a[1]).forEach(([o, s]) => {
        txt += `• ${mdEsc(o)} — ${fmtNum(s)} so'm\n`;
      });
    }
  }

  return txt;
}

// ─── Handler: Qoldiq ───
async function qoldiqSummary(user, mahsulotTok, usdRate) {
  const jurnal = filterByUserObyekt(await store.getJurnal(), user);
  const obyekt = seesAllObyekt(user) ? 'Barchasi' : (userObyektList(user)[0] || 'Barchasi');
  const q = await store.computeQoldiq(jurnal, seesAllObyekt(user) ? 'Barchasi' : obyekt);

  // Aniq mahsulot so'ralganmi?
  const mTok = clean(mahsulotTok).toLowerCase();
  if (mTok) {
    const match = Object.entries(q).find(([nom]) => nom.toLowerCase().includes(mTok));
    if (match) {
      const [nom, v] = match;
      return `📦 *${mdEsc(nom)}*\n\n` +
        `📥 Kirim: ${fmtNum(v.kirim)}\n` +
        `📤 Chiqim: ${fmtNum(v.chiqim)}\n` +
        `📊 Qoldiq: *${fmtNum(v.qoldiq)}*\n` +
        `💰 O'rtacha narx: ${fmtNum(v.narx)} so'm\n` +
        `💵 Qoldiq qiymati: *${fmtNum((v.qoldiq || 0) * (v.narx || 0))} so'm*${usdTag((v.qoldiq || 0) * (v.narx || 0), usdRate)}`;
    }
    return `❓ «${mdEsc(mahsulotTok)}» mahsuloti qoldiqda topilmadi.`;
  }

  const rows = Object.entries(q)
    .filter(([_, v]) => (v.qoldiq || 0) > 0.0001)
    .sort((a, b) => (b[1].qoldiq || 0) - (a[1].qoldiq || 0))
    .slice(0, 30);
  if (!rows.length) return '📈 Qoldiq bo\'sh.';
  const total = Object.values(q).reduce((s, v) => s + (Number(v.qoldiq) || 0) * (Number(v.narx) || 0), 0);
  let txt = `📈 *Qoldiq* (${seesAllObyekt(user) ? 'Barchasi' : obyekt}) — ${rows.length} ta mahsulot\n\n`;
  rows.forEach(([nom, v], i) => {
    txt += `${i + 1}. *${mdEsc(nom)}* — ${fmtNum(v.qoldiq)} • ${fmtNum(v.narx)} so'm\n`;
  });
  txt += `\n💰 Jami qoldiq qiymati: *${fmtNum(total)} so'm*${usdTag(total, usdRate)}`;
  return txt;
}

// ─── Handler: Dashboard ───
async function dashboardSummary(user, usdRate) {
  const jurnal = filterByUserObyekt(await store.getJurnal(), user);
  const obyekt = seesAllObyekt(user) ? 'Barchasi' : (userObyektList(user)[0] || 'Barchasi');
  let kirimSum = 0, chiqimSum = 0, kirimCnt = 0, chiqimCnt = 0;
  jurnal.forEach(r => {
    const s = Number(r.summa) || 0;
    if (r.tur === 'Kirim') { kirimSum += s; kirimCnt++; }
    else { chiqimSum += s; chiqimCnt++; }
  });
  const q = await store.computeQoldiq(jurnal, seesAllObyekt(user) ? 'Barchasi' : obyekt);
  const products = Object.keys(q).length;
  const totalQoldiq = Object.values(q).reduce((s, v) => s + (Number(v.qoldiq) || 0) * (Number(v.narx) || 0), 0);
  return `📊 *Dashboard* — _${mdEsc(user.login)}_\n🏢 Obyekt: *${mdEsc(obyekt)}*\n\n` +
    `➕ Kirim: ${kirimCnt} ta / ${fmtNum(kirimSum)} so'm\n` +
    `➖ Chiqim: ${chiqimCnt} ta / ${fmtNum(chiqimSum)} so'm\n` +
    `📦 Mahsulotlar: *${products}*\n` +
    `💰 Qoldiq qiymati: *${fmtNum(totalQoldiq)} so'm*${usdTag(totalQoldiq, usdRate)}`;
}

// Savol matnidagi shovqin so'zlar (firma nomi emas)
const STOP_WORDS = new Set(['aks', 'sverka', 'sverkasi', 'sverkani', 'akt', 'firma', 'firmasi',
  'firmaning', 'kontragent', 'qilibber', 'qilib', 'ber', 'ber chi', 'berchi', 'qil', 'qiling',
  'boyicha', 'boicha', 'uchun', 'hisob', 'kitob', 'hisobot', 'menga', 'meni', 'bilan', 'korsat',
  'korsatchi', 'qani', 'chiqar', 'chiqarib']);
// Firma nomidagi umumiy/farqlamaydigan so'zlar (faqat shular bilan moslash yetarli emas)
const GENERIC_FIRM = new Set(['savdo', 'savdosi', 'mchj', 'ооо', 'ooo', 'oao', 'мчж', 'mfy', 'yatt',
  'plyus', 'plus', 'group', 'gruppa', 'servis', 'service', 'trade', 'biznes', 'business', 'invest',
  'kompaniya', 'company', 'xolding', 'holding', 'market', 'store', 'shop', 'co', 'ltd', 'llc']);

// Matnni faqat harf/raqamga keltiradi (bo'sh joy, tirnoq, emoji, tinish — hammasi olib tashlanadi)
function normAlnum(s) {
  return clean(s).toLowerCase().replace(/[^a-z0-9а-яё]/g, '');
}
function wordsOf(s) {
  return clean(s).toLowerCase().split(/[^a-z0-9а-яё]+/).filter(Boolean);
}

// Savol/tokenidan firma-nomi nomzod so'zlarini ajratadi (shovqinsiz)
function queryFirmTokens(...texts) {
  const seen = [];
  for (const t of texts) {
    for (const w of wordsOf(t)) {
      if (w.length >= 2 && !STOP_WORDS.has(w) && !seen.includes(w)) seen.push(w);
    }
  }
  return seen;
}

// Firma nomzodga qancha mos kelishini baholaydi (yuqori ball = aniqroq)
function scoreFirm(firm, qTokens) {
  if (!qTokens.length) return 0;
  const fWords = wordsOf(firm.name);
  if (!fWords.length) return 0;
  const fFull = fWords.join('');                                   // "starfixsavdomchj"
  const fDist = fWords.filter(w => !GENERIC_FIRM.has(w)).join(''); // "starfix"
  const qDist = qTokens.filter(w => !GENERIC_FIRM.has(w)).join(''); // "starfix"
  const qFull = qTokens.join('');                                   // "starfixsavdo"

  let score = 0;
  // Eng kuchli: farqlovchi qism to'liq mos / ichida bo'lsa
  if (qDist && fDist && (fDist === qDist || fDist.includes(qDist) || qDist.includes(fDist))) {
    score += 100 + Math.min(qDist.length, fDist.length);
  } else if (qDist && fFull.includes(qDist) && qDist.length >= 3) {
    score += 60 + qDist.length;
  }
  // To'liq nom mosligi (umumiy so'zlar bilan ham)
  if (qFull && (fFull === qFull || fFull.includes(qFull) || qFull.includes(fFull))) {
    score += 40 + Math.min(qFull.length, fFull.length);
  }
  // So'zma-so'z ustma-ustlik (umumiy so'zlar kam ball beradi)
  for (const w of qTokens) {
    if (fWords.includes(w)) score += GENERIC_FIRM.has(w) ? 1 : 8;
  }
  return score;
}

// Savol matnidan eng mos mavjud firmani topadi (noaniq bo'lsa — null)
function findFirmInText(firms, ...texts) {
  const qTokens = queryFirmTokens(...texts);
  if (!qTokens.length) return null;
  // Faqat umumiy so'zlar bo'lsa (masalan "savdo") — noaniq, taxmin qilmaymiz
  if (!qTokens.some(w => !GENERIC_FIRM.has(w))) return null;
  let best = null, bestScore = 0;
  for (const f of firms) {
    const sc = scoreFirm(f, qTokens);
    if (sc > bestScore) { bestScore = sc; best = f; }
  }
  // Faqat farqlovchi qism mos kelgandagina ishonchli (umumiy so'z mosligi yetarli emas)
  return bestScore >= 40 ? best : null;
}

// ─── Akt-sverka ma'lumotini hisoblash ───
// Manba: jurnal (firmadan kelgan mol = bizning qarzimiz) + bank_entries (to'lovlar)
async function computeAksSverka(firm, davr) {
  const firmaName = firm.name;
  const firmNorm = normAlnum(firmaName);
  const jurnalAll = await store.getJurnal();

  // Jurnaldagi tomon nomi tirnoq/emoji bilan farq qilishi mumkin — normallashtirib solishtiramiz
  const jRows = jurnalAll.filter(r => {
    if (davr && !inDavr(r, davr)) return false;
    const tn = normAlnum(r.tomon);
    return tn && firmNorm && (tn === firmNorm || tn.includes(firmNorm) || firmNorm.includes(tn));
  }).map(r => ({ ...r, _d: parseSana(r.sana) }));

  let kirimSum = 0, kirimCnt = 0, vozvratSum = 0, vozvratCnt = 0;
  for (const r of jRows) {
    const s = Number(r.summa) || 0;
    if (r.tur === 'Kirim') { kirimSum += s; kirimCnt++; }
    else { vozvratSum += s; vozvratCnt++; }
  }

  let bankEntries = [];
  try { bankEntries = await store.getBankEntries(); } catch (_) { bankEntries = []; }
  const firmInn = clean(firm.inn);
  const payRows = bankEntries.filter(b => {
    if (davr && !inDavr(b, davr)) return false;
    const kn = normAlnum(b.kontragent);
    if (kn && firmNorm && (kn.includes(firmNorm) || firmNorm.includes(kn))) return true;
    if (firmInn && clean(b.inn) === firmInn) return true;
    return false;
  }).map(b => ({ ...b, _d: parseSana(b.sana) }));
  let tolovSum = 0;
  for (const b of payRows) tolovSum += Number(b.summa) || 0;

  const qarz = kirimSum - vozvratSum - tolovSum;
  return {
    firm, firmaName, phone: clean(firm.phone), jRows, payRows,
    kirimSum, kirimCnt, vozvratSum, vozvratCnt, tolovSum, qarz,
    davrLabel: davr ? davr.label : 'Barcha davr'
  };
}

// ─── Handler: Akt-sverka ───
// format: 'excel' bo'lsa fayl qaytaradi ({document}), aks holda matn. Faqat boshliq.
async function aksSverka(user, firmaTok, matn, usdRate, davr, format) {
  const firms = await store.getFirms();
  const fTok = clean(firmaTok);
  const firm = findFirmInText(firms, fTok, matn);

  if (!firm) {
    const top = firms.slice(0, 10).map(f => `• ${mdEsc(f.name)}`).join('\n');
    const head = fTok
      ? `❓ «${mdEsc(fTok)}» nomli firma aniq topilmadi.`
      : '❓ Qaysi firma bo\'yicha? Masalan: «Starfix Savdo aks sverkasi».';
    return head + (top ? `\n\n*Mavjud firmalar:*\n${top}${firms.length > 10 ? '\n…' : ''}` : '');
  }

  const data = await computeAksSverka(firm, davr);

  if (!data.jRows.length && !data.payRows.length) {
    return `📭 *${mdEsc(data.firmaName)}* uchun ${davr ? `«${davr.label}» davrida ` : ''}hech qanday yozuv (mol kelishi yoki to'lov) topilmadi.`;
  }

  // Excel fayl so'ralganmi?
  if (format === 'excel') {
    const exporter = require('./export');
    const buffer = exporter.buildAksSverkaExcel(data);
    const safeName = data.firmaName.replace(/[^a-zA-Z0-9а-яёА-ЯЁ]+/g, '_').slice(0, 30);
    return {
      document: { buffer, filename: `akt-sverka-${safeName}.xlsx`, contentType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' },
      caption: `🧾 Akt-sverka — ${data.firmaName} (${data.davrLabel})\nSaldo: ${fmtNum(Math.abs(data.qarz))} so'm`
    };
  }

  const { firmaName, kirimSum, kirimCnt, vozvratSum, vozvratCnt, tolovSum, payRows, qarz, jRows } = data;
  let txt = `🧾 *Akt-sverka — ${mdEsc(firmaName)}*\n`;
  if (data.phone) txt += `📞 ${mdEsc(data.phone)}\n`;
  if (davr) txt += `📅 Davr: ${davr.label}\n`;
  txt += `\n📥 Mol kelishi (kirim): *${kirimCnt} ta* / ${fmtNum(kirimSum)} so'm${usdTag(kirimSum, usdRate)}\n`;
  if (vozvratCnt) txt += `↩️ Qaytarish/vozvrat: ${vozvratCnt} ta / ${fmtNum(vozvratSum)} so'm\n`;
  txt += `💸 To'lovlar (bank): *${payRows.length} ta* / ${fmtNum(tolovSum)} so'm${usdTag(tolovSum, usdRate)}\n`;
  txt += `\n📊 Saldo: *${fmtNum(Math.abs(qarz))} so'm*${usdTag(Math.abs(qarz), usdRate)} — `;
  if (qarz > 0.5) txt += `_biz firmaga qarzdormiz_ 🔺`;
  else if (qarz < -0.5) txt += `_firma bizga qarzdor (avans)_ 🔻`;
  else txt += `_hisob-kitob teng_ ✅`;

  const lastK = jRows.filter(r => r.tur === 'Kirim').slice(0, 5);
  if (lastK.length) {
    txt += `\n\n📦 *So'nggi mol kelishi:*\n`;
    lastK.forEach((r, i) => {
      txt += `${i + 1}. ${mdEsc(r.sana)} — ${mdEsc(r.mahsulot)} ${fmtNum(r.miqdor)} × ${fmtNum(r.narx)} = ${fmtNum(r.summa)}\n`;
    });
  }
  txt += `\n\n_📎 Excel akt uchun: «${firmaName} aks sverkasini excel qil»_`;
  return txt;
}

// ─── Handler: Ro'yxatlar ───
async function firmaList() {
  const firms = await store.getFirms();
  if (!firms.length) return '📭 Firmalar ro\'yxati bo\'sh.';
  let txt = `🏢 *Firmalar* (${firms.length} ta):\n\n`;
  firms.slice(0, 50).forEach((f, i) => {
    txt += `${i + 1}. ${mdEsc(f.name)}${clean(f.phone) ? ` — ${mdEsc(f.phone)}` : ''}\n`;
  });
  if (firms.length > 50) txt += `\n_…va yana ${firms.length - 50} ta_`;
  return txt;
}

async function mahsulotList() {
  const prods = await store.getKatalog();
  if (!prods.length) return '📭 Mahsulotlar ro\'yxati bo\'sh.';
  let txt = `📦 *Mahsulotlar* (${prods.length} ta):\n\n`;
  prods.slice(0, 60).forEach((p, i) => {
    txt += `${i + 1}. ${mdEsc(p.nom)}${clean(p.olv) ? ` (${mdEsc(p.olv)})` : ''}\n`;
  });
  if (prods.length > 60) txt += `\n_…va yana ${prods.length - 60} ta_`;
  return txt;
}

async function obyektList(user) {
  if (seesAllObyekt(user)) {
    const all = (await store.getObyektlar()).filter(o => o !== 'Barchasi');
    return `🏢 *Obyektlar* (${all.length} ta):\n• ` + all.map(mdEsc).join('\n• ');
  }
  return `🏢 *Sizning obyektlaringiz:*\n• ` + userObyektList(user).map(mdEsc).join('\n• ');
}

// ─── Handler: Valyuta kursi ───
async function valyutaKursi() {
  const r = await getUsdRate();
  if (!r) return '❌ Hozircha valyuta kursini olib bo\'lmadi. Keyinroq urinib ko\'ring.';
  return `💵 *Bugungi valyuta kursi* (Markaziy bank)\n\n1 USD = *${fmtNum(r)} so'm*`;
}

// ─── Handler: Top mahsulotlar (eng ko'p harakatdagi) ───
async function topMahsulot(user, tur, davr, usdRate) {
  const jurnal = filterByUserObyekt(await store.getJurnal(), user);
  const rows = jurnal.filter(r => {
    if (davr && !inDavr(r, davr)) return false;
    return tur === 'Kirim' ? r.tur === 'Kirim' : r.tur !== 'Kirim';
  });
  if (!rows.length) return `📊 ${davr ? `«${davr.label}» davrida ` : ''}${tur === 'Kirim' ? 'kirim' : 'chiqim'} bo'yicha ma'lumot yo'q.`;

  const byProd = new Map(); // nom → { miqdor, summa, olv }
  for (const r of rows) {
    const key = clean(r.mahsulot) || '(noma\'lum)';
    const e = byProd.get(key) || { miqdor: 0, summa: 0, olv: clean(r.olv || r.olchov) };
    e.miqdor += Number(r.miqdor) || 0;
    e.summa += Number(r.summa) || 0;
    byProd.set(key, e);
  }
  const top = [...byProd.entries()].sort((a, b) => b[1].summa - a[1].summa).slice(0, 12);
  const totalSum = [...byProd.values()].reduce((s, v) => s + v.summa, 0);

  let txt = `🏆 *Top mahsulotlar* — ${tur === 'Kirim' ? 'kirim' : 'chiqim'}`;
  txt += davr ? ` (${davr.label})\n\n` : '\n\n';
  top.forEach(([nom, v], i) => {
    txt += `${i + 1}. *${mdEsc(nom)}* — ${fmtNum(v.miqdor)} ${mdEsc(v.olv || '')} / ${fmtNum(v.summa)} so'm\n`;
  });
  txt += `\n💰 Jami: *${fmtNum(totalSum)} so'm*${usdTag(totalSum, usdRate)}`;
  return txt;
}

// ─── Handler: Brigada hisoboti (jurnal Chiqim, tomon=brigada) ───
async function brigadaHisobot(user, brigadaTok, matn, davr, usdRate) {
  let brigades = [];
  try { brigades = await store.getBrigades(seesAllObyekt(user) ? {} : { obyekt: userObyektList(user)[0] }); } catch (_) { brigades = []; }
  const jurnal = filterByUserObyekt(await store.getJurnal(), user);
  const chiqim = jurnal.filter(r => r.tur !== 'Kirim' && (!davr || inDavr(r, davr)));

  const brig = findFirmInText(brigades, clean(brigadaTok), matn); // brigades ham .name maydoniga ega

  // Aniq brigada so'ralgan
  if (brig) {
    const bNorm = normAlnum(brig.name);
    const bRows = chiqim.filter(r => {
      const tn = normAlnum(r.tomon);
      return tn && (tn === bNorm || tn.includes(bNorm) || bNorm.includes(tn));
    });
    if (!bRows.length) return `📭 *${mdEsc(brig.name)}* brigadasi uchun ${davr ? `«${davr.label}» davrida ` : ''}chiqim topilmadi.`;
    const byProd = new Map();
    let total = 0;
    for (const r of bRows) {
      const key = clean(r.mahsulot) || '—';
      byProd.set(key, (byProd.get(key) || 0) + (Number(r.summa) || 0));
      total += Number(r.summa) || 0;
    }
    let txt = `👷 *${mdEsc(brig.name)}* — chiqim hisoboti`;
    txt += davr ? ` (${davr.label})\n\n` : '\n\n';
    txt += `🧾 Yozuvlar: *${bRows.length} ta*\n💰 Jami: *${fmtNum(total)} so'm*${usdTag(total, usdRate)}\n\n📦 *Mahsulotlar bo'yicha:*\n`;
    [...byProd.entries()].sort((a, b) => b[1] - a[1]).slice(0, 12).forEach(([nom, s], i) => {
      txt += `${i + 1}. ${mdEsc(nom)} — ${fmtNum(s)} so'm\n`;
    });
    return txt;
  }

  // Umumiy: barcha brigadalar bo'yicha jami chiqim
  const byBrig = new Map();
  for (const b of brigades) byBrig.set(b.name, { norm: normAlnum(b.name), sum: 0, cnt: 0 });
  for (const r of chiqim) {
    const tn = normAlnum(r.tomon);
    if (!tn) continue;
    for (const [name, v] of byBrig) {
      if (v.norm && (tn === v.norm || tn.includes(v.norm) || v.norm.includes(tn))) {
        v.sum += Number(r.summa) || 0; v.cnt++;
        break;
      }
    }
  }
  const list = [...byBrig.entries()].filter(([_, v]) => v.cnt > 0).sort((a, b) => b[1].sum - a[1].sum);
  if (!list.length) return `📭 Brigadalar bo'yicha ${davr ? `«${davr.label}» davrida ` : ''}chiqim topilmadi.`;
  const total = list.reduce((s, [_, v]) => s + v.sum, 0);
  let txt = `👷 *Brigadalar bo'yicha chiqim*`;
  txt += davr ? ` (${davr.label})\n\n` : '\n\n';
  list.slice(0, 15).forEach(([name, v], i) => {
    txt += `${i + 1}. *${mdEsc(name)}* — ${v.cnt} ta / ${fmtNum(v.sum)} so'm\n`;
  });
  txt += `\n💰 Jami: *${fmtNum(total)} so'm*${usdTag(total, usdRate)}`;
  return txt;
}

// ─── AI intent ajratish ───
const INTENTS = ['kirim_summary', 'chiqim_summary', 'qoldiq', 'dashboard',
  'aks_sverka', 'moliya', 'kunlik_hisobot', 'firma_list', 'mahsulot_list',
  'obyekt_list', 'valyuta_kursi', 'top_mahsulot', 'brigada_hisobot',
  'yordam', 'nomalum'];

const SYSTEM_PROMPT =
`Sen OmborPro ombor boshqaruv tizimining yordamchisi. Foydalanuvchi o'zbekcha (ba'zan ruscha aralash) savol beradi. Savolni tahlil qilib FAQAT bitta JSON obyekt qaytar (boshqa hech narsa yozma, markdown ham yo'q).

JSON struktura:
{"intent":"...","tur":null,"sana":null,"davr":null,"dan":null,"gacha":null,"firma":null,"brigada":null,"mahsulot":null,"format":null}

intent qiymatlari:
- "kirim_summary" — kirim (prixod) statistikasi. ("bugungi kirim", "kecha qancha mol keldi", "shu oy kirim")
- "chiqim_summary" — chiqim (rasxod) statistikasi. ("bugungi chiqim", "rasxodlarni ko'rsat")
- "qoldiq" — ombordagi qoldiq/ostatka. ("qoldiq", "sement qancha qoldi", "skladda nima bor")
- "dashboard" — umumiy statistika/ko'rsatkichlar. ("statistika", "umumiy holat")
- "aks_sverka" — firma bilan hisob-kitob/sverka. ("Akme aks sverkasi", "falon firma bilan hisob")
- "moliya" — moliya, qarzlar, debitor/kreditor. ("qarzlar", "moliya hisoboti", "kim qarzdor")
- "kunlik_hisobot" — to'liq kunlik hisobot. ("kunlik hisobot", "bugungi to'liq hisobot")
- "top_mahsulot" — eng ko'p harakatdagi mahsulotlar. ("eng ko'p sotilgan", "top mahsulotlar", "qaysi mahsulot ko'p ketdi")
- "brigada_hisobot" — brigada bo'yicha chiqim/sarf. ("falon brigada hisoboti", "brigadalar bo'yicha rasxod")
- "firma_list" — firmalar ro'yxati. ("firmalar", "kontragentlar ro'yxati")
- "mahsulot_list" — mahsulotlar ro'yxati. ("mahsulotlar", "tovarlar ro'yxati")
- "obyekt_list" — obyektlar ro'yxati. ("obyektlar", "qaysi obyektlar bor")
- "valyuta_kursi" — dollar/valyuta kursi. ("dollar kursi qancha", "1 dollar necha so'm")
- "yordam" — bot nima qila olishini so'rash. ("nima qila olasan", "yordam", "help")
- "nomalum" — yuqoridagilarning hech biriga aniq mos kelmasa

Qo'shimcha maydonlar:
- "tur": "Kirim" yoki "Chiqim" (top_mahsulot uchun, aytilsa). Aks holda null.
- "sana": yagona kun — "today", "yesterday", yoki "YYYY-MM-DD". Aks holda null.
- "davr": "oy" (shu oy), "otgan_oy" (o'tgan oy), "hafta" (so'nggi 7 kun), "yil" (shu yil). Aks holda null.
- "dan"/"gacha": aniq oraliq — "YYYY-MM-DD". Aks holda null.
- "firma": aks_sverka uchun firma nomi (matndan).
- "brigada": brigada_hisobot uchun brigada nomi (matndan).
- "mahsulot": qoldiq uchun aniq mahsulot nomi.
- "format": "excel" — agar fayl/excel/yuklab so'ralsa. Aks holda null.

Misollar:
"bugungi kirimni ko'rsat" → {"intent":"kirim_summary","sana":"today"}
"shu oy chiqim qancha" → {"intent":"chiqim_summary","davr":"oy"}
"o'tgan oy kirim" → {"intent":"kirim_summary","davr":"otgan_oy"}
"1-iyundan 15-iyungacha kirim" → {"intent":"kirim_summary","dan":"2026-06-01","gacha":"2026-06-15"}
"Akme aks sverkasini excel qil" → {"intent":"aks_sverka","firma":"Akme","format":"excel"}
"starfix savdo bo'yicha shu oy aks sverka" → {"intent":"aks_sverka","firma":"starfix savdo","davr":"oy"}
"eng ko'p sotilgan mahsulotlar" → {"intent":"top_mahsulot","tur":"Chiqim"}
"sinov brigada hisoboti" → {"intent":"brigada_hisobot","brigada":"sinov"}
"sement qancha qoldi" → {"intent":"qoldiq","mahsulot":"sement"}
"qarzlarni ko'rsat" → {"intent":"moliya"}`;

function keywordParse(text) {
  const t = clean(text).toLowerCase();
  const out = { intent: 'nomalum', tur: null, sana: null, davr: null, dan: null, gacha: null, firma: null, brigada: null, mahsulot: null, format: null };

  // Davr
  if (/otgan oy|o'tgan oy|gan oy|oldingi oy/.test(t)) out.davr = 'otgan_oy';
  else if (/\boy\b|oylik|shu oy|bu oy|месяц/.test(t)) out.davr = 'oy';
  else if (/hafta|7 kun|haftalik|неделя/.test(t)) out.davr = 'hafta';
  else if (/\byil\b|yillik|год/.test(t)) out.davr = 'yil';
  else if (/kecha/.test(t)) out.sana = 'yesterday';
  else if (/bugun|hozir/.test(t)) out.sana = 'today';

  // Fayl/excel
  if (/excel|xls|fayl|yuklab|eksport|hujjat|skachat|скачать|выгруз/.test(t)) out.format = 'excel';
  // Tur (top_mahsulot uchun)
  if (/kirim|kelgan|keldi|prixod/.test(t)) out.tur = 'Kirim';
  else if (/chiqim|sotilgan|ketgan|sarf|rasxod/.test(t)) out.tur = 'Chiqim';

  if (/kurs|((dollar|valyuta|usd).*(qancha|necha))|((qancha|necha).*(dollar|valyuta|usd))/.test(t)) out.intent = 'valyuta_kursi';
  else if (/brigada|brigad/.test(t)) out.intent = 'brigada_hisobot';
  else if (/eng ko'p|eng kop|top |ko'p sotil|kop sotil|ko'p ketgan|qaysi mahsulot/.test(t)) out.intent = 'top_mahsulot';
  else if (/sverk|akt.?sverka|hisob.?kitob/.test(t)) out.intent = 'aks_sverka';
  else if (/(moliya|qarz|debitor|kreditor|qarzdor)/.test(t)) out.intent = 'moliya';
  else if (/kunlik.*hisobot|to'liq.*hisobot/.test(t)) out.intent = 'kunlik_hisobot';
  else if (/(kirim|prixod|prabhod|keldi|mol kel)/.test(t)) out.intent = 'kirim_summary';
  else if (/(chiqim|rasxod|rashod|sarf)/.test(t)) out.intent = 'chiqim_summary';
  else if (/(qoldiq|ostatka|qoldi|sklad|ombor)/.test(t)) out.intent = 'qoldiq';
  else if (/(firma|kontragent).*(ro'yxat|royxat|spisok|list)|firmalar/.test(t)) out.intent = 'firma_list';
  else if (/(mahsulot|tovar|maxsulot).*(ro'yxat|royxat|spisok|list)|mahsulotlar/.test(t)) out.intent = 'mahsulot_list';
  else if (/obyekt|объект/.test(t)) out.intent = 'obyekt_list';
  else if (/(dashboard|statistika|статистика|ko'rsatkich|umumiy)/.test(t)) out.intent = 'dashboard';
  else if (/(yordam|help|nima qila|buyruq|komanda)/.test(t)) out.intent = 'yordam';
  return out;
}

async function aiParse(text, cfg = {}) {
  const key = cfg.apiKey || process.env.AI_API_KEY;
  if (!key) return keywordParse(text);
  const baseUrl = (cfg.baseUrl || process.env.AI_BASE_URL || 'https://api.bluesminds.com/v1').replace(/\/+$/, '');
  const model = cfg.model || process.env.AI_MODEL || 'gpt-4o-mini';
  try {
    const resp = await fetch(`${baseUrl}/chat/completions`, {
      method: 'POST',
      headers: { 'Authorization': `Bearer ${key}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model,
        temperature: 0,
        max_tokens: 120,
        messages: [
          { role: 'system', content: SYSTEM_PROMPT },
          { role: 'user', content: clean(text) }
        ]
      }),
      signal: AbortSignal.timeout(20000)
    });
    if (!resp.ok) {
      log.warn('AI parse HTTP xatosi', { status: resp.status });
      return keywordParse(text);
    }
    const data = await resp.json();
    const raw = clean(data?.choices?.[0]?.message?.content);
    const jsonMatch = raw.match(/\{[\s\S]*\}/);
    if (!jsonMatch) { log.warn('AI JSON topilmadi', { raw: raw.slice(0, 80) }); return keywordParse(text); }
    const parsed = JSON.parse(jsonMatch[0]);
    if (!INTENTS.includes(parsed.intent)) {
      // intent xato bo'lsa keyword bilan to'ldirib ko'ramiz
      const kw = keywordParse(text);
      parsed.intent = kw.intent;
      parsed.sana = parsed.sana || kw.sana;
    }
    return parsed;
  } catch (e) {
    log.warn('AI parse xatosi, keyword fallback', { error: e.message });
    return keywordParse(text);
  }
}

// ─── Asosiy kirish nuqtasi ───
// matn + foydalanuvchi → { text, parseMode }
async function answerQuery(matn, user, aiCfg = {}) {
  const q = await aiParse(matn, aiCfg);
  log.info('AI query', { login: user.login, role: user.role, matn: clean(matn).slice(0, 80), intent: q.intent });

  // AI ba'zi maydonlarni to'ldirmasligi mumkin — keyword bilan to'ldiramiz
  const kw = keywordParse(matn);
  q.davr = q.davr || kw.davr;
  q.dan = q.dan || kw.dan;
  q.gacha = q.gacha || kw.gacha;
  q.format = q.format || kw.format;
  q.tur = q.tur || kw.tur;
  q.sana = q.sana || kw.sana;
  q.brigada = q.brigada || kw.brigada;

  const boss = isBoss(user);
  const md = (text) => ({ text, parseMode: 'Markdown' });
  const denied = () => md('🚫 Bu ma\'lumot faqat boshliq/admin uchun mo\'ljallangan.');
  // Handler natijasi matn yoki {document,...} bo'lishi mumkin
  const wrap = (r) => (r && typeof r === 'object' && r.document) ? r : md(r);

  // Foydalanuvchi $ / dollar / valyuta da so'rasa — bugungi kursni olib qo'shamiz
  const wantUsd = /\$|dollar|valyuta|\busd\b|долл|у\.?е/i.test(clean(matn));
  const usd = (wantUsd && q.intent !== 'valyuta_kursi') ? await getUsdRate() : null;

  // Davr: kirim/chiqim/top uchun standart bugun; aks-sverka/brigada uchun ko'rsatilmasa butun davr
  const davrKC = resolveDavr(q, true);   // standart bugun
  const davrAll = resolveDavr(q, false); // standart yo'q (butun davr)
  const topTur = q.tur === 'Kirim' ? 'Kirim' : 'Chiqim';

  try {
    switch (q.intent) {
      case 'kirim_summary': return md(await kirimChiqimSummary(user, 'Kirim', davrKC, usd));
      case 'chiqim_summary': return md(await kirimChiqimSummary(user, 'Chiqim', davrKC, usd));
      case 'qoldiq': return md(await qoldiqSummary(user, q.mahsulot, usd));
      case 'dashboard': return md(await dashboardSummary(user, usd));
      case 'top_mahsulot': return md(await topMahsulot(user, topTur, davrAll, usd));
      case 'brigada_hisobot': return md(await brigadaHisobot(user, q.brigada, matn, davrAll, usd));
      case 'firma_list': return md(await firmaList());
      case 'mahsulot_list': return md(await mahsulotList());
      case 'obyekt_list': return md(await obyektList(user));
      case 'valyuta_kursi': return md(await valyutaKursi());
      case 'aks_sverka': return boss ? wrap(await aksSverka(user, q.firma, matn, usd, davrAll, q.format)) : denied();
      case 'moliya': return boss ? md(await hisobot.moliyaHisobot(usd)) : denied();
      case 'kunlik_hisobot': return boss ? md(await hisobot.kunlikHisobot(null, usd)) : denied();
      case 'yordam': return md(helpText(user));
      default: return { text: unknownText(user, matn), parseMode: 'Markdown' };
    }
  } catch (e) {
    log.error('answerQuery handler xatosi', { intent: q.intent, error: e.message });
    return { text: '❌ Ma\'lumotni olishda xato: ' + e.message };
  }
}

module.exports = { answerQuery, helpText, commandList, INTENTS };
