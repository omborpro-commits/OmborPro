const { query } = require('./ulanish');
const { uid, clean } = require('./yordamchi');

async function getFirms() {
  const res = await query('SELECT * FROM firms WHERE active = true ORDER BY name');
  return res.rows;
}

async function upsertFirm(name, data) {
  const id = uid('FRM');
  const { inn, telegram, phone, address, note, oldName } = data || {};

  if (oldName) {
    const res = await query(`
      UPDATE firms SET name = $1, inn = COALESCE($2, inn), telegram = COALESCE($3, telegram),
      phone = COALESCE($4, phone), address = COALESCE($5, address),
      note = COALESCE($6, note), updated_at = NOW()
      WHERE LOWER(name) = LOWER($7) RETURNING *
    `, [clean(name), inn, telegram, phone, address, note, oldName]);
    if (res.rows[0]) return res.rows[0];
  }

  const res = await query(`
    INSERT INTO firms (id, name, inn, telegram, phone, address, note, active, created_at)
    VALUES ($1, $2, $3, $4, $5, $6, $7, true, NOW())
    ON CONFLICT (name) DO UPDATE SET
      inn = COALESCE($3, firms.inn),
      telegram = COALESCE($4, firms.telegram),
      phone = COALESCE($5, firms.phone),
      address = COALESCE($6, firms.address),
      note = COALESCE($7, firms.note),
      updated_at = NOW()
    RETURNING *
  `, [id, clean(name), inn || '', telegram || '', phone || '', address || '', note || '']);
  return res.rows[0];
}

async function deleteFirm(name) {
  await query('UPDATE firms SET active = false WHERE LOWER(name) = LOWER($1)', [name]);
}

module.exports = { getFirms, upsertFirm, deleteFirm };
