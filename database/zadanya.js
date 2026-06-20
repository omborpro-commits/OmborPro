const { query } = require('./ulanish');
const { uid, clean } = require('./yordamchi');

// ── ZADANYALAR (sanali topshiriqlar) store qatlami ──

async function createZadanya(data) {
  const id = uid('ZDN');
  const role = data.assignee_role || null;
  const res = await query(`
    INSERT INTO zadanyalar
      (id, obyekt, blok, qavat, title, ish_turi, ish_turi_id, assignee_role, assignee_login,
       brigada_id, brigada_name, sana_boshlanish, sana_tugash, status, tavsif, created_by, created_at, updated_at)
    VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,NOW(),NOW())
    RETURNING *
  `, [
    id,
    clean(data.obyekt || ''),
    data.blok || null,
    data.qavat || null,
    clean(data.title || '') || null,
    data.ish_turi || null,
    data.ish_turi_id || null,
    role,
    role === 'abyomchi' ? null : (data.assignee_login || null),
    role === 'abyomchi' ? (data.brigada_id || null) : null,
    role === 'abyomchi' ? clean(data.brigada_name || '') || null : null,
    data.sana_boshlanish || null,
    data.sana_tugash || null,
    data.status || 'rejada',
    data.tavsif || null,
    data.created_by || null,
  ]);
  return res.rows[0];
}

// filter: { obyekt, oy:"YYYY-MM", assignee_login, brigada_id }
// oy berilsa: boshlanish YOKI tugash sanasi shu oyga tushadigan zadanyalar.
async function getZadanyalar(filter = {}) {
  const conds = [];
  const params = [];
  if (filter.obyekt && filter.obyekt !== 'Barchasi') {
    params.push(filter.obyekt);
    conds.push(`obyekt = $${params.length}`);
  }
  if (filter.oy && /^\d{4}-\d{2}$/.test(filter.oy)) {
    const lo = filter.oy + '-01';
    // oy oxiri: keyingi oyning 1-kuni (matnli taqqoslash YYYY-MM-DD formatida ishlaydi)
    const [y, m] = filter.oy.split('-').map(Number);
    const next = m === 12 ? `${y + 1}-01-01` : `${y}-${String(m + 1).padStart(2, '0')}-01`;
    params.push(lo, next);
    const a = params.length - 1, b = params.length;
    conds.push(`(
      (sana_boshlanish >= $${a} AND sana_boshlanish < $${b}) OR
      (sana_tugash      >= $${a} AND sana_tugash      < $${b})
    )`);
  }
  if (filter.assignee_login) {
    params.push(filter.assignee_login);
    conds.push(`assignee_login = $${params.length}`);
  }
  if (filter.brigada_id) {
    params.push(filter.brigada_id);
    conds.push(`brigada_id = $${params.length}`);
  }
  const where = conds.length ? 'WHERE ' + conds.join(' AND ') : '';
  const res = await query(`SELECT * FROM zadanyalar ${where} ORDER BY sana_boshlanish, created_at`, params);
  return res.rows;
}

async function getZadanyaById(id) {
  const res = await query('SELECT * FROM zadanyalar WHERE id = $1', [id]);
  return res.rows[0] || null;
}

async function updateZadanya(id, data) {
  const allowed = ['obyekt', 'blok', 'qavat', 'title', 'ish_turi', 'ish_turi_id',
                   'assignee_role', 'assignee_login', 'brigada_id', 'brigada_name',
                   'sana_boshlanish', 'sana_tugash', 'status', 'tavsif'];
  const fields = [];
  const params = [];
  for (const k of allowed) {
    if (data[k] !== undefined) {
      params.push(data[k] === '' ? null : data[k]);
      fields.push(`${k} = $${params.length}`);
    }
  }
  if (!fields.length) return getZadanyaById(id);
  fields.push('updated_at = NOW()');
  params.push(id);
  const res = await query(`UPDATE zadanyalar SET ${fields.join(', ')} WHERE id = $${params.length} RETURNING *`, params);
  return res.rows[0] || null;
}

async function setZadanyaStatus(id, status) {
  const res = await query(
    'UPDATE zadanyalar SET status = $1, updated_at = NOW() WHERE id = $2 RETURNING *',
    [status, id]
  );
  return res.rows[0] || null;
}

async function deleteZadanya(id) {
  await query('DELETE FROM zadanyalar WHERE id = $1', [id]);
  return true;
}

async function getZadanyaComments(zadanyaId) {
  const res = await query(
    'SELECT * FROM zadanya_comments WHERE zadanya_id = $1 ORDER BY created_at',
    [zadanyaId]
  );
  return res.rows;
}

async function addZadanyaComment(zadanyaId, authorLogin, authorRole, matn) {
  const id = uid('ZCM');
  const res = await query(`
    INSERT INTO zadanya_comments (id, zadanya_id, author_login, author_role, matn, created_at)
    VALUES ($1, $2, $3, $4, $5, NOW())
    RETURNING *
  `, [id, zadanyaId, authorLogin || null, authorRole || null, matn]);
  return res.rows[0];
}

module.exports = {
  createZadanya, getZadanyalar, getZadanyaById, updateZadanya,
  setZadanyaStatus, deleteZadanya, getZadanyaComments, addZadanyaComment,
};
