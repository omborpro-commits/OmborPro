const router = require('express').Router();
const { authMiddleware } = require('../middleware/auth');
const store = require('../store');
const storage = require('../utils/storage');

router.use(authMiddleware);

router.get('/', async (req, res) => {
  try {
    const data = await store.getIshchilar(req.query.obyekt ? { obyekt: req.query.obyekt } : {});
    res.json({ ok: true, data });
  } catch(e) { res.status(500).json({ ok: false, error: e.message }); }
});

router.post('/', async (req, res) => {
  try {
    const { name, phone, obyekt, oylik } = req.body || {};
    if (!name) return res.status(400).json({ ok: false, error: 'Ism kiriting' });
    const data = await store.createIshchi({ name, phone, obyekt, oylik });
    res.json({ ok: true, data });
  } catch(e) { res.status(500).json({ ok: false, error: e.message }); }
});

router.put('/:id', async (req, res) => {
  try {
    const data = await store.updateIshchi(req.params.id, req.body || {});
    res.json({ ok: true, data });
  } catch(e) { res.status(500).json({ ok: false, error: e.message }); }
});

router.delete('/:id', async (req, res) => {
  try {
    await store.deleteIshchi(req.params.id);
    res.json({ ok: true });
  } catch(e) { res.status(500).json({ ok: false, error: e.message }); }
});

router.get('/payments', async (req, res) => {
  try {
    const filter = {};
    if (req.query.ishchi_id) filter.ishchi_id = req.query.ishchi_id;
    if (req.query.month_year) filter.month_year = req.query.month_year;
    const data = await store.getIshchiPayments(filter);
    res.json({ ok: true, data });
  } catch(e) { res.status(500).json({ ok: false, error: e.message }); }
});

router.post('/payments', async (req, res) => {
  try {
    const { ishchi_id, ishchi_name, obyekt, blok, qavat, tur, summa, sana, month_year, izoh, image_base64 } = req.body || {};
    if (!ishchi_id) return res.status(400).json({ ok: false, error: 'Ishchi tanlang' });
    if (!summa || Number(summa) <= 0) return res.status(400).json({ ok: false, error: 'Summa kiriting' });
    let image_url = null;
    if (image_base64) {
      try { const s = await storage.saveImage({ kind: 'nakladnoy', base64: image_base64, prefix: 'ishchi-pay' }); image_url = s.url; } catch(e) {}
    }
    const data = await store.createIshchiPayment({ ishchi_id, ishchi_name, obyekt, blok, qavat, tur, summa, sana, month_year, izoh, image_url });
    res.json({ ok: true, data });
  } catch(e) { res.status(500).json({ ok: false, error: e.message }); }
});

router.put('/payments/:id', async (req, res) => {
  try {
    const { image_base64, ...rest } = req.body || {};
    let image_url = rest.image_url;
    if (image_base64) {
      try { const s = await storage.saveImage({ kind: 'nakladnoy', base64: image_base64, prefix: 'ishchi-pay' }); image_url = s.url; } catch(e) {}
    }
    const data = await store.updateIshchiPayment(req.params.id, { ...rest, image_url });
    res.json({ ok: true, data });
  } catch(e) { res.status(500).json({ ok: false, error: e.message }); }
});

router.delete('/payments/:id', async (req, res) => {
  try {
    await store.deleteIshchiPayment(req.params.id);
    res.json({ ok: true });
  } catch(e) { res.status(500).json({ ok: false, error: e.message }); }
});

module.exports = router;
