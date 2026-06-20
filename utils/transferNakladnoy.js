/**
 * Transfer nakladnoy — server tomonda PDF yasash + Telegram guruhga (transfer topic) yuborish.
 * PDF local storage'ga ham saqlanadi; uning URL'i jurnal qatoriga (nakladnoy_img) yoziladi.
 *
 * Telegram yoki storage xato bo'lsa ham transferning o'zi to'xtamasligi kerak —
 * shuning uchun barcha tashqi amallar best-effort (xato yutiladi, log qilinadi).
 */
const TelegramBot = require('node-telegram-bot-api');
const QRCode = require('qrcode');
const { jsPDF } = require('jspdf');
const store = require('../store');
const storage = require('./storage');
const log = require('./logger')('transfer-nakladnoy');

// Telegram guruh linkini yasash: -1001234567890 → t.me/c/1234567890/msgId
function buildTgLink(groupId, messageId, threadId) {
  const cleanId = String(groupId).replace(/^-100/, '');
  let link = `https://t.me/c/${cleanId}/${messageId}`;
  if (threadId) link += `?thread=${threadId}`;
  return link;
}

// Bot tokeni: settings → telegram_bots (active)
async function resolveToken(settings) {
  let token = settings.telegram_bot_token || settings.telegram_upload_token;
  if (!token) {
    try {
      const bots = await store.getTelegramBots();
      const active = (bots || []).filter(b => b.active);
      if (active.length) token = active[0].token;
    } catch (e) { /* ignore */ }
  }
  return token || null;
}

/**
 * Transfer nakladnoy PDF buferi yasaydi.
 * @param {Object} t { sana, from_obyekt, to_obyekt, items[], nakladnoy_token, operator, confirmed_by }
 * @returns {Promise<Buffer>}
 */
async function buildPdf(t) {
  const doc = new jsPDF({ unit: 'mm', format: 'a4' });
  const M = 15;            // chap chegara
  let y = 18;

  doc.setFontSize(16);
  doc.setFont('helvetica', 'bold');
  doc.text('NAKLADNOY (Transfer)', M, y);
  y += 8;

  doc.setFontSize(10);
  doc.setFont('helvetica', 'normal');
  const meta = [
    ['Sana', t.sana || ''],
    ['Qayerdan', t.from_obyekt || ''],
    ['Qayerga', t.to_obyekt || ''],
    ['Operator', t.operator || ''],
    ['Qabul qildi', t.confirmed_by || '']
  ];
  for (const [k, v] of meta) {
    doc.setFont('helvetica', 'bold'); doc.text(`${k}:`, M, y);
    doc.setFont('helvetica', 'normal'); doc.text(String(v), M + 30, y);
    y += 6;
  }
  y += 2;

  // QR kod (TRQ:token) — o'ng yuqori burchak
  if (t.nakladnoy_token) {
    try {
      const qrData = await QRCode.toDataURL('TRQ:' + t.nakladnoy_token, { margin: 1, width: 220 });
      doc.addImage(qrData, 'PNG', 160, 14, 32, 32);
      doc.setFontSize(7);
      doc.text(String(t.nakladnoy_token), 160, 49, { maxWidth: 36 });
      doc.setFontSize(10);
    } catch (e) { log.warn('QR yasalmadi', { error: e.message }); }
  }

  // Mahsulotlar jadvali
  doc.setFont('helvetica', 'bold');
  doc.setFillColor(240, 240, 240);
  doc.rect(M, y, 180, 8, 'F');
  doc.text('#', M + 2, y + 5.5);
  doc.text('Mahsulot', M + 12, y + 5.5);
  doc.text('Miqdor', M + 130, y + 5.5);
  doc.text("O'lchov", M + 155, y + 5.5);
  y += 8;

  doc.setFont('helvetica', 'normal');
  const items = t.items || [];
  let totalQty = 0;
  items.forEach((it, i) => {
    if (y > 275) { doc.addPage(); y = 18; }
    const qty = Number(it.miqdor) || 0;
    totalQty += qty;
    doc.text(String(i + 1), M + 2, y + 5);
    doc.text(String(it.mahsulot || '').slice(0, 60), M + 12, y + 5);
    doc.text(String(qty), M + 130, y + 5);
    doc.text(String(it.olv || ''), M + 155, y + 5);
    doc.setDrawColor(225, 225, 225);
    doc.line(M, y + 7, M + 180, y + 7);
    y += 7;
  });

  y += 4;
  doc.setFont('helvetica', 'bold');
  doc.text(`Jami: ${items.length} ta nomda, ${totalQty}`, M, y);
  y += 12;

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.text('Topshirdi: _______________', M, y);
  doc.text('Qabul qildi: _______________', M + 95, y);

  return Buffer.from(doc.output('arraybuffer'));
}

/**
 * Transfer nakladnoyni yasab, local'ga saqlaydi va Telegram guruhga (transfer topic) yuboradi.
 * @param {Object} t transfer ma'lumoti (yuqoridagi buildPdf bilan bir xil shakl)
 * @returns {Promise<{ pdfUrl: string|null, tgLink: string|null }>}
 */
async function sendTransferNakladnoy(t) {
  let pdfUrl = null, tgLink = null, buffer = null;

  try {
    buffer = await buildPdf(t);
  } catch (e) {
    log.error('Transfer nakladnoy PDF yasalmadi', { error: e.message });
    return { pdfUrl, tgLink };
  }

  // 1) Local storage'ga saqlash (jurnal havolasi uchun)
  try {
    const saved = await storage.saveBuffer({ kind: 'transfer', buffer, ext: 'pdf', prefix: 'transfer' });
    pdfUrl = saved.url;
  } catch (e) {
    log.warn('Transfer nakladnoy local saqlanmadi', { error: e.message });
  }

  // 2) Telegram guruhga yuborish (transfer topic = telegram_product_topic_id qayta ishlatildi)
  try {
    const settings = await store.getSettings();
    const groupId = settings.telegram_image_group_id;
    const token = await resolveToken(settings);
    const topicId = settings.telegram_product_topic_id || null; // transfer topic
    if (!token || !groupId) {
      log.info('Transfer nakladnoy Telegramga yuborilmadi (token/guruh sozlanmagan)');
    } else {
      const caption = [
        '🔄 Transfer nakladnoy',
        `${t.from_obyekt} → ${t.to_obyekt}`,
        `Sana: ${t.sana || ''}`,
        `Qabul qildi: ${t.confirmed_by || t.operator || ''}`
      ].join('\n');
      const sendOpts = { caption };
      if (topicId) sendOpts.message_thread_id = parseInt(topicId);
      const bot = new TelegramBot(token);
      const msg = await bot.sendDocument(groupId, buffer, sendOpts, {
        filename: `transfer-${t.sana || ''}-${(t.nakladnoy_token || '').slice(0, 8)}.pdf`,
        contentType: 'application/pdf'
      });
      tgLink = buildTgLink(groupId, msg.message_id, topicId);
      log.info('Transfer nakladnoy Telegramga yuborildi', { tgLink });
    }
  } catch (e) {
    log.warn('Transfer nakladnoy Telegramga yuborilmadi', { error: e.message });
  }

  return { pdfUrl, tgLink };
}

module.exports = { buildPdf, sendTransferNakladnoy };
