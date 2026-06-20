/**
 * Products routes — Mahsulotlar boshqaruvi
 */
const router = require('express').Router();
const { authMiddleware } = require('../middleware/auth');
const store = require('../store');

// Global (obyektga bog'liq bo'lmagan) ruxsat tekshiruvi — to'liq userni yuklab hasPerm
async function can(req, action) {
  if (req.user.role === 'admin' || req.user.role === 'owner') return true;
  const user = await store.getUser(req.user.login);
  return store.hasPerm(user || req.user, '', action);
}

// GET /api/products
router.get('/', async (req, res) => {
  const data = await store.getKatalog();
  res.json({ ok: true, data });
});

// POST /api/products
router.post('/', authMiddleware, async (req, res) => {
  if (!await can(req, 'katalog_create')) return res.status(403).json({ ok: false, error: 'Katalogga qo\'shish huquqi yo\'q' });
  const { name, unit } = req.body;
  if (!name) return res.status(400).json({ ok: false, error: 'Nom kerak' });
  const product = await store.upsertProduct(name, unit);
  res.json({ ok: true, data: product });
});

// DELETE /api/products/:id
router.delete('/:id', authMiddleware, async (req, res) => {
  if (!await can(req, 'katalog_delete')) return res.status(403).json({ ok: false, error: 'Katalogdan o\'chirish huquqi yo\'q' });
  const katalog = await store.getKatalog();
  const idx = katalog.findIndex(p => p.id === req.params.id);
  if (idx === -1) return res.status(404).json({ ok: false, error: 'Topilmadi' });
  try {
    await store.deleteProduct(katalog[idx].nom);
    res.json({ ok: true });
  } catch (e) {
    res.status(400).json({ ok: false, error: e.message });
  }
});

// ── Firmalar ──
// GET /api/products/firms
router.get('/firms', async (req, res) => {
  const data = await store.getFirms();
  res.json({ ok: true, data });
});

// POST /api/products/firms
router.post('/firms', authMiddleware, async (req, res) => {
  if (!await can(req, 'firma_create')) return res.status(403).json({ ok: false, error: 'Firma qo\'shish huquqi yo\'q' });
  const { name, phone, note } = req.body;
  if (!name) return res.status(400).json({ ok: false, error: 'Nom kerak' });
  const firm = await store.upsertFirm(name, { phone, note });
  res.json({ ok: true, data: firm });
});

module.exports = router;