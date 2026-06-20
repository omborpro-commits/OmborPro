const { query, pool } = require('./ulanish');
const { uid, clean, dateUz } = require('./yordamchi');

async function getSotuvList(filter) {
  let sql = 'SELECT * FROM sotuv_records';
  const params = []; const conds = [];
  if (filter && filter.obyekt && filter.obyekt !== 'Barchasi') {
    conds.push(`obyekt = $${params.length + 1}`); params.push(filter.obyekt);
  }
  if (filter && filter.sana_from) {
    conds.push(`sana >= $${params.length + 1}`); params.push(filter.sana_from);
  }
  if (filter && filter.sana_to) {
    conds.push(`sana <= $${params.length + 1}`); params.push(filter.sana_to);
  }
  if (filter && filter.operator) {
    conds.push(`operator = $${params.length + 1}`); params.push(filter.operator);
  }
  if (conds.length) sql += ' WHERE ' + conds.join(' AND ');
  sql += ' ORDER BY created_at DESC';
  const res = await query(sql, params);
  return res.rows;
}

async function getSotuvById(id) {
  const res = await query('SELECT * FROM sotuv_records WHERE id = $1', [id]);
  return res.rows[0] || null;
}

async function createSotuv(data, kirimNarx) {
  const { calculateFifo } = require('./hisob');
  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    const id = uid('STV');
    const sana = data.sana || dateUz();
    const mahsulot = clean(data.mahsulot || '');
    const miqdor = parseFloat(data.miqdor) || 0;
    const olv = data.olv || '';
    const markup = parseFloat(data.markup_percent) || 0;
    const usluga = parseFloat(data.usluga_percent) || 0;
    const nds = parseFloat(data.nds_percent) || 0;
    const mijoz = data.mijoz || '';
    const obyekt = clean(data.obyekt || '');
    const izoh = data.izoh || '';
    const operator = data.operator || '';

    if (!mahsulot || miqdor <= 0) throw new Error('Mahsulot nomi va miqdor kerak');

    // FIFO narx hisoblash
    let narx = 0;
    let summa = 0;
    let chunks;
    try {
      chunks = await calculateFifo(mahsulot, obyekt, miqdor);
      const totalCost = chunks.reduce((s, c) => s + c.miqdor * c.narx, 0);
      narx = miqdor > 0 ? Math.round(totalCost / miqdor) : 0;
      summa = Math.round(totalCost);
    } catch (fifoErr) {
      await client.query('ROLLBACK');
      throw fifoErr;
    }

    // Sotish narxini hisoblash
    const sotuvNarx = Math.round(narx * (1 + markup / 100) * (1 + usluga / 100));
    const jamiSumma = Math.round(sotuvNarx * miqdor * (1 + nds / 100));

    // Jurnal "Chiqim" yozuvi yaratish
    const jrnId = uid('JRN');
    const izohFull = [
      `Sotuv: ${mijoz || 'Noma\'lum mijoz'}`,
      markup > 0 ? `Markup: ${markup}%` : '',
      usluga > 0 ? `Usluga: ${usluga}%` : '',
      nds > 0 ? `NDS: ${nds}%` : '',
      izoh
    ].filter(Boolean).join(' | ');

    await client.query(`
      INSERT INTO jurnal (id, sana, tur, mahsulot, miqdor, narx, summa, tomon, obyekt, izoh, operator, created_at)
      VALUES ($1, $2, 'Chiqim', $3, $4, $5, $6, $7, $8, $9, $10, NOW())
    `, [jrnId, sana, mahsulot, miqdor, sotuvNarx, jamiSumma, mijoz || 'Mijoz', obyekt, izohFull, operator]);

    // Sotuv yozuvi
    const res = await client.query(`
      INSERT INTO sotuv_records
        (id, sana, mahsulot, miqdor, olv, narx, sotuv_narx, markup_percent, usluga_percent, nds_percent, jami_summa, mijoz, obyekt, izoh, operator, jurnal_id, created_at)
      VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,NOW())
      RETURNING *
    `, [id, sana, mahsulot, miqdor, olv, narx, sotuvNarx, markup, usluga, nds, jamiSumma, mijoz, obyekt, izoh, operator, jrnId]);

    await client.query('COMMIT');
    return res.rows[0];
  } catch (e) {
    await client.query('ROLLBACK');
    throw e;
  } finally {
    client.release();
  }
}

async function deleteSotuv(id) {
  const sotuv = await getSotuvById(id);
  if (!sotuv) throw new Error('Sotuv topilmadi');
  if (sotuv.jurnal_id) {
    await query('DELETE FROM jurnal WHERE id = $1', [sotuv.jurnal_id]);
  }
  await query('DELETE FROM sotuv_records WHERE id = $1', [id]);
  return sotuv;
}

module.exports = { getSotuvList, getSotuvById, createSotuv, deleteSotuv };
