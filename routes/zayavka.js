/**
 * Zayavka — buyurtmalar (pending → keldi/kelmadi)
 */
const router = require('express').Router();
const { authMiddleware } = require('../middleware/auth');
const store = require('../store');
const storage = require('../utils/storage');
const log = require('../utils/logger')('routes:zayavka');

// GET /api/zayavka?status=pending&obyekt=...&accepted=false
router.get('/', authMiddleware, async (req, res) => {
  try {
    const { status, obyekt, accepted } = req.query || {};
    const filter = { status, obyekt };
    if (accepted === 'false') filter.accepted = false;
    if (accepted === 'true')  filter.accepted = true;
    const rows = await store.getZayavka(filter);
    res.json({ ok: true, data: rows });
  } catch (e) {
    log.error('list failed', { error: e.message });
    res.status(500).json({ ok: false, error: e.message });
  }
});

// POST /api/zayavka — Yangi zayavka berish (canAccessKirimChiqim ruxsati kerak)
router.post('/', authMiddleware, async (req, res) => {
  try {
    // Ruxsat tekshiruvi: admin/owner doim, boshqalar can_access_kirim_chiqim bilan
    const role = req.user.role;
    if (role !== 'admin' && role !== 'owner') {
      const dbUser = await store.getUser(req.user.login);
      if (!store.hasPerm(dbUser, req.body?.obyekt || '', 'zayavka_create')) {
        return res.status(403).json({ ok: false, error: 'Zayavka berish huquqi yo\'q' });
      }
    }

    const body = req.body || {};
    if (!body.mahsulot || !body.miqdor) {
      return res.status(400).json({ ok: false, error: 'mahsulot va miqdor kerak' });
    }
    const row = await store.addZayavka({
      sana: body.sana,
      mahsulot: body.mahsulot,
      miqdor: body.miqdor,
      olv: body.olv,
      obyekt: body.obyekt,
      tomon: body.tomon,
      izoh: body.izoh,
      status: body.status || 'pending',
      operator: req.user.login,
      image_path: body.image_path || null,
      schot_id: body.schot_id || null,
      schot_nomi: body.schot_nomi || ''
    });
    log.info('Zayavka added', { id: row.id, by: req.user.login });
    res.json({ ok: true, data: row });
  } catch (e) {
    log.error('add failed', { error: e.message });
    res.status(500).json({ ok: false, error: e.message });
  }
});

// POST /api/zayavka/upload-image — mahsulot rasmini LOCAL storage'ga saqlaydi (Telegramsiz).
// Rasm vaqtinchalik: mahsulot skladga kirim bo'lgach avtomatik o'chiriladi (accept oqimida).
router.post('/upload-image', authMiddleware, async (req, res) => {
  try {
    const { image_base64 } = req.body || {};
    if (!image_base64) return res.status(400).json({ ok: false, error: 'Rasm kerak' });
    const { url } = await storage.saveImage({ kind: 'zayavka', base64: image_base64, prefix: 'zayavka' });
    res.json({ ok: true, url });
  } catch (e) {
    log.error('zayavka image upload failed', { error: e.message });
    res.status(400).json({ ok: false, error: e.message });
  }
});

// PUT /api/zayavka/:id — to'liq tahrirlash
router.put('/:id', authMiddleware, async (req, res) => {
  try {
    const row = await store.updateZayavka(req.params.id, req.body || {});
    if (!row) return res.status(404).json({ ok: false, error: 'Topilmadi' });
    log.info('Zayavka updated', { id: req.params.id, by: req.user.login });
    res.json({ ok: true, data: row });
  } catch (e) {
    log.error('update failed', { error: e.message });
    res.status(500).json({ ok: false, error: e.message });
  }
});

// PATCH /api/zayavka/:id/status — keldi/kelmadi/pending
router.patch('/:id/status', authMiddleware, async (req, res) => {
  try {
    const { status } = req.body || {};
    if (!['pending','keldi','kelmadi'].includes(status)) {
      return res.status(400).json({ ok: false, error: 'status: pending|keldi|kelmadi' });
    }
    const row = await store.setZayavkaStatus(req.params.id, status, req.user.login);
    if (!row) return res.status(404).json({ ok: false, error: 'Topilmadi' });
    log.info('Zayavka status changed', { id: req.params.id, status, by: req.user.login });
    res.json({ ok: true, data: row });
  } catch (e) {
    log.error('status failed', { error: e.message });
    res.status(500).json({ ok: false, error: e.message });
  }
});

// Bot module (avto-notify uchun) — circular qilmaslik uchun lazy require
function botMod() { try { return require('../bot'); } catch { return null; } }

// PATCH /api/zayavka/:id/assign — snabjenec'ga biriktirish (admin/owner/tartiblovchi)
router.patch('/:id/assign', authMiddleware, async (req, res) => {
  try {
    const role = req.user.role;
    // Admin/Owner yoki "canAssignZayavka" ruxsatiga ega foydalanuvchi
    const dbUser = await store.getUser(req.user.login);
    const canAssign = ['admin','owner'].includes(role) || !!dbUser?.can_assign_zayavka || store.hasPerm(dbUser, req.body?.obyekt || '', 'zayavka_assign');
    if (!canAssign) {
      return res.status(403).json({ ok: false, error: 'Ruxsat yo\'q' });
    }
    const { assignedTo, assignmentGroup } = req.body || {};
    // null = biriktirishni bekor qilish
    const row = await store.updateZayavka(req.params.id, {
      assigned_to: assignedTo || null,
      assigned_at: assignedTo ? new Date() : null,
      assignment_group: assignedTo ? (assignmentGroup || null) : null
    });
    if (!row) return res.status(404).json({ ok: false, error: 'Topilmadi' });
    log.info('Zayavka assigned', { id: req.params.id, to: assignedTo, by: req.user.login });

    // Avto-notify: agar biriktirilgan snabjenec'da telegram_id bo'lsa — TG'ga yuborish
    if (assignedTo) {
      const b = botMod();
      if (b && b.notifyAssignment) {
        // Background — javobni kutmaymiz
        b.notifyAssignment(assignedTo, [row]).then(r => {
          if (!r.ok) log.warn('Auto-notify skip', { to: assignedTo, error: r.error });
          else log.info('Auto-notified', { to: assignedTo, id: row.id });
        }).catch(e => log.error('Auto-notify err', { error: e.message }));
      }
    }
    res.json({ ok: true, data: row });
  } catch (e) {
    log.error('assign failed', { error: e.message });
    res.status(500).json({ ok: false, error: e.message });
  }
});

// POST /api/zayavka/notify — bir nechta zayavkani TG bot orqali snabjenec'ga yuborish
// Body: { ids: [...] } yoki { assignedTo, ids: [...] }
router.post('/notify', authMiddleware, async (req, res) => {
  try {
    const role = req.user.role;
    const dbUser = await store.getUser(req.user.login);
    const canAssign = ['admin','owner'].includes(role) || !!dbUser?.can_assign_zayavka || store.hasPerm(dbUser, req.body?.obyekt || '', 'zayavka_assign');
    if (!canAssign) return res.status(403).json({ ok: false, error: 'Ruxsat yo\'q' });

    const { ids } = req.body || {};
    if (!Array.isArray(ids) || !ids.length) {
      return res.status(400).json({ ok: false, error: 'ids massivi kerak' });
    }
    const all = await store.getZayavka();
    const rows = all.filter(z => ids.includes(z.id));
    if (!rows.length) return res.status(404).json({ ok: false, error: 'Zayavkalar topilmadi' });

    // Snabjenec bo'yicha guruhlash
    const byUser = new Map();
    for (const r of rows) {
      if (!r.assigned_to) continue;
      if (!byUser.has(r.assigned_to)) byUser.set(r.assigned_to, []);
      byUser.get(r.assigned_to).push(r);
    }
    if (!byUser.size) return res.status(400).json({ ok: false, error: 'Hech kimga biriktirilmagan' });

    const b = botMod();
    if (!b || !b.notifyAssignment) return res.status(500).json({ ok: false, error: 'Bot module yo\'q' });

    const results = [];
    for (const [login, list] of byUser.entries()) {
      const r = await b.notifyAssignment(login, list);
      results.push({ login, count: list.length, ok: r.ok, error: r.error });
    }

    const okCount = results.filter(r => r.ok).length;
    log.info('Manual notify', { by: req.user.login, sent: okCount, total: results.length });
    res.json({ ok: true, data: { sent: okCount, results } });
  } catch (e) {
    log.error('notify failed', { error: e.message });
    res.status(500).json({ ok: false, error: e.message });
  }
});

// POST /api/zayavka/accept — Skladchi tanlangan zayavkalarni omborga prixod qiladi
// Body: { sana, tomon, izoh, items: [{ id, narx }, ...] }
//   items[] tartibi — modaldagi tartiblangan ko'rinish
router.post('/accept', authMiddleware, async (req, res) => {
  try {
    // Ruxsat tekshiruvi: admin/owner doim, boshqalar can_access_kirim_chiqim bilan
    const role = req.user.role;
    let allowedObyekt = ['Barchasi'];
    if (role !== 'admin' && role !== 'owner') {
      const dbUser = await store.getUser(req.user.login);
      if (!store.hasPerm(dbUser, req.body?.obyekt || '', 'zayavka_create')) {
        return res.status(403).json({ ok: false, error: 'Kirim/Chiqim huquqi yo\'q' });
      }
      allowedObyekt = dbUser.obyekt || 'Barchasi';
      if (typeof allowedObyekt === 'string') {
        try { allowedObyekt = JSON.parse(allowedObyekt); } catch { allowedObyekt = [allowedObyekt]; }
      }
      if (!Array.isArray(allowedObyekt)) allowedObyekt = [allowedObyekt];
      if (!allowedObyekt.length) allowedObyekt = ['Barchasi'];
    }

    const { sana, tomon, izoh, items, telegram_msg_link } = req.body || {};
    if (!Array.isArray(items) || items.length === 0) {
      return res.status(400).json({ ok: false, error: 'Mahsulotlar tanlanmagan' });
    }

    // Barcha zayavkalarni avval olib, validatsiya qilamiz
    const all = await store.getZayavka();
    const byId = {};
    all.forEach(z => { byId[z.id] = z; });

    for (const it of items) {
      const z = byId[it.id];
      if (!z) return res.status(404).json({ ok: false, error: `Zayavka topilmadi: ${it.id}` });

      // Obyekt bo'yicha ruxsat: admin/owner yoki userda 'Barchasi' yoki shu obyekt bo'lishi kerak
      if (role !== 'admin' && role !== 'owner' && !allowedObyekt.includes('Barchasi') && !allowedObyekt.includes(z.obyekt)) {
        return res.status(403).json({ ok: false, error: `Bu obyekt uchun ruxsat yo'q: ${z.obyekt}` });
      }

      if (z.accepted_at) return res.status(400).json({ ok: false, error: `Zayavka allaqachon qabul qilingan: ${z.mahsulot}` });
      if (z.status === 'kelmadi') return res.status(400).json({ ok: false, error: `'Kelmadi' statusdagi zayavkani qabul qilib bo'lmaydi: ${z.mahsulot}` });
      const narx = Number(it.narx);
      if (!isFinite(narx) || narx < 0) {
        return res.status(400).json({ ok: false, error: `Narx noto'g'ri: ${z.mahsulot}` });
      }
    }

    const operator = req.user.login;
    const useSana = sana || store.dateUz();
    const created = [];

    // Har bir item uchun: jurnalga kirim qo'shish + zayavkani belgilash
    for (const it of items) {
      const z = byId[it.id];
      const narx = Number(it.narx);
      const miqdor = Number(z.miqdor) || 0;
      const summa = +(miqdor * narx).toFixed(2);

      const izohParts = [];
      if (izoh) izohParts.push(izoh);
      izohParts.push(`Zayavka: ${z.id}`);
      if (telegram_msg_link) izohParts.push(`[Foto: ${telegram_msg_link}]`);

      const jurnalRow = await store.addJurnalEntry({
        sana: useSana,
        tur: 'Kirim',
        mahsulot: z.mahsulot,
        miqdor,
        narx,
        summa,
        tomon: tomon || z.tomon || '',
        obyekt: z.obyekt,
        izoh: izohParts.join(' '),
        operator
      });

      await store.updateZayavka(z.id, {
        accepted_by: operator,
        accepted_at: new Date(),
        kirim_id: jurnalRow.id
      });

      // Kirim bo'ldi → vaqtinchalik mahsulot rasmini o'chiramiz
      if (z.image_path) {
        try { await storage.deleteImage(z.image_path); }
        catch (e) { log.warn('temp rasm o\'chmadi', { id: z.id, error: e.message }); }
      }

      created.push({ zayavkaId: z.id, kirimId: jurnalRow.id });
    }

    log.info('Zayavkalar qabul qilindi', { count: items.length, by: operator });
    res.json({ ok: true, data: { count: items.length, items: created } });
  } catch (e) {
    log.error('accept failed', { error: e.message, stack: e.stack });
    res.status(500).json({ ok: false, error: e.message });
  }
});

// DELETE /api/zayavka/:id
router.delete('/:id', authMiddleware, async (req, res) => {
  try {
    await store.deleteZayavka(req.params.id);
    log.info('Zayavka deleted', { id: req.params.id, by: req.user.login });
    res.json({ ok: true });
  } catch (e) {
    log.error('delete failed', { error: e.message });
    res.status(500).json({ ok: false, error: e.message });
  }
});

module.exports = router;
