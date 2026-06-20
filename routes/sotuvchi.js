/**
 * Sotuvchi routes — savdo bo'limi uchun alohida API
 * GET  /api/sotuvchi/katalog  — mahsulotlar va qoldiqlar
 * GET  /api/sotuvchi/mening-sotuvlarim — o'z savdolari
 * POST /api/sotuvchi/sotuv    — yangi sotuv yaratish (chiqim)
 * GET  /api/sotuvchi/me       — o'z profili va statistika
 */
const router = require('express').Router();
const { authMiddleware } = require('../middleware/auth');
const store = require('../store');
const log = require('../utils/logger')('sotuvchi');

// Sotuvchi yoki admin uchun
function sotuvchiOrAdmin(req, res, next) {
  const role = req.user?.role;
  if (!role || !['sotuvchi', 'admin', 'owner'].includes(role)) {
    return res.status(403).json({ ok: false, error: 'Ruxsat yo\'q' });
  }
  next();
}

// GET /api/sotuvchi/katalog — mahsulotlar + real qoldiqlar
router.get('/katalog', authMiddleware, sotuvchiOrAdmin, async (req, res) => {
  try {
    const katalog = await store.getKatalog();
    const { search } = req.query;
    let items = Object.values(katalog);
    if (search) {
      const q = search.toLowerCase();
      items = items.filter(p => p.name?.toLowerCase().includes(q));
    }
    // Har bir mahsulot uchun qoldiqni hisoblash (computeQoldiq dan foydalanib)
    const qoldiqlar = await store.computeQoldiq({ ombor: 'Barchasi' });
    const result = items.map(p => ({
      name: p.name,
      olv: p.olv || 'dona',
      narx: p.narx || 0,
      kategoriya: p.kategoriya || '',
      qoldiq: qoldiqlar[p.name] || 0,
    })).filter(p => p.qoldiq > 0);
    res.json({ ok: true, data: result });
  } catch (e) {
    log.error('katalog failed', { error: e.message });
    res.status(500).json({ ok: false, error: e.message });
  }
});

// POST /api/sotuvchi/sotuv — yangi sotuv
router.post('/sotuv', authMiddleware, sotuvchiOrAdmin, async (req, res) => {
  const { items, customer, izoh } = req.body;
  // items: [{ name, miqdor, narx, olv }]
  if (!items || !items.length) {
    return res.status(400).json({ ok: false, error: 'Kamida 1 ta mahsulot kerak' });
  }
  try {
    const login = req.user.login;
    const sana = store.dateUz();
    const ids = [];
    for (const item of items) {
      if (!item.name || !item.miqdor) continue;
      const id = store.uid();
      await store.addJurnalEntry({
        id,
        sana,
        tur: 'chiqim',
        mahsulot: item.name,
        miqdor: parseFloat(item.miqdor),
        olv: item.olv || 'dona',
        narx: parseFloat(item.narx) || 0,
        summa: parseFloat(item.miqdor) * (parseFloat(item.narx) || 0),
        tomon: customer || 'Xaridor',
        obyekt: 'Barchasi',
        ombor: 'Barchasi',
        izoh: izoh || `Sotuv — ${login}`,
        operator: login,
        sotuv_operator: login,
      });
      ids.push(id);
    }
    log.info('Sotuv yaratildi', { login, itemCount: ids.length });
    res.json({ ok: true, ids });
  } catch (e) {
    log.error('sotuv failed', { error: e.message });
    res.status(500).json({ ok: false, error: e.message });
  }
});

// GET /api/sotuvchi/mening-sotuvlarim — o'z savdolari
router.get('/mening-sotuvlarim', authMiddleware, sotuvchiOrAdmin, async (req, res) => {
  try {
    const login = req.user.login;
    const role  = req.user.role;
    const { from, to } = req.query;
    const filter = { tur: 'chiqim' };
    if (from) filter.from = from;
    if (to)   filter.to   = to;
    // Admin hammani, sotuvchi faqat o'zini ko'radi
    if (role === 'sotuvchi') filter.operator = login;
    const jurnal = await store.getJurnal(filter);
    res.json({ ok: true, data: jurnal });
  } catch (e) {
    log.error('mening-sotuvlarim failed', { error: e.message });
    res.status(500).json({ ok: false, error: e.message });
  }
});

// GET /api/sotuvchi/me — profil va statistika
router.get('/me', authMiddleware, sotuvchiOrAdmin, async (req, res) => {
  try {
    const login = req.user.login;
    const user  = await store.getUser(login);
    const sales = await store.getJurnal({ tur: 'chiqim', operator: login });
    const totalSum  = sales.reduce((s, j) => s + (parseFloat(j.summa) || 0), 0);
    const todaySales = sales.filter(j => j.sana === store.dateUz()).length;
    res.json({
      ok: true,
      user: { login, role: user?.role, tarif: user?.tarif, telegram_id: user?.telegram_id },
      stats: { totalSales: sales.length, totalSum, todaySales },
    });
  } catch (e) {
    res.status(500).json({ ok: false, error: e.message });
  }
});

module.exports = router;
