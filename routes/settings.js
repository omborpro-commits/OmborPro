/**
 * Settings routes — Sozlamalar, Obyektlar, Omborlar
 */
const router = require('express').Router();
const { authMiddleware, adminOnly, ownerOnly } = require('../middleware/auth');
const store = require('../store');

// GET /api/settings
router.get('/', async (req, res) => {
  const data = await store.getSettings();
  res.json({ ok: true, data });
});

// PUT /api/settings
router.put('/', authMiddleware, async (req, res) => {
  for (const [key, value] of Object.entries(req.body)) {
    await store.updateSetting(key, value);
  }
  const data = await store.getSettings();
  res.json({ ok: true, data });
});

// ── Obyektlar ──
router.get('/obyektlar', async (req, res) => {
  const data = await store.getObyektlar();
  res.json({ ok: true, data });
});

router.post('/obyektlar', authMiddleware, async (req, res) => {
  const { name } = req.body;
  if (!name) return res.status(400).json({ ok: false, error: 'Nom kerak' });
  try {
    const data = await store.addObyekt(name.trim());
    res.json({ ok: true, data });
  } catch (e) {
    res.status(400).json({ ok: false, error: e.message });
  }
});

// Obyektni qayta nomlash (barcha jadvallarda yangilanadi)
router.put('/obyektlar/:name', authMiddleware, async (req, res) => {
  if (!['admin', 'owner'].includes(req.user.role)) {
    return res.status(403).json({ ok: false, error: 'Faqat admin/owner qayta nomlay oladi' });
  }
  try {
    const data = await store.renameObyekt(req.params.name, req.body.newName || '');
    res.json({ ok: true, data });
  } catch (e) {
    res.status(400).json({ ok: false, error: e.message });
  }
});

router.delete('/obyektlar/:name', authMiddleware, async (req, res) => {
  try {
    const data = await store.removeObyekt(req.params.name);
    res.json({ ok: true, data });
  } catch (e) {
    res.status(400).json({ ok: false, error: e.message });
  }
});

// ── Omborlar ──
router.get('/omborlar', async (req, res) => {
  const data = await store.getOmborlar();
  res.json({ ok: true, data });
});

router.post('/omborlar', authMiddleware, async (req, res) => {
  const { name } = req.body;
  if (!name) return res.status(400).json({ ok: false, error: 'Nom kerak' });
  const data = await store.addOmbor(name.trim());
  res.json({ ok: true, data });
});

router.delete('/omborlar/:name', authMiddleware, async (req, res) => {
  const data = await store.removeOmbor(req.params.name);
  res.json({ ok: true, data });
});

// ── Min stock (Skladchi) ──
router.get('/min-stock', async (req, res) => {
  const data = await store.getMinStock();
  res.json({ ok: true, data });
});

router.post('/min-stock', authMiddleware, async (req, res) => {
  const { productName, minQty } = req.body;
  if (!productName) return res.status(400).json({ ok: false, error: 'productName kerak' });
  const data = await store.setMinStock(productName, Number(minQty) || 5);
  res.json({ ok: true, data });
});

// ── Firms ──
router.post('/firms', authMiddleware, ownerOnly, async (req, res) => {
  const { name, inn, telegram, phone, address, note, oldName } = req.body;
  if (!name) return res.status(400).json({ ok: false, error: 'Firma nomi kerak' });
  const result = await store.upsertFirm(name, { inn: inn || '', telegram: telegram || '', phone: phone || '', address: address || '', note: note || '', oldName });
  res.json({ ok: true, data: result });
});

// Firms - hamma uchun ochiq (jurnal tahrirlash uchun)
router.post('/firms/public', authMiddleware, async (req, res) => {
  const { name, inn, telegram, phone, address } = req.body;
  if (!name) return res.status(400).json({ ok: false, error: 'Firma nomi kerak' });
  const result = await store.upsertFirm(name, { inn: inn || '', telegram: telegram || '', phone: phone || '', address: address || '', note: '', oldName: '' });
  res.json({ ok: true, data: result });
});

router.delete('/firms/:name', authMiddleware, adminOnly, async (req, res) => {
  const { name } = req.params;
  if (!name) return res.status(400).json({ ok: false, error: 'Firma nomi kerak' });
  await store.deleteFirm(decodeURIComponent(name));
  res.json({ ok: true });
});

// ── Hisob raqamlari (Rekvizitlar / Schotlar) ──
router.get('/schotlar', authMiddleware, async (req, res) => {
  try {
    const data = await store.getSchotlar();
    res.json({ ok: true, data });
  } catch (e) {
    res.status(500).json({ ok: false, error: e.message });
  }
});

router.post('/schotlar', authMiddleware, adminOnly, async (req, res) => {
  const { id, nom, inn, schot, bank, mfo, manzil, izoh } = req.body || {};
  if (!nom) return res.status(400).json({ ok: false, error: 'Hisob nomi kerak' });
  try {
    const data = await store.upsertSchot({ id, nom, inn, schot, bank, mfo, manzil, izoh });
    res.json({ ok: true, data });
  } catch (e) {
    res.status(400).json({ ok: false, error: e.message });
  }
});

router.delete('/schotlar/:id', authMiddleware, adminOnly, async (req, res) => {
  try {
    await store.deleteSchot(req.params.id);
    res.json({ ok: true });
  } catch (e) {
    res.status(400).json({ ok: false, error: e.message });
  }
});

// ── Products (Katalog) ──
// Hamma autentifikatsiyalangan foydalanuvchilarga ochiq (yangi mahsulotni
// kirim/chiqim/zayavka oqimida ham qo'shish kerak). Tahrirlash uchun ham bir xil.
router.post('/products', authMiddleware, async (req, res) => {
  const { nom, olv, oldNom, kategoriya, min, narx } = req.body;
  if (!nom) return res.status(400).json({ ok: false, error: 'Mahsulot nomi kerak' });
  // Faqat adminlar `oldNom` bilan tahrirlay oladi
  const isAdmin = ['admin','owner'].includes(req.user.role);
  const finalOld = isAdmin ? (oldNom || '') : '';
  const result = await store.upsertProduct(nom, olv, finalOld, { kategoriya, min, narx });
  res.json({ ok: true, data: result });
});

// Eski endpoint — orqaga moslik
router.post('/products/public', authMiddleware, async (req, res) => {
  const { nom, olv } = req.body;
  if (!nom) return res.status(400).json({ ok: false, error: 'Mahsulot nomi kerak' });
  const result = await store.upsertProduct(nom, olv, '');
  res.json({ ok: true, data: result });
});

router.post('/products/delete', authMiddleware, adminOnly, async (req, res) => {
  const { nom } = req.body;
  if (!nom) return res.status(400).json({ ok: false, error: 'Mahsulot nomi kerak' });
  try {
    await store.deleteProduct(nom);
    res.json({ ok: true });
  } catch (e) {
    res.status(400).json({ ok: false, error: e.message });
  }
});

// ── Obyekt Config (RBAC v2) ──

// GET /api/settings/obyekt-config — barcha obyekt konfiguratsiyalari
router.get('/obyekt-config', authMiddleware, async (req, res) => {
  try {
    const data = await store.getAllObyektConfigs();
    res.json({ ok: true, data });
  } catch (e) {
    res.status(500).json({ ok: false, error: e.message });
  }
});

// GET /api/settings/obyekt-config/:name — bitta obyekt config
router.get('/obyekt-config/:name', authMiddleware, async (req, res) => {
  try {
    const data = await store.getObyektConfig(decodeURIComponent(req.params.name));
    res.json({ ok: true, data });
  } catch (e) {
    res.status(500).json({ ok: false, error: e.message });
  }
});

// PUT /api/settings/obyekt-config/:name — obyekt config yangilash (ownerOnly)
router.put('/obyekt-config/:name', authMiddleware, ownerOnly, async (req, res) => {
  try {
    const name = decodeURIComponent(req.params.name);
    const { require_prorab_approval, settings, obyekt_type, default_markup, default_usluga, default_nds } = req.body;
    const data = await store.upsertObyektConfig(name, {
      require_prorab_approval,
      settings,
      obyekt_type,
      default_markup,
      default_usluga,
      default_nds
    });
    res.json({ ok: true, data });
  } catch (e) {
    res.status(500).json({ ok: false, error: e.message });
  }
});

// PUT /api/settings/obyekt-image/:name — obyektga rasm biriktirish (ownerOnly)
router.put('/obyekt-image/:name', authMiddleware, ownerOnly, async (req, res) => {
  try {
    const name = decodeURIComponent(req.params.name);
    const data = await store.setObyektImage(name, req.body.image || '');
    res.json({ ok: true, data });
  } catch (e) {
    res.status(500).json({ ok: false, error: e.message });
  }
});

// PUT /api/settings/user-perms — user'ning obyekt ruxsatlarini yangilash (ownerOnly)
router.put('/user-perms', authMiddleware, ownerOnly, async (req, res) => {
  try {
    const { login, obyekt, perms } = req.body;
    if (!login || !obyekt) return res.status(400).json({ ok: false, error: 'login va obyekt kerak' });
    const data = await store.setUserObyektPerms(login, obyekt, perms || {});
    res.json({ ok: true, data });
  } catch (e) {
    res.status(500).json({ ok: false, error: e.message });
  }
});

// DELETE /api/settings/user-perms — user'dan obyekt ruxsatlarini olib tashlash (adminOnly)
router.delete('/user-perms', authMiddleware, adminOnly, async (req, res) => {
  try {
    const { login, obyekt } = req.body;
    if (!login || !obyekt) return res.status(400).json({ ok: false, error: 'login va obyekt kerak' });
    const data = await store.clearUserObyektPerms(login, obyekt);
    res.json({ ok: true, data });
  } catch (e) {
    res.status(500).json({ ok: false, error: e.message });
  }
});

// ── Telegram Bot tekshirish ──
// GET /api/settings/telegram-bot-info?token=xxx
router.get('/telegram-bot-info', authMiddleware, async (req, res) => {
  const token = (req.query.token || '').trim();
  if (!token) return res.status(400).json({ ok: false, error: 'Token kerak' });
  try {
    const r = await fetch(`https://api.telegram.org/bot${token}/getMe`);
    const json = await r.json();
    if (!json.ok) return res.status(400).json({ ok: false, error: json.description || 'Token noto\'g\'ri' });
    res.json({ ok: true, bot: json.result });
  } catch (e) {
    res.status(500).json({ ok: false, error: e.message });
  }
});

// ── Bot qaysi guruhlar/chatlarda ekanini topish ──
// GET /api/settings/telegram-find-chats?token=xxx
router.get('/telegram-find-chats', authMiddleware, async (req, res) => {
  const token = (req.query.token || '').trim();
  if (!token) return res.status(400).json({ ok: false, error: 'Token kerak' });
  try {
    // getUpdates bilan so'nggi xabarlarni olish
    const r = await fetch(`https://api.telegram.org/bot${token}/getUpdates?offset=-20&limit=20&timeout=0&allowed_updates=["message","my_chat_member"]`);
    const json = await r.json();
    if (!json.ok) {
      // Webhook o'rnatilgan bo'lsa, getUpdates ishlamaydi
      if (json.description && json.description.includes('webhook')) {
        return res.json({ ok: true, chats: [], webhook: true, hint: 'Bot webhook rejimida. Guruh ID ni qo\'lda kiriting.' });
      }
      return res.status(400).json({ ok: false, error: json.description });
    }
    // Unique guruh/supergroup chatlarni ajratib olish
    const seen = new Set();
    const chats = [];
    for (const upd of (json.result || [])) {
      const chat = upd.message?.chat || upd.my_chat_member?.chat;
      if (!chat) continue;
      if (chat.type !== 'group' && chat.type !== 'supergroup') continue;
      if (seen.has(chat.id)) continue;
      seen.add(chat.id);
      chats.push({ id: chat.id, title: chat.title, type: chat.type, is_forum: chat.is_forum });
    }
    res.json({ ok: true, chats, webhook: false });
  } catch (e) {
    res.status(500).json({ ok: false, error: e.message });
  }
});

// ── Telegram Forum topiklar ro'yxati ──
// GET /api/settings/telegram-topics?chat_id=xxx&token=yyy(optional)
router.get('/telegram-topics', authMiddleware, async (req, res) => {
  const chatId = (req.query.chat_id || '').trim();
  if (!chatId) return res.status(400).json({ ok: false, error: 'chat_id kerak' });
  try {
    const settings = await store.getSettings();
    // Token: query parametrdan yoki settings dan
    let token = (req.query.token || '').trim() || settings.telegram_bot_token || settings.telegram_upload_token;
    if (!token) {
      const bots = await store.getTelegramBots();
      const active = bots.filter(b => b.active);
      if (active.length) token = active[0].token;
    }
    if (!token) return res.status(400).json({ ok: false, error: 'Bot token topilmadi. Avval token kiriting va Tekshirish tugmasini bosing.' });

    // 1. getChat — bot a'zoligini tekshirish
    let chatTitle = '';
    let isForumEnabled = false;
    const chatR = await fetch(`https://api.telegram.org/bot${token}/getChat?chat_id=${encodeURIComponent(chatId)}`);
    const chatJson = await chatR.json();
    if (chatJson.ok) {
      chatTitle = chatJson.result?.title || '';
      isForumEnabled = chatJson.result?.is_forum === true;
    }

    // 2. getForumTopics chaqirish — muvaffaqiyatsiz bo'lsa getUpdates fallback
    const topicsR = await fetch(`https://api.telegram.org/bot${token}/getForumTopics?chat_id=${encodeURIComponent(chatId)}&limit=100`);
    const topicsJson = await topicsR.json();

    if (topicsJson.ok) {
      return res.json({
        ok: true,
        topics: topicsJson.result?.topics || [],
        chat_title: chatTitle,
        is_forum: isForumEnabled
      });
    }

    // 3. Fallback: getUpdates dan topik ID larni yig'ish
    const updR = await fetch(`https://api.telegram.org/bot${token}/getUpdates?offset=-100&limit=100&timeout=0`);
    const updJson = await updR.json();
    const topicsFromUpdates = new Map();
    if (updJson.ok) {
      for (const upd of (updJson.result || [])) {
        const m = upd.message || upd.edited_message;
        if (!m) continue;
        if (String(m.chat.id) !== String(chatId)) continue;
        const tid = m.message_thread_id;
        if (!tid) continue;
        if (!topicsFromUpdates.has(tid)) {
          const topicName = m.reply_to_message?.forum_topic_created?.name
            || m.forum_topic_created?.name
            || `Topik ${tid}`;
          topicsFromUpdates.set(tid, { message_thread_id: tid, name: topicName });
        }
      }
    }

    if (topicsFromUpdates.size > 0) {
      return res.json({
        ok: true,
        topics: Array.from(topicsFromUpdates.values()),
        chat_title: chatTitle,
        is_forum: true,
        source: 'updates'
      });
    }

    // 4. Hech narsa topilmadi — xato xabari
    const desc = topicsJson.description || 'getForumTopics ishlamadi';
    let hint = desc;
    if (!chatJson.ok) {
      hint = 'Chat ID noto\'g\'ri yoki bot guruhda a\'zo emas. Guruhga /chatid yozing — bot Chat ID va Topik ID ni ko\'rsatadi.';
    } else if (!isForumEnabled) {
      hint = 'Guruhda Topics (Forum rejimi) yoqilmagan. Guruh → Edit → Topics → Enable qiling.';
    } else if (desc.toLowerCase().includes('not enough rights')) {
      hint = 'Bot admin emas yoki "Manage topics" huquqi yo\'q.';
    } else {
      hint = `${desc}. Guruhda biror topikga kiring va /chatid yozing — topik ID ko'rinadi.`;
    }
    return res.status(400).json({ ok: false, error: hint, chat_title: chatTitle, is_forum: isForumEnabled });
  } catch (e) {
    res.status(500).json({ ok: false, error: e.message });
  }
});

// ── Telegram test xabar ──
// POST /api/settings/telegram-test-topic
// Body: { topic_id, label }
router.post('/telegram-test-topic', authMiddleware, async (req, res) => {
  const { topic_id, label } = req.body;
  if (!topic_id) return res.status(400).json({ ok: false, error: 'topic_id kerak' });
  try {
    const settings = await store.getSettings();
    const token = settings.telegram_bot_token || settings.telegram_upload_token;
    const chatId = settings.telegram_image_group_id;
    if (!token) return res.status(400).json({ ok: false, error: 'Bot token sozlamalarda yo\'q. Avval saqlang.' });
    if (!chatId) return res.status(400).json({ ok: false, error: 'Chat ID sozlamalarda yo\'q. Avval saqlang.' });

    const body = {
      chat_id: chatId,
      text: `🧪 OmborPro Test\n📌 Topik: ${label || topic_id}\n🆔 Thread ID: <b>${topic_id}</b>\n\nAgar bu xabar to'g'ri topikda paydo bo'lsa — sozlamalar to'g'ri! ✅`,
      parse_mode: 'HTML',
      message_thread_id: parseInt(topic_id)
    };

    const r = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body)
    });
    const json = await r.json();
    if (!json.ok) return res.status(400).json({ ok: false, error: json.description || 'Xabar yuborilmadi' });
    res.json({ ok: true, message_id: json.result?.message_id });
  } catch (e) {
    res.status(500).json({ ok: false, error: e.message });
  }
});

// POST /api/settings/reset-data — barcha operatsion ma'lumotlarni tozalash (ownerOnly)
router.post('/reset-data', authMiddleware, ownerOnly, async (req, res) => {
  const { confirm } = req.body;
  if (confirm !== 'TASDIQLASH') {
    return res.status(400).json({ ok: false, error: 'Tasdiqlash so\'zi noto\'g\'ri' });
  }
  try {
    const result = await store.resetOperationalData();
    res.json({ ok: true, deleted: result });
  } catch (e) {
    res.status(500).json({ ok: false, error: e.message });
  }
});

module.exports = router;