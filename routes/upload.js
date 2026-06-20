/**
 * Upload routes — Rasm yuklash va Telegram guruhga yuborish
 * Frontend base64 yuboradi → Backend Buffer ga o'tkazadi → Telegram sendPhoto
 */
const router = require('express').Router();
const TelegramBot = require('node-telegram-bot-api');
const { authMiddleware } = require('../middleware/auth');
const store = require('../store');
const log = require('../utils/logger')('upload');

// ── Bot va guruh sozlamalarini olish ──
async function getUploadConfig() {
  const settings = await store.getSettings();

  // Token: avval settings dan, keyin telegram_bots jadvalidan
  let token = settings.telegram_bot_token || settings.telegram_upload_token;
  if (!token) {
    const bots = await store.getTelegramBots();
    const active = bots.filter(b => b.active);
    if (active.length) token = active[0].token;
  }
  if (!token) throw new Error('Bot token sozlanmagan. Sozlamalar → Rasm saqlash bo\'limida bot tokenini kiriting.');

  const groupId = settings.telegram_image_group_id;
  if (!groupId) throw new Error('Telegram guruh ID sozlanmagan. Sozlamalar → Rasm saqlash bo\'limini to\'ldiring.');

  return { token, groupId, settings };
}

// base64 → Buffer
function base64ToBuffer(base64Str) {
  const matches = base64Str.match(/^data:([^;]+);base64,(.+)$/);
  if (!matches) throw new Error('Noto\'g\'ri rasm formati');
  return { mime: matches[1], buffer: Buffer.from(matches[2], 'base64') };
}

// Telegram guruh linkini yasash
// groupId: -1001234567890 → t.me/c/1234567890/messageId
function buildTgLink(groupId, messageId, threadId) {
  const cleanId = String(groupId).replace(/^-100/, '');
  let link = `https://t.me/c/${cleanId}/${messageId}`;
  if (threadId) link += `?thread=${threadId}`;
  return link;
}

// ── POST /api/upload/product-image ──
// Body: { image_base64, product_name }
router.post('/product-image', authMiddleware, async (req, res) => {
  try {
    const { image_base64, product_name } = req.body;
    if (!image_base64) return res.status(400).json({ ok: false, error: 'Rasm kerak' });
    if (!product_name) return res.status(400).json({ ok: false, error: 'Mahsulot nomi kerak' });

    const { token, groupId, settings } = await getUploadConfig();
    const topicId = settings.telegram_product_topic_id || null;

    const { buffer, mime } = base64ToBuffer(image_base64);
    const ext = mime.includes('png') ? 'png' : 'jpg';

    const bot = new TelegramBot(token);
    const sendOpts = {
      caption: `🏷️ Mahsulot: ${product_name}\n👤 ${req.user.login}`,
      parse_mode: 'HTML'
    };
    if (topicId) sendOpts.message_thread_id = parseInt(topicId);

    const msg = await bot.sendPhoto(groupId, buffer, sendOpts, {
      filename: `product-${Date.now()}.${ext}`,
      contentType: mime
    });

    const link = buildTgLink(groupId, msg.message_id, topicId);

    // Katalog.images ga qo'shish
    try {
      await store.query(
        `UPDATE katalog SET images = COALESCE(images, '[]'::jsonb) || $1::jsonb WHERE nom = $2`,
        [JSON.stringify([link]), product_name]
      );
    } catch (dbErr) {
      log.warn('Katalog images yangilanmadi', { error: dbErr.message, product_name });
    }

    log.info('Product image uploaded to Telegram', { product_name, link });
    res.json({ ok: true, link, message_id: msg.message_id });
  } catch (e) {
    log.error('product-image upload failed', { error: e.message });
    res.status(500).json({ ok: false, error: e.message });
  }
});

// ── POST /api/upload/nakladnoy-image ──
// Body: { image_base64, nakladnoy_id, firma, sana, jurnal_num }
router.post('/nakladnoy-image', authMiddleware, async (req, res) => {
  try {
    const { image_base64, nakladnoy_id, firma, sana, jurnal_num } = req.body;
    if (!image_base64) return res.status(400).json({ ok: false, error: 'Rasm kerak' });

    const { token, groupId, settings } = await getUploadConfig();
    const topicId = settings.telegram_nakladnoy_topic_id || null;

    const { buffer, mime } = base64ToBuffer(image_base64);
    const ext = mime.includes('png') ? 'png' : 'jpg';

    const captionParts = ['📦 Nakladnoy'];
    if (firma) captionParts.push(`Firma: ${firma}`);
    if (sana) captionParts.push(`Sana: ${sana}`);
    if (jurnal_num) captionParts.push(`Jurnal: #${jurnal_num}`);
    captionParts.push(`👤 ${req.user.login}`);

    const bot = new TelegramBot(token);
    const sendOpts = {
      caption: captionParts.join('\n'),
      parse_mode: 'HTML'
    };
    if (topicId) sendOpts.message_thread_id = parseInt(topicId);

    const msg = await bot.sendPhoto(groupId, buffer, sendOpts, {
      filename: `nakladnoy-${Date.now()}.${ext}`,
      contentType: mime
    });

    const link = buildTgLink(groupId, msg.message_id, topicId);

    // Nakladnoy ga link saqlash
    if (nakladnoy_id) {
      try {
        await store.query(
          `UPDATE nakladnoy SET telegram_msg_link = $1, photo_url = $2 WHERE id = $3`,
          [link, link, nakladnoy_id]
        );
      } catch (dbErr) {
        log.warn('Nakladnoy telegram_msg_link yangilanmadi', { error: dbErr.message, nakladnoy_id });
      }
    }

    log.info('Nakladnoy image uploaded to Telegram', { nakladnoy_id, link });
    res.json({ ok: true, link, message_id: msg.message_id });
  } catch (e) {
    log.error('nakladnoy-image upload failed', { error: e.message });
    res.status(500).json({ ok: false, error: e.message });
  }
});

module.exports = router;
