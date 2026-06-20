const { query } = require('./ulanish');

// ── Ruxsat katalogi: har bo'lim va uning amallari (Ko'rish/Kiritish/Tahrirlash/O'chirish ...) ──
// Ruxsat kaliti formati: `${section}_${act}`  (masalan: kirim_view, kirim_create)
const PERM_CATALOG = [
  { key: 'dashboard', label: '📊 Dashboard', acts: ['view'] },
  { key: 'kirim',     label: '📥 Kirim',     acts: ['view', 'create', 'edit', 'delete'] },
  { key: 'chiqim',    label: '📤 Chiqim',    acts: ['view', 'create', 'edit', 'delete'] },
  { key: 'transfer',  label: '🔄 Transfer',  acts: ['view', 'create'] },
  { key: 'rasxot',    label: '📤 Rasxot',    acts: ['view', 'create', 'approve'] },
  { key: 'abyom',     label: '📋 Abyom',     acts: ['view', 'approve'] },
  { key: 'kassa',     label: '💰 Kassa',     acts: ['view', 'pay'] },
  { key: 'ishhaqi',   label: '💵 Ish haqi',  acts: ['view', 'create', 'edit'] },
  { key: 'jurnal',    label: '📜 Jurnal',    acts: ['view', 'edit', 'delete'] },
  { key: 'qoldiq',    label: '📦 Qoldiq',    acts: ['view'] },
  { key: 'hisobot',   label: '📈 Hisobot',   acts: ['view'] },
  { key: 'charts',    label: '🎯 Chartlar',  acts: ['view'] },
  { key: 'zayavka',   label: '📋 Zayavka',   acts: ['view', 'create', 'assign'] },
  { key: 'sotuv',     label: '🛒 Sotuv',     acts: ['view', 'create'] },
  { key: 'inventar',  label: '📝 Inventar',  acts: ['view', 'create'] },
  { key: 'bank',      label: '🏦 Bank',      acts: ['view', 'edit'] },
  { key: 'moliya',    label: '💰 Moliya',    acts: ['view', 'edit'] },
  { key: 'katalog',   label: '📚 Katalog',   acts: ['view', 'create', 'edit', 'delete'] },
  { key: 'firma',     label: '🏢 Firma',     acts: ['view', 'create', 'edit', 'delete'] },
  { key: 'abyomchi',  label: '👷 Abyomchi',  acts: ['view', 'create', 'edit', 'delete'] },
  { key: 'pto',       label: '🔬 PTO',       acts: ['view', 'create', 'edit', 'delete', 'approve'] },
  { key: 'zadanya',   label: '🗓️ Zadanyalar', acts: ['view', 'create', 'edit', 'delete', 'comment'] },
  { key: 'tolov',     label: '💸 To\'lov rejasi', acts: ['view', 'plan', 'pay', 'edit'] },
];

// Eski (legacy) kalitlar — orqaga moslik uchun saqlanadi
const LEGACY_KEYS = ['dashboard', 'kirim', 'chiqim', 'ostatok', 'zayavka', 'jurnal_view', 'jurnal_edit', 'jurnal_delete', 'rasxot_create', 'rasxot_approve', 'transfer', 'inventarizatsiya', 'hisobot', 'moliya'];

// Barcha saqlanadigan kalitlar (setUserObyektPerms shu ro'yxat bo'yicha filtrlaydi)
const PERM_ACTIONS = (() => {
  const keys = new Set(LEGACY_KEYS);
  for (const s of PERM_CATALOG) for (const a of s.acts) keys.add(s.key + '_' + a);
  return [...keys];
})();

// Bir amal so'ralganda tekshiriladigan ekvivalent kalitlar (legacy ↔ granular)
const LEGACY_TO_GRANULAR = {
  kirim: ['kirim_create', 'kirim_view'], chiqim: ['chiqim_create', 'chiqim_view'],
  ostatok: ['qoldiq_view'], dashboard: ['dashboard_view'], zayavka: ['zayavka_view', 'zayavka_create'],
  transfer: ['transfer_create', 'transfer_view'], inventarizatsiya: ['inventar_view', 'inventar_create'],
  hisobot: ['hisobot_view'], moliya: ['moliya_view'],
  jurnal_view: ['jurnal_view'], jurnal_edit: ['jurnal_edit'], jurnal_delete: ['jurnal_delete'],
  rasxot_create: ['rasxot_create'], rasxot_approve: ['rasxot_approve']
};
const GRANULAR_TO_LEGACY = {
  kirim_view: 'kirim', kirim_create: 'kirim', kirim_edit: 'kirim', kirim_delete: 'kirim',
  chiqim_view: 'chiqim', chiqim_create: 'chiqim', chiqim_edit: 'chiqim', chiqim_delete: 'chiqim',
  qoldiq_view: 'ostatok', dashboard_view: 'dashboard', hisobot_view: 'hisobot',
  zayavka_view: 'zayavka', zayavka_create: 'zayavka', zayavka_assign: 'zayavka',
  transfer_view: 'transfer', transfer_create: 'transfer',
  inventar_view: 'inventarizatsiya', inventar_create: 'inventarizatsiya',
  moliya_view: 'moliya', moliya_edit: 'moliya'
};

function permCandidates(action) {
  const set = new Set([action]);
  (LEGACY_TO_GRANULAR[action] || []).forEach(k => set.add(k));
  if (GRANULAR_TO_LEGACY[action]) set.add(GRANULAR_TO_LEGACY[action]);
  return [...set];
}

// Rol bo'yicha standart (default) ruxsatlar — matritsadan tashqari
const ROLE_DEFAULTS = {
  skladchi:  ['kirim', 'kirim_view', 'kirim_create', 'kirim_edit', 'kirim_delete',
              'chiqim', 'chiqim_view', 'chiqim_create', 'chiqim_edit', 'chiqim_delete',
              'transfer', 'transfer_view', 'transfer_create',
              'inventarizatsiya', 'inventar_view', 'inventar_create',
              'katalog_view', 'katalog_create', 'firma_view', 'firma_create',
              'abyomchi_view', 'abyomchi_create',
              'rasxot_create', 'zayavka', 'dashboard', 'ostatok', 'jurnal_view', 'zadanya_view'],
  prorab:    ['rasxot_approve', 'abyom_approve', 'abyomchi_view', 'dashboard', 'ostatok', 'jurnal_view', 'prorab_jurnal',
              'zadanya_view', 'zadanya_create', 'zadanya_edit', 'zadanya_delete', 'zadanya_comment'],
  snabjenec: ['dashboard', 'ostatok', 'jurnal_view', 'zayavka', 'zadanya_view', 'tolov_view', 'tolov_plan'],
  buxgalter: ['dashboard', 'dashboard_view', 'ostatok', 'hisobot',
              'tolov_view', 'tolov_pay', 'tolov_edit',
              'bank_view', 'bank_edit', 'moliya_view', 'moliya_edit',
              'firma_view', 'zadanya_view'],
  kassir:    ['dashboard', 'dashboard_view'],
  // Boshliq (direktor) — faqat ko'rish: barcha bo'limlarning _view ruxsatlari
  boshliq:   (() => {
    const keys = ['dashboard', 'dashboard_view', 'ostatok', 'hisobot', 'zadanya_comment'];
    for (const s of PERM_CATALOG) if (s.acts.includes('view')) keys.push(s.key + '_view');
    return keys;
  })(),
  // PTO (ishlab chiqarish-texnik bo'limi) — normalar, limitlar, M-29, tasdiqlash.
  // Kirim/chiqim YARATMAYDI — faqat nazorat va asoslash.
  pto: (() => {
    const keys = ['dashboard', 'dashboard_view', 'ostatok', 'hisobot',
                  'pto_view', 'pto_create', 'pto_edit', 'pto_delete', 'pto_approve', 'zadanya_comment'];
    for (const s of PERM_CATALOG) if (s.acts.includes('view') && s.key !== 'pto') keys.push(s.key + '_view');
    return keys;
  })()
};

// Rol uchun standart granular ruxsatlar to'plamini (catalog kalitlari) qaytaradi.
// ROLE_DEFAULTS dagi legacy/granular kalitlarni catalog `${section}_${act}` kalitlariga moslaydi.
function roleDefaultPerms(role) {
  const out = {};
  const defs = ROLE_DEFAULTS[role] || [];
  if (!defs.length) return out; // admin/owner/free/user — standart materializatsiya yo'q
  for (const sec of PERM_CATALOG) {
    for (const a of sec.acts) {
      const key = sec.key + '_' + a;
      if (permCandidates(key).some(c => defs.includes(c))) out[key] = true;
    }
  }
  return out;
}

// Foydalanuvchining rol/obyektlariga qarab obyekt_permissions ni qayta hisoblaydi.
//  - yangi user yoki rol o'zgargan bo'lsa: barcha biriktirilgan obyektlar rol standartlariga
//    qaytariladi (eski qo'lda sozlamalar bekor bo'ladi — "rolga o'tadi");
//  - aks holda: mavjud (admin sozlagan) ruxsatlar saqlanadi, faqat yangi qo'shilgan obyektga
//    rol standarti materializatsiya qilinadi;
//  - biriktirilmagan obyektlar olib tashlanadi (ruxsat to'xtatiladi).
function computeUserObyektPerms({ role, objects, existingPerms, roleChanged, isNew }) {
  const base = roleDefaultPerms(role);
  const hasDefaults = Object.keys(base).length > 0;
  const objs = (Array.isArray(objects) && objects.length) ? objects : ['Barchasi'];
  const result = {};
  for (const obj of objs) {
    const prev = existingPerms && existingPerms[obj];
    const prevConfigured = prev && Object.keys(prev).some(k => k !== '__configured');
    if (!roleChanged && !isNew && prevConfigured) {
      result[obj] = prev; // mavjud aniq sozlamani saqlash
    } else if (hasDefaults) {
      result[obj] = { ...base, __configured: true };
    }
    // hasDefaults=false (admin/owner/free/user) — hech narsa materializatsiya qilinmaydi
  }
  return result;
}

function hasPerm(user, obyekt, action) {
  if (!user) return false;
  if (['admin', 'owner'].includes(user.role)) return true;

  // Boshliq (direktor) — faqat ko'rish: har qanday *_view amaliga ruxsat, qolganlari yo'q
  if (user.role === 'boshliq') {
    return permCandidates(action).some(c => /_view$/.test(c) || ['dashboard', 'ostatok', 'hisobot', 'qoldiq', 'zadanya_comment'].includes(c));
  }

  const perms = user.obyekt_permissions || {};
  const cands = permCandidates(action);

  // Scope "aniq sozlangan"mi: __configured sentinel yoki kamida bitta granular true kalit.
  // Aniq sozlangan scope HOKIM bo'ladi — rol standartlariga tushmaymiz (admin obyekt
  // sozlamalarida olib tashlasa, rol bo'lsa ham bekor qilinadi).
  const isConfigured = (scope) => !!scope && (scope.__configured === true
    || Object.keys(scope).some(k => k !== '__configured' && scope[k] === true));
  const grantedIn = (scope) => !!scope && cands.some(c => scope[c] === true);

  // Rol standartlari + eski boolean ustunlar (orqaga moslik)
  const defs = ROLE_DEFAULTS[user.role] || [];
  const legacyBool = {
    kirim: user.can_access_kirim_chiqim, chiqim: user.can_access_kirim_chiqim, zayavka: user.can_access_kirim_chiqim,
    kirim_create: user.can_access_kirim_chiqim, kirim_view: user.can_access_kirim_chiqim,
    chiqim_create: user.can_access_kirim_chiqim, chiqim_view: user.can_access_kirim_chiqim,
    jurnal_edit: user.can_edit_jurnal, jurnal_delete: user.can_delete_jurnal,
    rasxot_create: user.can_create_rasxot, rasxot_approve: user.can_approve_rasxot
  };
  const defaultGrant = () => defs.some(d => cands.includes(d)) || cands.some(c => legacyBool[c] === true);

  if (obyekt && obyekt !== 'Barchasi') {
    // Aniq obyekt: o'sha obyekt (yoki 'Barchasi') uchun aniq sozlangan ruxsat bo'lsa — HOKIM,
    // standartlarga tushmaymiz (admin obyekt sozlamasidan olib tashlasa, rol bo'lsa ham bekor).
    const scopes = [perms[obyekt], perms['Barchasi']];
    let configuredSeen = false;
    for (const sc of scopes) {
      if (isConfigured(sc)) { configuredSeen = true; if (grantedIn(sc)) return true; }
    }
    if (configuredSeen) return false;
    return defaultGrant();
  }

  // Broad/'Barchasi'/bo'sh so'rov: qo'shimcha (additive) — har qanday scope yoki rol standarti bersa.
  // (Global tekshiruvlar — masalan rasxot/kassa — bitta obyekt sozlangani uchun bloklanmaydi.)
  for (const key of Object.keys(perms)) {
    if (grantedIn(perms[key])) return true;
  }
  return defaultGrant();
}

async function getObyektConfig(name) {
  if (!name) return null;
  const res = await query('SELECT * FROM obyekt_config WHERE name = $1', [name]);
  return res.rows[0] || { name, require_prorab_approval: true, settings: {} };
}

async function getAllObyektConfigs() {
  const res = await query('SELECT * FROM obyekt_config ORDER BY name');
  return res.rows;
}

async function upsertObyektConfig(name, cfg) {
  if (!name) throw new Error('Obyekt nomi kerak');
  const requireProrab = cfg.require_prorab_approval !== undefined ? !!cfg.require_prorab_approval : true;
  const requirePto = cfg.require_pto_approval !== undefined ? !!cfg.require_pto_approval : false;
  const settings = cfg.settings || {};
  const obyektType = cfg.obyekt_type || 'quruvchi';
  const defaultMarkup = parseFloat(cfg.default_markup) || 0;
  const defaultUsluga = parseFloat(cfg.default_usluga) || 0;
  const defaultNds = parseFloat(cfg.default_nds) || 0;
  const res = await query(`
    INSERT INTO obyekt_config (name, require_prorab_approval, require_pto_approval, settings, obyekt_type, default_markup, default_usluga, default_nds, updated_at)
    VALUES ($1, $2, $3, $4::jsonb, $5, $6, $7, $8, NOW())
    ON CONFLICT (name) DO UPDATE SET
      require_prorab_approval = EXCLUDED.require_prorab_approval,
      require_pto_approval = EXCLUDED.require_pto_approval,
      settings = EXCLUDED.settings,
      obyekt_type = EXCLUDED.obyekt_type,
      default_markup = EXCLUDED.default_markup,
      default_usluga = EXCLUDED.default_usluga,
      default_nds = EXCLUDED.default_nds,
      updated_at = NOW()
    RETURNING *
  `, [name, requireProrab, requirePto, JSON.stringify(settings), obyektType, defaultMarkup, defaultUsluga, defaultNds]);
  return res.rows[0];
}

// Obyektga rasm biriktirish — faqat settings.image ni jsonb-merge qiladi
// (boshqa config maydonlari o'zgarmaydi)
async function setObyektImage(name, image) {
  if (!name) throw new Error('Obyekt nomi kerak');
  const res = await query(`
    INSERT INTO obyekt_config (name, settings, updated_at)
    VALUES ($1, jsonb_build_object('image', $2::text), NOW())
    ON CONFLICT (name) DO UPDATE SET
      settings = COALESCE(obyekt_config.settings, '{}'::jsonb) || jsonb_build_object('image', $2::text),
      updated_at = NOW()
    RETURNING *
  `, [name, image || '']);
  return res.rows[0];
}

async function setUserObyektPerms(login, obyekt, perms) {
  const filtered = {};
  for (const a of PERM_ACTIONS) {
    if (perms && perms[a] === true) filtered[a] = true;
  }
  // Obyekt aniq sozlangan deb belgilash (hamma katak olib tashlangan bo'lsa ham
  // hasPerm buni "hokim" deb tan oladi va rol standartlariga tushmaydi)
  filtered.__configured = true;
  const res = await query(`
    UPDATE users SET
      obyekt_permissions = COALESCE(obyekt_permissions, '{}'::jsonb) || jsonb_build_object($2::text, $3::jsonb),
      updated_at = NOW()
    WHERE login = $1
    RETURNING obyekt_permissions
  `, [login, obyekt, JSON.stringify(filtered)]);
  return res.rows[0]?.obyekt_permissions || null;
}

async function clearUserObyektPerms(login, obyekt) {
  const res = await query(`
    UPDATE users SET
      obyekt_permissions = COALESCE(obyekt_permissions, '{}'::jsonb) - $2::text,
      updated_at = NOW()
    WHERE login = $1
    RETURNING obyekt_permissions
  `, [login, obyekt]);
  return res.rows[0]?.obyekt_permissions || null;
}

module.exports = { hasPerm, roleDefaultPerms, computeUserObyektPerms, PERM_ACTIONS, PERM_CATALOG, getObyektConfig, getAllObyektConfigs, upsertObyektConfig, setObyektImage, setUserObyektPerms, clearUserObyektPerms };
