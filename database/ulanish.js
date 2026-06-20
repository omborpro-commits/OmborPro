const { Pool } = require('pg');
const { AsyncLocalStorage } = require('async_hooks');
const log = require('../utils/logger')('database:ulanish');

// SSL ni aniqlash: managed/masofaviy DB uchun SSL, bir serverdagi local Postgres uchun yo'q.
// DATABASE_SSL=true|false bilan majburiy boshqarish mumkin.
function resolveSsl() {
  const url = process.env.DATABASE_URL || '';
  if (process.env.DATABASE_SSL === 'true') return { rejectUnauthorized: false };
  if (process.env.DATABASE_SSL === 'false') return false;
  if (!url) return false;
  // localhost / 127.0.0.1 yoki sslmode=disable — SSL kerak emas
  if (/@(localhost|127\.0\.0\.1)([:/]|$)/.test(url) || /sslmode=disable/.test(url)) return false;
  // Aks holda (masofaviy/managed DB) — SSL
  return { rejectUnauthorized: false };
}

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: resolveSsl(),
  max: 10,
  idleTimeoutMillis: 30000,
  connectionTimeoutMillis: 10000
});

pool.on('error', (err) => {
  log.error('PG pool xatosi', { error: err.message });
});

pool.on('connect', () => {
  log.debug('PG client ulandi');
});

const _orgStorage = new AsyncLocalStorage();

async function query(text, params) {
  const schema = _orgStorage.getStore();
  const start = Date.now();
  const client = await pool.connect();
  try {
    if (schema) {
      await client.query(`SET search_path TO "${schema}",public`);
    } else {
      await client.query(`SET search_path TO public`);
    }
    const res = await client.query(text, params);
    const ms = Date.now() - start;
    if (ms > 1500) log.warn('Sekin so\'rov', { ms, schema: schema || 'public', text: text.slice(0, 120) });
    return res;
  } catch (e) {
    log.error('So\'rov xatosi', { error: e.message, code: e.code, schema: schema || 'public', text: text.slice(0, 200) });
    throw e;
  } finally {
    client.release();
  }
}

function withOrgContext(schema, fn) {
  if (!schema) return fn();
  return _orgStorage.run(schema, fn);
}

async function publicQuery(text, params) {
  return pool.query(text, params);
}

async function createOrgSchema(schemaName) {
  if (!schemaName || !/^[a-z][a-z0-9_]*$/.test(schemaName)) {
    throw new Error('Noto\'g\'ri schema nomi: ' + schemaName);
  }
  await pool.query(`CREATE SCHEMA IF NOT EXISTS "${schemaName}"`);
  const initTables = require('./jadvallar');
  await withOrgContext(schemaName, () => initTables(false));
  log.info('Yangi org schema yaratildi', { schemaName });
}

async function getGlobalUser(login) {
  const res = await publicQuery(
    'SELECT login, org_schema FROM global_users WHERE login = $1',
    [String(login).toLowerCase()]
  );
  return res.rows[0] || null;
}

async function pingDb() {
  const res = await query('SELECT NOW() as now');
  return res.rows[0].now;
}

module.exports = { pool, query, publicQuery, withOrgContext, createOrgSchema, getGlobalUser, pingDb, _orgStorage };
