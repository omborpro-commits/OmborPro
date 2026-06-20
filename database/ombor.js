const { query } = require('./ulanish');
const { uid, clean, dateUz, strField } = require('./yordamchi');

async function getTransfers() {
  const res = await query('SELECT * FROM transfers ORDER BY created_at DESC');
  return res.rows;
}

async function addTransfer(transfer) {
  const id = uid('TRF');
  const { sana, mahsulot, miqdor, operator } = transfer;
  const kimdan = transfer.kimdan || transfer.fromObyekt || '';
  const kimga = transfer.kimga || transfer.toObyekt || '';
  const res = await query(`
    INSERT INTO transfers (id, sana, kimdan, kimga, mahsulot, miqdor, operator, created_at)
    VALUES ($1, $2, $3, $4, $5, $6, $7, NOW())
    RETURNING *
  `, [id, sana || dateUz(), kimdan, kimga, mahsulot, miqdor, operator]);
  return res.rows[0];
}

async function getInventarizatsiya() {
  const res = await query('SELECT * FROM inventarizatsiya ORDER BY created_at DESC');
  return res.rows;
}

async function addInventarizatsiya(entry) {
  const id = uid('INV');
  const { sana, obyekt, operator, data } = entry;
  const res = await query(`
    INSERT INTO inventarizatsiya (id, sana, obyekt, operator, data, created_at)
    VALUES ($1, $2, $3, $4, $5, NOW())
    RETURNING *
  `, [id, sana || dateUz(), obyekt, operator, JSON.stringify(data)]);
  return res.rows[0];
}

async function deleteInventarizatsiya(id) {
  const res = await query('DELETE FROM inventarizatsiya WHERE id = $1 RETURNING *', [id]);
  return res.rows[0];
}

async function getMinStock() {
  const res = await query('SELECT * FROM min_stock');
  const data = {};
  res.rows.forEach(r => { data[r.product_name] = r.min_qty; });
  return data;
}

async function setMinStock(productName, minQty) {
  await query(`
    INSERT INTO min_stock (product_name, min_qty, updated_at)
    VALUES ($1, $2, NOW())
    ON CONFLICT (product_name) DO UPDATE SET min_qty = $2, updated_at = NOW()
  `, [productName, minQty]);
  return { [productName]: minQty };
}

async function getInvLinks() {
  const res = await query('SELECT * FROM inv_links ORDER BY created_at DESC');
  return res.rows;
}

async function getInvLinkByToken(token) {
  const res = await query('SELECT * FROM inv_links WHERE token = $1', [token]);
  return res.rows[0] || null;
}

async function addInvLink(token, obyekt, operator) {
  const id = uid();
  const res = await query(`
    INSERT INTO inv_links (id, token, obyekt, operator, status, sana, vaqt, diffs, created_at)
    VALUES ($1, $2, $3, $4, 'jarayonda', $5, $6, '[]', NOW())
    RETURNING *
  `, [id, token, obyekt, operator, new Date().toLocaleDateString('uz-UZ'), new Date().toLocaleTimeString('uz-UZ')]);
  return res.rows[0];
}

async function updateInvLink(token, status, diffs) {
  const res = await query(`
    UPDATE inv_links SET status = $1, diffs = $2, yakunlangan_vaqt = $3
    WHERE token = $4 RETURNING *
  `, [status, JSON.stringify(diffs || []), new Date().toLocaleTimeString('uz-UZ'), token]);
  return res.rows[0];
}

module.exports = { getTransfers, addTransfer, getInventarizatsiya, addInventarizatsiya, deleteInventarizatsiya, getMinStock, setMinStock, getInvLinks, getInvLinkByToken, addInvLink, updateInvLink };
