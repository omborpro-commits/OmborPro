const { query } = require('./ulanish');
const { uid, clean } = require('./yordamchi');

// filter: { obyekt, oy:'YYYY-MM', firma_nomi, from:'YYYY-MM-DD', to:'YYYY-MM-DD' }
async function getTolovReja(filter = {}) {
  const conds = [], params = [];
  if (filter.obyekt && filter.obyekt !== 'Barchasi') { params.push(filter.obyekt); conds.push(`obyekt = $${params.length}`); }
  if (filter.firma_nomi) { params.push(filter.firma_nomi); conds.push(`firma_nomi = $${params.length}`); }
  if (filter.oy && /^\d{4}-\d{2}$/.test(filter.oy)) { params.push(filter.oy + '-%'); conds.push(`sana LIKE $${params.length}`); }
  if (filter.from) { params.push(filter.from); conds.push(`sana >= $${params.length}`); }
  if (filter.to)   { params.push(filter.to);   conds.push(`sana <= $${params.length}`); }
  const where = conds.length ? 'WHERE ' + conds.join(' AND ') : '';
  const res = await query(`SELECT * FROM tolov_reja ${where} ORDER BY sana, firma_nomi`, params);
  return res.rows;
}

async function getTolovById(id) {
  const res = await query('SELECT * FROM tolov_reja WHERE id = $1', [id]);
  return res.rows[0] || null;
}

// Bitta reja qatori (snabjenec yoki board qo'lda qo'shadi)
async function createTolovReja(d) {
  const id = uid('TLV');
  const res = await query(`
    INSERT INTO tolov_reja (id, obyekt, firma_id, firma_nomi, nakladnoy_id, plan_group,
      jami_summa, sana, reja_summa, izoh, created_by, created_at, updated_at)
    VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,NOW(),NOW()) RETURNING *
  `, [id, d.obyekt || null, d.firma_id || null, clean(d.firma_nomi || ''), d.nakladnoy_id || null,
      d.plan_group || id, Number(d.jami_summa) || 0, d.sana, Number(d.reja_summa) || 0,
      d.izoh || null, d.created_by || null]);
  return res.rows[0];
}

// Yukni bo'lib to'lash: bitta plan_group ostida bir nechta sanali qator generatsiya qilish.
// installments: [{ sana, summa }]  (frontend generatsiya qiladi)
async function createTolovPlan({ obyekt, firma_id, firma_nomi, nakladnoy_id, jami_summa, installments, created_by }) {
  const group = uid('TPG');
  const out = [];
  for (const it of (installments || [])) {
    if (!it.sana || !(Number(it.summa) > 0)) continue;
    const row = await createTolovReja({
      obyekt, firma_id, firma_nomi, nakladnoy_id, plan_group: group,
      jami_summa: Number(jami_summa) || 0, sana: it.sana, reja_summa: Number(it.summa), created_by
    });
    out.push(row);
  }
  return { plan_group: group, rows: out };
}

// Snabjenec rejasini tahrirlash (faqat reja maydonlari)
async function updateTolovReja(id, d) {
  const allowed = ['obyekt', 'firma_nomi', 'sana', 'reja_summa', 'izoh', 'jami_summa', 'nakladnoy_id'];
  const fields = [], params = [];
  for (const k of allowed) if (d[k] !== undefined) { params.push(d[k] === '' ? null : d[k]); fields.push(`${k} = $${params.length}`); }
  if (!fields.length) return getTolovById(id);
  fields.push('updated_at = NOW()'); params.push(id);
  const res = await query(`UPDATE tolov_reja SET ${fields.join(', ')} WHERE id = $${params.length} RETURNING *`, params);
  return res.rows[0] || null;
}

// Buxgalter fakt to'lovni yozadi (faqat fakt maydonlari + status avtomatik)
async function setTolovFakt(id, { fakt_summa, fakt_sana, paid_by, izoh }) {
  const row = await getTolovById(id);
  if (!row) return null;
  const fakt = Number(fakt_summa) || 0;
  const reja = Number(row.reja_summa) || 0;
  const status = fakt <= 0 ? 'rejada' : (fakt + 0.5 >= reja ? 'tolandi' : 'qisman');
  const res = await query(`
    UPDATE tolov_reja SET fakt_summa = $2, fakt_sana = $3, paid_by = $4,
      izoh = COALESCE($5, izoh), status = $6, updated_at = NOW()
    WHERE id = $1 RETURNING *
  `, [id, fakt, fakt_sana || row.sana, paid_by || null, izoh ?? null, status]);
  return res.rows[0] || null;
}

async function deleteTolovReja(id) { await query('DELETE FROM tolov_reja WHERE id = $1', [id]); return true; }

// 12 oylik xulosa: { 'YYYY-MM': { reja, fakt, qoldiq, count } }
async function getTolovYillik(year, obyekt) {
  const params = [year + '-%'];
  let where = `sana LIKE $1`;
  if (obyekt && obyekt !== 'Barchasi') { params.push(obyekt); where += ` AND obyekt = $${params.length}`; }
  const res = await query(`
    SELECT substring(sana,1,7) AS oy, SUM(reja_summa) AS reja, SUM(fakt_summa) AS fakt, COUNT(*) AS cnt
    FROM tolov_reja WHERE ${where} GROUP BY oy ORDER BY oy
  `, params);
  return res.rows;
}

async function getDamKunlar() {
  const res = await query('SELECT * FROM dam_kunlar ORDER BY sana');
  return res.rows;
}
async function addDamKun(sana, izoh, created_by) {
  await query(`INSERT INTO dam_kunlar (sana, izoh, created_by) VALUES ($1, $2, $3) ON CONFLICT (sana) DO NOTHING`,
    [sana, izoh || null, created_by || null]);
  return { sana };
}
async function deleteDamKun(sana) {
  await query('DELETE FROM dam_kunlar WHERE sana = $1', [sana]);
  return true;
}

module.exports = {
  getTolovReja, getTolovById, createTolovReja, createTolovPlan,
  updateTolovReja, setTolovFakt, deleteTolovReja, getTolovYillik,
  getDamKunlar, addDamKun, deleteDamKun,
};
