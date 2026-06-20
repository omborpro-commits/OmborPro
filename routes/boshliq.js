/**
 * Boshliq (Direktor) routes — token URL orqali FAQAT KO'RISH (read-only)
 * Boshliq hamma bo'limni ko'ra oladi, lekin hech narsa kirita/o'zgartira olmaydi.
 * Hech qanday POST (login dan tashqari) yo'q — barcha endpointlar GET.
 */
const router = require('express').Router();
const store = require('../store');
const log = require('../utils/logger')('boshliq');
const { parolTekshir } = require('../utils/parol');

// Parol tekshiruvi (bcrypt + eski ochiq-matn uchun lazy migration)
function verifyPass(user, pass) {
  return parolTekshir(pass, user.pass, (hash) => store.updateUserPassHash(user.login, hash));
}

function parseAllowedObyekt(obyekt) {
  let allowed = obyekt || 'Barchasi';
  if (typeof allowed === 'string') { try { allowed = JSON.parse(allowed); } catch (e) { allowed = [allowed]; } }
  if (!Array.isArray(allowed)) allowed = [allowed];
  if (!allowed.length) allowed = ['Barchasi'];
  return allowed;
}

// Token -> boshliq (yoki owner/admin) mapping
async function resolveBoss(token) {
  if (!token || typeof token !== 'string' || token.length < 16) return null;
  const user = await store.getUserByWorkerToken(token);
  if (!user || user.active === false) return null;
  if (['boshliq', 'owner', 'admin'].includes(user.role)) return user;
  return null;
}

// Obyekt bo'yicha filtrlash yordamchisi
function filterByObyekt(rows, allowed, field = 'obyekt') {
  if (allowed.includes('Barchasi')) return rows;
  return (rows || []).filter(r => allowed.includes(r[field]));
}

// ─────────────────────────────────────────────
// AUTH
// ─────────────────────────────────────────────
router.post('/login', async (req, res) => {
  try {
    const { token, pass } = req.body || {};
    const user = await resolveBoss(token);
    if (!user) return res.status(401).json({ ok: false, error: 'Noto\'g\'ri yoki eskirgan havola' });
    if (!await verifyPass(user, pass)) return res.status(401).json({ ok: false, error: 'Parol noto\'g\'ri' });
    res.json({ ok: true, user: { login: user.login, obyekt: parseAllowedObyekt(user.obyekt) } });
  } catch (e) {
    res.status(500).json({ ok: false, error: e.message });
  }
});

// Login + parol orqali kirish (URL token shart emas)
// Tekshiradi: login bor, roli boshliq/owner/admin, paroli to'g'ri → worker_token qaytaradi
async function getUserAcrossOrg(login) {
  const g = await store.getGlobalUser(login).catch(() => null);
  const schema = g && g.org_schema;
  const fetch = () => store.getUser(login);
  return schema ? store.withOrgContext(schema, fetch) : fetch();
}

router.post('/login-pass', async (req, res) => {
  try {
    const { login, pass } = req.body || {};
    if (!login || !pass) return res.status(400).json({ ok: false, error: 'Login va parol kiriting' });
    const user = await getUserAcrossOrg(login);
    if (!user || user.active === false) return res.status(401).json({ ok: false, error: 'Login topilmadi yoki bloklangan' });
    if (!['boshliq', 'owner', 'admin'].includes(user.role)) return res.status(403).json({ ok: false, error: 'Bu panelga faqat boshliq/admin kira oladi' });
    if (!await verifyPass(user, pass)) return res.status(401).json({ ok: false, error: 'Parol noto\'g\'ri' });
    let token = user.worker_token;
    if (!token) token = await store.regenerateWorkerToken(user.login);
    res.json({ ok: true, token, user: { login: user.login, role: user.role, obyekt: parseAllowedObyekt(user.obyekt) } });
  } catch (e) {
    res.status(500).json({ ok: false, error: e.message });
  }
});

router.get('/me', async (req, res) => {
  try {
    const user = await resolveBoss(req.query.token);
    if (!user) return res.status(401).json({ ok: false, error: 'Noto\'g\'ri havola' });
    res.json({ ok: true, user: { login: user.login, role: user.role, obyekt: parseAllowedObyekt(user.obyekt) } });
  } catch (e) {
    res.status(500).json({ ok: false, error: e.message });
  }
});

// Har bir GET endpoint uchun umumiy auth wrapper
function guard(handler) {
  return async (req, res) => {
    try {
      const user = await resolveBoss(req.query.token);
      if (!user) return res.status(401).json({ ok: false, error: 'Noto\'g\'ri havola' });
      // Admin/owner — barcha obyektlarni ko'radi (bootstrap bilan bir xil qoida)
      const allowed = (user.role === 'admin' || user.role === 'owner')
        ? ['Barchasi']
        : parseAllowedObyekt(user.obyekt);
      await handler(req, res, user, allowed);
    } catch (e) {
      log.error('boshliq endpoint failed', { url: req.originalUrl, error: e.message });
      res.status(500).json({ ok: false, error: e.message });
    }
  };
}

// ─────────────────────────────────────────────
// JURNAL (Kirim / Chiqim tarixi)
// ─────────────────────────────────────────────
router.get('/jurnal', guard(async (req, res, user, allowed) => {
  const all = await store.getJurnal();
  res.json({ ok: true, data: filterByObyekt(all, allowed) });
}));

router.get('/katalog', guard(async (req, res) => {
  res.json({ ok: true, data: await store.getKatalog() });
}));

// Obyektlar ro'yxati (filterlar uchun)
router.get('/obyektlar', guard(async (req, res, user, allowed) => {
  let list = await store.getObyektlar().catch(() => []);
  if (!allowed.includes('Barchasi')) list = (list || []).filter(o => allowed.includes(o.name || o));
  res.json({ ok: true, data: list });
}));

// ─────────────────────────────────────────────
// RASXOT (Material chiqim so'rovlari)
// ─────────────────────────────────────────────
router.get('/rasxot', guard(async (req, res, user, allowed) => {
  const filter = {};
  if (req.query.status) filter.status = req.query.status;
  const all = await store.getRasxotRequests(filter);
  res.json({ ok: true, data: filterByObyekt(all, allowed) });
}));

// ─────────────────────────────────────────────
// ABYOM (Dalolatnomalar) + materiallari
// ─────────────────────────────────────────────
router.get('/abyom', guard(async (req, res, user, allowed) => {
  const filter = {};
  if (req.query.status) filter.status = req.query.status;
  const all = await store.getAbyomList(filter);
  res.json({ ok: true, data: filterByObyekt(all, allowed) });
}));

router.get('/abyom/:id/materials', guard(async (req, res) => {
  const avg = await store.getAbyomById(req.params.id);
  if (!avg) return res.status(404).json({ ok: false, error: 'Abyom topilmadi' });
  res.json({ ok: true, data: await getAbyomMaterials(avg) });
}));

// ─────────────────────────────────────────────
// ZAYAVKA (Buyurtmalar)
// ─────────────────────────────────────────────
router.get('/zayavka', guard(async (req, res, user, allowed) => {
  const all = await store.getZayavka();
  res.json({ ok: true, data: filterByObyekt(all, allowed) });
}));

// ─────────────────────────────────────────────
// NAKLADNOY (Yuk xatlari)
// ─────────────────────────────────────────────
router.get('/nakladnoy', guard(async (req, res, user, allowed) => {
  const filter = {};
  if (req.query.status) filter.status = req.query.status;
  const all = await store.getNakladnoyList(filter);
  res.json({ ok: true, data: filterByObyekt(all, allowed) });
}));

router.get('/nakladnoy/:id', guard(async (req, res) => {
  const nkl = await store.getNakladnoyById(req.params.id);
  if (!nkl) return res.status(404).json({ ok: false, error: 'Topilmadi' });
  const items = await store.getNakladnoyItems(nkl.id);
  res.json({ ok: true, data: { nakladnoy: nkl, items } });
}));

// ─────────────────────────────────────────────
// ISHCHILAR (Oyliklar)
// ─────────────────────────────────────────────
router.get('/ishchilar', guard(async (req, res, user, allowed) => {
  const all = await store.getIshchilar();
  res.json({ ok: true, data: filterByObyekt(all, allowed) });
}));

router.get('/ishchi-payments', guard(async (req, res) => {
  const filter = {};
  if (req.query.ishchi_id) filter.ishchi_id = req.query.ishchi_id;
  if (req.query.month_year) filter.month_year = req.query.month_year;
  res.json({ ok: true, data: await store.getIshchiPayments(filter) });
}));

// ─────────────────────────────────────────────
// BRIGADALAR + to'lovlar
// ─────────────────────────────────────────────
router.get('/brigades', guard(async (req, res) => {
  res.json({ ok: true, data: await store.getBrigades() });
}));

router.get('/brigade-payments', guard(async (req, res) => {
  res.json({ ok: true, data: await store.getBrigadePayments(req.query.brigada_id ? { brigada_id: req.query.brigada_id } : {}) });
}));

// ─────────────────────────────────────────────
// MOLIYA (Qarzdorlar, Kreditorlar, Bank)
// ─────────────────────────────────────────────
router.get('/debtors', guard(async (req, res) => {
  res.json({ ok: true, data: await store.getDebtors() });
}));

router.get('/creditors', guard(async (req, res) => {
  res.json({ ok: true, data: await store.getCreditors() });
}));

router.get('/bank', guard(async (req, res) => {
  res.json({ ok: true, data: await store.getBankEntries() });
}));

// ─────────────────────────────────────────────
// SOTUV (Sotuvlar)
// ─────────────────────────────────────────────
router.get('/sotuv', guard(async (req, res, user, allowed) => {
  const all = await store.getSotuvList();
  res.json({ ok: true, data: filterByObyekt(all, allowed) });
}));

// ─────────────────────────────────────────────
// FIRMALAR (Kontragentlar)
// ─────────────────────────────────────────────
router.get('/firms', guard(async (req, res) => {
  const firms = await store.getFirms();
  res.json({ ok: true, data: firms.map(f => ({ id: f.id, name: f.name, phone: f.phone || '', inn: f.inn || '' })) });
}));

// ─────────────────────────────────────────────
// OMBORLAR (ko'rish + o'chirish)
// ─────────────────────────────────────────────
router.get('/omborlar', guard(async (req, res) => {
  res.json({ ok: true, data: await store.getOmborlar() });
}));

// O'chirish — faqat owner/admin (boshliq "ko'rish" rejimida o'chira olmaydi)
router.post('/ombor-delete', guard(async (req, res, user) => {
  if (!['owner', 'admin'].includes(user.role)) {
    return res.status(403).json({ ok: false, error: 'Faqat admin/owner o\'chira oladi' });
  }
  const name = (req.body && req.body.name) || req.query.name;
  if (!name || name === 'Barchasi') return res.status(400).json({ ok: false, error: 'Noto\'g\'ri ombor' });
  await store.removeOmbor(name);
  res.json({ ok: true, data: await store.getOmborlar() });
}));

// ─────────────────────────────────────────────
// Yordamchi: abyom uchun materiallarni hisoblash (kassir.js dan)
// ─────────────────────────────────────────────
async function getAbyomMaterials(avg) {
  try {
    const jids = new Set();
    // 1-usul (afzal): abyomning o'z jurnal_ids — aynan prorab dalolatnomaga kiritgan jurnallar
    let avgIds = avg.jurnal_ids;
    if (typeof avgIds === 'string') { try { avgIds = JSON.parse(avgIds); } catch (e) { avgIds = []; } }
    const useAvgIds = Array.isArray(avgIds) && avgIds.length > 0;

    if (useAvgIds) {
      avgIds.forEach(id => jids.add(id));
    } else {
      // 2-usul (eski abyomlar uchun fallback): brigada nomi + obyekt bo'yicha
      const allRxr = await store.getRasxotRequests({ status: 'approved' });
      const nameClean = store.clean(avg.brigada_name || '').toLowerCase();
      const brigId = avg.brigada_id;
      const matched = allRxr.filter(r => {
        if (avg.obyekt && r.obyekt !== avg.obyekt) return false;
        return (brigId && r.brigada_id === brigId) ||
               store.clean(r.brigada_name || '').toLowerCase() === nameClean;
      });
      for (const r of matched) {
        let ids = r.jurnal_ids;
        if (typeof ids === 'string') { try { ids = JSON.parse(ids); } catch (e) { ids = []; } }
        if (Array.isArray(ids)) ids.forEach(id => jids.add(id));
      }
    }
    const jurnal = await store.getJurnal();
    const katalog = await store.getKatalog();
    const olvOf = (nom) => { const k = katalog.find(x => x.nom === nom); return k ? (k.olv || '') : ''; };
    const avgDate = String(avg.created_at || '').slice(0, 10);
    const matMap = {};
    for (const j of jurnal) {
      if (!jids.has(j.id) || j.tur !== 'Chiqim') continue;
      // Sana filtri faqat fallback (brigada-nomi) usulida — aniq ID'lar allaqachon to'g'ri
      if (!useAvgIds && avgDate) { const jd = String(j.sana || j.created_at || '').slice(0, 10); if (jd > avgDate) continue; }
      const nom = j.mahsulot || ''; if (!nom) continue;
      if (!matMap[nom]) matMap[nom] = { mahsulot: nom, olv: olvOf(nom), miqdor: 0, summa: 0 };
      matMap[nom].miqdor += Number(j.miqdor) || 0;
      matMap[nom].summa += Number(j.summa) || (Number(j.miqdor) * Number(j.narx)) || 0;
    }
    return Object.values(matMap);
  } catch (e) { return []; }
}

module.exports = router;
