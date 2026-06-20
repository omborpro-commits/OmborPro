/**
 * PTO routes — Ishlab chiqarish-texnik bo'limi
 * Normalar, Limitlar, Ish hajmlari, M-29 hisobot, Tahlil
 */
const router = require('express').Router();
const { authMiddleware } = require('../middleware/auth');
const store = require('../store');
const { query } = require('../database/ulanish');
const { uid } = require('../database/yordamchi');
const log = require('../utils/logger')('pto');

// ── Auth + perm helper ──
async function loadPtoUser(req, res, next) {
  if (req.user.role === 'admin' || req.user.role === 'owner') { req.ptoUser = req.user; return next(); }
  const user = await store.getUser(req.user.login);
  if (!user) return res.status(403).json({ ok: false, error: 'Foydalanuvchi topilmadi' });
  req.ptoUser = user;
  next();
}

function requirePtoPerm(action) {
  return async (req, res, next) => {
    if (!req.ptoUser) {
      if (req.user.role === 'admin' || req.user.role === 'owner') return next();
      const user = await store.getUser(req.user.login);
      if (!user) return res.status(403).json({ ok: false, error: 'Foydalanuvchi topilmadi' });
      req.ptoUser = user;
    }
    const obyekt = req.body?.obyekt || req.query?.obyekt || '';
    if (!store.hasPerm(req.ptoUser, obyekt, action)) {
      return res.status(403).json({ ok: false, error: `PTO: "${action}" ruxsati yo'q` });
    }
    next();
  };
}

// ─────────────────────────────────────────────────────────────
// LIMIT TEKSHIRUVI — journal.js va rasxot.js ham ishlatadi
// ─────────────────────────────────────────────────────────────

/**
 * Obyekt/blok/mahsulot uchun aktiv limit(lar)ni tekshiradi.
 * @returns {object|null} {oshdi:true, limitId, limit, ishlatilgan, qoladi, mahsulot} yoki null
 */
async function checkLimit(obyekt, blok, mahsulot, yangiMiqdor, opts) {
  if (!obyekt || !mahsulot || !yangiMiqdor) return null;
  const qavat   = (opts && opts.qavat)   || '';
  const bosqich = (opts && opts.bosqich) || '';
  const today = new Date().toISOString().slice(0, 10); // 'YYYY-MM-DD'

  // Eng aniq limitni tanlaymiz: bosqich > qavat > blok bo'yicha (NULL = umumiy)
  const limitsRes = await query(`
    SELECT * FROM pto_limits
    WHERE active = true AND obyekt = $1 AND mahsulot = $2
      AND (sana_dan IS NULL OR sana_dan = '' OR sana_dan <= $3)
      AND (sana_gacha IS NULL OR sana_gacha = '' OR sana_gacha >= $3)
      AND (blok IS NULL OR blok = '' OR blok = $4)
      AND (qavat IS NULL OR qavat = '' OR qavat = $5)
      AND (bosqich IS NULL OR bosqich = '' OR bosqich = $6)
    ORDER BY (bosqich IS NOT NULL AND bosqich <> '') DESC,
             (qavat IS NOT NULL AND qavat <> '') DESC,
             (blok IS NOT NULL AND blok <> '') DESC
    LIMIT 1
  `, [obyekt, mahsulot, today, blok || '', qavat, bosqich]);

  if (!limitsRes.rows.length) return null;
  const lim = limitsRes.rows[0];

  // Shu davr ichida sarflangan miqdor (faqat Chiqim, Rasxot chiqimlari) — limit doirasida
  let whereClause = `WHERE tur NOT IN ('Kirim','Vozvrat') AND obyekt = $1 AND mahsulot = $2`;
  const params = [obyekt, mahsulot];
  let pi = 3;
  if (lim.sana_dan) { whereClause += ` AND sana >= $${pi++}`; params.push(lim.sana_dan); }
  if (lim.sana_gacha) { whereClause += ` AND sana <= $${pi++}`; params.push(lim.sana_gacha); }
  if (lim.blok) { whereClause += ` AND blok = $${pi++}`; params.push(lim.blok); }
  if (lim.qavat) { whereClause += ` AND qavat = $${pi++}`; params.push(lim.qavat); }
  if (lim.bosqich) { whereClause += ` AND ish_turi = $${pi++}`; params.push(lim.bosqich); }

  const faktRes = await query(`SELECT COALESCE(SUM(miqdor),0) AS jami FROM jurnal ${whereClause}`, params);
  const ishlatilgan = parseFloat(faktRes.rows[0]?.jami || 0);
  const limitMiqdor = parseFloat(lim.limit_miqdor);

  if (ishlatilgan + parseFloat(yangiMiqdor) > limitMiqdor) {
    return {
      oshdi: true,
      limitId: lim.id,
      mahsulot,
      limit: limitMiqdor,
      ishlatilgan,
      qoladi: Math.max(0, limitMiqdor - ishlatilgan)
    };
  }
  return null;
}

module.exports.checkLimit = checkLimit;

// ─────────────────────────────────────────────────────────────
// ISH TURLARI (Normalar katalogi)
// ─────────────────────────────────────────────────────────────

router.get('/ish-turlari', authMiddleware, loadPtoUser, requirePtoPerm('pto_view'), async (req, res) => {
  try {
    const r = await query('SELECT * FROM ish_turlari ORDER BY nom');
    res.json({ ok: true, data: r.rows });
  } catch (e) {
    log.error('getIshTurlari', { error: e.message });
    res.status(500).json({ ok: false, error: e.message });
  }
});

router.post('/ish-turlari', authMiddleware, loadPtoUser, requirePtoPerm('pto_create'), async (req, res) => {
  try {
    const { nom, birlik, normalar, izoh, parent_id } = req.body;
    if (!nom || !nom.trim()) return res.status(400).json({ ok: false, error: 'Ish turi nomi kerak' });
    const id = uid('ISH');
    const r = await query(`
      INSERT INTO ish_turlari (id, nom, birlik, normalar, izoh, parent_id, created_at, updated_at)
      VALUES ($1,$2,$3,$4::jsonb,$5,$6,NOW(),NOW()) RETURNING *
    `, [id, nom.trim(), birlik || 'm2', JSON.stringify(normalar || []), izoh || null, parent_id || null]);
    res.json({ ok: true, data: r.rows[0] });
  } catch (e) {
    log.error('createIshTuri', { error: e.message });
    res.status(500).json({ ok: false, error: e.message });
  }
});

router.put('/ish-turlari/:id', authMiddleware, loadPtoUser, requirePtoPerm('pto_edit'), async (req, res) => {
  try {
    const { nom, birlik, normalar, izoh, active, parent_id } = req.body;
    const fields = [], vals = [];
    let i = 1;
    if (nom !== undefined) { fields.push(`nom=$${i++}`); vals.push(nom); }
    if (birlik !== undefined) { fields.push(`birlik=$${i++}`); vals.push(birlik); }
    if (normalar !== undefined) { fields.push(`normalar=$${i++}::jsonb`); vals.push(JSON.stringify(normalar)); }
    if (izoh !== undefined) { fields.push(`izoh=$${i++}`); vals.push(izoh); }
    if (active !== undefined) { fields.push(`active=$${i++}`); vals.push(active); }
    if (parent_id !== undefined) { fields.push(`parent_id=$${i++}`); vals.push(parent_id || null); }
    if (!fields.length) return res.status(400).json({ ok: false, error: "O'zgartirish yo'q" });
    fields.push(`updated_at=NOW()`);
    vals.push(req.params.id);
    const r = await query(`UPDATE ish_turlari SET ${fields.join(',')} WHERE id=$${i} RETURNING *`, vals);
    if (!r.rows[0]) return res.status(404).json({ ok: false, error: 'Topilmadi' });
    res.json({ ok: true, data: r.rows[0] });
  } catch (e) {
    res.status(500).json({ ok: false, error: e.message });
  }
});

router.delete('/ish-turlari/:id', authMiddleware, loadPtoUser, requirePtoPerm('pto_delete'), async (req, res) => {
  try {
    await query(`DELETE FROM ish_turlari WHERE id=$1`, [req.params.id]);
    res.json({ ok: true });
  } catch (e) {
    res.status(500).json({ ok: false, error: e.message });
  }
});

// ─────────────────────────────────────────────────────────────
// LIMITLAR
// ─────────────────────────────────────────────────────────────

router.get('/limits', authMiddleware, loadPtoUser, requirePtoPerm('pto_view'), async (req, res) => {
  try {
    const { obyekt } = req.query;
    let sql = 'SELECT * FROM pto_limits';
    const params = [];
    if (obyekt) { sql += ' WHERE obyekt=$1'; params.push(obyekt); }
    sql += ' ORDER BY obyekt, blok NULLS FIRST, mahsulot';
    const r = await query(sql, params);
    res.json({ ok: true, data: r.rows });
  } catch (e) {
    res.status(500).json({ ok: false, error: e.message });
  }
});

router.post('/limits', authMiddleware, loadPtoUser, requirePtoPerm('pto_create'), async (req, res) => {
  try {
    const { obyekt, blok, qavat, bosqich, mahsulot, limit_miqdor, sana_dan, sana_gacha, izoh } = req.body;
    if (!obyekt || !mahsulot || !limit_miqdor) {
      return res.status(400).json({ ok: false, error: 'Obyekt, mahsulot va limit miqdori kerak' });
    }
    const id = uid('LIM');
    const r = await query(`
      INSERT INTO pto_limits (id, obyekt, blok, qavat, bosqich, mahsulot, limit_miqdor, sana_dan, sana_gacha, izoh, created_by, created_at, updated_at)
      VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,NOW(),NOW()) RETURNING *
    `, [id, obyekt, blok || null, qavat || null, bosqich || null, mahsulot, limit_miqdor, sana_dan || null, sana_gacha || null, izoh || null, req.user.login]);
    res.json({ ok: true, data: r.rows[0] });
  } catch (e) {
    res.status(500).json({ ok: false, error: e.message });
  }
});

router.put('/limits/:id', authMiddleware, loadPtoUser, requirePtoPerm('pto_edit'), async (req, res) => {
  try {
    const { obyekt, blok, qavat, bosqich, mahsulot, limit_miqdor, sana_dan, sana_gacha, izoh, active } = req.body;
    const fields = [], vals = [];
    let i = 1;
    if (obyekt !== undefined) { fields.push(`obyekt=$${i++}`); vals.push(obyekt); }
    if (blok !== undefined) { fields.push(`blok=$${i++}`); vals.push(blok || null); }
    if (qavat !== undefined) { fields.push(`qavat=$${i++}`); vals.push(qavat || null); }
    if (bosqich !== undefined) { fields.push(`bosqich=$${i++}`); vals.push(bosqich || null); }
    if (mahsulot !== undefined) { fields.push(`mahsulot=$${i++}`); vals.push(mahsulot); }
    if (limit_miqdor !== undefined) { fields.push(`limit_miqdor=$${i++}`); vals.push(limit_miqdor); }
    if (sana_dan !== undefined) { fields.push(`sana_dan=$${i++}`); vals.push(sana_dan || null); }
    if (sana_gacha !== undefined) { fields.push(`sana_gacha=$${i++}`); vals.push(sana_gacha || null); }
    if (izoh !== undefined) { fields.push(`izoh=$${i++}`); vals.push(izoh); }
    if (active !== undefined) { fields.push(`active=$${i++}`); vals.push(active); }
    if (!fields.length) return res.status(400).json({ ok: false, error: "O'zgartirish yo'q" });
    fields.push(`updated_at=NOW()`);
    vals.push(req.params.id);
    const r = await query(`UPDATE pto_limits SET ${fields.join(',')} WHERE id=$${i} RETURNING *`, vals);
    if (!r.rows[0]) return res.status(404).json({ ok: false, error: 'Topilmadi' });
    res.json({ ok: true, data: r.rows[0] });
  } catch (e) {
    res.status(500).json({ ok: false, error: e.message });
  }
});

router.delete('/limits/:id', authMiddleware, loadPtoUser, requirePtoPerm('pto_delete'), async (req, res) => {
  try {
    await query(`UPDATE pto_limits SET active=false, updated_at=NOW() WHERE id=$1`, [req.params.id]);
    res.json({ ok: true });
  } catch (e) {
    res.status(500).json({ ok: false, error: e.message });
  }
});

// ─────────────────────────────────────────────────────────────
// ISH HAJMLARI
// ─────────────────────────────────────────────────────────────

router.get('/hajmlar', authMiddleware, loadPtoUser, requirePtoPerm('pto_view'), async (req, res) => {
  try {
    const { oy, obyekt } = req.query;
    let sql = 'SELECT * FROM ish_hajmlari WHERE 1=1';
    const params = [];
    let i = 1;
    if (oy) { sql += ` AND oy=$${i++}`; params.push(oy); }
    if (obyekt) { sql += ` AND obyekt=$${i++}`; params.push(obyekt); }
    sql += ' ORDER BY oy DESC, obyekt, blok NULLS FIRST';
    const r = await query(sql, params);
    res.json({ ok: true, data: r.rows });
  } catch (e) {
    res.status(500).json({ ok: false, error: e.message });
  }
});

router.post('/hajmlar', authMiddleware, loadPtoUser, requirePtoPerm('pto_create'), async (req, res) => {
  try {
    const { oy, obyekt, blok, qavat, ish_turi_id, ish_turi_nom, hajm, izoh } = req.body;
    if (!oy || !obyekt || !hajm) {
      return res.status(400).json({ ok: false, error: 'Oy, obyekt va hajm kerak' });
    }
    const id = uid('HAJ');
    const r = await query(`
      INSERT INTO ish_hajmlari (id, oy, obyekt, blok, qavat, ish_turi_id, ish_turi_nom, hajm, izoh, operator, created_at)
      VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,NOW()) RETURNING *
    `, [id, oy, obyekt, blok || null, qavat || null, ish_turi_id || null, ish_turi_nom || null, hajm, izoh || null, req.user.login]);
    res.json({ ok: true, data: r.rows[0] });
  } catch (e) {
    res.status(500).json({ ok: false, error: e.message });
  }
});

router.put('/hajmlar/:id', authMiddleware, loadPtoUser, requirePtoPerm('pto_edit'), async (req, res) => {
  try {
    const { oy, obyekt, blok, qavat, ish_turi_id, ish_turi_nom, hajm, izoh } = req.body;
    const fields = [], vals = [];
    let i = 1;
    if (oy !== undefined) { fields.push(`oy=$${i++}`); vals.push(oy); }
    if (obyekt !== undefined) { fields.push(`obyekt=$${i++}`); vals.push(obyekt); }
    if (blok !== undefined) { fields.push(`blok=$${i++}`); vals.push(blok || null); }
    if (qavat !== undefined) { fields.push(`qavat=$${i++}`); vals.push(qavat || null); }
    if (ish_turi_id !== undefined) { fields.push(`ish_turi_id=$${i++}`); vals.push(ish_turi_id || null); }
    if (ish_turi_nom !== undefined) { fields.push(`ish_turi_nom=$${i++}`); vals.push(ish_turi_nom || null); }
    if (hajm !== undefined) { fields.push(`hajm=$${i++}`); vals.push(hajm); }
    if (izoh !== undefined) { fields.push(`izoh=$${i++}`); vals.push(izoh); }
    if (!fields.length) return res.status(400).json({ ok: false, error: "O'zgartirish yo'q" });
    vals.push(req.params.id);
    const r = await query(`UPDATE ish_hajmlari SET ${fields.join(',')} WHERE id=$${i} RETURNING *`, vals);
    if (!r.rows[0]) return res.status(404).json({ ok: false, error: 'Topilmadi' });
    res.json({ ok: true, data: r.rows[0] });
  } catch (e) {
    res.status(500).json({ ok: false, error: e.message });
  }
});

router.delete('/hajmlar/:id', authMiddleware, loadPtoUser, requirePtoPerm('pto_delete'), async (req, res) => {
  try {
    await query(`DELETE FROM ish_hajmlari WHERE id=$1`, [req.params.id]);
    res.json({ ok: true });
  } catch (e) {
    res.status(500).json({ ok: false, error: e.message });
  }
});

// ─────────────────────────────────────────────────────────────
// LIMIT STATUS (chiqim formasi uchun live tekshiruv)
// ─────────────────────────────────────────────────────────────

router.get('/limit-status', authMiddleware, async (req, res) => {
  try {
    const { obyekt, mahsulot, blok, qavat, bosqich, miqdor } = req.query;
    if (!obyekt || !mahsulot) return res.status(400).json({ ok: false, error: 'obyekt va mahsulot kerak' });
    const result = await checkLimit(obyekt, blok || null, mahsulot, parseFloat(miqdor || 0), { qavat, bosqich });
    res.json({ ok: true, data: result });
  } catch (e) {
    res.status(500).json({ ok: false, error: e.message });
  }
});

// ─────────────────────────────────────────────────────────────
// M-29 HISOBOTI
// ─────────────────────────────────────────────────────────────

router.get('/m29', authMiddleware, loadPtoUser, requirePtoPerm('pto_view'), async (req, res) => {
  try {
    const { obyekt, oy, blok } = req.query;
    if (!obyekt || !oy) return res.status(400).json({ ok: false, error: 'obyekt va oy kerak (masalan 2026-06)' });

    // Shu oy uchun ish hajmlari
    let hajmSql = 'SELECT * FROM ish_hajmlari WHERE obyekt=$1 AND oy=$2';
    const hajmParams = [obyekt, oy];
    if (blok) { hajmSql += ' AND blok=$3'; hajmParams.push(blok); }
    const hajmlar = (await query(hajmSql, hajmParams)).rows;

    // Ish turlari katalogi (normalar bilan)
    const ishTurlari = {};
    (await query('SELECT * FROM ish_turlari WHERE active=true')).rows.forEach(it => { ishTurlari[it.id] = it; });

    // Kerak: norma * hajm yig'indisi (mahsulot bo'yicha)
    const kerak = {}; // { mahsulot: { miqdor, birlik } }
    const hajmByIshTuri = {}; // { ish_turi_nom: total_hajm }
    for (const h of hajmlar) {
      const it = h.ish_turi_id ? ishTurlari[h.ish_turi_id] : null;
      const nom = h.ish_turi_nom || (it?.nom) || '—';
      hajmByIshTuri[nom] = (hajmByIshTuri[nom] || 0) + parseFloat(h.hajm || 0);
      if (it && Array.isArray(it.normalar)) {
        for (const n of it.normalar) {
          if (!n.mahsulot || !n.miqdor) continue;
          if (!kerak[n.mahsulot]) kerak[n.mahsulot] = { miqdor: 0, birlik: n.olv || '' };
          kerak[n.mahsulot].miqdor += parseFloat(h.hajm || 0) * parseFloat(n.miqdor || 0);
        }
      }
    }

    // Fakt: oy + obyekt + mahsulot bo'yicha Chiqim (Rasxot Chiqimlari ham)
    const oyPrefix = oy + '-'; // '2026-06-'
    let faktSql = `SELECT mahsulot, COALESCE(SUM(miqdor),0) AS jami FROM jurnal
      WHERE tur NOT IN ('Kirim','Vozvrat') AND obyekt=$1 AND sana LIKE $2`;
    const faktParams = [obyekt, oyPrefix + '%'];
    if (blok) { faktSql += ' AND blok=$3'; faktParams.push(blok); }
    faktSql += ' GROUP BY mahsulot';
    const faktRows = (await query(faktSql, faktParams)).rows;
    const fakt = {};
    faktRows.forEach(r => { fakt[r.mahsulot] = parseFloat(r.jami || 0); });

    // Limit oshgan chiqimlar
    let limSql = `SELECT sana, mahsulot, miqdor, limit_sabab, tomon, blok, qavat, ish_turi, operator
      FROM jurnal WHERE limit_sabab IS NOT NULL AND obyekt=$1 AND sana LIKE $2`;
    const limParams = [obyekt, oyPrefix + '%'];
    if (blok) { limSql += ' AND blok=$3'; limParams.push(blok); }
    limSql += ' ORDER BY sana DESC';
    const limitOshgan = (await query(limSql, limParams)).rows;

    // Natija: barcha mahsulotlar (kerak yoki fakt bo'lganlari)
    const allMahsulotlar = new Set([...Object.keys(kerak), ...Object.keys(fakt)]);
    const rows = [];
    for (const m of allMahsulotlar) {
      const k = kerak[m]?.miqdor || 0;
      const f = fakt[m] || 0;
      rows.push({
        mahsulot: m,
        birlik: kerak[m]?.birlik || '',
        kerak: k,
        fakt: f,
        farq: f - k,
        foiz: k > 0 ? Math.round((f / k) * 100) : (f > 0 ? 999 : 0),
        pererasxod: f > k
      });
    }
    rows.sort((a, b) => a.mahsulot.localeCompare(b.mahsulot));

    res.json({ ok: true, data: { rows, hajmByIshTuri, limitOshgan } });
  } catch (e) {
    log.error('m29', { error: e.message });
    res.status(500).json({ ok: false, error: e.message });
  }
});

// ─────────────────────────────────────────────────────────────
// TAHLIL — blok→qavat→brigada→ish_turi drilldown
// ─────────────────────────────────────────────────────────────

router.get('/tahlil', authMiddleware, loadPtoUser, requirePtoPerm('pto_view'), async (req, res) => {
  try {
    const { obyekt, blok, qavat, from, to, tomon, ish_turi } = req.query;
    if (!obyekt) return res.status(400).json({ ok: false, error: 'obyekt kerak' });

    let chiqimSql = `SELECT id, sana, mahsulot, miqdor, narx, summa, tomon, blok, qavat, ish_turi, limit_sabab, operator, tur
      FROM jurnal WHERE tur NOT IN ('Kirim','Vozvrat') AND obyekt=$1`;
    const chiqimParams = [obyekt];
    let ci = 2;
    if (blok) { chiqimSql += ` AND blok=$${ci++}`; chiqimParams.push(blok); }
    if (qavat) { chiqimSql += ` AND qavat=$${ci++}`; chiqimParams.push(qavat); }
    if (from) { chiqimSql += ` AND sana>=$${ci++}`; chiqimParams.push(from); }
    if (to) { chiqimSql += ` AND sana<=$${ci++}`; chiqimParams.push(to); }
    if (tomon) { chiqimSql += ` AND tomon ILIKE $${ci++}`; chiqimParams.push('%' + tomon + '%'); }
    if (ish_turi) { chiqimSql += ` AND ish_turi ILIKE $${ci++}`; chiqimParams.push('%' + ish_turi + '%'); }
    chiqimSql += ' ORDER BY sana DESC LIMIT 2000';
    const chiqimlar = (await query(chiqimSql, chiqimParams)).rows;

    // Kirimlar (manba tahlili)
    let kirimSql = `SELECT id, sana, mahsulot, miqdor, narx, summa, tomon, nakladnoy_no, nakladnoy_id, operator
      FROM jurnal WHERE tur='Kirim' AND obyekt=$1`;
    const kirimParams = [obyekt];
    let ki = 2;
    if (from) { kirimSql += ` AND sana>=$${ki++}`; kirimParams.push(from); }
    if (to) { kirimSql += ` AND sana<=$${ki++}`; kirimParams.push(to); }
    kirimSql += ' ORDER BY sana DESC LIMIT 1000';
    const kirimlar = (await query(kirimSql, kirimParams)).rows;

    // Blok bo'yicha guruh
    const bloklar = {};
    for (const c of chiqimlar) {
      const bKey = c.blok || '—';
      if (!bloklar[bKey]) bloklar[bKey] = { summa: 0, miqdorlar: {}, qavatlar: {}, brigada: {}, ish_turlari: {} };
      const b = bloklar[bKey];
      b.summa += parseFloat(c.summa || 0);
      b.miqdorlar[c.mahsulot] = (b.miqdorlar[c.mahsulot] || 0) + parseFloat(c.miqdor || 0);
      const qKey = c.qavat || '—';
      if (!b.qavatlar[qKey]) b.qavatlar[qKey] = { summa: 0 };
      b.qavatlar[qKey].summa += parseFloat(c.summa || 0);
      const tKey = c.tomon || '—';
      if (!b.brigada[tKey]) b.brigada[tKey] = { summa: 0, soni: 0 };
      b.brigada[tKey].summa += parseFloat(c.summa || 0);
      b.brigada[tKey].soni++;
      const iKey = c.ish_turi || '—';
      if (!b.ish_turlari[iKey]) b.ish_turlari[iKey] = { summa: 0 };
      b.ish_turlari[iKey].summa += parseFloat(c.summa || 0);
    }

    res.json({ ok: true, data: { chiqimlar, kirimlar, bloklar } });
  } catch (e) {
    log.error('tahlil', { error: e.message });
    res.status(500).json({ ok: false, error: e.message });
  }
});

// ─────────────────────────────────────────────────────────────
// SMETA DARAXTI — ierarxik byudjet (Obyekt → Blok → Qavat)
// ─────────────────────────────────────────────────────────────

// GET /api/pto/smeta-tree?obyekt=
// Qaytaradi: {blocks (konfig), smetaItems, chiqimRows}
router.get('/smeta-tree', authMiddleware, loadPtoUser, requirePtoPerm('pto_view'), async (req, res) => {
  const { obyekt } = req.query;
  if (!obyekt) return res.status(400).json({ ok: false, error: 'obyekt kerak' });
  try {
    const cfg = await store.hasPerm ? null : null; // faqat getObyektConfig kerak
    const { getObyektConfig } = require('../database/ruxsat');
    const cfgData = await getObyektConfig(obyekt);
    const blocks = (cfgData?.settings?.blocks) || [];

    const smetaItems = (await query(
      'SELECT * FROM pto_smeta WHERE obyekt=$1 ORDER BY blok NULLS FIRST, qavat NULLS FIRST, padez NULLS FIRST, mahsulot',
      [obyekt]
    )).rows;

    // Chiqim aggregatlari: har (blok, qavat, mahsulot) uchun fakt
    const chiqimRows = (await query(`
      SELECT COALESCE(blok,'') AS blok, COALESCE(qavat,'') AS qavat,
             mahsulot, SUM(miqdor) AS fakt
      FROM jurnal
      WHERE tur NOT IN ('Kirim','Vozvrat') AND obyekt=$1
      GROUP BY blok, qavat, mahsulot
    `, [obyekt])).rows;

    res.json({ ok: true, data: { blocks, smetaItems, chiqimRows } });
  } catch (e) {
    log.error('smetaTree', { error: e.message });
    res.status(500).json({ ok: false, error: e.message });
  }
});

// POST /api/pto/smeta
router.post('/smeta', authMiddleware, loadPtoUser, requirePtoPerm('pto_create'), async (req, res) => {
  const { obyekt, blok, qavat, padez, mahsulot, olv, miqdor, note, ish_turi, ish_turi_id, koeff, narx, kod } = req.body;
  if (!obyekt || !mahsulot) return res.status(400).json({ ok: false, error: 'Obyekt va mahsulot kerak' });
  try {
    const id = uid('SMT');
    const r = await query(`
      INSERT INTO pto_smeta(id,obyekt,blok,qavat,padez,mahsulot,olv,miqdor,note,ish_turi,ish_turi_id,koeff,narx,kod,created_by,created_at,updated_at)
      VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,NOW(),NOW()) RETURNING *
    `, [id, obyekt, blok||null, qavat||null, padez||null, mahsulot, olv||null, parseFloat(miqdor)||0, note||null,
        ish_turi||null, ish_turi_id||null, parseFloat(koeff)||1, narx!=null&&narx!==''?parseFloat(narx):null, kod||null, req.user.login]);
    res.json({ ok: true, data: r.rows[0] });
  } catch (e) {
    res.status(500).json({ ok: false, error: e.message });
  }
});

// PUT /api/pto/smeta/:id
router.put('/smeta/:id', authMiddleware, loadPtoUser, requirePtoPerm('pto_edit'), async (req, res) => {
  const { miqdor, olv, note, ish_turi, koeff, narx, kod } = req.body;
  const fields = [], vals = []; let i = 1;
  if (miqdor !== undefined) { fields.push(`miqdor=$${i++}`); vals.push(parseFloat(miqdor)||0); }
  if (olv    !== undefined) { fields.push(`olv=$${i++}`);    vals.push(olv||null); }
  if (note   !== undefined) { fields.push(`note=$${i++}`);   vals.push(note||null); }
  if (ish_turi !== undefined) { fields.push(`ish_turi=$${i++}`); vals.push(ish_turi||null); }
  if (koeff  !== undefined) { fields.push(`koeff=$${i++}`);  vals.push(parseFloat(koeff)||1); }
  if (narx   !== undefined) { fields.push(`narx=$${i++}`);   vals.push(narx!=null&&narx!==''?parseFloat(narx):null); }
  if (kod    !== undefined) { fields.push(`kod=$${i++}`);    vals.push(kod||null); }
  if (!fields.length) return res.status(400).json({ ok: false, error: "O'zgartirish yo'q" });
  fields.push(`updated_at=NOW()`);
  vals.push(req.params.id);
  try {
    const r = await query(`UPDATE pto_smeta SET ${fields.join(',')} WHERE id=$${i} RETURNING *`, vals);
    if (!r.rows[0]) return res.status(404).json({ ok: false, error: 'Topilmadi' });
    res.json({ ok: true, data: r.rows[0] });
  } catch (e) {
    res.status(500).json({ ok: false, error: e.message });
  }
});

// POST /api/pto/smeta/copy — bir joydagi smeta qatorlarini boshqa joyga ko'chirish
// body: { obyekt, fromBlok, fromQavat, toBlok, toQavat, ishTuri? }
router.post('/smeta/copy', authMiddleware, loadPtoUser, requirePtoPerm('pto_create'), async (req, res) => {
  const { obyekt, fromBlok, fromQavat, toBlok, toQavat, ishTuri } = req.body;
  if (!obyekt || !toBlok || !toQavat) return res.status(400).json({ ok: false, error: 'obyekt, toBlok va toQavat kerak' });
  try {
    let sql = `SELECT mahsulot, olv, miqdor, note, ish_turi, ish_turi_id, koeff, narx, kod
               FROM pto_smeta WHERE obyekt=$1 AND COALESCE(blok,'')=$2 AND COALESCE(qavat,'')=$3`;
    const params = [obyekt, fromBlok||'', fromQavat||''];
    if (ishTuri) { sql += ` AND ish_turi=$4`; params.push(ishTuri); }
    const src = (await query(sql, params)).rows;
    if (!src.length) return res.json({ ok: true, data: { copied: 0 } });
    let copied = 0;
    for (const s of src) {
      await query(`INSERT INTO pto_smeta(id,obyekt,blok,qavat,mahsulot,olv,miqdor,note,ish_turi,ish_turi_id,koeff,narx,kod,created_by,created_at,updated_at)
        VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,NOW(),NOW())`,
        [uid('SMT'), obyekt, toBlok, toQavat, s.mahsulot, s.olv, s.miqdor, s.note, s.ish_turi, s.ish_turi_id, s.koeff, s.narx, s.kod, req.user.login]);
      copied++;
    }
    res.json({ ok: true, data: { copied } });
  } catch (e) {
    log.error('smetaCopy', { error: e.message });
    res.status(500).json({ ok: false, error: e.message });
  }
});

// POST /api/pto/smeta/from-norma — ish turini qavatga biriktirib, norma×hajm bo'yicha materiallarni avto-yaratish
// body: { obyekt, blok, qavat, ish_turi_id, hajm }
router.post('/smeta/from-norma', authMiddleware, loadPtoUser, requirePtoPerm('pto_create'), async (req, res) => {
  const { obyekt, blok, qavat, ish_turi_id, hajm } = req.body;
  if (!obyekt || !ish_turi_id || !hajm) return res.status(400).json({ ok: false, error: 'obyekt, ish_turi_id va hajm kerak' });
  try {
    const it = (await query('SELECT * FROM ish_turlari WHERE id=$1', [ish_turi_id])).rows[0];
    if (!it) return res.status(404).json({ ok: false, error: 'Ish turi topilmadi' });
    const normalar = Array.isArray(it.normalar) ? it.normalar : [];
    if (!normalar.length) return res.json({ ok: true, data: { created: 0, ish_turi: it.nom } });
    const H = parseFloat(hajm) || 0;
    let created = 0;
    for (const n of normalar) {
      if (!n.mahsulot || !n.miqdor) continue;
      const koeff = parseFloat(n.koeff) || 1;
      const miqdor = parseFloat(n.miqdor) * H * koeff; // norma × hajm × chiqindi koeff
      await query(`INSERT INTO pto_smeta(id,obyekt,blok,qavat,mahsulot,olv,miqdor,ish_turi,ish_turi_id,koeff,created_by,created_at,updated_at)
        VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,NOW(),NOW())`,
        [uid('SMT'), obyekt, blok||null, qavat||null, n.mahsulot, n.olv||null, miqdor, it.nom, it.id, koeff, req.user.login]);
      created++;
    }
    res.json({ ok: true, data: { created, ish_turi: it.nom } });
  } catch (e) {
    log.error('smetaFromNorma', { error: e.message });
    res.status(500).json({ ok: false, error: e.message });
  }
});

// DELETE /api/pto/smeta/:id
router.delete('/smeta/:id', authMiddleware, loadPtoUser, requirePtoPerm('pto_delete'), async (req, res) => {
  try {
    await query('DELETE FROM pto_smeta WHERE id=$1', [req.params.id]);
    res.json({ ok: true });
  } catch (e) {
    res.status(500).json({ ok: false, error: e.message });
  }
});

// ─────────────────────────────────────────────────────────────
// BRIGADA BIRIKTIRISH (наряд) — brigada → bosqich + joy
// ─────────────────────────────────────────────────────────────

// GET /api/pto/assignments?obyekt=[&brigada_name=]
router.get('/assignments', authMiddleware, loadPtoUser, requirePtoPerm('pto_view'), async (req, res) => {
  try {
    const { obyekt, brigada_name } = req.query;
    let sql = 'SELECT * FROM pto_assignments WHERE active=true';
    const params = []; let i = 1;
    if (obyekt) { sql += ` AND obyekt=$${i++}`; params.push(obyekt); }
    if (brigada_name) { sql += ` AND brigada_name=$${i++}`; params.push(brigada_name); }
    sql += ' ORDER BY obyekt, blok NULLS FIRST, qavat NULLS FIRST, bosqich';
    const r = await query(sql, params);
    res.json({ ok: true, data: r.rows });
  } catch (e) {
    res.status(500).json({ ok: false, error: e.message });
  }
});

router.post('/assignments', authMiddleware, loadPtoUser, requirePtoPerm('pto_create'), async (req, res) => {
  try {
    const { obyekt, blok, qavat, bosqich, brigada_id, brigada_name, izoh } = req.body;
    if (!obyekt || !bosqich || !brigada_name) {
      return res.status(400).json({ ok: false, error: 'Obyekt, bosqich va brigada kerak' });
    }
    const id = uid('ASG');
    const r = await query(`
      INSERT INTO pto_assignments (id, obyekt, blok, qavat, bosqich, brigada_id, brigada_name, izoh, created_by, created_at, updated_at)
      VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,NOW(),NOW()) RETURNING *
    `, [id, obyekt, blok || null, qavat || null, bosqich, brigada_id || null, brigada_name, izoh || null, req.user.login]);
    res.json({ ok: true, data: r.rows[0] });
  } catch (e) {
    res.status(500).json({ ok: false, error: e.message });
  }
});

router.put('/assignments/:id', authMiddleware, loadPtoUser, requirePtoPerm('pto_edit'), async (req, res) => {
  try {
    const { obyekt, blok, qavat, bosqich, brigada_id, brigada_name, izoh, active } = req.body;
    const fields = [], vals = []; let i = 1;
    if (obyekt !== undefined) { fields.push(`obyekt=$${i++}`); vals.push(obyekt); }
    if (blok !== undefined) { fields.push(`blok=$${i++}`); vals.push(blok || null); }
    if (qavat !== undefined) { fields.push(`qavat=$${i++}`); vals.push(qavat || null); }
    if (bosqich !== undefined) { fields.push(`bosqich=$${i++}`); vals.push(bosqich); }
    if (brigada_id !== undefined) { fields.push(`brigada_id=$${i++}`); vals.push(brigada_id || null); }
    if (brigada_name !== undefined) { fields.push(`brigada_name=$${i++}`); vals.push(brigada_name); }
    if (izoh !== undefined) { fields.push(`izoh=$${i++}`); vals.push(izoh); }
    if (active !== undefined) { fields.push(`active=$${i++}`); vals.push(active); }
    if (!fields.length) return res.status(400).json({ ok: false, error: "O'zgartirish yo'q" });
    fields.push(`updated_at=NOW()`);
    vals.push(req.params.id);
    const r = await query(`UPDATE pto_assignments SET ${fields.join(',')} WHERE id=$${i} RETURNING *`, vals);
    if (!r.rows[0]) return res.status(404).json({ ok: false, error: 'Topilmadi' });
    res.json({ ok: true, data: r.rows[0] });
  } catch (e) {
    res.status(500).json({ ok: false, error: e.message });
  }
});

router.delete('/assignments/:id', authMiddleware, loadPtoUser, requirePtoPerm('pto_delete'), async (req, res) => {
  try {
    await query(`UPDATE pto_assignments SET active=false, updated_at=NOW() WHERE id=$1`, [req.params.id]);
    res.json({ ok: true });
  } catch (e) {
    res.status(500).json({ ok: false, error: e.message });
  }
});

// ─────────────────────────────────────────────────────────────
// PTO GLOBAL SETTINGS
// ─────────────────────────────────────────────────────────────

router.get('/settings', authMiddleware, async (req, res) => {
  try {
    const r = await query('SELECT settings FROM pto_settings WHERE id=1');
    res.json({ ok: true, data: r.rows[0]?.settings || {} });
  } catch (e) {
    res.status(500).json({ ok: false, error: e.message });
  }
});

router.put('/settings', authMiddleware, async (req, res) => {
  if (!['admin','owner'].includes(req.user.role)) {
    return res.status(403).json({ ok: false, error: 'Faqat admin/owner o\'zgartira oladi' });
  }
  try {
    const settings = req.body || {};
    await query(`INSERT INTO pto_settings(id,settings,updated_at) VALUES(1,$1::jsonb,NOW())
      ON CONFLICT(id) DO UPDATE SET settings=$1::jsonb, updated_at=NOW()`, [JSON.stringify(settings)]);
    res.json({ ok: true });
  } catch (e) {
    res.status(500).json({ ok: false, error: e.message });
  }
});

// ─────────────────────────────────────────────────────────────
// SMETA IMPORT (Excel dan ish turlari + normalar)
// ─────────────────────────────────────────────────────────────

router.post('/import-smeta', authMiddleware, loadPtoUser, requirePtoPerm('pto_create'), async (req, res) => {
  try {
    const { rows } = req.body; // [{nom, birlik, izoh, normalar:[{mahsulot,miqdor,olv}]}]
    if (!Array.isArray(rows) || !rows.length) {
      return res.status(400).json({ ok: false, error: 'rows array kerak' });
    }
    const created = [], updated = [], errors = [];
    for (const row of rows) {
      if (!row.nom?.trim()) continue;
      try {
        const existing = await query('SELECT id FROM ish_turlari WHERE LOWER(nom)=LOWER($1)', [row.nom.trim()]);
        if (existing.rows.length) {
          await query(`UPDATE ish_turlari SET birlik=$1, normalar=$2::jsonb, izoh=$3, updated_at=NOW() WHERE id=$4`,
            [row.birlik || 'm2', JSON.stringify(row.normalar || []), row.izoh || null, existing.rows[0].id]);
          updated.push(row.nom);
        } else {
          const id = uid('ISH');
          await query(`INSERT INTO ish_turlari(id,nom,birlik,normalar,izoh,active,created_at,updated_at)
            VALUES($1,$2,$3,$4::jsonb,$5,true,NOW(),NOW())`,
            [id, row.nom.trim(), row.birlik || 'm2', JSON.stringify(row.normalar || []), row.izoh || null]);
          created.push(row.nom);
        }
      } catch (e) {
        errors.push({ nom: row.nom, error: e.message });
      }
    }
    res.json({ ok: true, created: created.length, updated: updated.length, errors });
  } catch (e) {
    log.error('importSmeta', { error: e.message });
    res.status(500).json({ ok: false, error: e.message });
  }
});

// ─────────────────────────────────────────────────────────────
// ALOHIDA IMPORTLAR — har biri o'z Excel varag'i
// ─────────────────────────────────────────────────────────────
const _norm = v => String(v == null ? '' : v).trim();
const _num  = v => { const n = parseFloat(String(v).replace(',', '.')); return isNaN(n) ? 0 : n; };

// IMPORT: ISH TURLARI — ustunlar: bosqich, nom, birlik, mahsulot, norma, olv
// (har qator bitta norma; bir xil nom qatorlari normalar ro'yxatiga yig'iladi)
router.post('/import-ish-turlari', authMiddleware, loadPtoUser, requirePtoPerm('pto_create'), async (req, res) => {
  try {
    const rows = Array.isArray(req.body.rows) ? req.body.rows : [];
    if (!rows.length) return res.status(400).json({ ok: false, error: 'rows kerak' });
    const itCache = {};
    (await query('SELECT id, nom FROM ish_turlari')).rows.forEach(r => { itCache[r.nom.toLowerCase()] = r.id; });
    async function ensureIshTuri(nom, parentId, birlik) {
      const key = nom.toLowerCase();
      if (itCache[key]) {
        if (parentId) await query('UPDATE ish_turlari SET parent_id=COALESCE(parent_id,$1), updated_at=NOW() WHERE id=$2', [parentId, itCache[key]]);
        return itCache[key];
      }
      await query(`INSERT INTO ish_turlari(id,nom,birlik,normalar,parent_id,active,created_at,updated_at)
        VALUES($1,$2,$3,'[]'::jsonb,$4,true,NOW(),NOW()) ON CONFLICT (nom) DO NOTHING`, [uid('ISH'), nom, birlik || 'm2', parentId || null]);
      const got = (await query('SELECT id FROM ish_turlari WHERE LOWER(nom)=LOWER($1)', [nom])).rows[0];
      itCache[key] = got.id;
      return got.id;
    }
    const topSet = new Set();
    const workMap = {}; // nom -> {parent, birlik, normalar:[]}
    for (const r of rows) {
      const bosqich = _norm(r.bosqich), nom = _norm(r.nom) || _norm(r.ish_turi);
      if (bosqich) topSet.add(bosqich);
      const workNom = nom || bosqich;
      if (!workNom) continue;
      const parent = (nom && bosqich && nom !== bosqich) ? bosqich : null;
      if (!workMap[workNom]) workMap[workNom] = { parent, birlik: _norm(r.birlik) || 'm2', normalar: [] };
      const mahsulot = _norm(r.mahsulot), normaV = _num(r.norma);
      if (mahsulot && normaV > 0) workMap[workNom].normalar.push({ mahsulot, miqdor: normaV, olv: _norm(r.olv) });
    }
    let bosqich = 0, ish_turi = 0;
    for (const b of topSet) { await ensureIshTuri(b, null); bosqich++; }
    for (const [nom, info] of Object.entries(workMap)) {
      const parentId = info.parent ? itCache[info.parent.toLowerCase()] : null;
      const id = await ensureIshTuri(nom, parentId, info.birlik);
      if (info.normalar.length) await query('UPDATE ish_turlari SET normalar=$1::jsonb, birlik=$2, updated_at=NOW() WHERE id=$3', [JSON.stringify(info.normalar), info.birlik, id]);
      if (info.parent) ish_turi++;
    }
    res.json({ ok: true, data: { bosqich, ish_turi } });
  } catch (e) {
    log.error('importIshTurlari', { error: e.message });
    res.status(500).json({ ok: false, error: e.message });
  }
});

// IMPORT: SMETA — ustunlar: obyekt, blok, qavat, mahsulot, olv, miqdor
router.post('/import-smeta-rows', authMiddleware, loadPtoUser, requirePtoPerm('pto_create'), async (req, res) => {
  try {
    const rows = Array.isArray(req.body.rows) ? req.body.rows : [];
    if (!rows.length) return res.status(400).json({ ok: false, error: 'rows kerak' });
    let n = 0;
    for (const r of rows) {
      const obyekt = _norm(r.obyekt), mahsulot = _norm(r.mahsulot), miqdor = _num(r.miqdor);
      if (!obyekt || !mahsulot || miqdor <= 0) continue;
      await query(`INSERT INTO pto_smeta(id,obyekt,blok,qavat,padez,mahsulot,olv,miqdor,created_by,created_at,updated_at)
        VALUES($1,$2,$3,$4,NULL,$5,$6,$7,$8,NOW(),NOW())`,
        [uid('SMT'), obyekt, _norm(r.blok) || null, _norm(r.qavat) || null, mahsulot, _norm(r.olv) || null, miqdor, req.user.login]);
      n++;
    }
    res.json({ ok: true, data: { smeta: n } });
  } catch (e) {
    log.error('importSmetaRows', { error: e.message });
    res.status(500).json({ ok: false, error: e.message });
  }
});

// IMPORT: LIMITLAR — ustunlar: obyekt, bosqich, blok, qavat, mahsulot, limit, sana_dan, sana_gacha
router.post('/import-limits', authMiddleware, loadPtoUser, requirePtoPerm('pto_create'), async (req, res) => {
  try {
    const rows = Array.isArray(req.body.rows) ? req.body.rows : [];
    if (!rows.length) return res.status(400).json({ ok: false, error: 'rows kerak' });
    let n = 0;
    for (const r of rows) {
      const obyekt = _norm(r.obyekt), mahsulot = _norm(r.mahsulot), limitV = _num(r.limit);
      if (!obyekt || !mahsulot || limitV <= 0) continue;
      await query(`INSERT INTO pto_limits(id,obyekt,blok,qavat,bosqich,mahsulot,limit_miqdor,sana_dan,sana_gacha,created_by,active,created_at,updated_at)
        VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,true,NOW(),NOW())`,
        [uid('LIM'), obyekt, _norm(r.blok) || null, _norm(r.qavat) || null, _norm(r.bosqich) || null, mahsulot, limitV,
         _norm(r.sana_dan) || null, _norm(r.sana_gacha) || null, req.user.login]);
      n++;
    }
    res.json({ ok: true, data: { limit: n } });
  } catch (e) {
    log.error('importLimits', { error: e.message });
    res.status(500).json({ ok: false, error: e.message });
  }
});

// ─────────────────────────────────────────────────────────────
// IMPORT: LRV/F5 — real smeta (ish + resurslar toifalangan holda)
// body: { obyekt, blok, razdel,
//   works:[{kod,nom,olv,qty,etap,resources:[{tur,kod,nom,olv,na_ed,po_proektu,narx}]}],
//   materials:[{kod,nom,olv,qty,narx,etap}] }   // direct materiallar (resurssiz С/Т)
// ─────────────────────────────────────────────────────────────
router.post('/import-lrv', authMiddleware, loadPtoUser, requirePtoPerm('pto_create'), async (req, res) => {
  try {
    const { obyekt, blok, razdel } = req.body;
    const works = Array.isArray(req.body.works) ? req.body.works : [];
    const materials = Array.isArray(req.body.materials) ? req.body.materials : [];
    if (!obyekt || !blok) return res.status(400).json({ ok: false, error: 'obyekt va blok kerak' });
    if (!works.length && !materials.length) return res.status(400).json({ ok: false, error: 'works yoki materials kerak' });

    // Re-import: shu blok+razdel smetasini tozalaymiz (qayta yoziladi)
    await query(`DELETE FROM pto_smeta WHERE obyekt=$1 AND blok=$2 AND COALESCE(razdel,'')=$3`,
      [obyekt, blok, razdel || '']);

    let ishN = 0, smetaN = 0;
    const insSmeta = async (s) => {
      await query(`INSERT INTO pto_smeta(id,obyekt,blok,qavat,razdel,etap,ish_turi,mahsulot,olv,miqdor,narx,kod,tur,created_by,created_at,updated_at)
        VALUES($1,$2,$3,NULL,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,NOW(),NOW())`,
        [uid('SMT'), obyekt, blok, razdel || null, s.etap || null, s.ish_turi || null, s.mahsulot,
         s.olv || null, _num(s.miqdor), s.narx != null ? _num(s.narx) : null, s.kod || null, s.tur || 'material', req.user.login]);
      smetaN++;
    };

    for (const w of works) {
      if (!w.nom) continue;
      const normalar = (Array.isArray(w.resources) ? w.resources : []).map(r => ({
        mahsulot: _norm(r.nom), miqdor: _num(r.na_ed), olv: _norm(r.olv),
        kod: _norm(r.kod), tur: r.tur || 'material', narx: r.narx != null ? _num(r.narx) : null
      })).filter(n => n.mahsulot);
      // ish_turi katalogi (nom unique) — upsert
      await query(`INSERT INTO ish_turlari(id,nom,birlik,normalar,kod,razdel,etap,active,created_at,updated_at)
        VALUES($1,$2,$3,$4::jsonb,$5,$6,$7,true,NOW(),NOW())
        ON CONFLICT (nom) DO UPDATE SET birlik=EXCLUDED.birlik, normalar=EXCLUDED.normalar,
          kod=EXCLUDED.kod, razdel=EXCLUDED.razdel, etap=EXCLUDED.etap, updated_at=NOW()`,
        [uid('ISH'), _norm(w.nom), _norm(w.olv) || 'm2', JSON.stringify(normalar), _norm(w.kod) || null, razdel || null, _norm(w.etap) || null]);
      ishN++;
      // pto_smeta — faqat material resurslari (jami = po_proektu)
      for (const r of (w.resources || [])) {
        if ((r.tur || 'material') !== 'material') continue;
        if (!r.nom || _num(r.po_proektu) <= 0) continue;
        await insSmeta({ etap: w.etap, ish_turi: w.nom, mahsulot: _norm(r.nom), olv: _norm(r.olv),
          miqdor: r.po_proektu, narx: r.narx, kod: r.kod, tur: 'material' });
      }
    }
    // Direct materiallar (resurssiz С/Т pozitsiyalar)
    for (const m of materials) {
      if (!m.nom || _num(m.qty) <= 0) continue;
      await insSmeta({ etap: m.etap, ish_turi: null, mahsulot: _norm(m.nom), olv: _norm(m.olv),
        miqdor: m.qty, narx: m.narx, kod: m.kod, tur: 'material' });
    }

    res.json({ ok: true, data: { ish: ishN, smeta: smetaN } });
  } catch (e) {
    log.error('importLrv', { error: e.message });
    res.status(500).json({ ok: false, error: e.message });
  }
});

// ─────────────────────────────────────────────────────────────
// MATERIAL BOG'LASH — smeta nomi ↔ ombor katalog nomi
// ─────────────────────────────────────────────────────────────
const _CYR = {а:'a',б:'b',в:'v',г:'g',д:'d',е:'e',ё:'e',ж:'j',з:'z',и:'i',й:'y',к:'k',л:'l',м:'m',н:'n',о:'o',п:'p',р:'r',с:'s',т:'t',у:'u',ф:'f',х:'x',ц:'c',ч:'ch',ш:'sh',щ:'sh',ъ:'',ы:'i',ь:'',э:'e',ю:'yu',я:'ya'};
const _translit = s => String(s||'').toLowerCase().replace(/[а-яё]/g, c => (_CYR[c] !== undefined ? _CYR[c] : c));
const _normName = s => _translit(s).replace(/[^a-z0-9]+/g, ' ').trim();
function _autoMatch(smetaNom, katalog) {
  const sn = _normName(smetaNom);
  const w0 = sn.split(' ')[0];
  if (!sn) return null;
  for (const k of katalog) {
    const base = _normName(k.nom).split(' ')[0];
    if (base && base.length >= 4 && (w0 === base || sn.startsWith(base))) return k.nom;
  }
  return null;
}

// GET /api/pto/material-map — barcha bog'lanishlar
router.get('/material-map', authMiddleware, loadPtoUser, requirePtoPerm('pto_view'), async (req, res) => {
  try {
    const r = await query('SELECT * FROM material_map ORDER BY katalog_nom, smeta_nom');
    res.json({ ok: true, data: r.rows });
  } catch (e) { res.status(500).json({ ok: false, error: e.message }); }
});

// GET /api/pto/material-map/list?obyekt= — BARCHA smeta nomlari (bog'langan/yo'q) + avto-taxmin
router.get('/material-map/list', authMiddleware, loadPtoUser, requirePtoPerm('pto_view'), async (req, res) => {
  try {
    const { obyekt } = req.query;
    if (!obyekt) return res.status(400).json({ ok: false, error: 'obyekt kerak' });
    const rows = (await query(`
      SELECT s.mahsulot, MAX(s.olv) olv, MAX(s.kod) kod, SUM(s.miqdor) jami,
             m.id map_id, m.katalog_nom, m.koeff
      FROM pto_smeta s
      LEFT JOIN material_map m ON m.smeta_nom = s.mahsulot
      WHERE s.obyekt=$1
      GROUP BY s.mahsulot, m.id, m.katalog_nom, m.koeff
      ORDER BY (m.id IS NULL) DESC, SUM(s.miqdor*COALESCE(s.narx,0)) DESC NULLS LAST
    `, [obyekt])).rows;
    const katalog = await store.getKatalog();
    const data = rows.map(r => ({ ...r, suggest: r.katalog_nom ? null : _autoMatch(r.mahsulot, katalog) }));
    res.json({ ok: true, data, katalog });
  } catch (e) { res.status(500).json({ ok: false, error: e.message }); }
});

// POST /api/pto/material-map — bog'lash (kerak bo'lsa katalogga qo'shadi)
router.post('/material-map', authMiddleware, loadPtoUser, requirePtoPerm('pto_create'), async (req, res) => {
  try {
    const { smeta_nom, smeta_kod, katalog_nom, koeff, olv, createKatalog, izoh } = req.body;
    if (!smeta_nom || !katalog_nom) return res.status(400).json({ ok: false, error: 'smeta_nom va katalog_nom kerak' });
    if (createKatalog) { try { await store.upsertProduct(katalog_nom, olv || ''); } catch (e) {} }
    const r = await query(`
      INSERT INTO material_map(id, smeta_nom, smeta_kod, katalog_nom, koeff, izoh, created_by, created_at, updated_at)
      VALUES($1,$2,$3,$4,$5,$6,$7,NOW(),NOW())
      ON CONFLICT (smeta_nom) DO UPDATE SET katalog_nom=EXCLUDED.katalog_nom, smeta_kod=EXCLUDED.smeta_kod, koeff=EXCLUDED.koeff, izoh=EXCLUDED.izoh, updated_at=NOW()
      RETURNING *
    `, [uid('MMP'), smeta_nom, smeta_kod || null, katalog_nom, parseFloat(koeff) || 1, izoh || null, req.user.login]);
    res.json({ ok: true, data: r.rows[0] });
  } catch (e) { res.status(500).json({ ok: false, error: e.message }); }
});

// POST /api/pto/material-map/auto — barcha taxminlarni avtomatik bog'lash (obyekt bo'yicha)
router.post('/material-map/auto', authMiddleware, loadPtoUser, requirePtoPerm('pto_create'), async (req, res) => {
  try {
    const { obyekt } = req.body;
    if (!obyekt) return res.status(400).json({ ok: false, error: 'obyekt kerak' });
    const rows = (await query(`SELECT DISTINCT mahsulot, kod FROM pto_smeta WHERE obyekt=$1 AND mahsulot NOT IN (SELECT smeta_nom FROM material_map)`, [obyekt])).rows;
    const katalog = await store.getKatalog();
    let n = 0;
    for (const r of rows) {
      const sug = _autoMatch(r.mahsulot, katalog);
      if (!sug) continue;
      await query(`INSERT INTO material_map(id,smeta_nom,smeta_kod,katalog_nom,koeff,created_by,created_at,updated_at)
        VALUES($1,$2,$3,$4,1,$5,NOW(),NOW()) ON CONFLICT (smeta_nom) DO NOTHING`,
        [uid('MMP'), r.mahsulot, r.kod || null, sug, req.user.login]);
      n++;
    }
    res.json({ ok: true, data: { mapped: n } });
  } catch (e) { res.status(500).json({ ok: false, error: e.message }); }
});

router.delete('/material-map/:id', authMiddleware, loadPtoUser, requirePtoPerm('pto_delete'), async (req, res) => {
  try { await query('DELETE FROM material_map WHERE id=$1', [req.params.id]); res.json({ ok: true }); }
  catch (e) { res.status(500).json({ ok: false, error: e.message }); }
});

module.exports = router;
module.exports.checkLimit = checkLimit;
