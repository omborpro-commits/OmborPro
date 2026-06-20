/**
 * Rasxot routes — Skladchi rasxot yaratadi, Prorab tasdiqlaydi
 * Brigada CRUD ham shu yerda
 */
const router = require('express').Router();
const { authMiddleware, adminOnly } = require('../middleware/auth');
const store = require('../store');
const storage = require('../utils/storage');
const log = require('../utils/logger')('rasxot');

// ── Permission helpers ──
function requirePerm(action) {
  return (req, res, next) => {
    const obyekt = req.body?.obyekt || req.query?.obyekt || '';
    if (!store.hasPerm(req.user, obyekt, action)) {
      return res.status(403).json({ ok: false, error: `"${action}" ruxsati yo'q` });
    }
    next();
  };
}

// ───────────────── BRIGADES ─────────────────

// GET /api/rasxot/brigades?obyekt=X
router.get('/brigades', authMiddleware, async (req, res) => {
  try {
    const data = await store.getBrigades({ obyekt: req.query.obyekt });
    res.json({ ok: true, data });
  } catch (e) {
    log.error('getBrigades failed', { error: e.message });
    res.status(500).json({ ok: false, error: e.message });
  }
});

// GET /api/rasxot/brigades/:id
router.get('/brigades/:id', authMiddleware, async (req, res) => {
  try {
    const data = await store.getBrigadeById(req.params.id);
    if (!data) return res.status(404).json({ ok: false, error: 'Brigada topilmadi' });
    res.json({ ok: true, data });
  } catch (e) {
    res.status(500).json({ ok: false, error: e.message });
  }
});

// POST /api/rasxot/brigades — yangi brigada qo'shish
router.post('/brigades', authMiddleware, requirePerm('abyomchi_create'), async (req, res) => {
  try {
    const { name, phone, obyekt, izoh } = req.body;
    if (!name || !name.trim()) return res.status(400).json({ ok: false, error: 'Brigada nomi kerak' });
    const data = await store.upsertBrigade({ name, phone, obyekt, izoh });
    res.json({ ok: true, data });
  } catch (e) {
    log.error('upsertBrigade failed', { error: e.message });
    res.status(500).json({ ok: false, error: e.message });
  }
});

// PUT /api/rasxot/brigades/:id — brigada tahrirlash
router.put('/brigades/:id', authMiddleware, requirePerm('abyomchi_edit'), async (req, res) => {
  try {
    const { name, phone, obyekt, izoh } = req.body;
    const data = await store.upsertBrigade({ id: req.params.id, name, phone, obyekt, izoh });
    res.json({ ok: true, data });
  } catch (e) {
    res.status(500).json({ ok: false, error: e.message });
  }
});

// DELETE /api/rasxot/brigades/:id
router.delete('/brigades/:id', authMiddleware, requirePerm('abyomchi_delete'), async (req, res) => {
  try {
    await store.deleteBrigade(req.params.id);
    res.json({ ok: true });
  } catch (e) {
    res.status(500).json({ ok: false, error: e.message });
  }
});

// POST /api/rasxot/brigades/:id/token — abyom havola tokenini olish/yaratish
router.post('/brigades/:id/token', authMiddleware, requirePerm('abyomchi_edit'), async (req, res) => {
  try {
    const token = await store.ensureBrigadeToken(req.params.id);
    res.json({ ok: true, token });
  } catch (e) {
    res.status(500).json({ ok: false, error: e.message });
  }
});

// ───────────────── BRIGADE PAYMENTS ─────────────────

// GET /api/rasxot/payments?brigada_id=&obyekt=&tur=&dan=&gacha=
router.get('/payments', authMiddleware, async (req, res) => {
  try {
    const filter = {};
    if (req.query.brigada_id) filter.brigada_id = req.query.brigada_id;
    if (req.query.obyekt) filter.obyekt = req.query.obyekt;
    if (req.query.tur) filter.tur = req.query.tur;
    if (req.query.dan) filter.dan = req.query.dan;
    if (req.query.gacha) filter.gacha = req.query.gacha;
    const data = await store.getBrigadePayments(filter);
    res.json({ ok: true, data });
  } catch (e) {
    log.error('getBrigadePayments failed', { error: e.message });
    res.status(500).json({ ok: false, error: e.message });
  }
});

// POST /api/rasxot/payments
router.post('/payments', authMiddleware, async (req, res) => {
  try {
    const { brigada_id, brigada_name, obyekt, blok, qavat, tur, summa, sana, izoh, image_base64 } = req.body || {};
    if (!brigada_name && !brigada_id) return res.status(400).json({ ok: false, error: 'Brigada kerak' });
    if (!summa || Number(summa) <= 0) return res.status(400).json({ ok: false, error: 'Summa kerak' });

    let finalName = brigada_name || '';
    if (brigada_id && !finalName) {
      const brg = await store.getBrigadeById(brigada_id);
      if (brg) finalName = brg.name;
    }

    let image_url = null;
    if (image_base64) {
      try {
        const saved = await storage.saveImage({ kind: 'nakladnoy', base64: image_base64, prefix: 'abyom' });
        image_url = saved.url;
      } catch (imgErr) {
        log.warn('abyom rasm saqlanmadi', { error: imgErr.message });
      }
    }

    const data = await store.createBrigadePayment({
      brigada_id: brigada_id || null, brigada_name: finalName, obyekt: obyekt || '',
      blok: blok || null, qavat: qavat || null, tur: tur || 'oylik', summa, sana: sana || '', izoh: izoh || '',
      image_url, operator: req.user.login
    });
    res.json({ ok: true, data });
  } catch (e) {
    log.error('createBrigadePayment failed', { error: e.message });
    res.status(500).json({ ok: false, error: e.message });
  }
});

// PUT /api/rasxot/payments/:id
router.put('/payments/:id', authMiddleware, async (req, res) => {
  try {
    const { brigada_id, brigada_name, obyekt, blok, qavat, tur, summa, sana, izoh, image_base64 } = req.body || {};
    const upd = {};
    if (brigada_id !== undefined) upd.brigada_id = brigada_id || null;
    if (brigada_name !== undefined) upd.brigada_name = brigada_name;
    if (obyekt !== undefined) upd.obyekt = obyekt;
    if (blok !== undefined) upd.blok = blok || null;
    if (qavat !== undefined) upd.qavat = qavat || null;
    if (tur !== undefined) upd.tur = tur;
    if (summa !== undefined) upd.summa = summa;
    if (sana !== undefined) upd.sana = sana;
    if (izoh !== undefined) upd.izoh = izoh;
    if (image_base64) {
      try {
        const saved = await storage.saveImage({ kind: 'nakladnoy', base64: image_base64, prefix: 'abyom' });
        upd.image_url = saved.url;
      } catch (imgErr) { log.warn('abyom rasm saqlanmadi', { error: imgErr.message }); }
    }
    const data = await store.updateBrigadePayment(req.params.id, upd);
    res.json({ ok: true, data });
  } catch (e) {
    log.error('updateBrigadePayment failed', { error: e.message });
    res.status(500).json({ ok: false, error: e.message });
  }
});

// DELETE /api/rasxot/payments/:id
router.delete('/payments/:id', authMiddleware, async (req, res) => {
  try {
    await store.deleteBrigadePayment(req.params.id);
    res.json({ ok: true });
  } catch (e) {
    log.error('deleteBrigadePayment failed', { error: e.message });
    res.status(500).json({ ok: false, error: e.message });
  }
});

// ───────────────── RASXOT REQUESTS ─────────────────

// GET /api/rasxot?status=pending|approved|rejected&obyekt=X
router.get('/', authMiddleware, async (req, res) => {
  try {
    const filter = {};
    if (req.query.status) filter.status = req.query.status;
    if (req.query.obyekt) filter.obyekt = req.query.obyekt;

    // Oddiy user faqat o'z yaratganlarini ko'radi (yoki prorab bo'lsa, hammasini)
    const user = req.user;
    const isAdmin = ['admin', 'owner'].includes(user.role);
    const canApprove = store.hasPerm(user, req.query.obyekt || '', 'rasxot_approve');
    const canCreate = store.hasPerm(user, req.query.obyekt || '', 'rasxot_create');

    if (!isAdmin && !canApprove && !canCreate) {
      return res.json({ ok: true, data: [] });
    }

    // Agar faqat create ruxsati bor — o'zinikini ko'rsatamiz
    if (!isAdmin && !canApprove && canCreate) {
      filter.skladchi_login = user.login;
    }

    const data = await store.getRasxotRequests(filter);
    res.json({ ok: true, data });
  } catch (e) {
    log.error('getRasxotRequests failed', { error: e.message });
    res.status(500).json({ ok: false, error: e.message });
  }
});

// GET /api/rasxot/:id
router.get('/:id', authMiddleware, async (req, res) => {
  try {
    const data = await store.getRasxotById(req.params.id);
    if (!data) return res.status(404).json({ ok: false, error: 'Rasxot topilmadi' });
    res.json({ ok: true, data });
  } catch (e) {
    res.status(500).json({ ok: false, error: e.message });
  }
});

// POST /api/rasxot — skladchi yangi rasxot yaratadi
router.post('/', authMiddleware, requirePerm('rasxot_create'), async (req, res) => {
  try {
    const { brigada_id, brigada_name, obyekt, items, izoh } = req.body;
    if (!brigada_name && !brigada_id) {
      return res.status(400).json({ ok: false, error: 'Brigada tanlash kerak' });
    }
    if (!items || !Array.isArray(items) || items.length === 0) {
      return res.status(400).json({ ok: false, error: 'Kamida 1 ta mahsulot kerak' });
    }

    // Har item uchun qoldiq validatsiya
    const jurnal = await store.getJurnal();
    const qoldiq = await store.computeQoldiq(jurnal, obyekt);
    for (const item of items) {
      const nom = store.clean(item.mahsulot);
      const miqdor = Number(item.miqdor) || 0;
      const mavjud = qoldiq[nom]?.qoldiq || 0;
      if (miqdor > mavjud) {
        return res.status(400).json({
          ok: false,
          error: `"${nom}" uchun qoldiq yetmaydi. So'ralgan: ${miqdor}, Mavjud: ${mavjud}`
        });
      }
    }

    // Brigada nomini aniqlash
    let finalBrigadaName = brigada_name || '';
    if (brigada_id && !finalBrigadaName) {
      const brg = await store.getBrigadeById(brigada_id);
      if (brg) finalBrigadaName = brg.name;
    }

    const { blok, qavat, padez } = req.body;
    let { ish_turi } = req.body;

    // PTO: brigada biriktirilgan bo'lsa — faqat o'z bosqich/joyiga ruxsat + bosqichni avto-belgilash
    try {
      const { query } = require('../database/ulanish');
      const asgs = (await query(
        'SELECT * FROM pto_assignments WHERE active=true AND obyekt=$1 AND brigada_name=$2',
        [obyekt, finalBrigadaName]
      )).rows;
      if (asgs.length) {
        const match = asgs.find(a =>
          (!a.blok  || a.blok  === (blok  || '')) &&
          (!a.qavat || a.qavat === (qavat || '')) &&
          (!ish_turi || a.bosqich === ish_turi)
        );
        if (!match) {
          return res.status(403).json({ ok: false,
            error: `"${finalBrigadaName}" brigadasi ${blok || obyekt}${qavat ? '/' + qavat : ''} uchun biriktirilmagan. PTO → Taqsimlash da biriktiring.` });
        }
        if (!ish_turi) ish_turi = match.bosqich; // bosqichni avto-belgilash
      }
    } catch (_e) { /* assignment jadvali bo'lmasa oqim buzilmasin */ }

    // Limit tekshiruvi (har item uchun)
    try {
      const ptoRoutes = require('./pto');
      for (const item of items) {
        const limCheck = await ptoRoutes.checkLimit(obyekt, blok || null, store.clean(item.mahsulot), Number(item.miqdor), { qavat: qavat || null, bosqich: ish_turi || null });
        if (limCheck && limCheck.oshdi && !item.limit_sabab) {
          return res.status(409).json({
            ok: false, limitWarning: true,
            mahsulot: limCheck.mahsulot, limit: limCheck.limit,
            ishlatilgan: limCheck.ishlatilgan, qoladi: limCheck.qoladi,
            error: `Limit oshmoqda: ${limCheck.mahsulot} uchun qolgan: ${limCheck.qoladi}. limit_sabab yuboring.`
          });
        }
      }
    } catch (_e) { /* limit xato bo'lsa o'tkazib yuborish */ }

    const rasxot = await store.createRasxotRequest({
      brigada_id,
      brigada_name: finalBrigadaName,
      obyekt,
      skladchi_login: req.user.login,
      items,
      izoh,
      blok: blok || null,
      qavat: qavat || null,
      padez: padez || null,
      ish_turi: ish_turi || null
    });

    // Auto-approve: agar obyekt'da prorab tasdiq talab qilinmasa
    const cfg = await store.getObyektConfig(obyekt);
    if (cfg && cfg.require_prorab_approval === false) {
      log.info('Auto-approve rasxot (prorab approval off)', { id: rasxot.id, obyekt });
      try {
        // PTO tasdiq ham kerak bo'lsa — pto_kutilmoqda statusiga o'tkazish
        if (cfg.require_pto_approval) {
          const { query } = require('../database/ulanish');
          await query(`UPDATE rasxot_requests SET status='pto_kutilmoqda', prorab_login=$1, prorab_at=NOW() WHERE id=$2`,
            ['system', rasxot.id]);
          return res.json({ ok: true, data: { ...rasxot, status: 'pto_kutilmoqda' }, autoApproved: false, waitingPto: true });
        }
        const approved = await store.approveRasxotRequest(rasxot.id, 'system');
        return res.json({ ok: true, data: approved, autoApproved: true });
      } catch (approveErr) {
        log.error('Auto-approve failed', { error: approveErr.message, id: rasxot.id });
      }
    }

    res.json({ ok: true, data: rasxot });
  } catch (e) {
    log.error('createRasxot failed', { error: e.message, stack: e.stack });
    res.status(500).json({ ok: false, error: e.message });
  }
});

// POST /api/rasxot/:id/approve — prorab tasdiqlaydi
router.post('/:id/approve', authMiddleware, async (req, res) => {
  try {
    const rxr = await store.getRasxotById(req.params.id);
    if (!rxr) return res.status(404).json({ ok: false, error: 'Rasxot topilmadi' });

    if (!store.hasPerm(req.user, rxr.obyekt, 'rasxot_approve')) {
      return res.status(403).json({ ok: false, error: 'Rasxot tasdiqlash ruxsati yo\'q' });
    }

    // PTO tasdig'i kerakmi?
    const cfg = await store.getObyektConfig(rxr.obyekt);
    if (cfg && cfg.require_pto_approval) {
      const { query } = require('../database/ulanish');
      await query(`UPDATE rasxot_requests SET status='pto_kutilmoqda', prorab_login=$1, prorab_at=NOW() WHERE id=$2`,
        [req.user.login, req.params.id]);
      log.info('Rasxot prorab approved, waiting PTO', { id: req.params.id, prorab: req.user.login });
      return res.json({ ok: true, data: { ...rxr, status: 'pto_kutilmoqda' }, waitingPto: true });
    }

    const { ish_turi } = req.body || {};
    const data = await store.approveRasxotRequest(req.params.id, req.user.login, ish_turi || null);
    log.info('Rasxot approved', { id: req.params.id, prorab: req.user.login, jurnalIds: data.jurnal_ids });
    res.json({ ok: true, data });
  } catch (e) {
    log.error('approveRasxot failed', { error: e.message, id: req.params.id });
    res.status(400).json({ ok: false, error: e.message });
  }
});

// POST /api/rasxot/:id/pto-approve — PTO tasdiqlaydi
router.post('/:id/pto-approve', authMiddleware, async (req, res) => {
  try {
    const rxr = await store.getRasxotById(req.params.id);
    if (!rxr) return res.status(404).json({ ok: false, error: 'Rasxot topilmadi' });

    const ptoUser = await store.getUser(req.user.login);
    if (!store.hasPerm(ptoUser || req.user, rxr.obyekt, 'pto_approve')) {
      return res.status(403).json({ ok: false, error: 'PTO tasdiqlash ruxsati yo\'q' });
    }
    if (rxr.status !== 'pto_kutilmoqda') {
      return res.status(400).json({ ok: false, error: `Rasxot holati: ${rxr.status}. PTO tasdiqi faqat "pto_kutilmoqda" holatda` });
    }

    // PTO belgilash + jurnal yozuvlarini yaratish
    const { query } = require('../database/ulanish');
    await query(`UPDATE rasxot_requests SET pto_login=$1, pto_at=NOW() WHERE id=$2`, [req.user.login, req.params.id]);
    const data = await store.approveRasxotRequest(req.params.id, rxr.prorab_login || req.user.login);
    log.info('Rasxot PTO approved', { id: req.params.id, pto: req.user.login });
    res.json({ ok: true, data });
  } catch (e) {
    log.error('ptoApproveRasxot failed', { error: e.message, id: req.params.id });
    res.status(400).json({ ok: false, error: e.message });
  }
});

// POST /api/rasxot/:id/pto-reject — PTO rad etadi
router.post('/:id/pto-reject', authMiddleware, async (req, res) => {
  try {
    const rxr = await store.getRasxotById(req.params.id);
    if (!rxr) return res.status(404).json({ ok: false, error: 'Rasxot topilmadi' });

    const ptoUser = await store.getUser(req.user.login);
    if (!store.hasPerm(ptoUser || req.user, rxr.obyekt, 'pto_approve')) {
      return res.status(403).json({ ok: false, error: 'PTO tasdiqlash ruxsati yo\'q' });
    }

    const { reason } = req.body;
    const data = await store.rejectRasxotRequest(req.params.id, req.user.login, reason);
    log.info('Rasxot PTO rejected', { id: req.params.id, pto: req.user.login, reason });
    res.json({ ok: true, data });
  } catch (e) {
    log.error('ptoRejectRasxot failed', { error: e.message, id: req.params.id });
    res.status(400).json({ ok: false, error: e.message });
  }
});

// POST /api/rasxot/:id/reject — prorab rad etadi
router.post('/:id/reject', authMiddleware, async (req, res) => {
  try {
    const rxr = await store.getRasxotById(req.params.id);
    if (!rxr) return res.status(404).json({ ok: false, error: 'Rasxot topilmadi' });

    if (!store.hasPerm(req.user, rxr.obyekt, 'rasxot_approve')) {
      return res.status(403).json({ ok: false, error: 'Rasxot rad etish ruxsati yo\'q' });
    }

    const { reason } = req.body;
    const data = await store.rejectRasxotRequest(req.params.id, req.user.login, reason);
    log.info('Rasxot rejected', { id: req.params.id, prorab: req.user.login, reason });
    res.json({ ok: true, data });
  } catch (e) {
    log.error('rejectRasxot failed', { error: e.message, id: req.params.id });
    res.status(400).json({ ok: false, error: e.message });
  }
});

module.exports = router;
