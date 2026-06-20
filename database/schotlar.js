const { query } = require('./ulanish');
const { uid, clean } = require('./yordamchi');

// ── Hisob raqamlari (rekvizitlar) ──
// Bizning to'lov qiluvchi yuridik shaxslarimiz: nom + INN + hisob raqami (schot) + bank + MFO.
// Obyektlarga bog'lanadi (obyekt_config.settings.schotlar) va zayavka berilayotganda ko'rsatiladi.

async function getSchotlar() {
  const res = await query('SELECT * FROM schotlar WHERE active = true ORDER BY nom');
  return res.rows;
}

async function getSchotById(id) {
  if (!id) return null;
  const res = await query('SELECT * FROM schotlar WHERE id = $1', [id]);
  return res.rows[0] || null;
}

async function upsertSchot(data) {
  const { id, nom, inn, schot, bank, mfo, manzil, izoh } = data || {};
  if (!nom || !clean(nom)) throw new Error('Hisob nomi kerak');

  if (id) {
    const res = await query(`
      UPDATE schotlar SET
        nom = $2, inn = $3, schot = $4, bank = $5, mfo = $6, manzil = $7, izoh = $8, updated_at = NOW()
      WHERE id = $1 RETURNING *
    `, [id, clean(nom), inn || '', schot || '', bank || '', mfo || '', manzil || '', izoh || '']);
    if (res.rows[0]) return res.rows[0];
  }

  const newId = uid('HIS');
  const res = await query(`
    INSERT INTO schotlar (id, nom, inn, schot, bank, mfo, manzil, izoh, active, created_at)
    VALUES ($1, $2, $3, $4, $5, $6, $7, $8, true, NOW())
    RETURNING *
  `, [newId, clean(nom), inn || '', schot || '', bank || '', mfo || '', manzil || '', izoh || '']);
  return res.rows[0];
}

async function deleteSchot(id) {
  await query('UPDATE schotlar SET active = false, updated_at = NOW() WHERE id = $1', [id]);
}

module.exports = { getSchotlar, getSchotById, upsertSchot, deleteSchot };
