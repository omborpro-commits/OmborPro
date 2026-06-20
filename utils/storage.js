/**
 * storage.js — Mahalliy rasm saqlash qatlami (Telegram o'rniga)
 *
 * Tuzilma:
 *   storage/{schema}/nakladnoy/   ← doimiy (nakladnoy hujjat rasmi)
 *   storage/{schema}/zayavka/     ← vaqtinchalik (mahsulot rasmi, kirimdan keyin o'chadi)
 *
 * Har bir tashkilot (schema) o'z papkasi va o'z kvotasiga ega.
 * Kvota `settings.storage_quota_gb` kalitidan o'qiladi (default 40 GB).
 */
const fs = require('fs');
const fsp = fs.promises;
const path = require('path');
const crypto = require('crypto');
let Jimp = null;
try { Jimp = require('jimp'); } catch (e) { /* jimp yo'q bo'lsa siqishsiz saqlaymiz */ }

const { _orgStorage } = require('../database/ulanish');
const log = require('./logger')('storage');

const ROOT = path.join(__dirname, '..', 'storage');
const KINDS = ['nakladnoy', 'zayavka', 'transfer'];
const DEFAULT_QUOTA_GB = 40;
const MAX_WIDTH = 1280;          // siqishda maksimal kenglik
const JPEG_QUALITY = 75;

// Joriy tashkilot schema'si (worker-token oqimlarda bo'sh → public)
function currentSchema() {
  const s = _orgStorage.getStore();
  return (s && /^[a-z][a-z0-9_]*$/.test(s)) ? s : 'public';
}

async function ensureDir(dir) {
  await fsp.mkdir(dir, { recursive: true });
}

function schemaRoot(schema) {
  return path.join(ROOT, schema || currentSchema());
}

// base64 data-URL ni { mime, buffer } ga aylantirish
function parseDataUrl(dataUrl) {
  if (typeof dataUrl !== 'string') return null;
  const m = dataUrl.match(/^data:([^;]+);base64,(.+)$/s);
  if (!m) return null;
  return { mime: m[1], buffer: Buffer.from(m[2], 'base64') };
}

// Rasmni siqish (jimp bo'lsa) — JPEG buffer qaytaradi
async function compress(buffer) {
  if (!Jimp) return { buffer, ext: 'jpg' };
  try {
    const img = await Jimp.read(buffer);
    if (img.bitmap.width > MAX_WIDTH) img.resize(MAX_WIDTH, Jimp.AUTO);
    img.quality(JPEG_QUALITY);
    const out = await img.getBufferAsync(Jimp.MIME_JPEG);
    return { buffer: out, ext: 'jpg' };
  } catch (e) {
    log.warn('Rasm siqilmadi, original saqlanadi', { error: e.message });
    return { buffer, ext: 'jpg' };
  }
}

// Papka hajmini rekursiv hisoblash → { bytes, count }
async function dirStats(dir) {
  let bytes = 0, count = 0;
  let entries;
  try { entries = await fsp.readdir(dir, { withFileTypes: true }); }
  catch (e) { return { bytes: 0, count: 0 }; }
  for (const ent of entries) {
    const full = path.join(dir, ent.name);
    if (ent.isDirectory()) {
      const sub = await dirStats(full);
      bytes += sub.bytes; count += sub.count;
    } else {
      try { const st = await fsp.stat(full); bytes += st.size; count += 1; } catch (e) {}
    }
  }
  return { bytes, count };
}

// Kvota (bytes) — settings dan o'qiladi
async function quotaBytes() {
  let gb = DEFAULT_QUOTA_GB;
  try {
    const store = require('../store');
    const s = await store.getSettings();
    const v = Number(s && s.storage_quota_gb);
    if (isFinite(v) && v > 0) gb = v;
  } catch (e) { /* default */ }
  return gb * 1024 * 1024 * 1024;
}

// Joriy schema bo'yicha ishlatilgan hajm va kvota
async function getUsage(schema) {
  schema = schema || currentSchema();
  const { bytes, count } = await dirStats(schemaRoot(schema));
  const quota = await quotaBytes();
  return {
    schema,
    usedBytes: bytes,
    usedMb: +(bytes / 1024 / 1024).toFixed(1),
    usedGb: +(bytes / 1024 / 1024 / 1024).toFixed(3),
    quotaBytes: quota,
    quotaGb: +(quota / 1024 / 1024 / 1024).toFixed(0),
    percent: quota ? Math.min(100, +((bytes / quota) * 100).toFixed(1)) : 0,
    fileCount: count
  };
}

/**
 * Rasmni saqlash.
 * @param {Object} opts { kind: 'nakladnoy'|'zayavka', base64, prefix }
 * @returns {Promise<{ url, bytes }>}
 */
async function saveImage({ kind, base64, prefix }) {
  if (!KINDS.includes(kind)) throw new Error('Noto\'g\'ri rasm turi: ' + kind);
  const parsed = parseDataUrl(base64);
  if (!parsed) throw new Error('Noto\'g\'ri rasm formati (data-URL kerak)');

  const { buffer, ext } = await compress(parsed.buffer);

  // Kvota tekshiruvi
  const usage = await getUsage();
  if (usage.usedBytes + buffer.length > usage.quotaBytes) {
    throw new Error(`Storage to'lgan (${usage.usedGb}/${usage.quotaGb} GB). Eski rasmlarni tozalang yoki kvotani oshiring.`);
  }

  const schema = currentSchema();
  const dir = path.join(schemaRoot(schema), kind);
  await ensureDir(dir);

  const name = `${prefix || kind}-${Date.now()}-${crypto.randomBytes(4).toString('hex')}.${ext}`;
  await fsp.writeFile(path.join(dir, name), buffer);

  const url = `/storage/${schema}/${kind}/${name}`;
  log.info('Rasm saqlandi', { url, bytes: buffer.length });
  return { url, bytes: buffer.length };
}

/**
 * Xom faylni (PDF kabi, siqilmasdan) saqlash.
 * @param {Object} opts { kind, buffer, ext, prefix }
 * @returns {Promise<{ url, bytes }>}
 */
async function saveBuffer({ kind, buffer, ext = 'bin', prefix }) {
  if (!KINDS.includes(kind)) throw new Error('Noto\'g\'ri fayl turi: ' + kind);
  if (!Buffer.isBuffer(buffer)) throw new Error('Buffer kerak');

  const usage = await getUsage();
  if (usage.usedBytes + buffer.length > usage.quotaBytes) {
    throw new Error(`Storage to'lgan (${usage.usedGb}/${usage.quotaGb} GB). Eski fayllarni tozalang yoki kvotani oshiring.`);
  }

  const schema = currentSchema();
  const dir = path.join(schemaRoot(schema), kind);
  await ensureDir(dir);

  const name = `${prefix || kind}-${Date.now()}-${crypto.randomBytes(4).toString('hex')}.${ext}`;
  await fsp.writeFile(path.join(dir, name), buffer);

  const url = `/storage/${schema}/${kind}/${name}`;
  log.info('Fayl saqlandi', { url, bytes: buffer.length });
  return { url, bytes: buffer.length };
}

// /storage/... URL ni xavfsiz absolute yo'lga aylantirish (traversal himoyasi)
function urlToAbs(url) {
  if (typeof url !== 'string' || !url.startsWith('/storage/')) return null;
  const rel = url.replace(/^\/storage\//, '');
  const abs = path.join(ROOT, rel);
  if (!abs.startsWith(ROOT + path.sep)) return null;  // traversal bloklash
  return abs;
}

// Bitta rasmni o'chirish (yo'q bo'lsa jim o'tadi)
async function deleteImage(url) {
  const abs = urlToAbs(url);
  if (!abs) return false;
  try { await fsp.unlink(abs); log.info('Rasm o\'chirildi', { url }); return true; }
  catch (e) { if (e.code !== 'ENOENT') log.warn('O\'chirish xatosi', { url, error: e.message }); return false; }
}

/**
 * Yetim (orphan) mahsulot rasmlari — zayavka papkasidagi, lekin
 * aktiv (kirim bo'lmagan) zayavkaga bog'lanmagan fayllar.
 */
async function listOrphans(schema) {
  schema = schema || currentSchema();
  const dir = path.join(schemaRoot(schema), 'zayavka');
  let files;
  try { files = await fsp.readdir(dir); } catch (e) { return []; }

  // Aktiv (kirim qilinmagan) zayavkalardagi ishlatilayotgan rasmlar
  const inUse = new Set();
  try {
    const store = require('../store');
    const rows = await store.query(
      `SELECT image_path FROM zayavka WHERE image_path IS NOT NULL AND accepted_at IS NULL`
    );
    rows.rows.forEach(r => { if (r.image_path) inUse.add(r.image_path); });
  } catch (e) { log.warn('orphan: zayavka o\'qilmadi', { error: e.message }); }

  const out = [];
  for (const f of files) {
    const url = `/storage/${schema}/zayavka/${f}`;
    if (inUse.has(url)) continue;
    try {
      const st = await fsp.stat(path.join(dir, f));
      out.push({ url, name: f, bytes: st.size, mtime: st.mtime });
    } catch (e) {}
  }
  return out;
}

// Tanlangan (yoki barcha) yetim rasmlarni o'chirish
async function deleteOrphans(urls, schema) {
  let targets = urls;
  if (!Array.isArray(targets) || !targets.length) {
    targets = (await listOrphans(schema)).map(o => o.url);
  }
  let deleted = 0;
  for (const u of targets) {
    if (await deleteImage(u)) deleted++;
  }
  return { deleted, total: targets.length };
}

/**
 * Yetim nakladnoy rasmlari — nakladnoy/ papkasidagi, lekin
 * jurnal.nakladnoy_img da ishlatilmagan fayllar.
 */
async function listNakladnoyOrphans(schema) {
  schema = schema || currentSchema();
  const dir = path.join(schemaRoot(schema), 'nakladnoy');
  let files;
  try { files = await fsp.readdir(dir); } catch (e) { return []; }

  const inUse = new Set();
  try {
    const store = require('../store');
    const rows = await store.query(
      `SELECT nakladnoy_img FROM jurnal WHERE nakladnoy_img IS NOT NULL AND nakladnoy_img LIKE '/storage/%'`
    );
    rows.rows.forEach(r => { if (r.nakladnoy_img) inUse.add(r.nakladnoy_img); });
    // nakladnoy.photo_url dan ham
    const nklRows = await store.query(
      `SELECT photo_url FROM nakladnoy WHERE photo_url IS NOT NULL AND photo_url LIKE '/storage/%'`
    );
    nklRows.rows.forEach(r => { if (r.photo_url) inUse.add(r.photo_url); });
  } catch (e) { log.warn('orphan-nakladnoy: jurnal o\'qilmadi', { error: e.message }); }

  const out = [];
  for (const f of files) {
    const url = `/storage/${schema}/nakladnoy/${f}`;
    if (inUse.has(url)) continue;
    try {
      const st = await fsp.stat(path.join(dir, f));
      out.push({ url, name: f, bytes: st.size, mtime: st.mtime });
    } catch (e) {}
  }
  return out;
}

async function deleteNakladnoyOrphans(urls, schema) {
  let targets = urls;
  if (!Array.isArray(targets) || !targets.length) {
    targets = (await listNakladnoyOrphans(schema)).map(o => o.url);
  }
  let deleted = 0;
  for (const u of targets) {
    if (await deleteImage(u)) deleted++;
  }
  return { deleted, total: targets.length };
}

module.exports = {
  saveImage, saveBuffer, deleteImage, getUsage,
  listOrphans, deleteOrphans,
  listNakladnoyOrphans, deleteNakladnoyOrphans,
  urlToAbs, currentSchema, ROOT, DEFAULT_QUOTA_GB
};
