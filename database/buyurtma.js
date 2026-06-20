const { publicQuery } = require('./ulanish');
const { uid } = require('./yordamchi');

async function createOrder({ name, email, phone, company, tarif = 'pro' }) {
  const id = uid();
  await publicQuery(
    `INSERT INTO public.orders (id, name, email, phone, company, tarif, status, created_at)
     VALUES ($1, $2, $3, $4, $5, $6, 'new', NOW())`,
    [id, name, email, phone || null, company || null, tarif]
  );
  return id;
}

async function getOrders({ status } = {}) {
  let sql = `SELECT * FROM public.orders`;
  const params = [];
  if (status) {
    sql += ` WHERE status = $1`;
    params.push(status);
  }
  sql += ` ORDER BY created_at DESC`;
  const res = await publicQuery(sql, params);
  return res.rows;
}

async function getOrderById(id) {
  const res = await publicQuery(`SELECT * FROM public.orders WHERE id = $1`, [id]);
  return res.rows[0] || null;
}

async function updateOrderStatus(id, status, notes) {
  await publicQuery(
    `UPDATE public.orders SET status = $1, notes = COALESCE($2, notes) WHERE id = $3`,
    [status, notes || null, id]
  );
}

async function activateOrder(id, userLogin) {
  await publicQuery(
    `UPDATE public.orders SET status = 'activated', user_login = $1, activated_at = NOW() WHERE id = $2`,
    [userLogin, id]
  );
}

module.exports = { createOrder, getOrders, getOrderById, updateOrderStatus, activateOrder };
