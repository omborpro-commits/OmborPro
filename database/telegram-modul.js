const { query } = require('./ulanish');
const { uid, clean } = require('./yordamchi');

async function getTelegramBots() {
  const res = await query('SELECT * FROM telegram_bots ORDER BY created_at DESC');
  return res.rows;
}

async function getTelegramBot(id) {
  const res = await query('SELECT * FROM telegram_bots WHERE id = $1', [id]);
  return res.rows[0] || null;
}

async function getTelegramBotByToken(token) {
  const res = await query('SELECT * FROM telegram_bots WHERE token = $1', [token]);
  return res.rows[0] || null;
}

async function addTelegramBot({ name, token, accessCode, createdBy }) {
  const id = uid('TGB');
  const res = await query(`
    INSERT INTO telegram_bots (id, name, token, access_code, active, created_by, created_at)
    VALUES ($1, $2, $3, $4, true, $5, NOW())
    ON CONFLICT (token) DO UPDATE SET
      name = EXCLUDED.name,
      access_code = EXCLUDED.access_code,
      active = true,
      updated_at = NOW()
    RETURNING *
  `, [id, clean(name || 'Bot'), token, String(accessCode), createdBy || 'system']);
  return res.rows[0];
}

async function updateTelegramBot(id, updates) {
  const fields = []; const values = []; let idx = 1;
  const allowed = { name: 'name', accessCode: 'access_code', active: 'active',
                    aiApiKey: 'ai_api_key', aiBaseUrl: 'ai_base_url', aiModel: 'ai_model' };
  for (const [key, value] of Object.entries(updates)) {
    const col = allowed[key];
    if (!col) continue;
    fields.push(`${col} = $${idx}`); values.push(value); idx++;
  }
  if (!fields.length) return await getTelegramBot(id);
  fields.push('updated_at = NOW()');
  values.push(id);
  const res = await query(`UPDATE telegram_bots SET ${fields.join(', ')} WHERE id = $${idx} RETURNING *`, values);
  return res.rows[0];
}

async function deleteTelegramBot(id) {
  await query('DELETE FROM telegram_bots WHERE id = $1', [id]);
}

async function getTelegramSession(chatId) {
  const res = await query('SELECT * FROM telegram_sessions WHERE chat_id = $1', [String(chatId)]);
  return res.rows[0] || null;
}

async function upsertTelegramSession(chatId, data) {
  const existing = await getTelegramSession(chatId) || {};
  const bot_id = data.botId !== undefined ? data.botId : existing.bot_id;
  const user_login = data.userLogin !== undefined ? data.userLogin : existing.user_login;
  const state = data.state !== undefined ? data.state : (existing.state || 'idle');
  const state_data = data.stateData !== undefined ? data.stateData : (existing.state_data || {});
  const res = await query(`
    INSERT INTO telegram_sessions (chat_id, bot_id, user_login, state, state_data, last_active, created_at)
    VALUES ($1, $2, $3, $4, $5::jsonb, NOW(), NOW())
    ON CONFLICT (chat_id) DO UPDATE SET
      bot_id = EXCLUDED.bot_id,
      user_login = EXCLUDED.user_login,
      state = EXCLUDED.state,
      state_data = EXCLUDED.state_data,
      last_active = NOW()
    RETURNING *
  `, [String(chatId), bot_id, user_login, state, JSON.stringify(state_data)]);
  return res.rows[0];
}

async function clearTelegramSession(chatId) {
  await query('DELETE FROM telegram_sessions WHERE chat_id = $1', [String(chatId)]);
}

module.exports = { getTelegramBots, getTelegramBot, getTelegramBotByToken, addTelegramBot, updateTelegramBot, deleteTelegramBot, getTelegramSession, upsertTelegramSession, clearTelegramSession };
