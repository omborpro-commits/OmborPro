const { query } = require('./ulanish');
const { uid, strField } = require('./yordamchi');

async function getJurnal() {
  const res = await query('SELECT * FROM jurnal ORDER BY created_at DESC');
  return res.rows;
}

async function addJurnalEntry(entry) {
  const id = uid('JRN');
  let { sana, tur, mahsulot, miqdor, narx, summa, tomon, obyekt, izoh, blok, qavat, operator,
        nakladnoy_id, nakladnoy_no, nakladnoy_img, ish_turi, limit_sabab } = entry;
  mahsulot = strField(mahsulot);
  obyekt = strField(obyekt);
  tomon = strField(tomon);
  const res = await query(`
    INSERT INTO jurnal (id, sana, tur, mahsulot, miqdor, narx, summa, tomon, obyekt, izoh, blok, qavat, operator, nakladnoy_id, nakladnoy_no, nakladnoy_img, ish_turi, limit_sabab, created_at)
    VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18, NOW())
    RETURNING *
  `, [id, sana, tur, mahsulot, miqdor, narx, summa, tomon, obyekt, izoh, blok || null, qavat || null, operator,
      nakladnoy_id || null, nakladnoy_no || null, nakladnoy_img || null,
      ish_turi || null, limit_sabab || null]);
  return res.rows[0];
}

async function updateJurnalEntry(id, updates) {
  const fields = [];
  const values = [];
  let idx = 1;
  for (const [key, value] of Object.entries(updates)) {
    fields.push(`${key} = $${idx}`);
    values.push(value);
    idx++;
  }
  fields.push(`updated_at = NOW()`);
  values.push(id);
  const res = await query(`UPDATE jurnal SET ${fields.join(', ')} WHERE id = $${idx} RETURNING *`, values);
  return res.rows[0];
}

async function deleteJurnalEntry(id) {
  const res = await query('DELETE FROM jurnal WHERE id = $1 RETURNING *', [id]);
  return res.rows[0];
}

async function getHistory() {
  const res = await query('SELECT * FROM history ORDER BY timestamp DESC');
  return res.rows;
}

async function addHistoryEntry(entry) {
  const id = uid('HIS');
  const { sana, tur, mahsulot, miqdor, narx, summa, tomon, obyekt, izoh, operator, action, editedBy, deletedBy, newValues } = entry;
  const res = await query(`
    INSERT INTO history (id, sana, tur, mahsulot, miqdor, narx, summa, tomon, obyekt, izoh, operator, action, editedby, deletedby, newvalues, timestamp)
    VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, NOW())
    RETURNING *
  `, [id, sana, tur, mahsulot, miqdor, narx, summa, tomon, obyekt, izoh, operator, action, editedBy, deletedBy, newValues ? JSON.stringify(newValues) : null]);
  return res.rows[0];
}

async function deleteHistoryEntry(id) {
  await query('DELETE FROM history WHERE id = $1', [id]);
}

module.exports = { getJurnal, addJurnalEntry, updateJurnalEntry, deleteJurnalEntry, getHistory, addHistoryEntry, deleteHistoryEntry };
