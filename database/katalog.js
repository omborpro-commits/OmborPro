const { query } = require('./ulanish');
const { uid, clean } = require('./yordamchi');

// Jadval nomlari -> foydalanuvchiga ko'rinadigan yorliqlar (o'chirish taqiqi xabarlari uchun)
const TABLE_LABELS = {
  jurnal: 'Jurnal (kirim/chiqim)',
  rasxot_requests: 'Rasxot',
  abyom: 'Abyom',
  prorab_jurnal: 'Prorab jurnali',
  zayavka: 'Zayavka',
  nakladnoy: 'Nakladnoy',
  nakladnoy_items: 'Nakladnoy',
  sotuv_records: 'Sotuv',
  brigade_payments: 'Brigada to\'lovlari',
  inventarizatsiya: 'Inventarizatsiya',
  inv_links: 'Inventar havola',
  transfers: 'Ko\'chirish',
  transfer_requests: 'Ko\'chirish so\'rovi'
};
const lbl = (t) => TABLE_LABELS[t] || t;

// Bir nechta jadval bo'yicha "name" qiymati nechta yozuvda uchrashini sanaydi.
// cols — [{table_name, column_name}] ro'yxati; skip — hisobga olinmaydigan jadvallar to'plami.
async function _countUsage(cols, skip, name) {
  const byTable = {};
  for (const c of cols.rows) {
    if (skip.has(c.table_name)) continue;
    const r = await query(`SELECT COUNT(*)::int AS n FROM "${c.table_name}" WHERE "${c.column_name}" = $1`, [name]);
    const n = r.rows[0].n;
    if (n > 0) byTable[c.table_name] = (byTable[c.table_name] || 0) + n;
  }
  return byTable; // { jadval: son }
}

function _usageError(what, name, byTable) {
  const total = Object.values(byTable).reduce((s, n) => s + n, 0);
  // Bir xil yorliqqa ega jadvallarni birlashtiramiz (masalan nakladnoy + nakladnoy_items)
  const byLabel = {};
  for (const [t, n] of Object.entries(byTable)) byLabel[lbl(t)] = (byLabel[lbl(t)] || 0) + n;
  const parts = Object.entries(byLabel).map(([l, n]) => `${l}: ${n} ta`).join(', ');
  return new Error(`«${name}» ${what} o'chirib bo'lmaydi — unga bog'liq ${total} ta yozuv bor (${parts}). Avval o'sha yozuvlarni o'chiring, keyin buni o'chira olasiz.`);
}

async function getKatalog() {
  const res = await query('SELECT * FROM katalog WHERE active = true ORDER BY nom');
  return res.rows;
}

async function upsertProduct(name, unit, oldNom, extra = {}) {
  const id = uid('PRD');
  const kategoriya = extra.kategoriya || null;
  const minQ = extra.min != null ? Number(extra.min) || 0 : null;
  const narx = extra.narx != null ? Number(extra.narx) || 0 : null;

  if (oldNom) {
    const oldNormalized = clean(oldNom).toLowerCase();
    const res = await query(`
      UPDATE katalog SET
        nom = $1, olv = $2,
        kategoriya = COALESCE($3, kategoriya),
        min_qoldiq = COALESCE($4, min_qoldiq),
        narx = COALESCE($5, narx),
        updated_at = NOW()
      WHERE LOWER(nom) = $6 RETURNING *
    `, [clean(name), clean(unit || ''), kategoriya, minQ, narx, oldNormalized]);
    if (res.rows[0]) return res.rows[0];
  }

  const res = await query(`
    INSERT INTO katalog (id, nom, olv, kategoriya, min_qoldiq, narx, active, created_at)
    VALUES ($1, $2, $3, $4, $5, $6, true, NOW())
    ON CONFLICT (nom) DO UPDATE SET
      olv = COALESCE(NULLIF(EXCLUDED.olv, ''), katalog.olv),
      kategoriya = COALESCE(EXCLUDED.kategoriya, katalog.kategoriya),
      min_qoldiq = COALESCE(EXCLUDED.min_qoldiq, katalog.min_qoldiq),
      narx = COALESCE(EXCLUDED.narx, katalog.narx),
      updated_at = NOW()
    RETURNING *
  `, [id, clean(name), clean(unit || ''), kategoriya, minQ, narx]);
  return res.rows[0];
}

// Mahsulot biror yozuvda (jurnal/transfer/zayavka/nakladnoy/sotuv) ishlatilganmi — son bo'yicha
async function productUsage(name) {
  const cols = await query(`
    SELECT table_name, column_name FROM information_schema.columns
    WHERE table_schema = current_schema()
      AND column_name = 'mahsulot'
      AND data_type IN ('character varying','text','character')`);
  // history — o'chirilgan/tahrirlangan yozuvlar arxivi, o'chirishni to'smasligi kerak
  return await _countUsage(cols, new Set(['history']), name);
}

async function deleteProduct(name) {
  name = String(name || '').trim();
  // Aniq katalog yozuvini topamiz (registrdan qat'i nazar) — haqiqiy nom bilan tekshiramiz
  const prod = await query('SELECT nom FROM katalog WHERE LOWER(nom) = LOWER($1)', [name]);
  const realNom = prod.rows[0]?.nom || name;
  const usage = await productUsage(realNom);
  if (Object.keys(usage).length) throw _usageError('mahsulotini', realNom, usage);
  await query('UPDATE katalog SET active = false WHERE LOWER(nom) = LOWER($1)', [name]);
}

async function getObyektlar() {
  const res = await query('SELECT name FROM obyektlar ORDER BY id');
  return res.rows.map(r => r.name);
}

async function addObyekt(name) {
  name = String(name || '').trim();
  if (!name) throw new Error('Nom kerak');
  // Katta-kichik harfga befarq dublikat tekshiruvi ("almaz tower" va "Almaz tower" — bitta)
  const dup = await query('SELECT name FROM obyektlar WHERE LOWER(name) = LOWER($1)', [name]);
  if (dup.rows.length) throw new Error(`Bu nomli obyekt allaqachon bor: "${dup.rows[0].name}"`);
  await query('INSERT INTO obyektlar (name) VALUES ($1)', [name]);
  return await getObyektlar();
}

// Obyekt biror yozuvda (jurnal/rasxot/abyom/...) ishlatilganmi — jadval bo'yicha son
async function obyektUsage(name) {
  const cols = await query(`
    SELECT table_name, column_name FROM information_schema.columns
    WHERE table_schema = current_schema()
      AND column_name IN ('obyekt','from_obyekt','to_obyekt')
      AND data_type IN ('character varying','text','character')`);
  // users — obyekt biriktirilishi (yozuv emas), obyekt_config — sozlama, history — arxiv: e'tiborga olinmaydi
  return await _countUsage(cols, new Set(['users', 'obyekt_config', 'obyektlar', 'history']), name);
}

async function removeObyekt(name) {
  name = String(name || '').trim();
  const usage = await obyektUsage(name);
  if (Object.keys(usage).length) throw _usageError('obyektini', name, usage);
  await query('DELETE FROM obyektlar WHERE name = $1', [name]);
  await query('DELETE FROM obyekt_config WHERE name = $1', [name]); // bog'liq sozlama tozalansin
  return await getObyektlar();
}

// Obyektni qayta nomlash — nom barcha jadvallarda ishlatilgani uchun hammasini yangilaydi
async function renameObyekt(oldName, newName) {
  oldName = String(oldName || '').trim();
  newName = String(newName || '').trim();
  if (!oldName || !newName) throw new Error('Eski va yangi nom kerak');
  if (oldName === newName) return await getObyektlar();
  // Katta-kichik harfga befarq dublikat: BOSHQA obyekt shu nomda bo'lsa — taqiqlanadi.
  // ("almaz tower"ni o'zini "Almaz Tower" qilib registr tuzatishga ruxsat bor.)
  const dup = await query('SELECT name FROM obyektlar WHERE LOWER(name) = LOWER($1) AND name <> $2', [newName, oldName]);
  if (dup.rows.length) throw new Error(`Bu nomli obyekt allaqachon bor: "${dup.rows[0].name}"`);
  // Obyekt nomi matn ustunlarda saqlangan barcha jadvallar
  // (jurnal, rasxot_requests, abyom, pto_smeta, prorab_jurnal, transfers.from/to_obyekt, ...).
  // users jadvali alohida ishlanadi (obyekt — JSONB massiv, obyekt_permissions — JSONB kalit).
  const cols = await query(`
    SELECT table_name, column_name FROM information_schema.columns
    WHERE table_schema = current_schema()
      AND column_name IN ('obyekt','from_obyekt','to_obyekt')
      AND data_type IN ('character varying','text','character')
      AND table_name <> 'users'`);
  for (const c of cols.rows) {
    await query(`UPDATE "${c.table_name}" SET "${c.column_name}" = $1 WHERE "${c.column_name}" = $2`, [newName, oldName]);
  }
  // users.obyekt — JSONB massiv: ichidagi mos elementni almashtirish
  await query(`
    UPDATE users SET obyekt = (
      SELECT jsonb_agg(CASE WHEN elem = to_jsonb($2::text) THEN to_jsonb($1::text) ELSE elem END)
      FROM jsonb_array_elements(obyekt) elem)
    WHERE jsonb_typeof(obyekt) = 'array' AND obyekt @> jsonb_build_array($2::text)`, [newName, oldName]);
  // users.obyekt_permissions — JSONB obyekt: kalitni qayta nomlash
  await query(`
    UPDATE users SET obyekt_permissions =
      (obyekt_permissions - $2::text) || jsonb_build_object($1::text, obyekt_permissions -> $2::text)
    WHERE obyekt_permissions ? $2::text`, [newName, oldName]);
  // obyekt_config — nomi "name" ustunida
  await query('UPDATE obyekt_config SET name = $1 WHERE name = $2', [newName, oldName]);
  // asosiy ro'yxat
  await query('UPDATE obyektlar SET name = $1 WHERE name = $2', [newName, oldName]);
  return await getObyektlar();
}

async function getOmborlar() {
  const res = await query('SELECT name FROM omborlar ORDER BY id');
  return res.rows.map(r => r.name);
}

async function addOmbor(name) {
  await query('INSERT INTO omborlar (name) VALUES ($1) ON CONFLICT (name) DO NOTHING', [name]);
  return await getOmborlar();
}

async function removeOmbor(name) {
  await query('DELETE FROM omborlar WHERE name = $1', [name]);
  return getOmborlar();
}

module.exports = { getKatalog, upsertProduct, deleteProduct, productUsage, getObyektlar, addObyekt, removeObyekt, obyektUsage, renameObyekt, getOmborlar, addOmbor, removeOmbor };
