/**
 * Boshliq (direktor) hisobot moduli
 * - Kunlik hisobot matni (jurnal bo'yicha)
 * - Moliya hisoboti (debitor/kreditor)
 * - notifyBoshliq() — boshliq/admin/owner rollariga avtomatik xabar
 * - Avtomatik kunlik hisobot scheduler (settings: bot_auto_report, bot_auto_report_time)
 *
 * Sozlamalar (settings jadvali):
 *   bot_auto_report       — '0' bo'lsa avtomatik kunlik hisobot o'chadi (standart: yoqilgan)
 *   bot_auto_report_time  — 'HH:MM' formatda yuborish vaqti (standart: '20:00')
 *   bot_notify_boshliq    — '0' bo'lsa kirim/chiqim event xabarlari o'chadi (standart: yoqilgan)
 */
const store = require('../store');
const log = require('../utils/logger')('bot:hisobot');

// Hisobot oladigan rollar
const BOSHLIQ_ROLLAR = ['boshliq', 'admin', 'owner'];

// bot/index.js dan inject qilinadi (circular require'dan qochish uchun)
let _getBot = () => null;
function configure({ getBot }) {
  if (typeof getBot === 'function') _getBot = getBot;
}

function fmtNum(n) {
  return new Intl.NumberFormat('ru-RU').format(Math.round(Number(n) || 0));
}

// Telegram legacy Markdown maxsus belgilarini ekranlaydi (firma/mahsulot nomlari uchun)
function mdEsc(s) {
  return String(s == null ? '' : s).replace(/([_*`\[])/g, '\\$1');
}
// Matnni faqat harf/raqamga keltiradi (firma nomlarini solishtirish uchun)
function normAlnum(s) {
  return String(s == null ? '' : s).toLowerCase().replace(/[^a-z0-9а-яё]/g, '');
}
// so'm summasiga "(≈ $X)" qo'shimchasi (kurs berilmasa — bo'sh)
function usdTag(som, rate) {
  if (!rate || !som) return '';
  const usd = new Intl.NumberFormat('en-US', { maximumFractionDigits: 0 }).format(Math.round(Number(som) / rate));
  return ` _(≈ $${usd})_`;
}

// Yozuvning "ikkinchi turi" (kategoriya) — mavjud maydonlardan avtomatik aniqlanadi.
// Frontend public/js/jurnal.js dagi _kategoriya() bilan bir xil qoida bo'lishi kerak.
function kategoriya(r) {
  if (!r) return '—';
  if (r.abyom_id) return 'Abyom';
  const tomon = String(r.tomon || '');
  const izoh = String(r.izoh || '');
  if (/^Transfer/i.test(tomon) || /^Transfer:/i.test(izoh)) return 'Transfer';
  if (tomon === 'Inventarizatsiya') return 'Inventarizatsiya';
  if (r.tur === 'Vozvrat') return 'Vozvrat';
  if (r.tur === 'Kirim') return 'Firmadan';
  return 'Rasxot';
}

function bugunSana() {
  return new Date().toLocaleDateString('uz-UZ');
}

function isBoshliqRole(user) {
  return !!user && BOSHLIQ_ROLLAR.includes(user.role);
}

// ─── Kunlik hisobot ───
async function kunlikHisobot(sana, usdRate) {
  const kun = sana || bugunSana();
  const jurnal = await store.getJurnal();
  const bugungi = jurnal.filter(r => String(r.sana) === kun);

  if (!bugungi.length) {
    return `📅 *Kunlik hisobot* — ${kun}\n\nBugun hech qanday amaliyot bo'lmagan.`;
  }

  let kirimSum = 0, chiqimSum = 0, kirimCnt = 0, chiqimCnt = 0;
  const obyektStat = new Map();   // obyekt → {kirim, chiqim}
  const katStat = new Map();      // kategoriya → {cnt, sum}
  const operatorlar = new Set();

  for (const r of bugungi) {
    const s = Number(r.summa) || 0;
    const ob = r.obyekt || '—';
    if (!obyektStat.has(ob)) obyektStat.set(ob, { kirim: 0, chiqim: 0 });
    // Asosiy tur DOIM Kirim yoki Chiqim — Vozvrat va boshqalar chiqim hisoblanadi
    if (r.tur === 'Kirim') { kirimSum += s; kirimCnt++; obyektStat.get(ob).kirim += s; }
    else { chiqimSum += s; chiqimCnt++; obyektStat.get(ob).chiqim += s; }
    const kat = kategoriya(r);
    if (!katStat.has(kat)) katStat.set(kat, { cnt: 0, sum: 0 });
    katStat.get(kat).cnt++; katStat.get(kat).sum += s;
    if (r.operator) operatorlar.add(r.operator);
  }

  // Eng katta 5 ta amaliyot
  const top = [...bugungi]
    .sort((a, b) => (Number(b.summa) || 0) - (Number(a.summa) || 0))
    .slice(0, 5);

  let txt = `📅 *Kunlik hisobot* — ${kun}\n\n`;
  txt += `➕ Kirim: *${kirimCnt} ta* / ${fmtNum(kirimSum)} so'm${usdTag(kirimSum, usdRate)}\n`;
  txt += `➖ Chiqim: *${chiqimCnt} ta* / ${fmtNum(chiqimSum)} so'm${usdTag(chiqimSum, usdRate)}\n`;
  txt += `📊 Saldo: *${fmtNum(kirimSum - chiqimSum)} so'm*${usdTag(Math.abs(kirimSum - chiqimSum), usdRate)}\n`;

  if (obyektStat.size > 1) {
    txt += `\n🏢 *Obyektlar bo'yicha:*\n`;
    for (const [ob, v] of obyektStat) {
      txt += `• ${mdEsc(ob)}: +${fmtNum(v.kirim)} / -${fmtNum(v.chiqim)}\n`;
    }
  }

  if (katStat.size) {
    txt += `\n🏷 *Kategoriya bo'yicha:*\n`;
    for (const [kat, v] of [...katStat.entries()].sort((a, b) => b[1].sum - a[1].sum)) {
      txt += `• ${kat}: ${v.cnt} ta / ${fmtNum(v.sum)} so'm\n`;
    }
  }

  txt += `\n🔝 *Eng katta amaliyotlar:*\n`;
  top.forEach((r, i) => {
    txt += `${i + 1}. ${r.tur === 'Kirim' ? '➕' : '➖'} *${mdEsc(r.mahsulot)}* [${kategoriya(r)}] — ${fmtNum(r.miqdor)} × ${fmtNum(r.narx)} = ${fmtNum(r.summa)} (${mdEsc(r.obyekt || '—')})\n`;
  });

  if (operatorlar.size) {
    txt += `\n👥 Operatorlar: ${[...operatorlar].map(mdEsc).join(', ')}`;
  }
  return txt;
}

// ─── Moliya hisoboti ───
async function moliyaHisobot(usdRate) {
  // Avval qo'lda kiritilgan debtors/creditors jadvallari
  const [debtors, creditors] = await Promise.all([
    store.getDebtors(),
    store.getCreditors()
  ]);
  const dSum = debtors.reduce((s, d) => s + (Number(d.summa) || 0), 0);
  const cSum = creditors.reduce((s, c) => s + (Number(c.summa) || 0), 0);

  // Qo'lda jadvallar bo'sh bo'lsa — jurnal + bank bo'yicha avtomatik hisoblaymiz
  if (!debtors.length && !creditors.length) {
    const balances = await store.computeFirmaBalances();
    const krediton = balances.filter(b => b.balance > 0.5)   // biz qarzdormiz
      .sort((a, b) => b.balance - a.balance);
    const debiton = balances.filter(b => b.balance < -0.5)   // bizga qarzdor (avans)
      .sort((a, b) => a.balance - b.balance);
    const kSum = krediton.reduce((s, b) => s + b.balance, 0);
    const dbSum = debiton.reduce((s, b) => s + Math.abs(b.balance), 0);

    let txt = `💰 *Moliya hisoboti* _(jurnal + bank bo'yicha avto)_\n\n`;
    txt += `🔺 Kreditorlar (biz qarzdormiz): *${krediton.length} ta* / ${fmtNum(kSum)} so'm${usdTag(kSum, usdRate)}\n`;
    txt += `🔻 Debitorlar (bizga qarzdor/avans): *${debiton.length} ta* / ${fmtNum(dbSum)} so'm${usdTag(dbSum, usdRate)}\n`;
    txt += `📊 Sof holat: *${fmtNum(dbSum - kSum)} so'm*${usdTag(Math.abs(dbSum - kSum), usdRate)}\n`;

    if (krediton.length) {
      txt += `\n🔺 *Eng katta kreditorlar (to'lov kerak):*\n`;
      krediton.slice(0, 8).forEach((b, i) => {
        txt += `${i + 1}. ${mdEsc(b.name)} — ${fmtNum(b.balance)} so'm${usdTag(b.balance, usdRate)}\n`;
      });
    }
    if (debiton.length) {
      txt += `\n🔻 *Eng katta debitorlar (avans berilgan):*\n`;
      debiton.slice(0, 8).forEach((b, i) => {
        txt += `${i + 1}. ${mdEsc(b.name)} — ${fmtNum(Math.abs(b.balance))} so'm${usdTag(Math.abs(b.balance), usdRate)}\n`;
      });
    }
    if (!krediton.length && !debiton.length) {
      txt += `\n_Barcha firmalar bilan hisob-kitob teng._`;
    }
    return txt;
  }

  let txt = `💰 *Moliya hisoboti*\n\n`;
  txt += `🔻 Debitorlar (bizdan qarzdor): *${debtors.length} ta* / ${fmtNum(dSum)} so'm\n`;
  txt += `🔺 Kreditorlar (biz qarzdormiz): *${creditors.length} ta* / ${fmtNum(cSum)} so'm\n`;
  txt += `📊 Sof holat: *${fmtNum(dSum - cSum)} so'm*\n`;

  const topD = [...debtors].sort((a, b) => (Number(b.summa) || 0) - (Number(a.summa) || 0)).slice(0, 5);
  if (topD.length) {
    txt += `\n🔻 *Eng katta debitorlar:*\n`;
    topD.forEach((d, i) => { txt += `${i + 1}. ${mdEsc(d.name)} — ${fmtNum(d.summa)} so'm\n`; });
  }
  const topC = [...creditors].sort((a, b) => (Number(b.summa) || 0) - (Number(a.summa) || 0)).slice(0, 5);
  if (topC.length) {
    txt += `\n🔺 *Eng katta kreditorlar:*\n`;
    topC.forEach((c, i) => { txt += `${i + 1}. ${mdEsc(c.name)} — ${fmtNum(c.summa)} so'm\n`; });
  }
  return txt;
}

// ─── Boshliqlarga xabar yuborish ───
// excludeChatId — amalni bajargan odamning o'ziga yubormaslik uchun
async function notifyBoshliq(text, { excludeChatId, force } = {}) {
  const bot = _getBot();
  if (!bot) return { ok: false, error: 'Faol bot yo\'q' };

  if (!force) {
    try {
      const settings = await store.getSettings();
      if (settings.bot_notify_boshliq === '0') return { ok: false, error: 'O\'chirilgan (bot_notify_boshliq=0)' };
    } catch (_) {}
  }

  const users = await store.getUsers();
  const targets = Object.values(users).filter(u =>
    u.active && isBoshliqRole(u) && u.telegram_id &&
    String(u.telegram_id) !== String(excludeChatId || '')
  );

  let sent = 0;
  for (const u of targets) {
    try {
      await bot.sendMessage(String(u.telegram_id), text, { parse_mode: 'Markdown' });
      sent++;
    } catch (e) {
      log.warn('notifyBoshliq send failed', { login: u.login, error: e.message });
    }
  }
  return { ok: true, sent, total: targets.length };
}

// ─── Avtomatik kunlik hisobot scheduler ───
let _timer = null;
let _lastSentDay = null; // 'kun|HH:MM' — bir kunda bir marta yuborish

function startScheduler() {
  if (_timer) return;
  _timer = setInterval(async () => {
    try {
      const settings = await store.getSettings();
      if (settings.bot_auto_report === '0') return;
      const target = /^\d{1,2}:\d{2}$/.test(settings.bot_auto_report_time || '')
        ? settings.bot_auto_report_time : '20:00';

      const now = new Date();
      const hhmm = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
      const kun = bugunSana();
      if (hhmm !== target.padStart(5, '0')) return;
      if (_lastSentDay === kun) return;
      _lastSentDay = kun;

      const txt = await kunlikHisobot(kun);
      const r = await notifyBoshliq(`🤖 *Avtomatik hisobot*\n\n${txt}`, { force: true });
      log.info('Avto kunlik hisobot yuborildi', { sent: r.sent, total: r.total, time: target });
    } catch (e) {
      log.error('Avto hisobot xatosi', { error: e.message });
    }
  }, 30 * 1000); // har 30 soniyada vaqtni tekshiradi
  _timer.unref?.();
  log.info('Kunlik hisobot scheduler ishga tushdi');
}

function stopScheduler() {
  if (_timer) { clearInterval(_timer); _timer = null; }
}

module.exports = {
  configure, kunlikHisobot, moliyaHisobot, notifyBoshliq,
  startScheduler, stopScheduler, isBoshliqRole, BOSHLIQ_ROLLAR
};
