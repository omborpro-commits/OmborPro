const { query } = require('./ulanish');
const { uid, dateUz } = require('./yordamchi');
const crypto = require('crypto');

function parse(r) {
  if (!r) return null;
  return { ...r, items: typeof r.items === 'string' ? JSON.parse(r.items) : (r.items || []) };
}

async function getTransferRequestsByObyektlar(obyektlar) {
  if (!obyektlar || !obyektlar.length) return [];
  if (obyektlar.includes('Barchasi')) {
    const res = await query('SELECT * FROM transfer_requests ORDER BY created_at DESC LIMIT 300');
    return res.rows.map(parse);
  }
  const p = obyektlar.map((_, i) => `$${i + 1}`).join(', ');
  const p2 = obyektlar.map((_, i) => `$${obyektlar.length + i + 1}`).join(', ');
  const res = await query(
    `SELECT * FROM transfer_requests WHERE from_obyekt IN (${p}) OR to_obyekt IN (${p2}) ORDER BY created_at DESC LIMIT 300`,
    [...obyektlar, ...obyektlar]
  );
  return res.rows.map(parse);
}

async function getTransferRequestById(id) {
  const res = await query('SELECT * FROM transfer_requests WHERE id = $1', [id]);
  return parse(res.rows[0]);
}

async function getTransferRequestByToken(token) {
  const res = await query('SELECT * FROM transfer_requests WHERE nakladnoy_token = $1', [token]);
  return parse(res.rows[0]);
}

async function addTransferRequest({ from_obyekt, to_obyekt, items, operator, izoh }) {
  const id = uid('TRQ');
  const token = crypto.randomBytes(16).toString('hex');
  const sana = dateUz();
  const res = await query(`
    INSERT INTO transfer_requests (id, sana, from_obyekt, to_obyekt, items, status, operator, izoh, nakladnoy_token, created_at)
    VALUES ($1, $2, $3, $4, $5::jsonb, 'pending', $6, $7, $8, NOW())
    RETURNING *
  `, [id, sana, from_obyekt, to_obyekt, JSON.stringify(items), operator, izoh || '', token]);
  return parse(res.rows[0]);
}

async function confirmTransferRequest(id, confirmedBy) {
  const res = await query(`
    UPDATE transfer_requests SET status='completed', confirmed_by=$1, confirmed_at=NOW()
    WHERE id=$2 AND status='pending' RETURNING *
  `, [confirmedBy, id]);
  return parse(res.rows[0]);
}

async function cancelTransferRequest(id, cancelledBy) {
  const res = await query(`
    UPDATE transfer_requests SET status='cancelled', cancelled_by=$1, cancelled_at=NOW()
    WHERE id=$2 AND status='pending' RETURNING *
  `, [cancelledBy, id]);
  return parse(res.rows[0]);
}

module.exports = { getTransferRequestsByObyektlar, getTransferRequestById, getTransferRequestByToken, addTransferRequest, confirmTransferRequest, cancelTransferRequest };
