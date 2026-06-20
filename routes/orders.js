/**
 * Orders routes — landing sahifadan kelgan obuna so'rovlari
 * Public: POST /api/orders         — yangi buyurtma qabul qilish
 * Admin:  GET  /api/orders         — barcha buyurtmalarni ko'rish
 * Admin:  PUT  /api/orders/:id/status — holatni o'zgartirish
 * Admin:  POST /api/orders/:id/activate — foydalanuvchi yaratish + email yuborish
 */
const router = require('express').Router();
const { authMiddleware, adminOnly } = require('../middleware/auth');
const store = require('../store');
const { sendCredentials, orderNotifyText } = require('../utils/mailer');
const bot = require('../bot');
const log = require('../utils/logger')('orders');

// ── POST /api/orders — public, yangi buyurtma ──────────────────────────────────
router.post('/', async (req, res) => {
  const { name, email, phone, company, tarif } = req.body;
  if (!name || !email) {
    return res.status(400).json({ ok: false, error: 'Ism va email majburiy' });
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return res.status(400).json({ ok: false, error: 'Email noto\'g\'ri formatda' });
  }
  try {
    const id = await store.createOrder({ name, email, phone, company, tarif: tarif || 'pro' });
    const order = await store.getOrderById(id);

    // Admin ga Telegram bildirishnoma yuborish
    const adminChatId = process.env.ADMIN_TELEGRAM_ID;
    if (adminChatId) {
      try {
        const activeBot = bot.activeBots.values().next().value;
        if (activeBot) {
          await activeBot.sendMessage(String(adminChatId), orderNotifyText(order), { parse_mode: 'Markdown' });
        }
      } catch (tgErr) {
        log.warn('Telegram bildirishnoma yuborilmadi', { error: tgErr.message });
      }
    }

    log.info('Yangi buyurtma qabul qilindi', { id, email, tarif: order.tarif });
    res.json({ ok: true, id, message: 'Buyurtmangiz qabul qilindi. Tez orada siz bilan bog\'lanamiz!' });
  } catch (e) {
    log.error('createOrder failed', { error: e.message });
    res.status(500).json({ ok: false, error: e.message });
  }
});

// ── GET /api/orders — admin, barcha buyurtmalar ────────────────────────────────
router.get('/', authMiddleware, adminOnly, async (req, res) => {
  try {
    const { status } = req.query;
    const orders = await store.getOrders({ status });
    res.json({ ok: true, data: orders });
  } catch (e) {
    log.error('getOrders failed', { error: e.message });
    res.status(500).json({ ok: false, error: e.message });
  }
});

// ── GET /api/orders/:id — admin, bitta buyurtma ────────────────────────────────
router.get('/:id', authMiddleware, adminOnly, async (req, res) => {
  try {
    const order = await store.getOrderById(req.params.id);
    if (!order) return res.status(404).json({ ok: false, error: 'Buyurtma topilmadi' });
    res.json({ ok: true, data: order });
  } catch (e) {
    log.error('getOrderById failed', { error: e.message });
    res.status(500).json({ ok: false, error: e.message });
  }
});

// ── PUT /api/orders/:id/status — admin, holatni o'zgartirish ──────────────────
router.put('/:id/status', authMiddleware, adminOnly, async (req, res) => {
  const { status, notes } = req.body;
  const validStatuses = ['new', 'contacted', 'paid', 'activated', 'cancelled'];
  if (!validStatuses.includes(status)) {
    return res.status(400).json({ ok: false, error: `Status noto'g'ri. Mumkin: ${validStatuses.join(', ')}` });
  }
  try {
    const order = await store.getOrderById(req.params.id);
    if (!order) return res.status(404).json({ ok: false, error: 'Buyurtma topilmadi' });
    await store.updateOrderStatus(req.params.id, status, notes);
    res.json({ ok: true });
  } catch (e) {
    log.error('updateOrderStatus failed', { error: e.message });
    res.status(500).json({ ok: false, error: e.message });
  }
});

// ── POST /api/orders/:id/activate — admin, yangi org schema + foydalanuvchi yaratish + email ──
router.post('/:id/activate', authMiddleware, adminOnly, async (req, res) => {
  const { login, password, obyekt } = req.body;
  if (!login || !password) {
    return res.status(400).json({ ok: false, error: 'Login va parol majburiy' });
  }
  try {
    const order = await store.getOrderById(req.params.id);
    if (!order) return res.status(404).json({ ok: false, error: 'Buyurtma topilmadi' });
    if (order.status === 'activated') {
      return res.status(400).json({ ok: false, error: 'Bu buyurtma allaqachon faollashtirilgan' });
    }

    // Login global_users da band emasligini tekshirish
    const existing = await store.getGlobalUser(login);
    if (existing) {
      return res.status(400).json({ ok: false, error: `"${login}" login band. Boshqa login tanlang` });
    }

    // Yangi org schemasi yaratish (Pro/Pro+ subscriber alohida izolyatsiyada ishlaydi)
    const schemaId = 'o_' + require('crypto').randomBytes(6).toString('hex');
    await store.createOrgSchema(schemaId);

    await store.withOrgContext(schemaId, () => store.upsertUser(login, {
      pass: password,
      role: 'admin',
      tarif: order.tarif,
      active: true,
      block: 'E',
      obyekt: obyekt ? [obyekt] : ['Barchasi'],
      ombor: 'Barchasi',
      can_edit_jurnal: true,
      can_delete_jurnal: true,
      can_access_kirim_chiqim: true,
      can_create_rasxot: true,
      can_approve_rasxot: true,
    }));

    // Organizations jadvaliga yozamiz
    await store.publicQuery(
      `INSERT INTO public.organizations (id, name, schema_name, owner_login, plan)
       VALUES ($1, $2, $3, $4, $5)`,
      [require('crypto').randomBytes(8).toString('hex'), order.company || login, schemaId, login, order.tarif]
    );

    // Buyurtma holatini yangilash
    await store.activateOrder(req.params.id, login);

    // Email yuborish
    const appUrl = process.env.APP_URL || `https://${req.hostname}`;
    const emailResult = await sendCredentials(order.email, { login, password, tarif: order.tarif, appUrl });
    if (!emailResult.ok) {
      log.warn('Email yuborilmadi, lekin foydalanuvchi yaratildi', { login, emailError: emailResult.error });
    }

    log.info('Buyurtma faollashtirildi, org schema yaratildi', { orderId: req.params.id, login, schemaId });
    res.json({
      ok: true,
      login,
      orgSchema: schemaId,
      emailSent: emailResult.ok,
      emailError: emailResult.ok ? undefined : emailResult.error,
    });
  } catch (e) {
    log.error('activateOrder failed', { error: e.message });
    res.status(500).json({ ok: false, error: e.message });
  }
});

module.exports = router;
