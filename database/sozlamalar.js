const { query } = require('./ulanish');

async function getSettings() {
  const res = await query('SELECT * FROM settings');
  const settings = {};
  res.rows.forEach(s => { settings[s.key] = s.value; });
  return settings;
}

async function updateSetting(key, value) {
  await query(`
    INSERT INTO settings (key, value) VALUES ($1, $2)
    ON CONFLICT (key) DO UPDATE SET value = $2
  `, [key, value]);
  return { [key]: value };
}

module.exports = { getSettings, updateSetting };
