/**
 * Auth routes — Login / Logout / Trial
 */
const router = require('express').Router();
const jwt = require('jsonwebtoken');
const config = require('../config');
const store = require('../store');
const { sendCredentials } = require('../utils/mailer');
const bot = require('../bot');
const log = require('../utils/logger')('auth');
const { parolTekshir } = require('../utils/parol');

// ── IP asosidagi rate limit (xotira ichida, serverless uchun yetarli) ──────────
// Har IP dan soatiga MAX 5 ta trial — spam va brute-force oldini olish
const _trialRateMap = new Map(); // ip → [timestamps]
const TRIAL_LIMIT = 5;
const TRIAL_WINDOW_MS = 60 * 60 * 1000; // 1 soat

function checkTrialRateLimit(ip) {
  const now = Date.now();
  const times = (_trialRateMap.get(ip) || []).filter(t => now - t < TRIAL_WINDOW_MS);
  if (times.length >= TRIAL_LIMIT) return false;
  times.push(now);
  _trialRateMap.set(ip, times);
  return true;
}

// Tasodifiy login va parol generatsiya
function genLogin() {
  const adj = ['tez','aniq','ishon','hisob','smart','biznes'];
  const a = adj[Math.floor(Math.random() * adj.length)];
  const n = Math.floor(1000 + Math.random() * 9000);
  return `${a}${n}`;
}
function genPassword() {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghjkmnpqrstuvwxyz23456789';
  let p = '';
  for (let i = 0; i < 8; i++) p += chars[Math.floor(Math.random() * chars.length)];
  return p;
}

// Admin Telegram xabarnomasi
async function notifyAdminTelegram(text) {
  const adminChatId = process.env.ADMIN_TELEGRAM_ID;
  if (!adminChatId) return;
  try {
    const activeBot = bot.activeBots.values().next().value;
    if (activeBot) {
      await activeBot.sendMessage(String(adminChatId), text, { parse_mode: 'Markdown' });
    }
  } catch (e) {
    log.warn('Admin Telegram xabarnomasi yuborilmadi', { error: e.message });
  }
}

// ─── Yordamchi: user obyektini to'g'ri formatda qaytarish ─────────────────────
function formatObyekt(raw) {
  let v = raw || 'Barchasi';
  if (typeof v === 'string') {
    try { v = JSON.parse(v); } catch(e) { v = [v]; }
  }
  if (!Array.isArray(v)) v = [v];
  if (v.length === 0) v = ['Barchasi'];
  return v;
}

// ─── Yordamchi: JWT token yaratish ────────────────────────────────────────────
function makeToken(user, orgSchema) {
  return jwt.sign(
    {
      login: user.login,
      role: user.role || 'free',
      tarif: user.tarif || 'free',
      orgSchema: orgSchema || null,
      obyekt: user.obyekt || 'Barchasi',
      can_access_kirim_chiqim: !!user.can_access_kirim_chiqim,
      can_edit_jurnal: !!user.can_edit_jurnal,
      can_delete_jurnal: !!user.can_delete_jurnal,
      can_create_rasxot: !!user.can_create_rasxot,
      can_approve_rasxot: !!user.can_approve_rasxot,
      obyekt_permissions: user.obyekt_permissions || {}
    },
    config.JWT_SECRET,
    { expiresIn: config.JWT_EXPIRES }
  );
}

// POST /api/auth/login
router.post('/login', async (req, res) => {
  const { login, password } = req.body;
  if (!login || !password) return res.status(400).json({ ok: false, error: 'Login va parol kiriting' });

  const username = login.trim().toLowerCase();

  // 1. Qaysi org schemada ekanini topamiz
  let globalEntry = null;
  try {
    globalEntry = await store.getGlobalUser(username);
  } catch (e) {
    log.warn('global_users so\'rov xato (jadval yo\'qmi?)', { error: e.message });
  }
  const orgSchema = globalEntry?.org_schema || null;

  // 2. To'g'ri schemadan foydalanuvchini olamiz
  let user;
  try {
    if (orgSchema) {
      user = await store.withOrgContext(orgSchema, () => store.getUser(username));
    } else {
      user = await store.getUser(username);
    }
  } catch (e) {
    log.error('Login DB xato', { username, orgSchema, error: e.message });
    return res.status(500).json({ ok: false, error: 'Server xatosi' });
  }

  log.info('Login urinish', { username, orgSchema, found: !!user });

  if (!user) {
    return res.status(401).json({ ok: false, error: 'Login yoki parol noto\'g\'ri' });
  }
  // Parol tekshiruvi (bcrypt + eski ochiq-matnlar uchun lazy migration)
  const parolOk = await parolTekshir(password, user.pass, async (hash) => {
    if (orgSchema) {
      await store.withOrgContext(orgSchema, () => store.updateUserPassHash(username, hash));
    } else {
      await store.updateUserPassHash(username, hash);
    }
  });
  if (!parolOk) {
    return res.status(401).json({ ok: false, error: 'Login yoki parol noto\'g\'ri' });
  }
  if (!user.active) {
    return res.status(403).json({ ok: false, error: 'Foydalanuvchi bloklangan' });
  }
  // Sinov davri tugaganmi?
  if (user.trial_expires_at && new Date(user.trial_expires_at) < new Date()) {
    return res.status(403).json({ ok: false, error: 'Sinov davringiz tugadi. Pro tarifga o\'tish uchun admin bilan bog\'laning.' });
  }

  const token = makeToken({ ...user, login: username }, orgSchema);

  res.json({
    ok: true,
    token,
    user: {
      login: username,
      role: user.role || 'free',
      tarif: user.tarif || 'free',
      orgSchema: orgSchema || null,
      obyekt: formatObyekt(user.obyekt),
      ombor: user.ombor || 'Barchasi',
      canEditJurnal: !!user.can_edit_jurnal,
      canDeleteJurnal: !!user.can_delete_jurnal,
      canAssignZayavka: !!user.can_assign_zayavka,
      canAccessKirimChiqim: !!user.can_access_kirim_chiqim,
      can_create_rasxot: !!user.can_create_rasxot,
      can_approve_rasxot: !!user.can_approve_rasxot,
      obyekt_permissions: user.obyekt_permissions || {},
      telegramId: user.telegram_id || ''
    }
  });
});

// POST /api/auth/app-login — TELEFON ILOVASI uchun BITTA umumiy kirish.
// login+parolni tekshiradi, rolni aniqlaydi va JWT + worker_token qaytaradi.
// Frontend rol bo'yicha to'g'ri panelga yo'naltiradi.
const WORKER_ROLES = ['skladchi', 'prorab', 'snabjenec', 'kassir', 'boshliq', 'sotuvchi'];
router.post('/app-login', async (req, res) => {
  try {
    const { login, password } = req.body || {};
    if (!login || !password) return res.status(400).json({ ok: false, error: 'Login va parol kiriting' });
    const username = login.trim().toLowerCase();

    const globalEntry = await store.getGlobalUser(username).catch(() => null);
    const orgSchema = globalEntry?.org_schema || null;
    const inOrg = (fn) => orgSchema ? store.withOrgContext(orgSchema, fn) : fn();

    let user = await inOrg(() => store.getUser(username));
    if (!user) return res.status(401).json({ ok: false, error: 'Login yoki parol noto\'g\'ri' });

    const parolOk = await parolTekshir(password, user.pass, (hash) => inOrg(() => store.updateUserPassHash(username, hash)));
    if (!parolOk) return res.status(401).json({ ok: false, error: 'Login yoki parol noto\'g\'ri' });
    if (!user.active) return res.status(403).json({ ok: false, error: 'Foydalanuvchi bloklangan' });
    if (user.trial_expires_at && new Date(user.trial_expires_at) < new Date()) {
      return res.status(403).json({ ok: false, error: 'Sinov davringiz tugadi.' });
    }

    const role = user.role || 'free';
    // Worker rollar uchun worker_token kerak (yo'q bo'lsa yaratamiz)
    let workerToken = user.worker_token || '';
    if (WORKER_ROLES.includes(role) && !workerToken) {
      workerToken = await inOrg(() => store.regenerateWorkerToken(username));
    }
    const jwt = makeToken({ ...user, login: username }, orgSchema);

    res.json({ ok: true, role, token: jwt, worker_token: workerToken, login: username });
  } catch (e) {
    log.error('app-login xato', { error: e.message });
    res.status(500).json({ ok: false, error: 'Server xatosi' });
  }
});

// POST /api/auth/trial — 14 kunlik bepul sinov hisobi ochish (har biri alohida org schemada)
router.post('/trial', async (req, res) => {
  // IP rate limit
  const ip = (req.headers['x-forwarded-for'] || req.socket.remoteAddress || '').split(',')[0].trim();
  if (!checkTrialRateLimit(ip)) {
    return res.status(429).json({ ok: false, error: 'Juda ko\'p urinish. 1 soatdan so\'ng qayta urinib ko\'ring.' });
  }

  const { email, name, phone, company } = req.body;

  // Majburiy maydonlar
  if (!name || name.trim().length < 2) {
    return res.status(400).json({ ok: false, error: 'Ism Sharif kiriting (kamida 2 ta belgi)' });
  }
  if (!phone || phone.trim().length < 7) {
    return res.status(400).json({ ok: false, error: 'Telefon raqam kiriting' });
  }
  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return res.status(400).json({ ok: false, error: 'To\'g\'ri email kiriting' });
  }

  const cleanName    = name.trim();
  const cleanPhone   = phone.trim();
  const cleanEmail   = email.trim().toLowerCase();
  const cleanCompany = (company || '').trim();

  // Takroriy hisobdan saqlanish: bir emaildan faqat 1 ta trial
  const orgCheck = await store.publicQuery(
    'SELECT owner_login FROM public.organizations WHERE name = $1 LIMIT 1',
    [cleanEmail]
  );
  if (orgCheck.rows.length > 0) {
    return res.status(400).json({ ok: false, error: 'Bu email bilan trial hisob allaqachon mavjud. Eski loginni ishlating yoki Pro tarifga o\'ting.' });
  }

  // Yangi org schema nomi: o_ + 12 ta belgi
  const schemaId = 'o_' + require('crypto').randomBytes(6).toString('hex');
  const trialExpires = new Date(Date.now() + 14 * 24 * 60 * 60 * 1000);
  const login    = genLogin();
  const password = genPassword();

  try {
    // 1. Alohida PostgreSQL schema va jadvallar
    await store.createOrgSchema(schemaId);

    // 2. Admin user shu schemada (upsertUser global_users ga ham yozadi)
    await store.withOrgContext(schemaId, async () => {
      await store.upsertUser(login, {
        pass: password, role: 'owner', tarif: 'free',
        active: true, block: 'E', obyekt: ['Barchasi'], ombor: 'Barchasi',
        can_edit_jurnal: true, can_delete_jurnal: true,
        can_access_kirim_chiqim: true, can_create_rasxot: true, can_approve_rasxot: true,
      });
      // Qo'shimcha ma'lumotlar saqlash
      await store.query(
        `UPDATE users SET email=$1, trial_expires_at=$2, full_name=$3, phone=$4, company_name=$5 WHERE login=$6`,
        [cleanEmail, trialExpires, cleanName, cleanPhone, cleanCompany || null, login]
      );
    });

    // 3. Organizations jadvali (global)
    await store.publicQuery(
      `INSERT INTO public.organizations (id, name, schema_name, owner_login, plan, trial_expires_at)
       VALUES ($1, $2, $3, $4, 'trial', $5)`,
      [require('crypto').randomBytes(8).toString('hex'), cleanEmail, schemaId, login, trialExpires]
    );

  } catch (e) {
    log.error('Trial org yaratishda xato', { email: cleanEmail, error: e.message });
    return res.status(500).json({ ok: false, error: 'Hisob yaratishda xato: ' + e.message });
  }

  const appUrl = process.env.APP_URL || 'https://omborpro-server-1.onrender.com';
  const expStr = trialExpires.toLocaleDateString('uz-UZ', { year: 'numeric', month: 'long', day: 'numeric' });

  // Email yuborish (blokirovka qilmaydi)
  sendCredentials(cleanEmail, { login, password, tarif: 'free (14 kun sinov)', appUrl }).catch(e => {
    log.warn('Trial email yuborilmadi', { email: cleanEmail, error: e.message });
  });

  // Admin Telegram xabarnomasi
  notifyAdminTelegram(
    `🆕 *Yangi Trial hisob ochildi*\n\n` +
    `👤 *Ism:* ${cleanName}\n` +
    `📞 *Telefon:* ${cleanPhone}\n` +
    `📧 *Email:* ${cleanEmail}\n` +
    `🏢 *Kompaniya:* ${cleanCompany || '—'}\n` +
    `🔑 *Login:* \`${login}\`\n` +
    `📅 *Tugaydi:* ${expStr}\n` +
    `🌐 *IP:* ${ip}`
  ).catch(() => {});

  log.info('Trial org va hisob ochildi', { login, email: cleanEmail, schemaId });
  res.json({ ok: true, login, password, expires: trialExpires.toISOString(), expiresStr: expStr });
});

// POST /api/auth/register — public, Free tarif uchun o'z-o'zidan ro'yxatdan o'tish (alohida org schema)
router.post('/register', async (req, res) => {
  const { login, password, name, company } = req.body;
  if (!login || !password) return res.status(400).json({ ok: false, error: 'Login va parol majburiy' });
  if (login.length < 3) return res.status(400).json({ ok: false, error: 'Login kamida 3 ta belgi bo\'lishi kerak' });
  if (password.length < 4) return res.status(400).json({ ok: false, error: 'Parol kamida 4 ta belgi bo\'lishi kerak' });
  if (!/^[a-zA-Z0-9_.-]+$/.test(login)) {
    return res.status(400).json({ ok: false, error: 'Login faqat lotin harflari, raqamlar va _ . - dan iborat bo\'lishi kerak' });
  }

  const username = login.toLowerCase();

  // Global_users da mavjudligini tekshirish (login band yoki yo'q)
  const globalEntry = await store.getGlobalUser(username);
  if (globalEntry) {
    return res.status(400).json({ ok: false, error: `"${login}" login band. Boshqa login tanlang` });
  }

  const schemaId = 'o_' + require('crypto').randomBytes(6).toString('hex');

  try {
    // Alohida org schemasi yaratamiz
    await store.createOrgSchema(schemaId);

    // Shu schemada owner userni yaratamiz
    await store.withOrgContext(schemaId, () => store.upsertUser(username, {
      pass: password,
      role: 'owner',
      tarif: 'free',
      active: true,
      block: 'E',
      obyekt: ['Barchasi'],
      ombor: 'Barchasi',
      can_edit_jurnal: true,
      can_delete_jurnal: true,
      can_access_kirim_chiqim: true,
      can_create_rasxot: true,
      can_approve_rasxot: true,
    }));

    // Organizations jadvaliga yozamiz
    await store.publicQuery(
      `INSERT INTO public.organizations (id, name, schema_name, owner_login, plan)
       VALUES ($1, $2, $3, $4, 'free')`,
      [require('crypto').randomBytes(8).toString('hex'), company || username, schemaId, username]
    );

  } catch (e) {
    log.error('Register org yaratishda xato', { login: username, error: e.message });
    return res.status(500).json({ ok: false, error: 'Hisob yaratishda xato: ' + e.message });
  }

  const token = jwt.sign(
    { login: username, role: 'owner', tarif: 'free', orgSchema: schemaId, obyekt: ['Barchasi'] },
    config.JWT_SECRET,
    { expiresIn: config.JWT_EXPIRES }
  );

  log.info('Register: yangi org va hisob yaratildi', { login: username, schemaId });
  res.json({ ok: true, token, login: username, orgSchema: schemaId });
});

// GET /api/auth/me — current user info (authMiddleware org kontekstini o'rnatadi)
router.get('/me', require('../middleware/auth').authMiddleware, async (req, res) => {
  const user = await store.getUser(req.user.login);
  if (!user) return res.status(404).json({ ok: false, error: 'User topilmadi' });

  res.json({
    ok: true,
    user: {
      login: req.user.login,
      role: user.role || 'free',
      tarif: user.tarif || 'free',
      orgSchema: req.user.orgSchema || null,
      obyekt: formatObyekt(user.obyekt),
      ombor: user.ombor || 'Barchasi',
      canEditJurnal: !!user.can_edit_jurnal,
      canDeleteJurnal: !!user.can_delete_jurnal,
      canAssignZayavka: !!user.can_assign_zayavka,
      canAccessKirimChiqim: !!user.can_access_kirim_chiqim,
      can_create_rasxot: !!user.can_create_rasxot,
      can_approve_rasxot: !!user.can_approve_rasxot,
      obyekt_permissions: user.obyekt_permissions || {}
    }
  });
});

// GET /api/auth/free-users — barcha trial/free orglar (faqat super admin, ya'ni orgSchema yo'q)
router.get('/free-users', require('../middleware/auth').authMiddleware, async (req, res) => {
  // Faqat public schema admini (jamoliddin kabi) — orgSchema bo'lmagan
  if (req.user.orgSchema) return res.status(403).json({ ok: false, error: 'Ruxsat yo\'q' });
  if (req.user.role !== 'admin' && req.user.role !== 'owner') return res.status(403).json({ ok: false, error: 'Ruxsat yo\'q' });

  try {
    const orgs = await store.publicQuery(
      `SELECT id, name, schema_name, owner_login, plan, trial_expires_at, created_at
       FROM public.organizations ORDER BY created_at DESC`
    );

    const result = [];
    for (const org of orgs.rows) {
      let uDetails = {};
      try {
        const ur = await store.withOrgContext(org.schema_name, () =>
          store.query('SELECT full_name, phone, company_name FROM users WHERE login = $1 LIMIT 1', [org.owner_login])
        );
        if (ur.rows[0]) uDetails = ur.rows[0];
      } catch (e) { /* schema mavjud emas yoki xato — skip */ }

      const now = new Date();
      const expires = org.trial_expires_at ? new Date(org.trial_expires_at) : null;
      const daysLeft = expires ? Math.ceil((expires - now) / (1000 * 60 * 60 * 24)) : null;

      result.push({
        id: org.id,
        schema: org.schema_name,
        email: org.name,
        owner_login: org.owner_login,
        plan: org.plan,
        days_left: daysLeft,
        trial_expires_at: org.trial_expires_at,
        created_at: org.created_at,
        full_name: uDetails.full_name || null,
        phone: uDetails.phone || null,
        company_name: uDetails.company_name || null,
      });
    }

    res.json({ ok: true, orgs: result });
  } catch (e) {
    log.error('Free users yuklashda xato', { error: e.message });
    res.status(500).json({ ok: false, error: e.message });
  }
});

// POST /api/auth/free-users/:orgId/upgrade — Trial/Free → Pro/Pro+ (faqat super admin)
router.post('/free-users/:orgId/upgrade', require('../middleware/auth').authMiddleware, async (req, res) => {
  if (req.user.orgSchema) return res.status(403).json({ ok: false, error: 'Ruxsat yo\'q' });
  if (req.user.role !== 'admin' && req.user.role !== 'owner') return res.status(403).json({ ok: false, error: 'Ruxsat yo\'q' });

  const { orgId } = req.params;
  const { plan } = req.body; // 'trial', 'free', 'pro', 'pro+'
  const validPlans = ['trial', 'free', 'pro', 'pro+'];
  if (!validPlans.includes(plan)) return res.status(400).json({ ok: false, error: 'Yaroqsiz tarif. Qiymatlar: ' + validPlans.join(', ') });

  try {
    const orgRes = await store.publicQuery(
      'SELECT schema_name, owner_login FROM public.organizations WHERE id = $1 LIMIT 1',
      [orgId]
    );
    if (!orgRes.rows.length) return res.status(404).json({ ok: false, error: 'Org topilmadi' });

    const { schema_name, owner_login } = orgRes.rows[0];

    // 1. organizations jadvalini yangilash
    await store.publicQuery(
      `UPDATE public.organizations SET plan = $1, updated_at = NOW() WHERE id = $2`,
      [plan, orgId]
    );

    // 2. Org ichidagi user tarif va rolini yangilash
    const newRole = (plan === 'pro' || plan === 'pro+') ? 'owner' : 'owner';
    const newTarif = plan === 'trial' ? 'free' : plan;
    await store.withOrgContext(schema_name, () =>
      store.query(`UPDATE users SET tarif = $1, role = $2 WHERE login = $3`, [newTarif, newRole, owner_login])
    );

    log.info('Org tarif yangilandi', { orgId, schema_name, plan, by: req.user.login });
    res.json({ ok: true, plan });
  } catch (e) {
    log.error('Tarif yangilashda xato', { error: e.message, orgId });
    res.status(500).json({ ok: false, error: e.message });
  }
});

module.exports = router;
