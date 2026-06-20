/**
 * Storage — mahalliy rasm xotirasini boshqarish (admin)
 *   GET    /api/storage/usage     — ishlatilgan hajm / kvota / fayl soni
 *   PUT    /api/storage/quota     — kvotani (GB) o'zgartirish
 *   GET    /api/storage/orphans   — yetim mahsulot rasmlari ro'yxati
 *   DELETE /api/storage/orphans   — tanlangan/barcha yetim rasmlarni o'chirish
 */
const router = require('express').Router();
const { authMiddleware, adminOnly } = require('../middleware/auth');
const store = require('../store');
const storage = require('../utils/storage');
const log = require('../utils/logger')('routes:storage');

// GET /api/storage/usage
router.get('/usage', authMiddleware, adminOnly, async (req, res) => {
  try {
    const usage = await storage.getUsage();
    res.json({ ok: true, data: usage });
  } catch (e) {
    log.error('usage failed', { error: e.message });
    res.status(500).json({ ok: false, error: e.message });
  }
});

// PUT /api/storage/quota  body: { gb }
router.put('/quota', authMiddleware, adminOnly, async (req, res) => {
  try {
    const gb = Number(req.body && req.body.gb);
    if (!isFinite(gb) || gb <= 0 || gb > 100000) {
      return res.status(400).json({ ok: false, error: 'Kvota 1..100000 GB oralig\'ida bo\'lishi kerak' });
    }
    await store.updateSetting('storage_quota_gb', String(gb));
    const usage = await storage.getUsage();
    log.info('Storage kvota o\'zgardi', { gb, by: req.user.login });
    res.json({ ok: true, data: usage });
  } catch (e) {
    log.error('quota failed', { error: e.message });
    res.status(500).json({ ok: false, error: e.message });
  }
});

// GET /api/storage/orphans
router.get('/orphans', authMiddleware, adminOnly, async (req, res) => {
  try {
    const list = await storage.listOrphans();
    const totalBytes = list.reduce((s, o) => s + (o.bytes || 0), 0);
    res.json({ ok: true, data: { items: list, count: list.length, totalBytes,
      totalMb: +(totalBytes / 1024 / 1024).toFixed(1) } });
  } catch (e) {
    log.error('orphans failed', { error: e.message });
    res.status(500).json({ ok: false, error: e.message });
  }
});

// DELETE /api/storage/orphans  body: { urls?: [...] }  (bo'sh bo'lsa hammasi)
router.delete('/orphans', authMiddleware, adminOnly, async (req, res) => {
  try {
    const urls = Array.isArray(req.body && req.body.urls) ? req.body.urls : null;
    const result = await storage.deleteOrphans(urls);
    log.info('Yetim rasmlar tozalandi', { ...result, by: req.user.login });
    res.json({ ok: true, data: result });
  } catch (e) {
    log.error('orphans delete failed', { error: e.message });
    res.status(500).json({ ok: false, error: e.message });
  }
});

// GET /api/storage/nakladnoy-orphans
router.get('/nakladnoy-orphans', authMiddleware, adminOnly, async (req, res) => {
  try {
    const list = await storage.listNakladnoyOrphans();
    const totalBytes = list.reduce((s, o) => s + (o.bytes || 0), 0);
    res.json({ ok: true, data: { items: list, count: list.length, totalBytes,
      totalMb: +(totalBytes / 1024 / 1024).toFixed(1) } });
  } catch (e) {
    res.status(500).json({ ok: false, error: e.message });
  }
});

// DELETE /api/storage/nakladnoy-orphans
router.delete('/nakladnoy-orphans', authMiddleware, adminOnly, async (req, res) => {
  try {
    const urls = Array.isArray(req.body && req.body.urls) ? req.body.urls : null;
    const result = await storage.deleteNakladnoyOrphans(urls);
    log.info('Nakladnoy rasmlari tozalandi', { ...result, by: req.user.login });
    res.json({ ok: true, data: result });
  } catch (e) {
    res.status(500).json({ ok: false, error: e.message });
  }
});

module.exports = router;
