/**
 * OmborPro Telegram Bot Manager
 * - Bir nechta botni bir vaqtda boshqaradi (admin panelda qo'shilgan)
 * - Polling rejimida ishlaydi
 * - /start orqali kirish kodi so'raydi → user.login bilan bog'lanadi
 * - RBAC: faqat o'z obyektiga prixod/rasxod qila oladi
 */
const TelegramBot = require('node-telegram-bot-api');
const store = require('../store');
const log = require('../utils/logger')('bot');
const hisobot = require('./hisobot');
const voiceMod = require('./voice');
const aiQuery = require('./ai-query');

// botId → TelegramBot instance
const activeBots = new Map();

function fmtNum(n) {
  return new Intl.NumberFormat('ru-RU').format(Math.round(Number(n) || 0));
}

// Markdown bilan yuboradi; "can't parse entities" xatosi bo'lsa — oddiy matn bilan qayta yuboradi
async function sendSafe(bot, chatId, text, parseMode) {
  try {
    await bot.sendMessage(chatId, text, parseMode ? { parse_mode: parseMode } : {});
  } catch (e) {
    if (parseMode && /can't parse entities|parse entities/i.test(e.message || '')) {
      log.warn('Markdown parse xatosi — oddiy matn bilan qayta yuborilmoqda', { error: e.message });
      await bot.sendMessage(chatId, text);
    } else {
      throw e;
    }
  }
}

// AI javobini yuboradi: matn yoki fayl (document)
async function sendAiAnswer(bot, chatId, ans) {
  if (ans && ans.document) {
    const doc = ans.document;
    await bot.sendDocument(chatId, doc.buffer, { caption: doc.caption || ans.caption || '' },
      { filename: doc.filename, contentType: doc.contentType });
    return;
  }
  await sendSafe(bot, chatId, ans.text, ans.parseMode);
}

// ─── User helpers ───
async function getSessionUser(chatId) {
  const sess = await store.getTelegramSession(chatId);
  if (!sess || !sess.user_login) return null;
  const user = await store.getUser(sess.user_login);
  if (!user || !user.active) return null;
  return { session: sess, user };
}

function userObyektList(user) {
  let o = user.obyekt || ['Barchasi'];
  if (typeof o === 'string') {
    try { o = JSON.parse(o); } catch (e) { o = [o]; }
  }
  if (!Array.isArray(o)) o = [o];
  return o.length ? o : ['Barchasi'];
}

function canAccessObyekt(user, obyekt) {
  const list = userObyektList(user);
  if (list.includes('Barchasi')) return true;
  if (user.role === 'admin' || user.role === 'owner') return true;
  return list.includes(obyekt);
}

// ─── Menu ───
function mainMenu(user) {
  const list = userObyektList(user);
  const canKC = user && (['admin','owner'].includes(user.role) || !!user.can_access_kirim_chiqim);
  const rows = [
    [{ text: '📊 Dashboard' }, { text: '📈 Hisobot' }]
  ];
  if (hisobot.isBoshliqRole(user)) rows.push([{ text: '📅 Kunlik hisobot' }, { text: '💰 Moliya' }]);
  if (canKC) rows.push([{ text: '➕ Kirim' }, { text: '➖ Chiqim' }]);
  rows.push([{ text: '🏢 Obyektlar' }, { text: 'ℹ️ Help' }]);
  rows.push([{ text: '🚪 Chiqish' }]);
  return { reply_markup: { keyboard: rows, resize_keyboard: true } };
}

const HELP_TEXT = `📖 *OmborPro Bot — Buyruqlar*

🔹 /start — Botni qayta ishga tushirish (kod so'raydi)
🔹 /dashboard — Asosiy ko'rsatkichlar
🔹 /report — Hisobot (qoldiqlar)
🔹 /kunlik — Kunlik hisobot (boshliq/admin)
🔹 /moliya — Moliya hisoboti (boshliq/admin)
🔹 /kirim — Yangi kirim qo'shish (qo'lda)
🔹 /chiqim — Yangi chiqim qo'shish (qo'lda)
🔹 /obyekt — Faol obyektni almashtirish
🔹 /NewFirm — Yangi firma/kontragent qo'shish
🔹 /NewContragent — /NewFirm sinonimi
🔹 /NewProduct — Yangi mahsulot qo'shish
🔹 /cancel — Joriy amalni bekor qilish
🔹 /logout — Chiqish (kod qayta so'raladi)
🔹 /Help — Shu yordam

🤖 *AI savol-javob:* shunchaki o'zbekcha yozing yoki ovozli xabar yuboring:
• «Bugungi kirimni ko'rsat»
• «Kechagi chiqim qancha bo'ldi»
• «Sement qancha qoldi»
• «Akme firma aks sverkasi» _(boshliq)_
• «Qarzlarni ko'rsat» _(boshliq)_
• «Dollar kursi qancha» yoki «...ni dollarda ko'rsat»

ℹ️ Pastdagi tugmalardan ham foydalanishingiz mumkin.`;

// ─── Dashboard ───
async function buildDashboard(user) {
  const jurnal = await store.getJurnal();
  const list = userObyektList(user);
  const isAdmin = user.role === 'admin' || user.role === 'owner';
  const filterObyekt = (list.includes('Barchasi') || isAdmin) ? null : list[0];
  const filtered = filterObyekt ? jurnal.filter(r => r.obyekt === filterObyekt) : jurnal;

  let kirimSum = 0, chiqimSum = 0, kirimCnt = 0, chiqimCnt = 0;
  filtered.forEach(r => {
    const s = Number(r.summa) || 0;
    if (r.tur === 'Kirim') { kirimSum += s; kirimCnt++; }
    else if (r.tur === 'Chiqim') { chiqimSum += s; chiqimCnt++; }
  });
  const q = await store.computeQoldiq(filtered, filterObyekt || 'Barchasi');
  const products = Object.keys(q).length;
  const totalQoldiq = Object.values(q).reduce((s, v) => s + (Number(v.qoldiq) || 0) * (Number(v.narx) || 0), 0);

  return `📊 *Dashboard* — _${user.login}_
🏢 Obyekt: *${filterObyekt || 'Barchasi'}*

➕ Kirim: ${kirimCnt} ta / ${fmtNum(kirimSum)} so'm
➖ Chiqim: ${chiqimCnt} ta / ${fmtNum(chiqimSum)} so'm
📦 Mahsulotlar: *${products}*
💰 Qoldiq qiymati: *${fmtNum(totalQoldiq)} so'm*`;
}

async function buildReport(user) {
  const jurnal = await store.getJurnal();
  const list = userObyektList(user);
  const isAdmin = user.role === 'admin' || user.role === 'owner';
  const filterObyekt = (list.includes('Barchasi') || isAdmin) ? null : list[0];
  const filtered = filterObyekt ? jurnal.filter(r => r.obyekt === filterObyekt) : jurnal;
  const q = await store.computeQoldiq(filtered, filterObyekt || 'Barchasi');
  const rows = Object.entries(q).filter(([_, v]) => (v.qoldiq || 0) > 0.0001)
    .sort((a, b) => (b[1].qoldiq || 0) - (a[1].qoldiq || 0)).slice(0, 30);
  if (!rows.length) return '📈 Qoldiq bo\'sh.';
  let txt = `📈 *Qoldiq* (${filterObyekt || 'Barchasi'}) — top ${rows.length}\n\n`;
  rows.forEach(([nom, v], i) => {
    txt += `${i + 1}. *${nom}* — ${fmtNum(v.qoldiq)} • narx: ${fmtNum(v.narx)}\n`;
  });
  return txt;
}

// ─── State machine ───
const STATE = {
  IDLE: 'idle',
  AWAIT_CODE: 'await_code',
  // Kirim/Chiqim wizard
  TR_PRODUCT: 'tr_product',
  TR_QTY: 'tr_qty',
  TR_PRICE: 'tr_price',
  TR_TOMON: 'tr_tomon',
  TR_OBYEKT: 'tr_obyekt',
  TR_CONFIRM: 'tr_confirm',
  // New firm/product
  NF_NAME: 'nf_name',
  NF_PHONE: 'nf_phone',
  NP_NAME: 'np_name',
  NP_UNIT: 'np_unit',
  // Nakladnoy qabul qilish (skladchi QR rasm yuborgandan keyin)
  NKL_CONFIRM: 'nkl_confirm'
};

async function setState(chatId, state, dataPatch) {
  const sess = await store.getTelegramSession(chatId);
  const merged = Object.assign({}, sess?.state_data || {}, dataPatch || {});
  await store.upsertTelegramSession(chatId, { state, stateData: merged });
}

async function clearState(chatId) {
  await store.upsertTelegramSession(chatId, { state: STATE.IDLE, stateData: {} });
}

// Ruxsat tekshiruvi: Kirim/Chiqim qila oladimi?
function canDoKirimChiqim(user) {
  if (!user) return false;
  if (['admin', 'owner'].includes(user.role)) return true;
  return !!user.can_access_kirim_chiqim;
}

// ─── Wizard runner for Kirim/Chiqim ───
async function startTransaction(bot, chatId, tur, user) {
  if (!canDoKirimChiqim(user)) {
    await bot.sendMessage(chatId,
      '🚫 *Ruxsat yo\'q*\n\nSiz Kirim/Chiqim amallarini bajara olmaysiz.\nAdmin sizga "Kirim/Chiqim ruxsati" berishi kerak.',
      { parse_mode: 'Markdown' });
    log.warn('Bot kirim/chiqim denied', { login: user.login, role: user.role });
    return;
  }
  await setState(chatId, STATE.TR_PRODUCT, { tur, started_at: Date.now() });
  const products = await store.getKatalog();
  const top = products.slice(0, 20).map(p => p.nom);
  const hint = top.length ? `\n\n_Mavjud:_ ${top.join(', ')}` : '';
  await bot.sendMessage(chatId,
    `${tur === 'Kirim' ? '➕ *KIRIM*' : '➖ *CHIQIM*'}\n\n📦 Mahsulot nomini kiriting:${hint}\n\n(yo'q bo'lsa: /NewProduct)`,
    { parse_mode: 'Markdown' });
}

async function handleTransactionStep(bot, chatId, text, user) {
  const sess = await store.getTelegramSession(chatId);
  const data = sess.state_data || {};
  const state = sess.state;

  if (state === STATE.TR_PRODUCT) {
    const products = await store.getKatalog();
    const found = products.find(p => p.nom.toLowerCase() === text.toLowerCase());
    if (!found) {
      await bot.sendMessage(chatId, `❌ "${text}" topilmadi.\n/NewProduct orqali qo'shing yoki qaytadan kiriting.`);
      return;
    }
    await setState(chatId, STATE.TR_QTY, { mahsulot: found.nom, olv: found.olv });
    await bot.sendMessage(chatId, `✅ *${found.nom}* (${found.olv || '-'})\n\n📏 Miqdor:`, { parse_mode: 'Markdown' });
    return;
  }

  if (state === STATE.TR_QTY) {
    const n = Number(String(text).replace(',', '.'));
    if (!n || n <= 0) {
      await bot.sendMessage(chatId, '❌ Miqdor noto\'g\'ri. Qaytadan:');
      return;
    }
    if (data.tur === 'Chiqim') {
      // narxni FIFO hisoblaydi
      await setState(chatId, STATE.TR_TOMON, { miqdor: n });
      await bot.sendMessage(chatId, '👤 Kontragent (firma/kim) nomi (yoki "-" bo\'sh qoldirish):');
    } else {
      await setState(chatId, STATE.TR_PRICE, { miqdor: n });
      await bot.sendMessage(chatId, '💰 Narx (1 dona uchun):');
    }
    return;
  }

  if (state === STATE.TR_PRICE) {
    const n = Number(String(text).replace(',', '.'));
    if (n < 0 || isNaN(n)) {
      await bot.sendMessage(chatId, '❌ Narx noto\'g\'ri. Qaytadan:');
      return;
    }
    await setState(chatId, STATE.TR_TOMON, { narx: n });
    await bot.sendMessage(chatId, '👤 Kontragent (firma/kim) nomi (yoki "-" bo\'sh qoldirish):');
    return;
  }

  if (state === STATE.TR_TOMON) {
    let tomon = (text || '').trim();
    if (tomon === '-' || tomon === '') tomon = '';
    if (tomon) {
      const firms = await store.getFirms();
      const found = firms.find(f => (f.name || '').toLowerCase() === tomon.toLowerCase());
      if (!found) {
        await bot.sendMessage(chatId, `❌ "${tomon}" firmasi yo'q.\n/NewFirm orqali qo'shing va qayta urinib ko'ring.`);
        return;
      }
      tomon = found.name;
    }
    // Obyekt tanlash
    const list = userObyektList(user);
    const isAdmin = user.role === 'admin' || user.role === 'owner';
    const allowed = (list.includes('Barchasi') || isAdmin)
      ? (await store.getObyektlar()).filter(o => o !== 'Barchasi')
      : list;
    if (allowed.length === 0) {
      await bot.sendMessage(chatId, '❌ Sizga tegishli obyekt yo\'q.');
      await clearState(chatId);
      return;
    }
    if (allowed.length === 1) {
      await setState(chatId, STATE.TR_CONFIRM, { tomon, obyekt: allowed[0] });
      await sendConfirm(bot, chatId);
      return;
    }
    await setState(chatId, STATE.TR_OBYEKT, { tomon, _allowed: allowed });
    await bot.sendMessage(chatId, '🏢 Obyektni tanlang:', {
      reply_markup: { keyboard: allowed.map(o => [{ text: o }]), resize_keyboard: true, one_time_keyboard: true }
    });
    return;
  }

  if (state === STATE.TR_OBYEKT) {
    const allowed = data._allowed || [];
    if (!allowed.includes(text)) {
      await bot.sendMessage(chatId, '❌ Ruxsat etilgan obyekt tanlang.');
      return;
    }
    await setState(chatId, STATE.TR_CONFIRM, { obyekt: text });
    await sendConfirm(bot, chatId);
    return;
  }

  if (state === STATE.TR_CONFIRM) {
    const t = (text || '').toLowerCase();
    if (t === 'ha' || t === '✅ tasdiq' || t === '/confirm' || t === 'tasdiq') {
      try {
        const d = (await store.getTelegramSession(chatId)).state_data;
        if (!canAccessObyekt(user, d.obyekt)) {
          await bot.sendMessage(chatId, '❌ Bu obyektga ruxsatingiz yo\'q.');
          await clearState(chatId);
          return;
        }
        let chunks;
        if (d.tur === 'Chiqim') {
          chunks = await store.calculateFifo(d.mahsulot, d.obyekt, Number(d.miqdor));
        } else {
          chunks = [{ miqdor: Number(d.miqdor), narx: Number(d.narx) || 0 }];
        }
        if (d.tomon) await store.upsertFirm(d.tomon);
        for (let i = 0; i < chunks.length; i++) {
          const c = chunks[i];
          await store.addJurnalEntry({
            tur: d.tur,
            sana: new Date().toLocaleDateString('uz-UZ'),
            mahsulot: d.mahsulot,
            miqdor: c.miqdor,
            narx: c.narx,
            summa: c.miqdor * c.narx,
            tomon: d.tomon || '',
            obyekt: d.obyekt,
            izoh: `Telegram bot${chunks.length > 1 ? ` (Qism ${i + 1})` : ''}`,
            operator: user.login
          });
        }
        log.info('Bot transaction saved', { user: user.login, tur: d.tur, mahsulot: d.mahsulot, miqdor: d.miqdor, obyekt: d.obyekt });
        await bot.sendMessage(chatId, `✅ *${d.tur}* saqlandi!\n📦 ${d.mahsulot} — ${fmtNum(d.miqdor)}\n🏢 ${d.obyekt}`,
          Object.assign({ parse_mode: 'Markdown' }, mainMenu(user)));
        // Boshliqlarga avtomatik xabar (fire-and-forget)
        const jami = chunks.reduce((s, c) => s + c.miqdor * c.narx, 0);
        hisobot.notifyBoshliq(
          `🔔 *${d.tur}* (Telegram bot)\n📦 ${d.mahsulot} — ${fmtNum(d.miqdor)}\n💰 ${fmtNum(jami)} so'm\n🏢 ${d.obyekt}\n👤 ${user.login}`,
          { excludeChatId: chatId }
        ).catch(() => {});
      } catch (e) {
        log.error('Bot transaction failed', { error: e.message, user: user.login });
        await bot.sendMessage(chatId, '❌ Xato: ' + e.message, mainMenu(user));
      }
      await clearState(chatId);
      return;
    }
    if (t === 'yo\'q' || t === 'bekor' || t === '/cancel') {
      await clearState(chatId);
      await bot.sendMessage(chatId, '↩️ Bekor qilindi.', mainMenu(user));
      return;
    }
    await bot.sendMessage(chatId, 'Tasdiqlash uchun *Ha* yoki *Yo\'q*:', { parse_mode: 'Markdown' });
    return;
  }
}

async function sendConfirm(bot, chatId) {
  const sess = await store.getTelegramSession(chatId);
  const d = sess.state_data;
  const summa = d.tur === 'Kirim' ? (Number(d.miqdor) * Number(d.narx || 0)) : null;
  const txt = `📋 *Tasdiqlang*\n\n` +
    `Turi: *${d.tur}*\n` +
    `📦 Mahsulot: *${d.mahsulot}*\n` +
    `📏 Miqdor: *${fmtNum(d.miqdor)}*\n` +
    (d.narx !== undefined ? `💰 Narx: *${fmtNum(d.narx)}*\n` : '🧮 Narx: _FIFO bo\'yicha avto_\n') +
    (summa !== null ? `Σ Summa: *${fmtNum(summa)}*\n` : '') +
    `👤 Tomon: *${d.tomon || '—'}*\n` +
    `🏢 Obyekt: *${d.obyekt}*\n\n` +
    `*Ha* / *Yo'q*?`;
  await bot.sendMessage(chatId, txt, {
    parse_mode: 'Markdown',
    reply_markup: { keyboard: [[{ text: 'Ha' }, { text: 'Yo\'q' }]], resize_keyboard: true, one_time_keyboard: true }
  });
}

// ─── QR Code reader (Jimp + jsQR) ───
// Lazy load — startup vaqtini kamaytirish uchun
let _jimp = null, _jsQR = null;
async function loadQrLibs() {
  if (!_jimp) {
    try { _jimp = require('jimp'); } catch (e) {
      log.error('jimp not installed', { error: e.message });
      throw new Error('QR kutubxonasi yo\'q (jimp). package.json ni tekshiring.');
    }
  }
  if (!_jsQR) {
    try { _jsQR = require('jsqr'); } catch (e) {
      log.error('jsqr not installed', { error: e.message });
      throw new Error('QR kutubxonasi yo\'q (jsqr). package.json ni tekshiring.');
    }
  }
  return { Jimp: _jimp, jsQR: _jsQR };
}

async function decodeQrFromBuffer(buffer) {
  const { Jimp, jsQR } = await loadQrLibs();
  const img = await Jimp.read(buffer);
  // Katta rasmlarni kichraytirish (tezroq dekodlash va kichikroq xotira)
  const MAX = 1200;
  if (img.bitmap.width > MAX || img.bitmap.height > MAX) {
    const scale = MAX / Math.max(img.bitmap.width, img.bitmap.height);
    img.scale(scale);
  }
  const { data, width, height } = img.bitmap;
  // Jimp Uint8Array RGBA — jsQR ham shu formatda kutadi
  const code = jsQR(new Uint8ClampedArray(data), width, height);
  return code ? code.data : null;
}

// ─── Photo handler (QR-li nakladnoy qabul qilish) ───
async function handlePhoto(bot, msg, forcedFileId) {
  const chatId = msg.chat.id;
  const ctx = await getSessionUser(chatId);
  if (!ctx) {
    await bot.sendMessage(chatId, '🔐 Avval /start orqali kiring.');
    return;
  }
  const { user } = ctx;

  // Faqat tizimga kira oladigan foydalanuvchilar (admin/owner/oddiy ruxsatga ega) ishlatadi
  // Skladchi vazifasini istalgan ruxsatli foydalanuvchi bajarishi mumkin
  log.info('Photo received', { chatId, login: user.login });

  let waitMsg;
  try {
    waitMsg = await bot.sendMessage(chatId, '🔍 QR kod o\'qilmoqda...');

    // Eng katta o'lchamli rasmni olish
    let fileId = forcedFileId;
    if (!fileId && Array.isArray(msg.photo) && msg.photo.length) {
      fileId = msg.photo[msg.photo.length - 1].file_id;
    }
    if (!fileId) {
      await bot.editMessageText('❌ Rasm topilmadi.', { chat_id: chatId, message_id: waitMsg.message_id });
      return;
    }

    // Faylni Telegram'dan yuklab olamiz (3 marta urinadi)
    const buffer = await downloadTelegramFile(bot, fileId);

    log.debug('Photo downloaded', { bytes: buffer.length });

    // QR dekodlash
    let qr;
    try {
      qr = await decodeQrFromBuffer(buffer);
    } catch (e) {
      await bot.editMessageText('❌ QR o\'qib bo\'lmadi: ' + e.message, { chat_id: chatId, message_id: waitMsg.message_id });
      return;
    }

    if (!qr) {
      await bot.editMessageText('❌ QR kod topilmadi.\n\n💡 Rasmni yorug\' va aniq qilib oling.', { chat_id: chatId, message_id: waitMsg.message_id });
      return;
    }
    log.info('QR decoded', { chatId, payload: qr.slice(0, 60) });

    // Format: NKL:<id>:<token>
    const m = String(qr).match(/^NKL:([A-Z0-9_-]+):([a-f0-9]+)$/i);
    if (!m) {
      await bot.editMessageText('❌ Bu OmborPro nakladnoy QR emas.\n\nQR matni: `' + qr.slice(0, 80) + '`', { chat_id: chatId, message_id: waitMsg.message_id, parse_mode: 'Markdown' });
      return;
    }
    const [, nklId, nklToken] = m;

    const nkl = await store.getNakladnoyByToken(nklToken);
    if (!nkl || nkl.id !== nklId) {
      await bot.editMessageText('❌ Nakladnoy topilmadi yoki QR eskirgan.', { chat_id: chatId, message_id: waitMsg.message_id });
      return;
    }

    if (nkl.status === 'accepted') {
      await bot.editMessageText(
        `⚠️ Bu nakladnoy *${nkl.accepted_by || 'kimdir'}* tomonidan allaqachon qabul qilingan.\n\n` +
        `Sana: ${nkl.accepted_at ? new Date(nkl.accepted_at).toLocaleString('uz-UZ') : '—'}`,
        { chat_id: chatId, message_id: waitMsg.message_id, parse_mode: 'Markdown' }
      );
      return;
    }
    if (nkl.status === 'pending') {
      await bot.editMessageText(
        '⏳ Bu nakladnoy hali postavshik tomonidan tasdiqlanmagan.\n\n' +
        'Avval postavshik narxlarni kiritib tasdiqlashi kerak.',
        { chat_id: chatId, message_id: waitMsg.message_id }
      );
      return;
    }

    // Status === 'confirmed' — qabul qilishga tayyor
    const items = await store.getNakladnoyItems(nkl.id);
    const total = items.reduce((s, it) => s + (Number(it.summa) || 0), 0);
    const itemsTxt = items.map((it, i) =>
      `${i+1}. *${it.mahsulot}* — ${Number(it.miqdor)} ${it.olv||''} × ${Number(it.narx)} = ${Number(it.summa).toLocaleString('ru-RU')}`
    ).join('\n');

    const txt =
      `📄 *Nakladnoy № ${nkl.id}*\n\n` +
      `🏢 Firma: *${nkl.firma_nomi}*${nkl.self_delivery ? ' 🚛' : ''}\n` +
      `🚚 Snabjenec: ${nkl.snabjenec_login}\n` +
      `📍 Obyekt: ${nkl.obyekt || '—'}\n\n` +
      `📦 Mahsulotlar (${items.length} ta):\n${itemsTxt}\n\n` +
      `💰 *Jami: ${total.toLocaleString('ru-RU')} so'm*`;

    const canKC = canDoKirimChiqim(user);
    const fullTxt = canKC
      ? txt + `\n\nQabul qilish uchun /accept yoki "✅ Qabul qilaman" deb yozing.\nBekor qilish uchun /cancel`
      : txt + `\n\n🔒 Sizda *Kirim/Chiqim* ruxsati yo'q — qabul qila olmaysiz.\nFaqat ko'rish uchun.`;

    await bot.editMessageText(fullTxt, {
      chat_id: chatId, message_id: waitMsg.message_id, parse_mode: 'Markdown'
    });

    if (canKC) {
      await store.upsertTelegramSession(chatId, {
        state: STATE.NKL_CONFIRM,
        stateData: { nakladnoyId: nkl.id, fileId }
      });
      await bot.sendMessage(chatId, '👇 Tasdiqlang:', {
        reply_markup: { keyboard: [[{ text: '✅ Qabul qilaman' }, { text: '❌ Bekor' }]], resize_keyboard: true, one_time_keyboard: true }
      });
    }
  } catch (e) {
    log.error('Photo handler failed', { chatId, error: e.message, stack: e.stack });
    try {
      if (waitMsg) await bot.editMessageText('❌ Xato: ' + e.message, { chat_id: chatId, message_id: waitMsg.message_id });
      else await bot.sendMessage(chatId, '❌ Xato: ' + e.message);
    } catch (_) {}
  }
}

// ─── Telegram fayl yuklab olish (retry bilan — tarmoq uzilishlariga chidamli) ───
async function downloadTelegramFile(bot, fileId, urinishlar = 3) {
  const httpsMod = require('node:https');
  let oxirgiXato;
  for (let i = 0; i < urinishlar; i++) {
    try {
      const link = await bot.getFileLink(fileId);
      return await new Promise((resolve, reject) => {
        const req = httpsMod.get(link, (resp) => {
          if (resp.statusCode !== 200) { reject(new Error('Telegram file download HTTP ' + resp.statusCode)); return; }
          const chunks = [];
          resp.on('data', c => chunks.push(c));
          resp.on('end', () => resolve(Buffer.concat(chunks)));
          resp.on('error', reject);
        });
        req.on('error', reject);
        req.setTimeout(20000, () => req.destroy(new Error('Yuklab olish timeout (20s)')));
      });
    } catch (e) {
      oxirgiXato = e;
      log.warn('TG fayl yuklab olish xatosi, qayta urinish', { urinish: i + 1, error: e.message });
      if (i < urinishlar - 1) await new Promise(r => setTimeout(r, 1500 * (i + 1)));
    }
  }
  throw oxirgiXato;
}

// ─── Voice handler (ovozli buyruq: STT → intent → funksiya) ───
async function handleVoice(bot, msg, botId) {
  const chatId = msg.chat.id;
  const ctx = await getSessionUser(chatId);
  if (!ctx) {
    await bot.sendMessage(chatId, '🔐 Avval /start orqali kiring.');
    return;
  }
  const { user } = ctx;

  const fs = require('fs');
  const os = require('os');
  const pathMod = require('path');
  const tmpFayl = pathMod.join(os.tmpdir(), `tg_voice_${chatId}_${Date.now()}.ogg`);

  let waitMsg;
  try {
    waitMsg = await bot.sendMessage(chatId, '🎤 Ovoz tinglanmoqda...');

    // Faylni Telegram'dan yuklab olish (3 marta urinadi)
    const buffer = await downloadTelegramFile(bot, msg.voice.file_id);
    fs.writeFileSync(tmpFayl, buffer);

    // 1) Ovoz → matn (Python, Google STT uz-UZ)
    const matn = await voiceMod.transcribe(tmpFayl);
    if (!matn) {
      await bot.editMessageText('❌ Nutq tushunilmadi. Aniqroq gapirib qaytadan yuboring.',
        { chat_id: chatId, message_id: waitMsg.message_id });
      return;
    }
    log.info('Voice STT', { chatId, login: user.login, matn: matn.slice(0, 100) });
    await bot.editMessageText(`🎤 «${matn}»\n\n⏳ Buyruq aniqlanmoqda...`,
      { chat_id: chatId, message_id: waitMsg.message_id });

    // 2) Matn → AI savol-javob engine (botning shaxsiy AI sozlamalari bilan)
    let aiCfg = {};
    if (botId) {
      const freshBot = await store.getTelegramBot(botId).catch(() => null);
      if (freshBot) {
        aiCfg = { apiKey: freshBot.ai_api_key, baseUrl: freshBot.ai_base_url, model: freshBot.ai_model };
      }
    }
    const ans = await aiQuery.answerQuery(matn, user, aiCfg);

    await bot.editMessageText(`🎤 «${matn}» ✅`, { chat_id: chatId, message_id: waitMsg.message_id });
    await sendAiAnswer(bot, chatId, ans);
  } catch (e) {
    log.error('Voice handler failed', { chatId, error: e.message });
    try {
      const errTxt = '❌ Ovozni qayta ishlashda xato: ' + e.message;
      if (waitMsg) await bot.editMessageText(errTxt, { chat_id: chatId, message_id: waitMsg.message_id });
      else await bot.sendMessage(chatId, errTxt);
    } catch (_) {}
  } finally {
    try { fs.unlinkSync(tmpFayl); } catch (_) {}
  }
}

// ─── Nakladnoy accept — jurnal'ga prixod kiritish ───
async function processNakladnoyAccept(bot, chatId, user) {
  // Xavfsizlik: ruxsatsiz user accept qilolmasligi kerak
  if (!canDoKirimChiqim(user)) {
    await bot.sendMessage(chatId, '🔒 Sizda Kirim/Chiqim ruxsati yo\'q — nakladnoyni qabul qila olmaysiz.');
    await clearState(chatId);
    return;
  }
  const sess = await store.getTelegramSession(chatId);
  const data = sess?.state_data || {};
  const nklId = data.nakladnoyId;
  if (!nklId) {
    await bot.sendMessage(chatId, '❌ Sessiya buzildi. Yana QR rasmini yuboring.');
    await clearState(chatId);
    return;
  }
  const nkl = await store.getNakladnoyById(nklId);
  if (!nkl) {
    await bot.sendMessage(chatId, '❌ Nakladnoy topilmadi.');
    await clearState(chatId);
    return;
  }
  if (nkl.status !== 'confirmed') {
    await bot.sendMessage(chatId, '❌ Bu nakladnoy holatini o\'zgartirib bo\'lmaydi (status: ' + nkl.status + ')');
    await clearState(chatId);
    return;
  }

  try {
    // 1) Nakladnoy'ni accepted holatiga o'tkazish
    await store.acceptNakladnoyBySkladchi(nkl.id, user.login);

    // 2) Har bir item uchun jurnal'ga prixod (Kirim) yozish
    const items = await store.getNakladnoyItems(nkl.id);
    const today = store.dateUz ? store.dateUz() : new Date().toLocaleDateString('uz-UZ');
    const writes = [];
    for (const it of items) {
      try {
        const entry = await store.addJurnalEntry({
          sana: today,
          tur: 'Kirim',
          mahsulot: it.mahsulot,
          miqdor: Number(it.miqdor) || 0,
          narx: Number(it.narx) || 0,
          summa: Number(it.summa) || 0,
          tomon: nkl.firma_nomi,
          obyekt: it.obyekt || nkl.obyekt || '',
          izoh: `Nakladnoy № ${nkl.id} (TG)`,
          operator: user.login
        });
        writes.push({ ok: true, id: entry.id, name: it.mahsulot });

        // 3) Bog'langan zayavka'ni 'keldi' va accepted_at qilib belgilash
        if (it.zayavka_id) {
          try {
            await store.updateZayavka(it.zayavka_id, {
              status: 'keldi',
              accepted_by: user.login,
              accepted_at: new Date(),
              kirim_id: entry.id
            });
          } catch (e) {
            log.warn('zayavka update on accept failed', { zayavka_id: it.zayavka_id, error: e.message });
          }
        }
      } catch (e) {
        log.error('jurnal addEntry failed', { item: it.mahsulot, error: e.message });
        writes.push({ ok: false, name: it.mahsulot, error: e.message });
      }
    }

    const okCount = writes.filter(w => w.ok).length;
    const errCount = writes.length - okCount;
    log.info('Nakladnoy accepted', { id: nkl.id, by: user.login, items_ok: okCount, items_err: errCount });

    let msg =
      `✅ *Nakladnoy № ${nkl.id} qabul qilindi!*\n\n` +
      `🏢 Firma: ${nkl.firma_nomi}\n` +
      `📦 Mahsulotlar Kirim jurnaliga yozildi: *${okCount} ta*`;
    if (errCount) msg += `\n⚠️ Xato: ${errCount} ta`;

    await bot.sendMessage(chatId, msg, { parse_mode: 'Markdown', reply_markup: mainMenu(user).reply_markup });
    // Boshliqlarga avtomatik xabar (fire-and-forget)
    hisobot.notifyBoshliq(
      `🔔 *Nakladnoy qabul qilindi*\n📄 № ${nkl.id}\n🏢 Firma: ${nkl.firma_nomi}\n📦 ${okCount} ta mahsulot Kirim qilindi\n👤 ${user.login}`,
      { excludeChatId: chatId }
    ).catch(() => {});
    await clearState(chatId);
  } catch (e) {
    log.error('processNakladnoyAccept failed', { chatId, error: e.message, stack: e.stack });
    await bot.sendMessage(chatId, '❌ Xato: ' + e.message);
    await clearState(chatId);
  }
}

// ─── Bot factory ───
function attachHandlers(bot, botRow) {
  const botId = botRow.id;

  // 409 Conflict counter — agar boshqa instance polling qilsa, vaqtincha to'xtatamiz
  bot._conflict409Count = 0;
  bot.on('polling_error', async (err) => {
    const msg = err.message || '';
    const is409 = msg.includes('409') || msg.includes('Conflict');

    if (is409) {
      bot._conflict409Count++;
      // Faqat har 10 ta xatoda 1 marta log qilamiz (spam'ni kamaytirish)
      if (bot._conflict409Count % 10 === 1) {
        log.warn('polling_409_conflict', {
          botId, name: botRow.name,
          count: bot._conflict409Count,
          hint: 'Boshqa joyda shu bot ishlamoqda (lokal yoki eski instance)'
        });
      }
      // 30 marta 409 kelsa — 60 soniyaga polling'ni to'xtatib qayta yoqamiz
      if (bot._conflict409Count === 30) {
        try {
          log.warn('polling_pause_60s', { botId, name: botRow.name });
          await bot.stopPolling();
          setTimeout(async () => {
            try {
              bot._conflict409Count = 0;
              await bot.startPolling();
              log.info('polling_resumed', { botId, name: botRow.name });
            } catch (e) {
              log.error('polling_resume_failed', { botId, error: e.message });
            }
          }, 60000);
        } catch (e) {
          log.error('polling_pause_failed', { botId, error: e.message });
        }
      }
      return;
    }

    // Tarmoq/DNS uzilishlari — o'z-o'zidan tiklanadi, ERROR emas WARN (spam'ni kamaytirish)
    const isNetwork = /ECONNRESET|ENOTFOUND|ETIMEDOUT|ENETUNREACH|EAI_AGAIN|ECONNREFUSED|socket hang up|EFATAL/i.test(msg);
    if (isNetwork) {
      bot._netErrCount = (bot._netErrCount || 0) + 1;
      // Faqat har 10 ta tarmoq xatosida 1 marta log qilamiz
      if (bot._netErrCount % 10 === 1) {
        log.warn('polling_network_error', {
          botId, name: botRow.name, count: bot._netErrCount,
          error: msg.slice(0, 120),
          hint: 'Internet/DNS vaqtincha uzilgan — bot avtomatik qayta urinadi'
        });
      }
      return;
    }
    bot._netErrCount = 0;

    log.error('polling_error', { botId, name: botRow.name, error: msg });
  });

  bot.on('photo', (msg) => handlePhoto(bot, msg).catch(e => log.error('photo handler err', { error: e.message })));
  bot.on('voice', (msg) => handleVoice(bot, msg, botId).catch(e => log.error('voice handler err', { error: e.message })));
  bot.on('document', (msg) => {
    // Agar document image bo'lsa — QR sifatida qayta ishlaymiz
    const mime = msg.document?.mime_type || '';
    if (mime.startsWith('image/')) {
      handlePhoto(bot, msg, msg.document.file_id).catch(e => log.error('doc handler err', { error: e.message }));
    }
  });

  bot.on('message', async (msg) => {
    const chatId = msg.chat.id;
    const text = (msg.text || '').trim();
    const lc = text.toLowerCase();

    try {
      log.debug('Bot message', { botId, chatId, text: text.slice(0, 100) });

      // /start — kod so'rash
      if (lc === '/start') {
        await store.upsertTelegramSession(chatId, { botId, userLogin: null, state: STATE.AWAIT_CODE, stateData: {} });
        await bot.sendMessage(chatId,
          '👋 Salom! *OmborPro* botiga xush kelibsiz.\n\n🔑 Iltimos, kirish *kodini* kiriting:',
          { parse_mode: 'Markdown', reply_markup: { remove_keyboard: true } });
        return;
      }

      // /chatid — bu topik/chat ID sini ko'rsatish (login talab qilmaydi)
      if (lc.startsWith('/chatid')) {
        const threadId = msg.message_thread_id;
        const chatType = msg.chat.type;
        const chatTitle = msg.chat.title || msg.chat.username || String(chatId);
        let reply = `📍 *Chat ma'lumotlari*\n\n`;
        reply += `🆔 Chat ID: \`${chatId}\`\n`;
        reply += `📛 Nom: ${chatTitle}\n`;
        reply += `📁 Tur: ${chatType}\n`;
        if (threadId) {
          reply += `\n🧵 *Topik ID: \`${threadId}\`*\n`;
          reply += `_(Bu topikni OmborPro sozlamalarida ishlatishingiz mumkin)_`;
        } else {
          reply += `\n_Bu xabar asosiy (General) kanalda yozilgan._\n`;
          reply += `Topik ID ni bilish uchun — kerakli topikga kiring va /chatid yozing.`;
        }
        await bot.sendMessage(chatId, reply, {
          parse_mode: 'Markdown',
          message_thread_id: threadId || undefined
        });
        return;
      }

      const sess = await store.getTelegramSession(chatId);

      // Kod kutilmoqda
      if (!sess || sess.state === STATE.AWAIT_CODE || !sess.user_login) {
        const fresh = await store.getTelegramBot(botId);
        if (!fresh || !fresh.active) {
          await bot.sendMessage(chatId, '❌ Bot faolsizlantirilgan.');
          return;
        }
        // DIQQAT: avval login/parol bosqichlari tekshiriladi — aks holda parol
        // tasodifan access_code bilan bir xil bo'lsa, oqim boshiga qaytib qoladi
        if (sess && sess.state === 'await_login') {
          const login = text.trim().toLowerCase();
          const u = await store.getUser(login);
          if (!u || !u.active) {
            await bot.sendMessage(chatId, '❌ Bunday login yo\'q yoki bloklangan. Qaytadan:');
            return;
          }
          // Parol so'rash bosqichi
          await store.upsertTelegramSession(chatId, { botId, state: 'await_password', stateData: { pendingLogin: login } });
          await bot.sendMessage(chatId, '🔒 Iltimos, *parol*ingizni kiriting:', { parse_mode: 'Markdown' });
          return;
        }
        if (sess && sess.state === 'await_password') {
          const pendingLogin = (sess.state_data || {}).pendingLogin;
          if (!pendingLogin) {
            await store.upsertTelegramSession(chatId, { botId, state: STATE.AWAIT_CODE, stateData: {} });
            await bot.sendMessage(chatId, '❌ Sessiya buzildi. /start');
            return;
          }
          const u = await store.getUser(pendingLogin);
          if (!u || !u.active) {
            await store.upsertTelegramSession(chatId, { botId, state: STATE.AWAIT_CODE, stateData: {} });
            await bot.sendMessage(chatId, '❌ Foydalanuvchi topilmadi. /start');
            return;
          }
          // bcrypt hash yoki eski ochiq-matn — ikkalasini ham qo'llaydi (lazy migration)
          const { parolTekshir } = require('../utils/parol');
          const parolOk = await parolTekshir(text, u.pass,
            (hash) => store.updateUserPassHash(pendingLogin, hash));
          if (!parolOk) {
            log.warn('Bot login failed', { login: pendingLogin, chatId });
            await bot.sendMessage(chatId, '❌ Parol noto\'g\'ri. Qaytadan kiriting (yoki /start):');
            return;
          }
          // Muvaffaqiyatli login
          await store.upsertUser(pendingLogin, { telegram_id: String(chatId) });
          await store.upsertTelegramSession(chatId, { botId, userLogin: pendingLogin, state: STATE.IDLE, stateData: {} });
          log.info('Bot login success', { login: pendingLogin, chatId });
          await bot.sendMessage(chatId, `✅ Xush kelibsiz, *${pendingLogin}*!`, Object.assign({ parse_mode: 'Markdown' }, mainMenu(u)));
          await bot.sendMessage(chatId, await buildDashboard(u), { parse_mode: 'Markdown' });
          return;
        }
        // Kirish kodi tekshiruvi (faqat login/parol bosqichida bo'lmaganda)
        if (text === fresh.access_code) {
          // Code valid → telegram_id == chatId bo'lgan userni topish; topilmasa login so'raymiz
          const allUsers = await store.getUsers();
          const matched = Object.values(allUsers).find(u => String(u.telegram_id) === String(chatId));
          if (!matched) {
            await store.upsertTelegramSession(chatId, { botId, state: 'await_login', stateData: {} });
            await bot.sendMessage(chatId, '✅ Kod to\'g\'ri.\n\n📝 Endi tizimdagi *login*ingizni kiriting:', { parse_mode: 'Markdown' });
            return;
          }
          await store.upsertTelegramSession(chatId, { botId, userLogin: matched.login, state: STATE.IDLE, stateData: {} });
          await bot.sendMessage(chatId, `✅ Xush kelibsiz, *${matched.login}*!`, Object.assign({ parse_mode: 'Markdown' }, mainMenu(matched)));
          await bot.sendMessage(chatId, await buildDashboard(matched), { parse_mode: 'Markdown' });
          return;
        }
        await bot.sendMessage(chatId, '❌ Kod noto\'g\'ri. /start orqali qaytadan urinib ko\'ring.');
        return;
      }

      // ─── Authenticated ───
      const ctx = await getSessionUser(chatId);
      if (!ctx) {
        await store.clearTelegramSession(chatId);
        await bot.sendMessage(chatId, '⏱ Sessiya tugadi. /start');
        return;
      }
      const user = ctx.user;

      // Cancel har doim
      if (lc === '/cancel') {
        await clearState(chatId);
        await bot.sendMessage(chatId, '↩️ Bekor qilindi.', mainMenu(user));
        return;
      }
      if (lc === '/logout' || text === '🚪 Chiqish') {
        await store.clearTelegramSession(chatId);
        await bot.sendMessage(chatId, '👋 Chiqdingiz. Qayta kirish uchun /start', { reply_markup: { remove_keyboard: true } });
        return;
      }
      if (lc === '/help' || text === 'ℹ️ Help') {
        await bot.sendMessage(chatId, HELP_TEXT, { parse_mode: 'Markdown' });
        return;
      }
      if (lc === '/dashboard' || text === '📊 Dashboard') {
        await sendSafe(bot, chatId, await buildDashboard(user), 'Markdown');
        return;
      }
      if (lc === '/report' || text === '📈 Hisobot') {
        await sendSafe(bot, chatId, await buildReport(user), 'Markdown');
        return;
      }
      if (lc === '/kunlik' || text === '📅 Kunlik hisobot') {
        if (!hisobot.isBoshliqRole(user)) {
          await bot.sendMessage(chatId, '🚫 Bu hisobot faqat boshliq/admin uchun.');
          return;
        }
        await sendSafe(bot, chatId, await hisobot.kunlikHisobot(), 'Markdown');
        return;
      }
      if (lc === '/moliya' || text === '💰 Moliya') {
        if (!hisobot.isBoshliqRole(user)) {
          await bot.sendMessage(chatId, '🚫 Bu hisobot faqat boshliq/admin uchun.');
          return;
        }
        await sendSafe(bot, chatId, await hisobot.moliyaHisobot(), 'Markdown');
        return;
      }
      if (text === '🏢 Obyektlar' || lc === '/obyekt') {
        const list = userObyektList(user);
        await bot.sendMessage(chatId, '🏢 Sizga tegishli obyektlar:\n• ' + list.join('\n• '));
        return;
      }
      if (lc === '/kirim' || text === '➕ Kirim') {
        await startTransaction(bot, chatId, 'Kirim', user);
        return;
      }
      if (lc === '/chiqim' || text === '➖ Chiqim') {
        await startTransaction(bot, chatId, 'Chiqim', user);
        return;
      }
      if (lc === '/newfirm' || lc === '/newcontragent' || lc === '/newcontraget') {
        await setState(chatId, STATE.NF_NAME, {});
        await bot.sendMessage(chatId, '🏢 Yangi firma/kontragent nomini kiriting:');
        return;
      }
      if (lc === '/newproduct') {
        await setState(chatId, STATE.NP_NAME, {});
        await bot.sendMessage(chatId, '📦 Yangi mahsulot nomini kiriting:');
        return;
      }

      // ─── Wizard states ───
      const sess2 = await store.getTelegramSession(chatId);
      const st = sess2.state;

      if (st === STATE.NF_NAME) {
        await setState(chatId, STATE.NF_PHONE, { name: text });
        await bot.sendMessage(chatId, '📞 Telefon (yoki "-"):');
        return;
      }
      if (st === STATE.NF_PHONE) {
        const d = sess2.state_data;
        const phone = text === '-' ? '' : text;
        await store.upsertFirm(d.name, { phone });
        log.info('Bot new firm', { user: user.login, name: d.name });
        await clearState(chatId);
        await bot.sendMessage(chatId, `✅ Firma *${d.name}* qo'shildi.`, Object.assign({ parse_mode: 'Markdown' }, mainMenu(user)));
        return;
      }
      if (st === STATE.NP_NAME) {
        await setState(chatId, STATE.NP_UNIT, { name: text });
        await bot.sendMessage(chatId, '📐 O\'lchov birligi (dona/kg/m/...):');
        return;
      }
      if (st === STATE.NP_UNIT) {
        const d = sess2.state_data;
        await store.upsertProduct(d.name, text);
        log.info('Bot new product', { user: user.login, name: d.name, unit: text });
        await clearState(chatId);
        await bot.sendMessage(chatId, `✅ Mahsulot *${d.name}* (${text}) qo'shildi.`, Object.assign({ parse_mode: 'Markdown' }, mainMenu(user)));
        return;
      }
      if (st === STATE.NKL_CONFIRM) {
        const t = (text || '').toLowerCase();
        if (t === '/accept' || t.includes('qabul qil') || t === 'ha' || t === '✅') {
          await processNakladnoyAccept(bot, chatId, user);
          return;
        }
        if (t === '/cancel' || t.includes('bekor') || t === '❌') {
          await clearState(chatId);
          await bot.sendMessage(chatId, '❌ Bekor qilindi.', mainMenu(user));
          return;
        }
        await bot.sendMessage(chatId, '⚠️ "✅ Qabul qilaman" yoki "❌ Bekor" tugmasini bosing.');
        return;
      }
      if ([STATE.TR_PRODUCT, STATE.TR_QTY, STATE.TR_PRICE, STATE.TR_TOMON, STATE.TR_OBYEKT, STATE.TR_CONFIRM].includes(st)) {
        await handleTransactionStep(bot, chatId, text, user);
        return;
      }

      // ─── Erkin matn (tabiiy tildagi savol) → AI engine ───
      if (text && !text.startsWith('/')) {
        await bot.sendChatAction(chatId, 'typing').catch(() => {});
        let aiCfg = {};
        try {
          const freshBot = await store.getTelegramBot(botId);
          if (freshBot) aiCfg = { apiKey: freshBot.ai_api_key, baseUrl: freshBot.ai_base_url, model: freshBot.ai_model };
        } catch (_) {}
        const ans = await aiQuery.answerQuery(text, user, aiCfg);
        await sendAiAnswer(bot, chatId, ans);
        return;
      }

      // Default (noma'lum /buyruq)
      await bot.sendMessage(chatId, 'ℹ️ Buyruqni tanlang yoki /Help', mainMenu(user));
    } catch (e) {
      log.error('Bot message handler error', { botId, chatId, error: e.message, stack: e.stack });
      try { await bot.sendMessage(chatId, '❌ Tizim xatosi: ' + e.message); } catch (_) {}
    }
  });
}

async function startBot(botRow) {
  if (activeBots.has(botRow.id)) {
    log.warn('Bot already running', { id: botRow.id });
    return activeBots.get(botRow.id);
  }
  try {
    const bot = new TelegramBot(botRow.token, { polling: true });
    attachHandlers(bot, botRow);
    activeBots.set(botRow.id, bot);
    log.info('Bot started', { id: botRow.id, name: botRow.name });
    return bot;
  } catch (e) {
    log.error('Bot start failed', { id: botRow.id, error: e.message });
    throw e;
  }
}

async function stopBot(botId) {
  const bot = activeBots.get(botId);
  if (!bot) return false;
  try {
    await bot.stopPolling({ cancel: true });
    activeBots.delete(botId);
    log.info('Bot stopped', { id: botId });
    return true;
  } catch (e) {
    log.error('Bot stop failed', { id: botId, error: e.message });
    return false;
  }
}

async function restartBot(botRow) {
  await stopBot(botRow.id);
  return await startBot(botRow);
}

async function initAllBots() {
  if (process.env.DISABLE_TG_BOTS === '1') {
    log.warn('Telegram bots disabled by env DISABLE_TG_BOTS=1');
    return;
  }
  try {
    const rows = await store.getTelegramBots();
    const active = rows.filter(r => r.active);
    log.info(`Initializing ${active.length} telegram bot(s)`);
    for (const row of active) {
      try { await startBot(row); }
      catch (e) { log.error('initAllBots: failed to start', { id: row.id, error: e.message }); }
    }
    // Boshliq hisobot moduli: bot provider + avtomatik kunlik hisobot
    hisobot.configure({ getBot: pickActiveBot });
    hisobot.startScheduler();
  } catch (e) {
    log.error('initAllBots failed', { error: e.message });
  }
}

// ─── EXTERNAL NOTIFY API ───────────────────────────────────
// Boshqa modullar (routes/zayavka) shu helper'lar orqali xabar yuboradi

function pickActiveBot() {
  // Birinchi faol botni qaytaradi (multi-bot bo'lsa ham yetarli)
  for (const bot of activeBots.values()) return bot;
  return null;
}

function fmtZayavkaText(zayavkalar, header) {
  // Takroriy mahsulotlarni jamlash: bir xil mahsulot+olv+obyekt bir qatorga tushadi
  const grouped = new Map(); // key = mahsulot|olv|obyekt
  for (const z of zayavkalar) {
    const key = `${(z.mahsulot || '').trim().toLowerCase()}|${(z.olv || '').trim().toLowerCase()}|${(z.obyekt || '').trim().toLowerCase()}`;
    const existing = grouped.get(key);
    if (existing) {
      existing.miqdor += Number(z.miqdor) || 0;
      existing.count += 1;
      if (z.izoh) existing.izohs.push(z.izoh);
    } else {
      grouped.set(key, {
        mahsulot: z.mahsulot,
        olv: z.olv,
        obyekt: z.obyekt,
        miqdor: Number(z.miqdor) || 0,
        count: 1,
        izohs: z.izoh ? [z.izoh] : []
      });
    }
  }

  const list = Array.from(grouped.values()).sort((a, b) =>
    String(a.mahsulot || '').localeCompare(String(b.mahsulot || ''), 'uz', { sensitivity: 'base' })
  );

  const rows = list.map((z, i) => {
    const dupTag = z.count > 1 ? ` _(jamlandi: ${z.count} ta)_` : '';
    const izoh = z.izohs.length ? `\n     💬 _${z.izohs.join(' • ').slice(0, 120)}_` : '';
    return `${String(i + 1).padStart(2, ' ')}. *${z.mahsulot}*${dupTag}\n` +
           `     📦 ${fmtNum(z.miqdor)} ${z.olv || ''}  •  🏢 ${z.obyekt || '—'}` +
           izoh;
  }).join('\n\n');

  const totalItems = zayavkalar.length;
  const uniqueItems = list.length;
  const head = header || `📋 *Sizga ${totalItems} ta zayavka biriktirildi*`;
  const footer = uniqueItems < totalItems
    ? `📊 Jami: *${uniqueItems}* xil mahsulot (${totalItems} ta zayavkadan jamlandi)`
    : `📊 Jami: *${uniqueItems}* ta mahsulot`;
  return `${head}\n\n${rows || '_(bo\'sh)_'}\n\n${footer}`;
}

async function notifyUserByLogin(login, message, opts = {}) {
  if (!login) return { ok: false, error: 'login yo\'q' };
  const bot = pickActiveBot();
  if (!bot) return { ok: false, error: 'Hech qanday bot ishlamayapti' };
  const user = await store.getUser(login);
  if (!user) return { ok: false, error: 'User topilmadi' };
  const tgId = user.telegram_id;
  if (!tgId) return { ok: false, error: `${login} botga ulanmagan (telegram_id yo'q)` };
  try {
    await bot.sendMessage(String(tgId), message, Object.assign({ parse_mode: 'Markdown' }, opts));
    return { ok: true };
  } catch (e) {
    log.error('notifyUserByLogin failed', { login, tgId, error: e.message });
    return { ok: false, error: e.message };
  }
}

async function notifyAssignment(login, zayavkalar) {
  if (!Array.isArray(zayavkalar) || !zayavkalar.length) return { ok: false, error: 'zayavkalar bo\'sh' };
  const text = fmtZayavkaText(zayavkalar, `🚚 *Sizga ${zayavkalar.length} ta zayavka biriktirildi!*`);
  return notifyUserByLogin(login, text);
}

module.exports = { startBot, stopBot, restartBot, initAllBots, activeBots,
                   notifyUserByLogin, notifyAssignment, fmtZayavkaText,
                   notifyBoshliq: hisobot.notifyBoshliq };
