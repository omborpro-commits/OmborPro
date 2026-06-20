/**
 * Sotuv routes — Sotuvchi mahsulot sotadi (markup + usluga + NDS bilan)
 */
const router = require('express').Router();
const { authMiddleware } = require('../middleware/auth');
const store = require('../store');
const log = require('../utils/logger')('sotuv');

// GET /api/sotuv?obyekt=X&sana_from=Y&sana_to=Z
router.get('/', authMiddleware, async (req, res) => {
  try {
    const filter = {};
    if (req.query.obyekt) filter.obyekt = req.query.obyekt;
    if (req.query.sana_from) filter.sana_from = req.query.sana_from;
    if (req.query.sana_to) filter.sana_to = req.query.sana_to;
    const data = await store.getSotuvList(filter);
    res.json({ ok: true, data });
  } catch (e) {
    log.error('getSotuvList failed', { error: e.message });
    res.status(500).json({ ok: false, error: e.message });
  }
});

// GET /api/sotuv/:id
router.get('/:id', authMiddleware, async (req, res) => {
  try {
    const data = await store.getSotuvById(req.params.id);
    if (!data) return res.status(404).json({ ok: false, error: 'Sotuv topilmadi' });
    res.json({ ok: true, data });
  } catch (e) {
    res.status(500).json({ ok: false, error: e.message });
  }
});

// POST /api/sotuv — yangi sotuv yaratish
router.post('/', authMiddleware, async (req, res) => {
  try {
    const { mahsulot, miqdor, olv, obyekt, mijoz, markup_percent, usluga_percent, nds_percent, sana, izoh } = req.body;
    if (!mahsulot) return res.status(400).json({ ok: false, error: 'Mahsulot kerak' });
    if (!miqdor || Number(miqdor) <= 0) return res.status(400).json({ ok: false, error: 'Miqdor kerak' });
    if (!obyekt) return res.status(400).json({ ok: false, error: 'Obyekt kerak' });

    const data = await store.createSotuv({
      mahsulot, miqdor, olv, obyekt, mijoz,
      markup_percent, usluga_percent, nds_percent,
      sana, izoh, operator: req.user.login
    });
    log.info('Sotuv yaratildi', { id: data.id, mahsulot, miqdor, operator: req.user.login });
    res.json({ ok: true, data });
  } catch (e) {
    log.error('createSotuv failed', { error: e.message });
    res.status(400).json({ ok: false, error: e.message });
  }
});

// DELETE /api/sotuv/:id
router.delete('/:id', authMiddleware, async (req, res) => {
  try {
    const data = await store.deleteSotuv(req.params.id);
    log.info('Sotuv o\'chirildi', { id: req.params.id, operator: req.user.login });
    res.json({ ok: true, data });
  } catch (e) {
    log.error('deleteSotuv failed', { error: e.message });
    res.status(400).json({ ok: false, error: e.message });
  }
});

module.exports = router;
