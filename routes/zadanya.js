/**
 * Zadanyalar — obyekt bo'yicha sanali topshiriqlar.
 * Har zadanya aniq ijrochiga (foydalanuvchi yoki abyomchi-brigada) + ish turiga biriktiriladi.
 * Boshliq / prorab / PTO izoh (kament) yoza oladi.
 */
const express = require('express');
const router = express.Router();
const store = require('../store');
const log = require('../utils/logger')('zadanya');
const { authMiddleware } = require('../middleware/auth');

const COMMENT_ROLES = ['admin', 'owner', 'boshliq', 'prorab', 'pto'];
const ASSIGNABLE_ROLES = ['prorab', 'skladchi', 'snabjenec'];

// Joriy foydalanuvchining to'liq yozuvini oladi (ruxsat tekshirish uchun)
async function currentUser(req) {
  const u = req.user || {};
  if (['admin', 'owner'].includes(u.role)) return { login: u.login, role: u.role };
  const full = await store.getUser(u.login);
  return full || { login: u.login, role: u.role };
}

function can(user, obyekt, action) {
  if (!user) return false;
  if (['admin', 'owner'].includes(user.role)) return true;
  return store.hasPerm(user, obyekt || '', action);
}

// ── Ro'yxat (kalendar) ──
// GET /api/zadanya?obyekt=&oy=YYYY-MM[&assignee_login=&brigada_id=]
router.get('/', authMiddleware, async (req, res) => {
  try {
    const user = await currentUser(req);
    const { obyekt, oy, assignee_login, brigada_id } = req.query;
    if (!can(user, obyekt, 'zadanya_view')) {
      return res.status(403).json({ ok: false, error: "Zadanyalar: ruxsat yo'q" });
    }
    const data = await store.getZadanyalar({ obyekt, oy, assignee_login, brigada_id });
    res.json({ ok: true, data });
  } catch (e) {
    log.error('zadanya list', { error: e.message });
    res.status(500).json({ ok: false, error: e.message });
  }
});

// ── Forma uchun meta: tayinlanadigan foydalanuvchilar + brigadalar ──
// GET /api/zadanya/meta?obyekt=
router.get('/meta', authMiddleware, async (req, res) => {
  try {
    const user = await currentUser(req);
    const { obyekt } = req.query;
    if (!can(user, obyekt, 'zadanya_view')) {
      return res.status(403).json({ ok: false, error: "Ruxsat yo'q" });
    }
    const usersMap = await store.getUsers();
    const users = Object.values(usersMap)
      .filter(u => u.active !== false && ASSIGNABLE_ROLES.includes(u.role))
      .map(u => ({ login: u.login, role: u.role, full_name: u.full_name || u.login }));
    const brigades = (await store.getBrigades(obyekt ? { obyekt } : undefined))
      .map(b => ({ id: b.id, name: b.name }));
    res.json({ ok: true, data: { users, brigades } });
  } catch (e) {
    log.error('zadanya meta', { error: e.message });
    res.status(500).json({ ok: false, error: e.message });
  }
});

// ── Bitta zadanya + izohlar ──
router.get('/:id', authMiddleware, async (req, res) => {
  try {
    const user = await currentUser(req);
    const z = await store.getZadanyaById(req.params.id);
    if (!z) return res.status(404).json({ ok: false, error: 'Zadanya topilmadi' });
    if (!can(user, z.obyekt, 'zadanya_view')) {
      return res.status(403).json({ ok: false, error: "Ruxsat yo'q" });
    }
    const comments = await store.getZadanyaComments(z.id);
    res.json({ ok: true, data: { ...z, comments } });
  } catch (e) {
    res.status(500).json({ ok: false, error: e.message });
  }
});

// ── Yaratish ──
router.post('/', authMiddleware, async (req, res) => {
  try {
    const user = await currentUser(req);
    const body = req.body || {};
    if (!body.obyekt) return res.status(400).json({ ok: false, error: 'obyekt kerak' });
    if (!can(user, body.obyekt, 'zadanya_create')) {
      return res.status(403).json({ ok: false, error: "Zadanya yaratish: ruxsat yo'q" });
    }
    const z = await store.createZadanya({ ...body, created_by: user.login });
    res.json({ ok: true, data: z });
  } catch (e) {
    log.error('zadanya create', { error: e.message });
    res.status(500).json({ ok: false, error: e.message });
  }
});

// ── Tahrirlash ──
router.put('/:id', authMiddleware, async (req, res) => {
  try {
    const user = await currentUser(req);
    const z = await store.getZadanyaById(req.params.id);
    if (!z) return res.status(404).json({ ok: false, error: 'Zadanya topilmadi' });
    if (!can(user, z.obyekt, 'zadanya_edit')) {
      return res.status(403).json({ ok: false, error: "Tahrirlash: ruxsat yo'q" });
    }
    const data = await store.updateZadanya(z.id, req.body || {});
    res.json({ ok: true, data });
  } catch (e) {
    res.status(500).json({ ok: false, error: e.message });
  }
});

// ── Status o'zgartirish (ijrochi yoki zadanya_edit) ──
router.patch('/:id/status', authMiddleware, async (req, res) => {
  try {
    const user = await currentUser(req);
    const { status } = req.body || {};
    const allowed = ['rejada', 'jarayonda', 'bajarildi'];
    if (!allowed.includes(status)) return res.status(400).json({ ok: false, error: 'Notogri status' });
    const z = await store.getZadanyaById(req.params.id);
    if (!z) return res.status(404).json({ ok: false, error: 'Zadanya topilmadi' });
    const isAssignee = z.assignee_login && z.assignee_login === user.login;
    if (!isAssignee && !can(user, z.obyekt, 'zadanya_edit')) {
      return res.status(403).json({ ok: false, error: "Status: ruxsat yo'q" });
    }
    const data = await store.setZadanyaStatus(z.id, status);
    res.json({ ok: true, data });
  } catch (e) {
    res.status(500).json({ ok: false, error: e.message });
  }
});

// ── O'chirish ──
router.delete('/:id', authMiddleware, async (req, res) => {
  try {
    const user = await currentUser(req);
    const z = await store.getZadanyaById(req.params.id);
    if (!z) return res.status(404).json({ ok: false, error: 'Zadanya topilmadi' });
    if (!can(user, z.obyekt, 'zadanya_delete')) {
      return res.status(403).json({ ok: false, error: "O'chirish: ruxsat yo'q" });
    }
    await store.deleteZadanya(z.id);
    res.json({ ok: true });
  } catch (e) {
    res.status(500).json({ ok: false, error: e.message });
  }
});

// ── Izohlar ──
router.get('/:id/comments', authMiddleware, async (req, res) => {
  try {
    const user = await currentUser(req);
    const z = await store.getZadanyaById(req.params.id);
    if (!z) return res.status(404).json({ ok: false, error: 'Zadanya topilmadi' });
    if (!can(user, z.obyekt, 'zadanya_view')) {
      return res.status(403).json({ ok: false, error: "Ruxsat yo'q" });
    }
    const data = await store.getZadanyaComments(z.id);
    res.json({ ok: true, data });
  } catch (e) {
    res.status(500).json({ ok: false, error: e.message });
  }
});

router.post('/:id/comments', authMiddleware, async (req, res) => {
  try {
    const user = await currentUser(req);
    const z = await store.getZadanyaById(req.params.id);
    if (!z) return res.status(404).json({ ok: false, error: 'Zadanya topilmadi' });
    const allowedByRole = COMMENT_ROLES.includes(user.role);
    if (!allowedByRole && !can(user, z.obyekt, 'zadanya_comment')) {
      return res.status(403).json({ ok: false, error: "Izoh yozish: ruxsat yo'q" });
    }
    const matn = (req.body?.matn || '').trim();
    if (!matn) return res.status(400).json({ ok: false, error: 'Izoh matni kerak' });
    const data = await store.addZadanyaComment(z.id, user.login, user.role, matn);
    res.json({ ok: true, data });
  } catch (e) {
    log.error('zadanya comment', { error: e.message });
    res.status(500).json({ ok: false, error: e.message });
  }
});

module.exports = router;
