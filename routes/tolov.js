const express = require('express');
const router = express.Router();
const store = require('../store');
const log = require('../utils/logger')('tolov');
const { authMiddleware } = require('../middleware/auth');

async function currentUser(req) {
  const u = req.user || {};
  if (['admin', 'owner'].includes(u.role)) return { login: u.login, role: u.role };
  return (await store.getUser(u.login)) || { login: u.login, role: u.role };
}
function can(user, obyekt, action) {
  if (!user) return false;
  if (['admin', 'owner'].includes(user.role)) return true;
  return store.hasPerm(user, obyekt || '', action);
}
const today = () => new Date().toISOString().slice(0, 10);

router.get('/', authMiddleware, async (req, res) => {
  try {
    const user = await currentUser(req);
    const { obyekt, oy, firma_nomi, from, to } = req.query;
    if (!can(user, obyekt, 'tolov_view')) return res.status(403).json({ ok:false, error:"Ruxsat yo'q" });
    const data = await store.getTolovReja({ obyekt, oy, firma_nomi, from, to });
    res.json({ ok: true, data });
  } catch (e) { log.error('tolov list', { error: e.message }); res.status(500).json({ ok:false, error:e.message }); }
});

router.get('/yillik', authMiddleware, async (req, res) => {
  try {
    const user = await currentUser(req);
    const { year, obyekt } = req.query;
    if (!can(user, obyekt, 'tolov_view')) return res.status(403).json({ ok:false, error:"Ruxsat yo'q" });
    const data = await store.getTolovYillik(year || String(new Date().getFullYear()), obyekt);
    res.json({ ok: true, data });
  } catch (e) { res.status(500).json({ ok:false, error:e.message }); }
});

router.post('/', authMiddleware, async (req, res) => {
  try {
    const user = await currentUser(req);
    const b = req.body || {};
    if (!b.firma_nomi || !b.sana) return res.status(400).json({ ok:false, error:'firma_nomi va sana kerak' });
    if (!can(user, b.obyekt, 'tolov_plan')) return res.status(403).json({ ok:false, error:"Reja: ruxsat yo'q" });
    const row = await store.createTolovReja({ ...b, created_by: user.login });
    res.json({ ok: true, data: row });
  } catch (e) { res.status(500).json({ ok:false, error:e.message }); }
});

router.post('/plan', authMiddleware, async (req, res) => {
  try {
    const user = await currentUser(req);
    const b = req.body || {};
    if (!b.firma_nomi || !Array.isArray(b.installments) || !b.installments.length)
      return res.status(400).json({ ok:false, error:'firma_nomi va installments kerak' });
    if (!can(user, b.obyekt, 'tolov_plan')) return res.status(403).json({ ok:false, error:"Reja: ruxsat yo'q" });
    const data = await store.createTolovPlan({ ...b, created_by: user.login });
    res.json({ ok: true, data });
  } catch (e) { res.status(500).json({ ok:false, error:e.message }); }
});

router.get('/dam-kunlar', authMiddleware, async (req, res) => {
  try {
    const user = await currentUser(req);
    if (!can(user, '', 'tolov_view')) return res.status(403).json({ ok:false, error:"Ruxsat yo'q" });
    const data = await store.getDamKunlar();
    res.json({ ok: true, data });
  } catch (e) { res.status(500).json({ ok:false, error:e.message }); }
});

router.post('/dam-kun', authMiddleware, async (req, res) => {
  try {
    const user = await currentUser(req);
    const b = req.body || {};
    if (!b.sana) return res.status(400).json({ ok:false, error:'sana kerak' });
    if (!can(user, '', 'tolov_plan')) return res.status(403).json({ ok:false, error:"Ruxsat yo'q" });
    await store.addDamKun(b.sana, b.izoh, user.login);
    res.json({ ok: true });
  } catch (e) { res.status(500).json({ ok:false, error:e.message }); }
});

router.delete('/dam-kun/:sana', authMiddleware, async (req, res) => {
  try {
    const user = await currentUser(req);
    if (!can(user, '', 'tolov_plan')) return res.status(403).json({ ok:false, error:"Ruxsat yo'q" });
    await store.deleteDamKun(req.params.sana);
    res.json({ ok: true });
  } catch (e) { res.status(500).json({ ok:false, error:e.message }); }
});

router.put('/:id', authMiddleware, async (req, res) => {
  try {
    const user = await currentUser(req);
    const row = await store.getTolovById(req.params.id);
    if (!row) return res.status(404).json({ ok:false, error:'Topilmadi' });
    // Tarixiy (o'tgan sanali) qatorni faqat tolov_edit tahrirlay oladi
    const isPast = row.sana < today();
    const needed = isPast ? 'tolov_edit' : 'tolov_plan';
    if (!can(user, row.obyekt, needed)) return res.status(403).json({ ok:false, error:"Tahrirlash: ruxsat yo'q" });
    const data = await store.updateTolovReja(row.id, req.body || {});
    res.json({ ok: true, data });
  } catch (e) { res.status(500).json({ ok:false, error:e.message }); }
});

router.patch('/:id/fakt', authMiddleware, async (req, res) => {
  try {
    const user = await currentUser(req);
    const row = await store.getTolovById(req.params.id);
    if (!row) return res.status(404).json({ ok:false, error:'Topilmadi' });
    if (!can(user, row.obyekt, 'tolov_pay')) return res.status(403).json({ ok:false, error:"To'lov: ruxsat yo'q" });
    const data = await store.setTolovFakt(row.id, { ...req.body, paid_by: user.login });
    res.json({ ok: true, data });
  } catch (e) { res.status(500).json({ ok:false, error:e.message }); }
});

router.delete('/:id', authMiddleware, async (req, res) => {
  try {
    const user = await currentUser(req);
    const row = await store.getTolovById(req.params.id);
    if (!row) return res.status(404).json({ ok:false, error:'Topilmadi' });
    if (!can(user, row.obyekt, 'tolov_edit')) return res.status(403).json({ ok:false, error:"O'chirish: ruxsat yo'q" });
    await store.deleteTolovReja(row.id);
    res.json({ ok: true });
  } catch (e) { res.status(500).json({ ok:false, error:e.message }); }
});

module.exports = router;
