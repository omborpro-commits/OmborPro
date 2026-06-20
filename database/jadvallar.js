const { query, publicQuery, withOrgContext, pool, _orgStorage } = require('./ulanish');
const log = require('../utils/logger')('database:jadvallar');

async function initTables(seed = true) {
  await pool.query(`CREATE TABLE IF NOT EXISTS public.organizations (
    id VARCHAR(50) PRIMARY KEY,
    name VARCHAR(255),
    schema_name VARCHAR(63) NOT NULL UNIQUE,
    owner_login VARCHAR(100) NOT NULL,
    plan VARCHAR(20) DEFAULT 'trial',
    trial_expires_at TIMESTAMP,
    created_at TIMESTAMP DEFAULT NOW(),
    updated_at TIMESTAMP DEFAULT NOW()
  )`);

  await pool.query(`CREATE TABLE IF NOT EXISTS public.global_users (
    login VARCHAR(100) PRIMARY KEY,
    org_schema VARCHAR(63),
    created_at TIMESTAMP DEFAULT NOW()
  )`);

  await pool.query(`CREATE TABLE IF NOT EXISTS public.orders (
    id VARCHAR(50) PRIMARY KEY,
    name VARCHAR(255) NOT NULL,
    email VARCHAR(255) NOT NULL,
    phone VARCHAR(50),
    company VARCHAR(255),
    tarif VARCHAR(20) DEFAULT 'pro',
    status VARCHAR(20) DEFAULT 'new',
    notes TEXT,
    user_login VARCHAR(100),
    created_at TIMESTAMP DEFAULT NOW(),
    activated_at TIMESTAMP
  )`);
  try { await pool.query(`CREATE INDEX IF NOT EXISTS public_orders_status_idx ON public.orders(status)`); } catch(e) {}
  try { await pool.query(`CREATE INDEX IF NOT EXISTS public_orders_email_idx ON public.orders(email)`); } catch(e) {}

  await query(`CREATE TABLE IF NOT EXISTS users (
    login VARCHAR(100) PRIMARY KEY, pass VARCHAR(255), telegram_id VARCHAR(50),
    block VARCHAR(1) DEFAULT 'E', active BOOLEAN DEFAULT true, role VARCHAR(20) DEFAULT 'free',
    obyekt JSONB DEFAULT '["Barchasi"]'::jsonb, ombor VARCHAR(100) DEFAULT 'Barchasi',
    can_edit_jurnal BOOLEAN DEFAULT true, can_delete_jurnal BOOLEAN DEFAULT true,
    created_at TIMESTAMP DEFAULT NOW(), updated_at TIMESTAMP DEFAULT NOW()
  )`);

  await query(`CREATE TABLE IF NOT EXISTS jurnal (
    id VARCHAR(50) PRIMARY KEY, sana VARCHAR(20), tur VARCHAR(30), mahsulot VARCHAR(255),
    miqdor NUMERIC(15,4), narx NUMERIC(15,2), summa NUMERIC(15,2), tomon VARCHAR(255),
    obyekt VARCHAR(100), izoh TEXT, operator VARCHAR(100),
    editedby VARCHAR(100), editedat TIMESTAMP,
    created_at TIMESTAMP DEFAULT NOW(), updated_at TIMESTAMP DEFAULT NOW()
  )`);

  await query(`CREATE TABLE IF NOT EXISTS history (
    id VARCHAR(50) PRIMARY KEY, sana VARCHAR(20), tur VARCHAR(30), mahsulot VARCHAR(255),
    miqdor NUMERIC(15,4), narx NUMERIC(15,2), summa NUMERIC(15,2), tomon VARCHAR(255),
    obyekt VARCHAR(100), izoh TEXT, operator VARCHAR(100),
    action VARCHAR(20), editedby VARCHAR(100), deletedby VARCHAR(100),
    newvalues JSONB, timestamp TIMESTAMP DEFAULT NOW()
  )`);
  // 'Inventarizatsiya' (16) VARCHAR(10) ga sig'maydi — tur ustunini kengaytiramiz
  try { await query(`ALTER TABLE jurnal ALTER COLUMN tur TYPE VARCHAR(30)`); } catch(e) {}
  try { await query(`ALTER TABLE history ALTER COLUMN tur TYPE VARCHAR(30)`); } catch(e) {}

  await query(`CREATE TABLE IF NOT EXISTS katalog (
    id VARCHAR(50) PRIMARY KEY, nom VARCHAR(255) UNIQUE, olv VARCHAR(50),
    active BOOLEAN DEFAULT true, created_at TIMESTAMP DEFAULT NOW(), updated_at TIMESTAMP DEFAULT NOW()
  )`);

  await query(`CREATE TABLE IF NOT EXISTS obyektlar (id SERIAL PRIMARY KEY, name VARCHAR(100) UNIQUE)`);
  await query(`CREATE TABLE IF NOT EXISTS omborlar (id SERIAL PRIMARY KEY, name VARCHAR(100) UNIQUE)`);

  await query(`CREATE TABLE IF NOT EXISTS firms (
    id VARCHAR(50) PRIMARY KEY, name VARCHAR(255) UNIQUE, inn VARCHAR(50),
    telegram VARCHAR(100), phone VARCHAR(50), address TEXT, note TEXT,
    active BOOLEAN DEFAULT true, created_at TIMESTAMP DEFAULT NOW(), updated_at TIMESTAMP DEFAULT NOW()
  )`);

  // Hisob raqamlari (rekvizitlar) — bizning to'lov qiluvchi yuridik shaxslarimiz.
  // Obyektga bog'lanadi (obyekt_config.settings.schotlar) va zayavkada ko'rsatiladi.
  await query(`CREATE TABLE IF NOT EXISTS schotlar (
    id VARCHAR(50) PRIMARY KEY,
    nom VARCHAR(255) NOT NULL,
    inn VARCHAR(50),
    schot VARCHAR(50),
    bank VARCHAR(255),
    mfo VARCHAR(20),
    manzil TEXT,
    izoh TEXT,
    active BOOLEAN DEFAULT true,
    created_at TIMESTAMP DEFAULT NOW(),
    updated_at TIMESTAMP DEFAULT NOW()
  )`);

  await query(`CREATE TABLE IF NOT EXISTS settings (key VARCHAR(100) PRIMARY KEY, value TEXT)`);

  await query(`CREATE TABLE IF NOT EXISTS inv_links (
    id VARCHAR(50) PRIMARY KEY, token TEXT UNIQUE, obyekt VARCHAR(100),
    operator VARCHAR(100), status VARCHAR(20) DEFAULT 'jarayonda', sana VARCHAR(20),
    vaqt VARCHAR(20), diffs JSONB, yakunlangan_vaqt VARCHAR(20), created_at TIMESTAMP DEFAULT NOW()
  )`);
  // JWT token VARCHAR(100) ga sig'maydi — mavjud bazada ustunni kengaytiramiz
  try { await query(`ALTER TABLE inv_links ALTER COLUMN token TYPE TEXT`); } catch(e) {}

  await query(`CREATE TABLE IF NOT EXISTS transfers (
    id VARCHAR(50) PRIMARY KEY, sana VARCHAR(20), kimdan VARCHAR(100), kimga VARCHAR(100),
    mahsulot VARCHAR(255), miqdor NUMERIC(15,4), operator VARCHAR(100), created_at TIMESTAMP DEFAULT NOW()
  )`);

  try { await query(`CREATE TABLE IF NOT EXISTS transfer_requests (
    id VARCHAR(50) PRIMARY KEY,
    sana VARCHAR(20),
    from_obyekt VARCHAR(100) NOT NULL,
    to_obyekt VARCHAR(100) NOT NULL,
    items JSONB DEFAULT '[]',
    status VARCHAR(20) DEFAULT 'pending',
    operator VARCHAR(100),
    izoh TEXT DEFAULT '',
    nakladnoy_token VARCHAR(64) UNIQUE,
    confirmed_by VARCHAR(100),
    confirmed_at TIMESTAMP,
    cancelled_by VARCHAR(100),
    cancelled_at TIMESTAMP,
    created_at TIMESTAMP DEFAULT NOW()
  )`); } catch(e) {}

  await query(`CREATE TABLE IF NOT EXISTS inventarizatsiya (
    id VARCHAR(50) PRIMARY KEY, sana VARCHAR(20), obyekt VARCHAR(100),
    operator VARCHAR(100), data JSONB, created_at TIMESTAMP DEFAULT NOW()
  )`);

  await query(`CREATE TABLE IF NOT EXISTS min_stock (
    product_name VARCHAR(255) PRIMARY KEY, min_qty NUMERIC(15,4), updated_at TIMESTAMP DEFAULT NOW()
  )`);

  await query(`CREATE TABLE IF NOT EXISTS debtors (
    id VARCHAR(50) PRIMARY KEY, name VARCHAR(255), phone VARCHAR(50),
    address TEXT, summa NUMERIC(15,2), izoh TEXT,
    created_at TIMESTAMP DEFAULT NOW(), updated_at TIMESTAMP DEFAULT NOW()
  )`);

  await query(`CREATE TABLE IF NOT EXISTS creditors (
    id VARCHAR(50) PRIMARY KEY, name VARCHAR(255), phone VARCHAR(50),
    address TEXT, summa NUMERIC(15,2), izoh TEXT,
    created_at TIMESTAMP DEFAULT NOW(), updated_at TIMESTAMP DEFAULT NOW()
  )`);

  await query(`CREATE TABLE IF NOT EXISTS payments (
    id VARCHAR(50) PRIMARY KEY, sana VARCHAR(20), tur VARCHAR(50), name VARCHAR(255),
    summa NUMERIC(15,2), izoh TEXT, operator VARCHAR(100), created_at TIMESTAMP DEFAULT NOW()
  )`);

  await query(`CREATE TABLE IF NOT EXISTS telegram_bots (
    id VARCHAR(50) PRIMARY KEY,
    name VARCHAR(100),
    token VARCHAR(255) UNIQUE NOT NULL,
    access_code VARCHAR(50) NOT NULL,
    active BOOLEAN DEFAULT true,
    created_by VARCHAR(100),
    created_at TIMESTAMP DEFAULT NOW(),
    updated_at TIMESTAMP DEFAULT NOW()
  )`);
  // Ovozli buyruq uchun har bot o'zining AI sozlamalariga ega (admin paneldan)
  await query(`ALTER TABLE telegram_bots ADD COLUMN IF NOT EXISTS ai_api_key TEXT`);
  await query(`ALTER TABLE telegram_bots ADD COLUMN IF NOT EXISTS ai_base_url TEXT`);
  await query(`ALTER TABLE telegram_bots ADD COLUMN IF NOT EXISTS ai_model VARCHAR(100)`);

  await query(`CREATE TABLE IF NOT EXISTS telegram_sessions (
    chat_id VARCHAR(50) PRIMARY KEY,
    bot_id VARCHAR(50),
    user_login VARCHAR(100),
    state VARCHAR(50) DEFAULT 'idle',
    state_data JSONB DEFAULT '{}'::jsonb,
    last_active TIMESTAMP DEFAULT NOW(),
    created_at TIMESTAMP DEFAULT NOW()
  )`);

  await query(`CREATE TABLE IF NOT EXISTS zayavka (
    id VARCHAR(50) PRIMARY KEY,
    sana VARCHAR(20),
    mahsulot VARCHAR(255),
    miqdor NUMERIC(15,3) DEFAULT 0,
    olv VARCHAR(20),
    obyekt VARCHAR(255),
    tomon VARCHAR(255),
    izoh TEXT,
    status VARCHAR(20) DEFAULT 'pending',
    operator VARCHAR(100),
    resolved_by VARCHAR(100),
    resolved_at TIMESTAMP,
    created_at TIMESTAMP DEFAULT NOW(),
    updated_at TIMESTAMP DEFAULT NOW()
  )`);
  try { await query(`ALTER TABLE zayavka ADD COLUMN IF NOT EXISTS batch_id VARCHAR(50)`); } catch(e) {}
  try { await query(`ALTER TABLE zayavka ADD COLUMN IF NOT EXISTS yetkazish_sana VARCHAR(20)`); } catch(e) {}

  await query(`CREATE TABLE IF NOT EXISTS nakladnoy (
    id VARCHAR(50) PRIMARY KEY,
    snabjenec_login VARCHAR(100) NOT NULL,
    firma_id VARCHAR(50),
    firma_nomi VARCHAR(255) NOT NULL,
    obyekt VARCHAR(255),
    postavshik_token VARCHAR(64) UNIQUE NOT NULL,
    status VARCHAR(20) DEFAULT 'pending',
    total_summa NUMERIC(15,2) DEFAULT 0,
    izoh TEXT,
    self_delivery BOOLEAN DEFAULT false,
    qr_payload TEXT,
    photo_url TEXT,
    confirmed_at TIMESTAMP,
    accepted_by VARCHAR(100),
    accepted_at TIMESTAMP,
    created_by VARCHAR(100),
    created_at TIMESTAMP DEFAULT NOW(),
    updated_at TIMESTAMP DEFAULT NOW()
  )`);
  try { await query(`CREATE INDEX IF NOT EXISTS nakladnoy_snabjenec_idx ON nakladnoy(snabjenec_login)`); } catch(e) {}
  try { await query(`CREATE INDEX IF NOT EXISTS nakladnoy_status_idx ON nakladnoy(status)`); } catch(e) {}

  await query(`CREATE TABLE IF NOT EXISTS nakladnoy_items (
    id VARCHAR(50) PRIMARY KEY,
    nakladnoy_id VARCHAR(50) NOT NULL REFERENCES nakladnoy(id) ON DELETE CASCADE,
    zayavka_id VARCHAR(50),
    mahsulot VARCHAR(255) NOT NULL,
    miqdor NUMERIC(15,3) DEFAULT 0,
    olv VARCHAR(20),
    narx NUMERIC(15,2) DEFAULT 0,
    summa NUMERIC(15,2) DEFAULT 0,
    obyekt VARCHAR(255),
    izoh TEXT,
    created_at TIMESTAMP DEFAULT NOW()
  )`);
  try { await query(`CREATE INDEX IF NOT EXISTS nakladnoy_items_nakladnoy_idx ON nakladnoy_items(nakladnoy_id)`); } catch(e) {}
  try { await query(`CREATE INDEX IF NOT EXISTS nakladnoy_items_zayavka_idx ON nakladnoy_items(zayavka_id)`); } catch(e) {}

  try { await query(`ALTER TABLE history ADD COLUMN IF NOT EXISTS editedby VARCHAR(100)`); } catch(e) {}
  try { await query(`ALTER TABLE history ADD COLUMN IF NOT EXISTS deletedby VARCHAR(100)`); } catch(e) {}
  try { await query(`ALTER TABLE history ADD COLUMN IF NOT EXISTS newvalues JSONB`); } catch(e) {}
  try { await query(`ALTER TABLE history ADD COLUMN IF NOT EXISTS timestamp TIMESTAMP DEFAULT NOW()`); } catch(e) {}
  try { await query(`ALTER TABLE history ADD COLUMN IF NOT EXISTS tomon VARCHAR(255)`); } catch(e) {}
  try { await query(`ALTER TABLE jurnal ADD COLUMN IF NOT EXISTS tomon VARCHAR(255)`); } catch(e) {}
  try { await query(`ALTER TABLE jurnal ADD COLUMN IF NOT EXISTS editedby VARCHAR(100)`); } catch(e) {}
  try { await query(`ALTER TABLE jurnal ADD COLUMN IF NOT EXISTS editedat TIMESTAMP`); } catch(e) {}
  // ── Jurnal: blok/qavat strukturali ustunlar (oldin faqat izohda edi) ──
  try { await query(`ALTER TABLE jurnal ADD COLUMN IF NOT EXISTS blok VARCHAR(100)`); } catch(e) {}
  try { await query(`ALTER TABLE jurnal ADD COLUMN IF NOT EXISTS qavat VARCHAR(100)`); } catch(e) {}
  // Eski yozuvlarni izohdan to'ldirish: "Rasxot <id> | <blok>/<qavat>"
  try {
    const r = await query(`
      UPDATE jurnal SET
        blok  = split_part(substring(izoh from 'Rasxot \\S+ \\| (.+)$'), '/', 1),
        qavat = NULLIF(split_part(substring(izoh from 'Rasxot \\S+ \\| (.+)$'), '/', 2), '')
      WHERE blok IS NULL AND izoh ~ 'Rasxot \\S+ \\| '
    `);
    if (r.rowCount > 0) log.info('Jurnal blok/qavat izohdan migratsiya qilindi', { rows: r.rowCount });
  } catch(e) { log.warn('jurnal blok/qavat migratsiya skipped', { error: e.message }); }
  try { await query(`ALTER TABLE katalog ADD COLUMN IF NOT EXISTS kategoriya VARCHAR(100)`); } catch(e) {}
  try { await query(`ALTER TABLE katalog ADD COLUMN IF NOT EXISTS min_qoldiq NUMERIC(15,3) DEFAULT 0`); } catch(e) {}
  try { await query(`ALTER TABLE katalog ADD COLUMN IF NOT EXISTS narx NUMERIC(15,2) DEFAULT 0`); } catch(e) {}
  try { await query(`ALTER TABLE users ADD COLUMN IF NOT EXISTS worker_token VARCHAR(64)`); } catch(e) {}
  try { await query(`ALTER TABLE users ADD COLUMN IF NOT EXISTS can_assign_zayavka BOOLEAN DEFAULT false`); } catch(e) {}
  try { await query(`ALTER TABLE users ADD COLUMN IF NOT EXISTS can_access_kirim_chiqim BOOLEAN DEFAULT false`); } catch(e) {}
  try { await query(`ALTER TABLE users ADD COLUMN IF NOT EXISTS can_create_rasxot BOOLEAN DEFAULT false`); } catch(e) {}
  try { await query(`ALTER TABLE users ADD COLUMN IF NOT EXISTS can_approve_rasxot BOOLEAN DEFAULT false`); } catch(e) {}
  try { await query(`ALTER TABLE users ADD COLUMN IF NOT EXISTS obyekt_permissions JSONB DEFAULT '{}'::jsonb`); } catch(e) {}
  try { await query(`ALTER TABLE users ADD COLUMN IF NOT EXISTS tarif VARCHAR(20) DEFAULT 'free'`); } catch(e) {}
  try { await query(`CREATE UNIQUE INDEX IF NOT EXISTS users_worker_token_idx ON users(worker_token) WHERE worker_token IS NOT NULL`); } catch(e) {}
  try { await query(`ALTER TABLE users ADD COLUMN IF NOT EXISTS worker_tokens JSONB DEFAULT '[]'::jsonb`); } catch(e) {}
  try { await query(`ALTER TABLE users ADD COLUMN IF NOT EXISTS trial_expires_at TIMESTAMP`); } catch(e) {}
  try { await query(`ALTER TABLE users ADD COLUMN IF NOT EXISTS email VARCHAR(255)`); } catch(e) {}
  try { await query(`ALTER TABLE users ADD COLUMN IF NOT EXISTS full_name VARCHAR(255)`); } catch(e) {}
  try { await query(`ALTER TABLE users ADD COLUMN IF NOT EXISTS phone VARCHAR(50)`); } catch(e) {}
  try { await query(`ALTER TABLE users ADD COLUMN IF NOT EXISTS company_name VARCHAR(255)`); } catch(e) {}

  await query(`CREATE TABLE IF NOT EXISTS obyekt_config (
    name VARCHAR(100) PRIMARY KEY,
    require_prorab_approval BOOLEAN DEFAULT true,
    settings JSONB DEFAULT '{}'::jsonb,
    updated_at TIMESTAMP DEFAULT NOW()
  )`);
  try { await query(`ALTER TABLE zayavka ADD COLUMN IF NOT EXISTS assigned_to VARCHAR(100)`); } catch(e) {}
  try { await query(`ALTER TABLE zayavka ADD COLUMN IF NOT EXISTS assigned_at TIMESTAMP`); } catch(e) {}
  try { await query(`ALTER TABLE zayavka ADD COLUMN IF NOT EXISTS assignment_group VARCHAR(100)`); } catch(e) {}
  try { await query(`ALTER TABLE zayavka ADD COLUMN IF NOT EXISTS narx NUMERIC(15,2) DEFAULT 0`); } catch(e) {}
  try { await query(`ALTER TABLE zayavka ADD COLUMN IF NOT EXISTS accepted_by VARCHAR(100)`); } catch(e) {}
  try { await query(`ALTER TABLE zayavka ADD COLUMN IF NOT EXISTS accepted_at TIMESTAMP`); } catch(e) {}
  try { await query(`ALTER TABLE zayavka ADD COLUMN IF NOT EXISTS kirim_id VARCHAR(50)`); } catch(e) {}
  // Zayavka qaysi hisob raqamiga (to'lov yuridik shaxsiga) berilgani
  try { await query(`ALTER TABLE zayavka ADD COLUMN IF NOT EXISTS schot_id VARCHAR(50)`); } catch(e) {}
  try { await query(`ALTER TABLE zayavka ADD COLUMN IF NOT EXISTS schot_nomi VARCHAR(255)`); } catch(e) {}
  try { await query(`ALTER TABLE firms ADD COLUMN IF NOT EXISTS telegram VARCHAR(100)`); } catch(e) {}
  try { await query(`ALTER TABLE firms ADD COLUMN IF NOT EXISTS inn VARCHAR(50)`); } catch(e) {}
  try { await query(`ALTER TABLE firms ADD COLUMN IF NOT EXISTS phone VARCHAR(50)`); } catch(e) {}
  try { await query(`ALTER TABLE firms ADD COLUMN IF NOT EXISTS address TEXT`); } catch(e) {}
  try { await query(`ALTER TABLE firms ADD COLUMN IF NOT EXISTS note TEXT`); } catch(e) {}
  try { await query(`ALTER TABLE firms ADD COLUMN IF NOT EXISTS active BOOLEAN DEFAULT true`); } catch(e) {}
  try { await query(`ALTER TABLE firms ADD COLUMN IF NOT EXISTS updated_at TIMESTAMP DEFAULT NOW()`); } catch(e) {}

  try {
    const r = await query(`UPDATE jurnal SET obyekt = REGEXP_REPLACE(obyekt, '^\\["?(.*?)"?\\]$', '\\1') WHERE obyekt ~ '^\\[.*\\]$'`);
    if (r.rowCount > 0) log.info('Tuzatildi: jurnal obyekt', { rows: r.rowCount });
  } catch(e) { log.warn('jurnal obyekt cleanup skipped', { error: e.message }); }
  try {
    const r = await query(`UPDATE jurnal SET mahsulot = REGEXP_REPLACE(mahsulot, '^\\["?(.*?)"?\\]$', '\\1') WHERE mahsulot ~ '^\\[.*\\]$'`);
    if (r.rowCount > 0) log.info('Tuzatildi: jurnal mahsulot', { rows: r.rowCount });
  } catch(e) {}

  if (seed) {
    const users = await query('SELECT * FROM users WHERE login = $1', ['jamoliddin']);
    if (users.rows.length === 0) {
      await query(`INSERT INTO users (login, pass, block, active, role, obyekt, ombor, can_edit_jurnal, can_delete_jurnal)
        VALUES ('jamoliddin', '122', 'E', true, 'admin', '["Barchasi"]'::jsonb, 'Barchasi', true, true)`);
    }

    try {
      const obyektlar = await query("SELECT * FROM obyektlar WHERE name = 'Barchasi'");
      if (obyektlar.rows.length === 0) await query("INSERT INTO obyektlar (name) VALUES ('Barchasi')");
    } catch(e) {}

    try {
      const omborlar = await query("SELECT * FROM omborlar WHERE name = 'Barchasi'");
      if (omborlar.rows.length === 0) await query("INSERT INTO omborlar (name) VALUES ('Barchasi')");
    } catch(e) {}
  } else {
    try {
      await query("INSERT INTO obyektlar (name) VALUES ('Barchasi') ON CONFLICT (name) DO NOTHING");
    } catch(e) {}
    try {
      await query("INSERT INTO omborlar (name) VALUES ('Barchasi') ON CONFLICT (name) DO NOTHING");
    } catch(e) {}
  }

  await query(`CREATE TABLE IF NOT EXISTS bank_entries (
    id VARCHAR(50) PRIMARY KEY,
    sana VARCHAR(20),
    doc_number VARCHAR(100),
    summa NUMERIC(15,2) DEFAULT 0,
    info TEXT,
    kontragent VARCHAR(255),
    inn VARCHAR(50),
    tur VARCHAR(20) DEFAULT 'debit',
    operator VARCHAR(100),
    created_at TIMESTAMP DEFAULT NOW()
  )`);
  try { await query(`CREATE UNIQUE INDEX IF NOT EXISTS bank_entries_uniq ON bank_entries(doc_number, sana) WHERE doc_number IS NOT NULL AND doc_number != ''`); } catch(e) {}

  await query(`CREATE TABLE IF NOT EXISTS brigades (
    id VARCHAR(50) PRIMARY KEY,
    name VARCHAR(255) NOT NULL,
    phone VARCHAR(50),
    obyekt VARCHAR(100),
    izoh TEXT,
    active BOOLEAN DEFAULT true,
    created_at TIMESTAMP DEFAULT NOW(),
    updated_at TIMESTAMP DEFAULT NOW()
  )`);
  try { await query(`CREATE INDEX IF NOT EXISTS brigades_name_idx ON brigades(LOWER(name))`); } catch(e) {}

  await query(`CREATE TABLE IF NOT EXISTS rasxot_requests (
    id VARCHAR(50) PRIMARY KEY,
    status VARCHAR(20) DEFAULT 'pending',
    brigada_id VARCHAR(50),
    brigada_name VARCHAR(255),
    obyekt VARCHAR(100),
    skladchi_login VARCHAR(100),
    skladchi_at TIMESTAMP DEFAULT NOW(),
    prorab_login VARCHAR(100),
    prorab_at TIMESTAMP,
    items JSONB DEFAULT '[]'::jsonb,
    izoh TEXT,
    reject_reason TEXT,
    jurnal_ids JSONB DEFAULT '[]'::jsonb,
    created_at TIMESTAMP DEFAULT NOW()
  )`);
  try { await query(`CREATE INDEX IF NOT EXISTS rasxot_status_idx ON rasxot_requests(status)`); } catch(e) {}
  try { await query(`CREATE INDEX IF NOT EXISTS rasxot_obyekt_idx ON rasxot_requests(obyekt)`); } catch(e) {}

  // ── Rasxot quruvchi maydonlari (blok/qavat/padez) ──
  try { await query(`ALTER TABLE rasxot_requests ADD COLUMN IF NOT EXISTS blok VARCHAR(50)`); } catch(e) {}
  try { await query(`ALTER TABLE rasxot_requests ADD COLUMN IF NOT EXISTS qavat VARCHAR(50)`); } catch(e) {}
  try { await query(`ALTER TABLE rasxot_requests ADD COLUMN IF NOT EXISTS padez VARCHAR(50)`); } catch(e) {}

  // ── Katalog: mahsulot rasmlari (Telegram linklardan iborat array) ──
  try { await query(`ALTER TABLE katalog ADD COLUMN IF NOT EXISTS images JSONB DEFAULT '[]'::jsonb`); } catch(e) {}

  // ── Nakladnoy: Telegram guruh linki ──
  try { await query(`ALTER TABLE nakladnoy ADD COLUMN IF NOT EXISTS telegram_msg_link TEXT`); } catch(e) {}
  // ── Nakladnoy: to'lov hisob raqami (zayavkadan meros, postavshikka ko'rsatish uchun) ──
  try { await query(`ALTER TABLE nakladnoy ADD COLUMN IF NOT EXISTS schot_nomi VARCHAR(255)`); } catch(e) {}
  try { await query(`ALTER TABLE nakladnoy ADD COLUMN IF NOT EXISTS schot_inn VARCHAR(50)`); } catch(e) {}

  // ── Zayavka: vaqtinchalik mahsulot rasmi (mahalliy storage yo'li, kirimdan keyin o'chadi) ──
  try { await query(`ALTER TABLE zayavka ADD COLUMN IF NOT EXISTS image_path TEXT`); } catch(e) {}

  // ── Obyekt config: tip va stavkalar ──
  try { await query(`ALTER TABLE obyekt_config ADD COLUMN IF NOT EXISTS obyekt_type VARCHAR(20) DEFAULT 'quruvchi'`); } catch(e) {}
  try { await query(`ALTER TABLE obyekt_config ADD COLUMN IF NOT EXISTS default_markup NUMERIC(5,2) DEFAULT 0`); } catch(e) {}
  try { await query(`ALTER TABLE obyekt_config ADD COLUMN IF NOT EXISTS default_usluga NUMERIC(5,2) DEFAULT 0`); } catch(e) {}
  try { await query(`ALTER TABLE obyekt_config ADD COLUMN IF NOT EXISTS default_nds NUMERIC(5,2) DEFAULT 0`); } catch(e) {}

  // ── Sotuv (savdo) yozuvlari ──
  await query(`CREATE TABLE IF NOT EXISTS sotuv_records (
    id VARCHAR(50) PRIMARY KEY,
    sana VARCHAR(20),
    mahsulot VARCHAR(255),
    miqdor NUMERIC(15,4),
    olv VARCHAR(20),
    narx NUMERIC(15,2) DEFAULT 0,
    sotuv_narx NUMERIC(15,2) DEFAULT 0,
    markup_percent NUMERIC(5,2) DEFAULT 0,
    usluga_percent NUMERIC(5,2) DEFAULT 0,
    nds_percent NUMERIC(5,2) DEFAULT 0,
    jami_summa NUMERIC(15,2) DEFAULT 0,
    mijoz VARCHAR(255),
    obyekt VARCHAR(100),
    izoh TEXT,
    operator VARCHAR(100),
    jurnal_id VARCHAR(50),
    created_at TIMESTAMP DEFAULT NOW()
  )`);
  try { await query(`CREATE INDEX IF NOT EXISTS sotuv_sana_idx ON sotuv_records(sana)`); } catch(e) {}
  try { await query(`CREATE INDEX IF NOT EXISTS sotuv_obyekt_idx ON sotuv_records(obyekt)`); } catch(e) {}

  // ── Brigador ish haqi / avans to'lovlari ──
  await query(`CREATE TABLE IF NOT EXISTS brigade_payments (
    id VARCHAR(50) PRIMARY KEY,
    brigada_id VARCHAR(50),
    brigada_name VARCHAR(255),
    obyekt VARCHAR(100),
    blok VARCHAR(100),
    qavat VARCHAR(100),
    tur VARCHAR(20) DEFAULT 'oylik',
    summa NUMERIC(15,2),
    sana VARCHAR(20),
    izoh TEXT,
    image_url TEXT,
    operator VARCHAR(100),
    created_at TIMESTAMP DEFAULT NOW()
  )`);
  try { await query(`ALTER TABLE brigade_payments ADD COLUMN IF NOT EXISTS blok VARCHAR(100)`); } catch(e) {}
  try { await query(`ALTER TABLE brigade_payments ADD COLUMN IF NOT EXISTS qavat VARCHAR(100)`); } catch(e) {}
  try { await query(`CREATE INDEX IF NOT EXISTS brigade_payments_brigada_idx ON brigade_payments(brigada_id)`); } catch(e) {}
  try { await query(`CREATE INDEX IF NOT EXISTS brigade_payments_sana_idx ON brigade_payments(sana)`); } catch(e) {}

  // ── Migratsiya: eski "avgom" nomini "abyom" ga o'zgartirish (mavjud ma'lumot saqlanadi) ──
  // Quyidagi ADD COLUMN/CREATE TABLE'lardan OLDIN bajariladi — ustun/jadval qayta yaratilib qolmasligi uchun.
  try { await query(`ALTER TABLE IF EXISTS avgom RENAME TO abyom`); } catch(e) {}

  // Ustunlar mavjud bo'lsa, o'zgartirish
  try {
    const jurnalHasCol = await query(`SELECT 1 FROM information_schema.columns WHERE table_name='jurnal' AND column_name='avgom_id'`);
    if (jurnalHasCol.rows.length > 0) {
      await query(`ALTER TABLE jurnal RENAME COLUMN avgom_id TO abyom_id`);
      log.info('jurnal jadvalidagi avgom_id o\'zgartirildi abyom_id ga');
    }
  } catch(e) { log.warn('jurnal avgom_id rename skipped', { error: e.message }); }

  try {
    const brigadeHasCol = await query(`SELECT 1 FROM information_schema.columns WHERE table_name='brigade_payments' AND column_name='avgom_id'`);
    if (brigadeHasCol.rows.length > 0) {
      await query(`ALTER TABLE brigade_payments RENAME COLUMN avgom_id TO abyom_id`);
      log.info('brigade_payments jadvalidagi avgom_id o\'zgartirildi abyom_id ga');
    }
  } catch(e) { log.warn('brigade_payments avgom_id rename skipped', { error: e.message }); }

  try { await query(`ALTER TABLE brigade_payments ADD COLUMN IF NOT EXISTS abyom_id VARCHAR(50)`); } catch(e) {}

  // ── Brigada uchun abyom havola tokeni ──
  try { await query(`ALTER TABLE brigades ADD COLUMN IF NOT EXISTS token VARCHAR(64)`); } catch(e) {}
  try { await query(`CREATE UNIQUE INDEX IF NOT EXISTS brigades_token_idx ON brigades(token) WHERE token IS NOT NULL`); } catch(e) {}

  // ── Abyom (bajarilgan ishlar dalolatnomasi) ──
  await query(`CREATE TABLE IF NOT EXISTS abyom (
    id VARCHAR(50) PRIMARY KEY,
    brigada_id VARCHAR(50),
    brigada_name VARCHAR(255),
    obyekt VARCHAR(100),
    lines JSONB DEFAULT '[]'::jsonb,
    izoh TEXT,
    image_url TEXT,
    jami_summa NUMERIC(15,2) DEFAULT 0,
    paid_summa NUMERIC(15,2) DEFAULT 0,
    status VARCHAR(20) DEFAULT 'pending',
    qr_token VARCHAR(64) UNIQUE,
    prorab_login VARCHAR(100),
    prorab_at TIMESTAMP,
    reject_reason TEXT,
    created_by VARCHAR(100),
    created_at TIMESTAMP DEFAULT NOW(),
    updated_at TIMESTAMP DEFAULT NOW()
  )`);
  try { await query(`CREATE INDEX IF NOT EXISTS abyom_status_idx ON abyom(status)`); } catch(e) {}
  try { await query(`CREATE INDEX IF NOT EXISTS abyom_brigada_idx ON abyom(brigada_id)`); } catch(e) {}
  try { await query(`ALTER TABLE abyom ADD COLUMN IF NOT EXISTS jurnal_ids JSONB DEFAULT '[]'::jsonb`); } catch(e) {}
  try { await query(`ALTER TABLE jurnal ADD COLUMN IF NOT EXISTS abyom_id VARCHAR(50)`); } catch(e) {}
  try { await query(`CREATE INDEX IF NOT EXISTS jurnal_abyom_idx ON jurnal(abyom_id) WHERE abyom_id IS NOT NULL`); } catch(e) {}
  // Nakladnoy bog'lash: nakladnoy_id (snabjenec nakladnoyi), nakladnoy_no (qo'lda raqam), nakladnoy_img (rasm url)
  try { await query(`ALTER TABLE jurnal ADD COLUMN IF NOT EXISTS nakladnoy_id VARCHAR(50)`); } catch(e) {}
  try { await query(`ALTER TABLE jurnal ADD COLUMN IF NOT EXISTS nakladnoy_no VARCHAR(120)`); } catch(e) {}
  try { await query(`ALTER TABLE jurnal ADD COLUMN IF NOT EXISTS nakladnoy_img TEXT`); } catch(e) {}

  // ── PRORAB JURNALI (yo'naltirish jurnali) — faqat chiqim ──
  // Har chiqim qatorini ishga (ish_turi) bog'laydi. Narx/kirim/nakladnoy TAKRORLANMAYDI —
  // jurnal_id orqali jurnal-1 ga havola; timeline shu yerdan o'qiladi.
  await query(`CREATE TABLE IF NOT EXISTS prorab_jurnal (
    id VARCHAR(50) PRIMARY KEY,
    jurnal_id VARCHAR(50) NOT NULL UNIQUE,  -- manba chiqim qatori (jurnal.id)
    abyom_id VARCHAR(50),                   -- bog'liq abyom (agar bor)
    obyekt VARCHAR(100),
    blok VARCHAR(100),
    qavat VARCHAR(100),
    mahsulot VARCHAR(255),
    miqdor NUMERIC(15,4),
    olv VARCHAR(50),
    ish_turi VARCHAR(150),                  -- prorab qo'lda belgilaydi
    status VARCHAR(20) DEFAULT 'yonaltirildi',
    izoh TEXT,
    prorab_login VARCHAR(100),
    prorab_at TIMESTAMP DEFAULT NOW(),
    created_at TIMESTAMP DEFAULT NOW()
  )`);
  try { await query(`CREATE INDEX IF NOT EXISTS prorab_jurnal_obyekt_idx ON prorab_jurnal(obyekt, blok, qavat)`); } catch(e) {}

  // ── SMETA ↔ OMBOR material nomlarini bog'lash ──
  // smeta_nom (PTO/smeta nomi) → katalog_nom (ombor mahsuloti) + birlik konvertatsiya koeff
  await query(`CREATE TABLE IF NOT EXISTS material_map (
    id VARCHAR(50) PRIMARY KEY,
    smeta_nom VARCHAR(500) NOT NULL UNIQUE,
    smeta_kod VARCHAR(255),
    katalog_nom VARCHAR(255) NOT NULL,
    koeff NUMERIC(14,6) DEFAULT 1,      -- smeta birlik → ombor birlik (masalan Т→kg = 1000)
    izoh TEXT,
    created_by VARCHAR(100),
    created_at TIMESTAMP DEFAULT NOW(),
    updated_at TIMESTAMP DEFAULT NOW()
  )`);
  try { await query(`CREATE INDEX IF NOT EXISTS material_map_katalog_idx ON material_map(katalog_nom)`); } catch(e) {}

  // Ishchilar (oylik xodimlar)
  await query(`CREATE TABLE IF NOT EXISTS ishchilar (
    id VARCHAR(50) PRIMARY KEY,
    name VARCHAR(255) NOT NULL,
    phone VARCHAR(50),
    obyekt VARCHAR(100),
    oylik NUMERIC(15,2) DEFAULT 0,
    active BOOLEAN DEFAULT true,
    created_at TIMESTAMP DEFAULT NOW(),
    updated_at TIMESTAMP DEFAULT NOW()
  )`);
  await query(`CREATE TABLE IF NOT EXISTS ishchi_payments (
    id VARCHAR(50) PRIMARY KEY,
    ishchi_id VARCHAR(50),
    ishchi_name VARCHAR(255),
    obyekt VARCHAR(100),
    blok VARCHAR(100),
    qavat VARCHAR(100),
    tur VARCHAR(20) DEFAULT 'avans',
    summa NUMERIC(15,2),
    sana VARCHAR(20),
    month_year VARCHAR(7),
    izoh TEXT,
    image_url TEXT,
    created_at TIMESTAMP DEFAULT NOW()
  )`);

  // ── PTO moduli: Ish turlari + Normalar ──
  await query(`CREATE TABLE IF NOT EXISTS ish_turlari (
    id VARCHAR(50) PRIMARY KEY,
    nom VARCHAR(150) UNIQUE NOT NULL,
    birlik VARCHAR(20) DEFAULT 'm2',
    normalar JSONB DEFAULT '[]'::jsonb,
    izoh TEXT,
    active BOOLEAN DEFAULT true,
    created_at TIMESTAMP DEFAULT NOW(),
    updated_at TIMESTAMP DEFAULT NOW()
  )`);

  // ── PTO moduli: Limit-zabor kartalari ──
  await query(`CREATE TABLE IF NOT EXISTS pto_limits (
    id VARCHAR(50) PRIMARY KEY,
    obyekt VARCHAR(100) NOT NULL,
    blok VARCHAR(100),
    mahsulot VARCHAR(255) NOT NULL,
    limit_miqdor NUMERIC(15,4) NOT NULL,
    sana_dan VARCHAR(20),
    sana_gacha VARCHAR(20),
    izoh TEXT,
    created_by VARCHAR(100),
    active BOOLEAN DEFAULT true,
    created_at TIMESTAMP DEFAULT NOW(),
    updated_at TIMESTAMP DEFAULT NOW()
  )`);
  try { await query(`CREATE INDEX IF NOT EXISTS pto_limits_obyekt_idx ON pto_limits(obyekt)`); } catch(e) {}
  try { await query(`CREATE INDEX IF NOT EXISTS pto_limits_mahsulot_idx ON pto_limits(mahsulot)`); } catch(e) {}

  // ── PTO moduli: Oylik ish hajmlari (M-29 uchun) ──
  await query(`CREATE TABLE IF NOT EXISTS ish_hajmlari (
    id VARCHAR(50) PRIMARY KEY,
    oy VARCHAR(7) NOT NULL,
    obyekt VARCHAR(100) NOT NULL,
    blok VARCHAR(100),
    qavat VARCHAR(100),
    ish_turi_id VARCHAR(50),
    ish_turi_nom VARCHAR(150),
    hajm NUMERIC(15,4) DEFAULT 0,
    izoh TEXT,
    operator VARCHAR(100),
    created_at TIMESTAMP DEFAULT NOW()
  )`);
  try { await query(`CREATE INDEX IF NOT EXISTS ish_hajmlari_oy_obyekt_idx ON ish_hajmlari(oy, obyekt)`); } catch(e) {}

  // ── PTO: yangi ustunlar mavjud jadvallarga ──
  try { await query(`ALTER TABLE jurnal ADD COLUMN IF NOT EXISTS updated_at TIMESTAMP DEFAULT NOW()`); } catch(e) {}
  try { await query(`ALTER TABLE jurnal ADD COLUMN IF NOT EXISTS ish_turi VARCHAR(150)`); } catch(e) {}
  try { await query(`ALTER TABLE jurnal ADD COLUMN IF NOT EXISTS limit_sabab TEXT`); } catch(e) {}
  try { await query(`ALTER TABLE history ADD COLUMN IF NOT EXISTS ish_turi VARCHAR(150)`); } catch(e) {}
  try { await query(`ALTER TABLE history ADD COLUMN IF NOT EXISTS limit_sabab TEXT`); } catch(e) {}
  try { await query(`ALTER TABLE rasxot_requests ADD COLUMN IF NOT EXISTS ish_turi VARCHAR(150)`); } catch(e) {}
  try { await query(`ALTER TABLE rasxot_requests ADD COLUMN IF NOT EXISTS pto_login VARCHAR(100)`); } catch(e) {}
  try { await query(`ALTER TABLE rasxot_requests ADD COLUMN IF NOT EXISTS pto_at TIMESTAMP`); } catch(e) {}
  try { await query(`ALTER TABLE obyekt_config ADD COLUMN IF NOT EXISTS require_pto_approval BOOLEAN DEFAULT false`); } catch(e) {}

  // PTO smeta — ierarxik byudjet daraxti
  await query(`CREATE TABLE IF NOT EXISTS pto_smeta (
    id VARCHAR(50) PRIMARY KEY,
    obyekt VARCHAR(100) NOT NULL,
    blok VARCHAR(100),        -- NULL = obyekt darajasi
    qavat VARCHAR(100),       -- NULL = blok darajasi
    padez VARCHAR(100),       -- NULL = qavat darajasi
    mahsulot VARCHAR(255) NOT NULL,
    olv VARCHAR(50),
    miqdor NUMERIC(15,4) NOT NULL DEFAULT 0,
    note TEXT,
    created_by VARCHAR(100),
    created_at TIMESTAMP DEFAULT NOW(),
    updated_at TIMESTAMP DEFAULT NOW()
  )`);
  try { await query(`CREATE INDEX IF NOT EXISTS pto_smeta_obyekt_idx ON pto_smeta(obyekt, blok, qavat)`); } catch(e) {}
  // PTO smeta: ish turi qatlami + narx/koeff/kod (model bir martada to'liq)
  try { await query(`ALTER TABLE pto_smeta ADD COLUMN IF NOT EXISTS ish_turi VARCHAR(150)`); } catch(e) {}       // ish turi nomi (Fundament...)
  try { await query(`ALTER TABLE pto_smeta ADD COLUMN IF NOT EXISTS ish_turi_id VARCHAR(50)`); } catch(e) {}     // ish_turlari.id
  try { await query(`ALTER TABLE pto_smeta ADD COLUMN IF NOT EXISTS koeff NUMERIC(8,4) DEFAULT 1`); } catch(e) {} // chiqindi/yo'qotish koeff (#1)
  try { await query(`ALTER TABLE pto_smeta ADD COLUMN IF NOT EXISTS narx NUMERIC(15,2)`); } catch(e) {}          // reja narx (#4) — summa hisobi
  try { await query(`ALTER TABLE pto_smeta ADD COLUMN IF NOT EXISTS kod VARCHAR(80)`); } catch(e) {}             // GOST/katalog kodi
  try { await query(`ALTER TABLE pto_smeta ADD COLUMN IF NOT EXISTS razdel VARCHAR(150)`); } catch(e) {}         // АР/КР/отопление...
  try { await query(`ALTER TABLE pto_smeta ADD COLUMN IF NOT EXISTS etap VARCHAR(255)`); } catch(e) {}           // КОТЛОВАН/КРОВЛЯ...
  try { await query(`ALTER TABLE pto_smeta ADD COLUMN IF NOT EXISTS tur VARCHAR(20)`); } catch(e) {}             // material/mehnat/mexanizm
  // ish_turlari: razdel/etap/kod (real smeta importi uchun)
  try { await query(`ALTER TABLE ish_turlari ADD COLUMN IF NOT EXISTS razdel VARCHAR(150)`); } catch(e) {}
  try { await query(`ALTER TABLE ish_turlari ADD COLUMN IF NOT EXISTS etap VARCHAR(500)`); } catch(e) {}
  try { await query(`ALTER TABLE ish_turlari ADD COLUMN IF NOT EXISTS kod VARCHAR(255)`); } catch(e) {}
  // Real smeta: ish nomlari/kodlari uzun — ustunlarni kengaytiramiz
  try { await query(`ALTER TABLE ish_turlari ALTER COLUMN nom TYPE VARCHAR(500)`); } catch(e) {}
  try { await query(`ALTER TABLE ish_turlari ALTER COLUMN kod TYPE VARCHAR(255)`); } catch(e) {}
  try { await query(`ALTER TABLE ish_turlari ALTER COLUMN etap TYPE VARCHAR(500)`); } catch(e) {}
  try { await query(`ALTER TABLE pto_smeta ALTER COLUMN mahsulot TYPE VARCHAR(500)`); } catch(e) {}
  try { await query(`ALTER TABLE pto_smeta ALTER COLUMN ish_turi TYPE VARCHAR(500)`); } catch(e) {}
  try { await query(`ALTER TABLE pto_smeta ALTER COLUMN kod TYPE VARCHAR(255)`); } catch(e) {}
  try { await query(`ALTER TABLE pto_smeta ALTER COLUMN etap TYPE VARCHAR(500)`); } catch(e) {}

  // PTO global settings (single-row)
  await query(`CREATE TABLE IF NOT EXISTS pto_settings (
    id INTEGER PRIMARY KEY DEFAULT 1,
    settings JSONB DEFAULT '{}'::jsonb,
    updated_at TIMESTAMP DEFAULT NOW()
  )`);
  try { await query(`INSERT INTO pto_settings(id,settings) VALUES(1,'{}') ON CONFLICT DO NOTHING`); } catch(e) {}

  // ── PTO: ish bosqichi (WBS) + brigada biriktirish ──
  // ish_turlari: parent_id NULL = bosqich (Fundament...); to'ldirilgan = bosqich ichidagi ish turi (normalar bilan)
  try { await query(`ALTER TABLE ish_turlari ADD COLUMN IF NOT EXISTS parent_id VARCHAR(50)`); } catch(e) {}
  // pto_limits: bosqich + qavat darajasigacha moslashuvchan limit
  try { await query(`ALTER TABLE pto_limits ADD COLUMN IF NOT EXISTS qavat VARCHAR(100)`); } catch(e) {}
  try { await query(`ALTER TABLE pto_limits ADD COLUMN IF NOT EXISTS bosqich VARCHAR(150)`); } catch(e) {}

  // Brigada biriktirish (наряд): brigada → bosqich + joy (obyekt/blok/qavat)
  await query(`CREATE TABLE IF NOT EXISTS pto_assignments (
    id VARCHAR(50) PRIMARY KEY,
    obyekt VARCHAR(100) NOT NULL,
    blok VARCHAR(100),                -- NULL = butun obyekt
    qavat VARCHAR(100),               -- NULL = blok darajasi (masalan Fundament)
    bosqich VARCHAR(150) NOT NULL,    -- ish_turlari (parent) nomi: Fundament, Monolit...
    brigada_id VARCHAR(50),
    brigada_name VARCHAR(150) NOT NULL,
    izoh TEXT,
    active BOOLEAN DEFAULT true,
    created_by VARCHAR(100),
    created_at TIMESTAMP DEFAULT NOW(),
    updated_at TIMESTAMP DEFAULT NOW()
  )`);
  try { await query(`CREATE INDEX IF NOT EXISTS pto_assignments_obyekt_idx ON pto_assignments(obyekt, blok, qavat)`); } catch(e) {}
  try { await query(`CREATE INDEX IF NOT EXISTS pto_assignments_brigada_idx ON pto_assignments(brigada_name)`); } catch(e) {}

  // ── ZADANYALAR (sanali topshiriqlar) — obyekt uchun rejalashtirilgan ish ──
  // Har zadanya aniq ijrochiga (foydalanuvchi yoki abyomchi-brigada) + ish turiga biriktiriladi.
  // sana_boshlanish/sana_tugash kalendarda 2 marker bo'lib chiziladi (boshlanish/tugash).
  await query(`CREATE TABLE IF NOT EXISTS zadanyalar (
    id VARCHAR(50) PRIMARY KEY,
    obyekt VARCHAR(100) NOT NULL,
    blok VARCHAR(100),
    qavat VARCHAR(100),
    title VARCHAR(255),
    ish_turi VARCHAR(500),
    ish_turi_id VARCHAR(50),
    assignee_role VARCHAR(20),        -- prorab | skladchi | snabjenec | abyomchi
    assignee_login VARCHAR(100),      -- aniq foydalanuvchi (abyomchi'dan tashqari)
    brigada_id VARCHAR(50),           -- abyomchi bo'lsa
    brigada_name VARCHAR(255),
    sana_boshlanish VARCHAR(20),
    sana_tugash VARCHAR(20),
    status VARCHAR(20) DEFAULT 'rejada',  -- rejada | jarayonda | bajarildi
    tavsif TEXT,
    created_by VARCHAR(100),
    created_at TIMESTAMP DEFAULT NOW(),
    updated_at TIMESTAMP DEFAULT NOW()
  )`);
  try { await query(`CREATE INDEX IF NOT EXISTS zadanyalar_obyekt_idx ON zadanyalar(obyekt, sana_boshlanish)`); } catch(e) {}
  try { await query(`CREATE INDEX IF NOT EXISTS zadanyalar_assignee_idx ON zadanyalar(assignee_login)`); } catch(e) {}
  try { await query(`CREATE INDEX IF NOT EXISTS zadanyalar_brigada_idx ON zadanyalar(brigada_id)`); } catch(e) {}

  await query(`CREATE TABLE IF NOT EXISTS zadanya_comments (
    id VARCHAR(50) PRIMARY KEY,
    zadanya_id VARCHAR(50) NOT NULL REFERENCES zadanyalar(id) ON DELETE CASCADE,
    author_login VARCHAR(100),
    author_role VARCHAR(20),
    matn TEXT NOT NULL,
    created_at TIMESTAMP DEFAULT NOW()
  )`);
  try { await query(`CREATE INDEX IF NOT EXISTS zadanya_comments_idx ON zadanya_comments(zadanya_id)`); } catch(e) {}

  // ── TO'LOV REJASI (firmalarga to'lov) ──
  // Snabjenec reja qatorlarini yaratadi (reja_summa), buxgalter fakt to'lovni yozadi (fakt_summa).
  // Bir "plan_group" = bitta yukni/firmani bo'lib to'lash jadvali (bir nechta sanali qator).
  await query(`CREATE TABLE IF NOT EXISTS tolov_reja (
    id VARCHAR(50) PRIMARY KEY,
    obyekt VARCHAR(100),
    firma_id VARCHAR(50),
    firma_nomi VARCHAR(255) NOT NULL,
    nakladnoy_id VARCHAR(50),
    plan_group VARCHAR(50),
    jami_summa NUMERIC(15,2) DEFAULT 0,
    sana VARCHAR(20) NOT NULL,            -- rejalashtirilgan to'lov sanasi YYYY-MM-DD
    reja_summa NUMERIC(15,2) DEFAULT 0,   -- shu kunda to'lanishi REJALANGAN summa
    fakt_summa NUMERIC(15,2) DEFAULT 0,   -- buxgalter kiritgan REAL to'langan summa
    fakt_sana VARCHAR(20),                -- real to'langan sana
    status VARCHAR(20) DEFAULT 'rejada',  -- rejada | tolandi | qisman
    izoh TEXT,
    created_by VARCHAR(100),              -- snabjenec
    paid_by VARCHAR(100),                 -- buxgalter
    created_at TIMESTAMP DEFAULT NOW(),
    updated_at TIMESTAMP DEFAULT NOW()
  )`);
  try { await query(`CREATE INDEX IF NOT EXISTS tolov_reja_sana_idx ON tolov_reja(sana)`); } catch(e) {}
  try { await query(`CREATE INDEX IF NOT EXISTS tolov_reja_firma_idx ON tolov_reja(firma_nomi)`); } catch(e) {}
  try { await query(`CREATE INDEX IF NOT EXISTS tolov_reja_obyekt_idx ON tolov_reja(obyekt)`); } catch(e) {}

  await query(`CREATE TABLE IF NOT EXISTS dam_kunlar (
    sana VARCHAR(20) PRIMARY KEY,
    izoh TEXT,
    created_by VARCHAR(100),
    created_at TIMESTAMP DEFAULT NOW()
  )`);

  log.info('Barcha jadvallar tayyor', { schema: _orgStorage.getStore() || 'public', seed });

}

module.exports = initTables;
