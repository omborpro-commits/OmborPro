const express = require('express');
const router = express.Router();
const store = require('../store');
const log = require('../utils/logger')('prorab');
const { parolTekshir } = require('../utils/parol');
const { authMiddleware } = require('../middleware/auth');
const { query } = require('../database/ulanish');
const { uid } = require('../database/yordamchi');

// Parol tekshiruvi (bcrypt + eski ochiq-matn uchun lazy migration)
function verifyPass(user, pass) {
  return parolTekshir(pass, user.pass, (hash) => store.updateUserPassHash(user.login, hash));
}

function parseAllowedObyekt(obyekt) {
  let allowed = obyekt || 'Barchasi';
  if (typeof allowed === 'string') {
    try { allowed = JSON.parse(allowed); } catch (e) { allowed = [allowed]; }
  }
  if (!Array.isArray(allowed)) allowed = [allowed];
  if (!allowed.length) allowed = ['Barchasi'];
  return allowed;
}

function hasAnyObjectPerm(user, action) {
  if (!user || !action) return false;
  if (['admin', 'owner', 'prorab'].includes(user.role)) return true;
  const allowed = parseAllowedObyekt(user.obyekt);
  if (allowed.includes('Barchasi') && store.hasPerm(user, 'Barchasi', action)) return true;
  return allowed.some((obyekt) => store.hasPerm(user, obyekt, action));
}

async function resolveProrab(token) {
  if (!token || typeof token !== 'string' || token.length < 16) return null;
  const user = await store.getUserByWorkerToken(token);
  if (!user) return null;
  if (user.active === false) return null;
  if (user.role === 'prorab') return user;
  if (!hasAnyObjectPerm(user, 'rasxot_approve')) return null;
  return user;
}

router.post('/login', async (req, res) => {
  try {
    const { token, pass } = req.body || {};
    const user = await resolveProrab(token);
    if (!user) return res.status(401).json({ ok: false, error: 'Notogri yoki eskirgan havola' });
    if (!await verifyPass(user, pass)) {
      return res.status(401).json({ ok: false, error: 'Parol notogri' });
    }
    res.json({ ok: true, user: { login: user.login, obyekt: user.obyekt || 'Barchasi' } });
  } catch (e) {
    log.error('prorab login failed', { error: e.message });
    res.status(500).json({ ok: false, error: e.message });
  }
});

router.get('/me', async (req, res) => {
  try {
    const user = await resolveProrab(req.query.token);
    if (!user) return res.status(401).json({ ok: false, error: 'Notogri havola' });
    const obyekt = parseAllowedObyekt(user.obyekt);
    res.json({ ok: true, user: { login: user.login, obyekt } });
  } catch (e) {
    res.status(500).json({ ok: false, error: e.message });
  }
});

router.get('/rasxot', async (req, res) => {
  try {
    const user = await resolveProrab(req.query.token);
    if (!user) return res.status(401).json({ ok: false, error: 'Notogri havola' });
    const allowed = parseAllowedObyekt(user.obyekt);

    const all = await store.getRasxotRequests({ status: req.query.status || 'pending' });
    const filtered = allowed.includes('Barchasi')
      ? all
      : all.filter(r => allowed.includes(r.obyekt));
    res.json({ ok: true, data: filtered });
  } catch (e) {
    log.error('prorab list rasxot failed', { error: e.message });
    res.status(500).json({ ok: false, error: e.message });
  }
});

router.post('/rasxot/:id/approve', async (req, res) => {
  try {
    const { token, pass, ish_turi } = req.body || {};
    const user = await resolveProrab(token);
    if (!user) return res.status(401).json({ ok: false, error: 'Notogri havola' });
    if (!await verifyPass(user, pass)) {
      return res.status(401).json({ ok: false, error: 'Parol notogri' });
    }
    const rxr = await store.getRasxotById(req.params.id);
    if (!rxr) return res.status(404).json({ ok: false, error: 'Rasxot topilmadi' });
    if (!store.hasPerm(user, rxr.obyekt, 'rasxot_approve')) {
      return res.status(403).json({ ok: false, error: 'Ruxsat yoq' });
    }
    const data = await store.approveRasxotRequest(req.params.id, user.login, ish_turi || null);
    res.json({ ok: true, data });
  } catch (e) {
    log.error('prorab approve failed', { error: e.message, id: req.params.id });
    res.status(400).json({ ok: false, error: e.message });
  }
});

router.post('/rasxot/:id/reject', async (req, res) => {
  try {
    const { token, pass, reason } = req.body || {};
    const user = await resolveProrab(token);
    if (!user) return res.status(401).json({ ok: false, error: 'Notogri havola' });
    if (!await verifyPass(user, pass)) {
      return res.status(401).json({ ok: false, error: 'Parol notogri' });
    }
    const rxr = await store.getRasxotById(req.params.id);
    if (!rxr) return res.status(404).json({ ok: false, error: 'Rasxot topilmadi' });
    if (!store.hasPerm(user, rxr.obyekt, 'rasxot_approve')) {
      return res.status(403).json({ ok: false, error: 'Ruxsat yoq' });
    }
    const data = await store.rejectRasxotRequest(req.params.id, user.login, reason);
    res.json({ ok: true, data });
  } catch (e) {
    log.error('prorab reject failed', { error: e.message, id: req.params.id });
    res.status(400).json({ ok: false, error: e.message });
  }
});

// ───────────── ABYOM (prorab token orqali) ─────────────

router.get('/abyom', async (req, res) => {
  try {
    const user = await resolveProrab(req.query.token);
    if (!user) return res.status(401).json({ ok: false, error: 'Notogri havola' });
    const allowed = parseAllowedObyekt(user.obyekt);
    const filter = {};
    if (req.query.status) filter.status = req.query.status;
    const all = await store.getAbyomList(filter);
    const data = allowed.includes('Barchasi') ? all : all.filter(a => allowed.includes(a.obyekt));
    res.json({ ok: true, data });
  } catch (e) {
    log.error('prorab list abyom failed', { error: e.message });
    res.status(500).json({ ok: false, error: e.message });
  }
});

// Abyom ichidagi materiallar (brigada o'sha joylarda olgan jurnal Chiqimlari)
router.get('/abyom/:id/materials', async (req, res) => {
  try {
    const user = await resolveProrab(req.query.token);
    if (!user) return res.status(401).json({ ok: false, error: 'Notogri havola' });
    const avg = await store.getAbyomById(req.params.id);
    if (!avg) return res.status(404).json({ ok: false, error: 'Abyom topilmadi' });
    const jurnal = await store.getJurnal();
    const katalog = await store.getKatalog();
    const olvOf = (nom) => { const k = katalog.find(x => x.nom === nom); return k ? (k.olv || '') : ''; };
    const lineSet = new Set((Array.isArray(avg.lines) ? avg.lines : []).map(l => [l.blok, l.qavat].filter(Boolean).join('/')));
    const map = {};
    for (const j of jurnal) {
      if (j.tur !== 'Chiqim') continue;
      if (store.clean(j.tomon || '') !== store.clean(avg.brigada_name || '')) continue;
      if (avg.obyekt && j.obyekt !== avg.obyekt) continue;
      const lok = [j.blok, j.qavat].filter(Boolean).join('/');
      if (lineSet.size && lok && !lineSet.has(lok)) continue;
      const nom = j.mahsulot || ''; if (!nom) continue;
      if (!map[nom]) map[nom] = { mahsulot: nom, olv: olvOf(nom), miqdor: 0, summa: 0 };
      map[nom].miqdor += Number(j.miqdor) || 0;
      map[nom].summa += Number(j.summa) || (Number(j.miqdor) * Number(j.narx)) || 0;
    }
    res.json({ ok: true, data: Object.values(map) });
  } catch (e) {
    res.status(500).json({ ok: false, error: e.message });
  }
});

router.post('/abyom/:id/approve', async (req, res) => {
  try {
    const { token, pass } = req.body || {};
    const user = await resolveProrab(token);
    if (!user) return res.status(401).json({ ok: false, error: 'Notogri havola' });
    if (!await verifyPass(user, pass)) return res.status(401).json({ ok: false, error: 'Parol notogri' });
    const data = await store.approveAbyom(req.params.id, user.login);
    res.json({ ok: true, data });
  } catch (e) {
    res.status(400).json({ ok: false, error: e.message });
  }
});

router.post('/abyom/:id/reject', async (req, res) => {
  try {
    const { token, pass, reason } = req.body || {};
    const user = await resolveProrab(token);
    if (!user) return res.status(401).json({ ok: false, error: 'Notogri havola' });
    if (!await verifyPass(user, pass)) return res.status(401).json({ ok: false, error: 'Parol notogri' });
    const data = await store.rejectAbyom(req.params.id, user.login, reason);
    res.json({ ok: true, data });
  } catch (e) {
    res.status(400).json({ ok: false, error: e.message });
  }
});

// ═════════════════════════════════════════════════════════════
//  PRORAB JURNALI (yo'naltirish jurnali) — JWT, asosiy ilova
//  Faqat chiqim. jurnal-1 ga jurnal_id orqali havola; narx takrorlanmaydi.
// ═════════════════════════════════════════════════════════════
// Faqat abyomchi (brigada) rasxotlari: transfer (obyektdan-obyektga) va vozvrat KIRMAYDI.
// Rasxot belgisi — izoh "Rasxot <id>" (approveRasxotRequest yozadi) yoki tomon brigadaga teng.
const CHIQIM_FILTER = `j.tur = 'Chiqim' AND (
      COALESCE(j.izoh,'') LIKE 'Rasxot %'
      OR EXISTS (SELECT 1 FROM brigades b WHERE LOWER(TRIM(b.name)) = LOWER(TRIM(COALESCE(j.tomon,''))))
    )`;

async function requireJurnalPerm(req, res, next) {
  const u = req.user || {};
  if (['admin', 'owner', 'prorab'].includes(u.role)) return next();
  const user = await store.getUser(u.login);
  const obyekt = req.body?.obyekt || req.query?.obyekt || '';
  if (user && store.hasPerm(user, obyekt, 'prorab_jurnal')) return next();
  return res.status(403).json({ ok: false, error: "Prorab jurnali: ruxsat yo'q" });
}

// GET /api/prorab/ish-turlari — ish turlari ro'yxati (prorab dropdown uchun)
router.get('/ish-turlari', authMiddleware, requireJurnalPerm, async (req, res) => {
  try {
    const r = await query('SELECT id, nom, parent_id FROM ish_turlari WHERE active=true ORDER BY nom');
    res.json({ ok: true, data: r.rows });
  } catch (e) {
    res.status(500).json({ ok: false, error: e.message });
  }
});

// GET /api/prorab/jurnal/pending?obyekt= — hali ishga yo'naltirilmagan chiqimlar
router.get('/jurnal/pending', authMiddleware, requireJurnalPerm, async (req, res) => {
  try {
    const { obyekt } = req.query;
    if (!obyekt) return res.status(400).json({ ok: false, error: 'obyekt kerak' });
    const r = await query(`
      SELECT j.id, j.sana, j.mahsulot, j.miqdor, j.narx, j.summa, j.tomon,
             j.blok, j.qavat, j.ish_turi, j.abyom_id, j.nakladnoy_no, j.nakladnoy_id
      FROM jurnal j
      WHERE ${CHIQIM_FILTER} AND j.obyekt=$1
        AND NOT EXISTS (SELECT 1 FROM prorab_jurnal p WHERE p.jurnal_id=j.id)
      ORDER BY j.sana DESC, j.created_at DESC
      LIMIT 2000
    `, [obyekt]);
    res.json({ ok: true, data: r.rows });
  } catch (e) {
    log.error('prorab jurnal pending', { error: e.message });
    res.status(500).json({ ok: false, error: e.message });
  }
});

// POST /api/prorab/jurnal/assign — chiqimni ishga yo'naltirish
// body: { jurnal_id, ish_turi, izoh }
router.post('/jurnal/assign', authMiddleware, requireJurnalPerm, async (req, res) => {
  try {
    const { jurnal_id, ish_turi, izoh } = req.body;
    if (!jurnal_id || !ish_turi) return res.status(400).json({ ok: false, error: 'jurnal_id va ish_turi kerak' });
    const j = (await query('SELECT * FROM jurnal WHERE id=$1', [jurnal_id])).rows[0];
    if (!j) return res.status(404).json({ ok: false, error: 'Jurnal qatori topilmadi' });
    const id = uid('PRJ');
    const r = await query(`
      INSERT INTO prorab_jurnal(id,jurnal_id,abyom_id,obyekt,blok,qavat,mahsulot,miqdor,olv,ish_turi,status,izoh,prorab_login,prorab_at,created_at)
      VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,'yonaltirildi',$11,$12,NOW(),NOW())
      ON CONFLICT (jurnal_id) DO UPDATE SET ish_turi=EXCLUDED.ish_turi, izoh=EXCLUDED.izoh, prorab_login=EXCLUDED.prorab_login, prorab_at=NOW()
      RETURNING *
    `, [id, jurnal_id, j.abyom_id || null, j.obyekt, j.blok || null, j.qavat || null, j.mahsulot,
        j.miqdor, j.olv || null, ish_turi, izoh || null, req.user.login]);
    // jurnal-1 ni ham moslashtiramiz (tahlil/M-29 izchil bo'lsin)
    await query('UPDATE jurnal SET ish_turi=$1 WHERE id=$2', [ish_turi, jurnal_id]);
    res.json({ ok: true, data: r.rows[0] });
  } catch (e) {
    log.error('prorab jurnal assign', { error: e.message });
    res.status(500).json({ ok: false, error: e.message });
  }
});

// GET /api/prorab/jurnal?obyekt= — yo'naltirilgan chiqimlar (daraxt uchun)
router.get('/jurnal', authMiddleware, requireJurnalPerm, async (req, res) => {
  try {
    const { obyekt } = req.query;
    if (!obyekt) return res.status(400).json({ ok: false, error: 'obyekt kerak' });
    const r = await query(`
      SELECT p.*, j.sana, j.narx, j.summa, j.tomon, j.nakladnoy_no, j.nakladnoy_id
      FROM prorab_jurnal p
      LEFT JOIN jurnal j ON j.id = p.jurnal_id
      WHERE p.obyekt=$1
      ORDER BY p.blok NULLS FIRST, p.qavat NULLS FIRST, p.ish_turi, p.mahsulot
    `, [obyekt]);
    res.json({ ok: true, data: r.rows });
  } catch (e) {
    res.status(500).json({ ok: false, error: e.message });
  }
});

// PUT /api/prorab/jurnal/:id — ish_turi/izoh o'zgartirish
router.put('/jurnal/:id', authMiddleware, requireJurnalPerm, async (req, res) => {
  try {
    const { ish_turi, izoh } = req.body;
    const fields = [], vals = []; let i = 1;
    if (ish_turi !== undefined) { fields.push(`ish_turi=$${i++}`); vals.push(ish_turi); }
    if (izoh !== undefined) { fields.push(`izoh=$${i++}`); vals.push(izoh || null); }
    if (!fields.length) return res.status(400).json({ ok: false, error: "O'zgartirish yo'q" });
    fields.push(`prorab_login=$${i++}`); vals.push(req.user.login);
    fields.push(`prorab_at=NOW()`);
    vals.push(req.params.id);
    const r = await query(`UPDATE prorab_jurnal SET ${fields.join(',')} WHERE id=$${i} RETURNING *`, vals);
    if (!r.rows[0]) return res.status(404).json({ ok: false, error: 'Topilmadi' });
    if (ish_turi !== undefined && r.rows[0].jurnal_id) {
      await query('UPDATE jurnal SET ish_turi=$1 WHERE id=$2', [ish_turi, r.rows[0].jurnal_id]);
    }
    res.json({ ok: true, data: r.rows[0] });
  } catch (e) {
    res.status(500).json({ ok: false, error: e.message });
  }
});

// DELETE /api/prorab/jurnal/:id — yo'naltirishni bekor qilish (chiqim pending ga qaytadi)
router.delete('/jurnal/:id', authMiddleware, requireJurnalPerm, async (req, res) => {
  try {
    await query('DELETE FROM prorab_jurnal WHERE id=$1', [req.params.id]);
    res.json({ ok: true });
  } catch (e) {
    res.status(500).json({ ok: false, error: e.message });
  }
});

// GET /api/prorab/jurnal/timeline?obyekt=&mahsulot=[&blok=&qavat=]
// Menyu-menyu detal: mahsulotning kirim + chiqim tarixi (qachon keldi / qachon chiqdi)
router.get('/jurnal/timeline', authMiddleware, requireJurnalPerm, async (req, res) => {
  try {
    const { obyekt, mahsulot, blok, qavat } = req.query;
    if (!obyekt || !mahsulot) return res.status(400).json({ ok: false, error: 'obyekt va mahsulot kerak' });
    let sql = `SELECT id, sana, tur, miqdor, narx, summa, tomon, blok, qavat, ish_turi,
                      nakladnoy_no, nakladnoy_id, nakladnoy_img, abyom_id, operator
               FROM jurnal WHERE obyekt=$1 AND mahsulot=$2`;
    const params = [obyekt, mahsulot]; let i = 3;
    if (blok)  { sql += ` AND blok=$${i++}`;  params.push(blok); }
    if (qavat) { sql += ` AND qavat=$${i++}`; params.push(qavat); }
    sql += ' ORDER BY sana ASC, created_at ASC LIMIT 1000';
    const rows = (await query(sql, params)).rows;
    const kirim = rows.filter(r => r.tur === 'Kirim');
    const chiqim = rows.filter(r => r.tur !== 'Kirim' && r.tur !== 'Vozvrat');
    res.json({ ok: true, data: { kirim, chiqim, all: rows } });
  } catch (e) {
    res.status(500).json({ ok: false, error: e.message });
  }
});

module.exports = router;
