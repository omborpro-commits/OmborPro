const { query, publicQuery, withOrgContext } = require('./ulanish');
const { uid, clean } = require('./yordamchi');
const { hashlangan, hashParol } = require('../utils/parol');
const { computeUserObyektPerms } = require('./ruxsat');

async function getUsers() {
  const res = await query('SELECT * FROM users');
  const users = {};
  res.rows.forEach(u => { users[u.login] = u; });
  return users;
}

async function getUser(login) {
  const res = await query('SELECT * FROM users WHERE login = $1', [login]);
  return res.rows[0] || null;
}

async function upsertUser(login, userData) {
  const existing = await getUser(login) || {};
  let pass = userData.pass !== undefined ? userData.pass : existing.pass;
  // Parolni hashlash: ochiq-matn kelsa hashlaymiz, allaqachon hash bo'lsa tegmaymiz
  if (pass && !hashlangan(pass)) {
    pass = await hashParol(pass);
  }
  const telegram_id = userData.telegram_id !== undefined ? userData.telegram_id : existing.telegram_id;
  const block = userData.block !== undefined ? userData.block : (existing.block || 'E');
  const active = userData.active !== undefined ? userData.active : (existing.active ?? true);
  const role = userData.role !== undefined ? userData.role : (existing.role || 'free');
  const tarif = userData.tarif !== undefined ? userData.tarif : (existing.tarif || 'free');

  let obyektValue = userData.obyekt !== undefined ? userData.obyekt : (existing.obyekt || ['Barchasi']);
  if (typeof obyektValue === 'string') {
    obyektValue = [obyektValue];
  }
  if (Array.isArray(obyektValue) && obyektValue.length === 0) {
    obyektValue = ['Barchasi'];
  }
  const obyektJson = JSON.stringify(obyektValue);

  const ombor = userData.ombor !== undefined ? userData.ombor : (existing.ombor || 'Barchasi');
  const can_edit_jurnal = userData.can_edit_jurnal !== undefined ? userData.can_edit_jurnal : (existing.can_edit_jurnal ?? false);
  const can_delete_jurnal = userData.can_delete_jurnal !== undefined ? userData.can_delete_jurnal : (existing.can_delete_jurnal ?? false);
  const can_assign_zayavka = userData.can_assign_zayavka !== undefined ? userData.can_assign_zayavka : (existing.can_assign_zayavka ?? false);
  const can_access_kirim_chiqim = userData.can_access_kirim_chiqim !== undefined ? userData.can_access_kirim_chiqim : (existing.can_access_kirim_chiqim ?? false);

  let worker_token = existing.worker_token || null;
  let worker_tokens = existing.worker_tokens || [];
  if (typeof worker_tokens === 'string') { try { worker_tokens = JSON.parse(worker_tokens); } catch(e) { worker_tokens = []; } }
  if (!Array.isArray(worker_tokens)) worker_tokens = [];

  if (['snabjenec', 'skladchi', 'prorab', 'kassir', 'boshliq'].includes(role) && !worker_token) {
    worker_token = require('crypto').randomBytes(24).toString('hex');
    if (!worker_tokens.includes(worker_token)) worker_tokens.push(worker_token);
  }

  // Obyekt ruxsatlarini rol/obyektga qarab sinxronlash: yangi user yoki rol o'zgarsa —
  // biriktirilgan obyektlarga rolning standart dastuplari materializatsiya qilinadi; rol
  // o'zgarmasa, admin qo'lda sozlagan ruxsatlar saqlanadi; biriktirilmagan obyekt o'chadi.
  const isNewUser = !existing.login;
  const roleChanged = !isNewUser && existing.role !== role;
  let existingPerms = existing.obyekt_permissions || {};
  if (typeof existingPerms === 'string') { try { existingPerms = JSON.parse(existingPerms); } catch (e) { existingPerms = {}; } }
  const obyektPerms = computeUserObyektPerms({
    role, objects: obyektValue, existingPerms, roleChanged, isNew: isNewUser
  });
  const obyektPermsJson = JSON.stringify(obyektPerms);

  const res = await query(`
    INSERT INTO users (login, pass, telegram_id, block, active, role, tarif, obyekt, ombor, can_edit_jurnal, can_delete_jurnal, can_assign_zayavka, can_access_kirim_chiqim, worker_token, worker_tokens, obyekt_permissions, updated_at)
    VALUES ($1, $2, $3, $4, $5, $6, $7, $8::jsonb, $9, $10, $11, $12, $13, $14, $15::jsonb, $16::jsonb, NOW())
    ON CONFLICT (login) DO UPDATE SET
      pass = EXCLUDED.pass,
      telegram_id = EXCLUDED.telegram_id,
      block = EXCLUDED.block,
      active = EXCLUDED.active,
      role = EXCLUDED.role,
      tarif = EXCLUDED.tarif,
      obyekt = EXCLUDED.obyekt,
      ombor = EXCLUDED.ombor,
      can_edit_jurnal = EXCLUDED.can_edit_jurnal,
      can_delete_jurnal = EXCLUDED.can_delete_jurnal,
      can_assign_zayavka = EXCLUDED.can_assign_zayavka,
      can_access_kirim_chiqim = EXCLUDED.can_access_kirim_chiqim,
      worker_token = EXCLUDED.worker_token,
      worker_tokens = EXCLUDED.worker_tokens,
      obyekt_permissions = EXCLUDED.obyekt_permissions,
      updated_at = NOW()
    RETURNING *
  `, [login, pass || '', telegram_id || '', block, active, role, tarif, obyektJson, ombor, can_edit_jurnal, can_delete_jurnal, can_assign_zayavka, can_access_kirim_chiqim, worker_token, JSON.stringify(worker_tokens), obyektPermsJson]);

  const _orgStorage = require('./ulanish')._orgStorage;
  const orgSchema = _orgStorage.getStore();
  if (orgSchema) {
    await publicQuery(
      `INSERT INTO global_users (login, org_schema) VALUES ($1, $2)
       ON CONFLICT (login) DO UPDATE SET org_schema = EXCLUDED.org_schema`,
      [login.toLowerCase(), orgSchema]
    );
  }

  return res.rows[0];
}

async function regenerateWorkerToken(login) {
  const token = require('crypto').randomBytes(24).toString('hex');
  await query(`
    UPDATE users SET
      worker_token = $1,
      worker_tokens = COALESCE(worker_tokens, '[]'::jsonb) || jsonb_build_array($1::text),
      updated_at = NOW()
    WHERE login = $2
  `, [token, login]);
  return token;
}

// Lazy migration uchun: eski ochiq-matn parolni hash bilan almashtiradi
async function updateUserPassHash(login, hash) {
  await query('UPDATE users SET pass = $1, updated_at = NOW() WHERE login = $2', [hash, login]);
}

async function getUserByWorkerToken(token) {
  if (!token) return null;
  const res = await query(
    `SELECT * FROM users WHERE (worker_token = $1 OR worker_tokens @> jsonb_build_array($1::text)) AND active = true LIMIT 1`,
    [token]
  );
  return res.rows[0] || null;
}

async function deleteUser(login) {
  await query('DELETE FROM users WHERE login = $1', [login]);
  await publicQuery('DELETE FROM global_users WHERE login = $1', [String(login).toLowerCase()]).catch(() => {});
}

module.exports = { getUsers, getUser, upsertUser, updateUserPassHash, regenerateWorkerToken, getUserByWorkerToken, deleteUser };
