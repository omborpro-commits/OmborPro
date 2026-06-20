/**
 * Kassir routes — token URL orqali faqat kassa (abyom to'lovlari)
 */
const router = require('express').Router();
const store = require('../store');
const log = require('../utils/logger')('kassir');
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

async function resolveKassir(token) {
  if (!token || typeof token !== 'string' || token.length < 16) return null;
  const user = await store.getUserByWorkerToken(token);
  if (!user || user.active === false) return null;
  if (user.role === 'kassir' || user.role === 'owner' || user.role === 'admin') return user;
  if (store.hasPerm(user, '', 'kassa_pay')) return user;
  return null;
}

router.post('/login', async (req, res) => {
  try {
    const { token, pass } = req.body || {};
    const user = await resolveKassir(token);
    if (!user) return res.status(401).json({ ok: false, error: 'Notog\'ri yoki eskirgan havola' });
    if (!await verifyPass(user, pass)) return res.status(401).json({ ok: false, error: 'Parol notog\'ri' });
    res.json({ ok: true, user: { login: user.login } });
  } catch (e) {
    res.status(500).json({ ok: false, error: e.message });
  }
});

router.get('/me', async (req, res) => {
  try {
    const user = await resolveKassir(req.query.token);
    if (!user) return res.status(401).json({ ok: false, error: 'Notog\'ri havola' });
    res.json({ ok: true, user: { login: user.login } });
  } catch (e) {
    res.status(500).json({ ok: false, error: e.message });
  }
});

// To'lov kutayotgan abyomlar (obyekt bo'yicha filtrlangan)
router.get('/abyom', async (req, res) => {
  try {
    const user = await resolveKassir(req.query.token);
    if (!user) return res.status(401).json({ ok: false, error: 'Notog\'ri havola' });
    const allowed = parseAllowedObyekt(user.obyekt);
    const filter = {};
    if (req.query.status) filter.status = req.query.status;
    const all = await store.getAbyomList(filter);
    const data = allowed.includes('Barchasi') ? all : all.filter(a => allowed.includes(a.obyekt));
    res.json({ ok: true, data });
  } catch (e) {
    res.status(500).json({ ok: false, error: e.message });
  }
});

router.get('/abyom/by-qr/:qr', async (req, res) => {
  try {
    const user = await resolveKassir(req.query.token);
    if (!user) return res.status(401).json({ ok: false, error: 'Notog\'ri havola' });
    const data = await store.getAbyomByQr(req.params.qr);
    if (!data) return res.status(404).json({ ok: false, error: 'Abyom topilmadi' });
    // Enrich with brigada phone
    if (data.brigada_id) {
      try { const brg = await store.getBrigadeById(data.brigada_id); if (brg) data.brigada_phone = brg.phone || ''; } catch(e) {}
    }
    data.materials = await getAbyomMaterials(data);
    res.json({ ok: true, data });
  } catch (e) {
    res.status(500).json({ ok: false, error: e.message });
  }
});

router.post('/abyom/:id/pay', async (req, res) => {
  try {
    const { token, pass, amount } = req.body || {};
    const user = await resolveKassir(token);
    if (!user) return res.status(401).json({ ok: false, error: 'Notog\'ri havola' });
    if (!await verifyPass(user, pass)) return res.status(401).json({ ok: false, error: 'Parol notog\'ri' });
    const data = await store.payAbyom(req.params.id, amount, user.login);
    log.info('Kassir abyom payment', { id: req.params.id, amount, by: user.login });
    res.json({ ok: true, data });
  } catch (e) {
    res.status(400).json({ ok: false, error: e.message });
  }
});

// Yordamchi: abyom uchun materialllarni hisoblash
async function getAbyomMaterials(avg) {
  try {
    const jids = new Set();
    // 1-usul (afzal): abyomning o'z jurnal_ids — aynan prorab dalolatnomaga kiritgan jurnallar
    let avgIds = avg.jurnal_ids;
    if (typeof avgIds === 'string') { try { avgIds = JSON.parse(avgIds); } catch(e) { avgIds = []; } }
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
        if (typeof ids === 'string') { try { ids = JSON.parse(ids); } catch(e) { ids = []; } }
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
  } catch(e) { return []; }
}

// Barcha abyomlar (hamma status)
router.get('/abyom-all', async (req, res) => {
  try {
    const user = await resolveKassir(req.query.token);
    if (!user) return res.status(401).json({ ok: false, error: 'Notog\'ri havola' });
    const allowed = parseAllowedObyekt(user.obyekt);
    const all = await store.getAbyomList({});
    const data = allowed.includes('Barchasi') ? all : all.filter(a => allowed.includes(a.obyekt));
    res.json({ ok: true, data });
  } catch (e) {
    res.status(500).json({ ok: false, error: e.message });
  }
});

// Abyom materiallari (Excel uchun)
router.get('/abyom/:id/materials', async (req, res) => {
  try {
    const user = await resolveKassir(req.query.token);
    if (!user) return res.status(401).json({ ok: false, error: 'Notog\'ri havola' });
    const avg = await store.getAbyomById(req.params.id);
    if (!avg) return res.status(404).json({ ok: false, error: 'Abyom topilmadi' });
    const data = await getAbyomMaterials(avg);
    res.json({ ok: true, data });
  } catch (e) {
    res.status(500).json({ ok: false, error: e.message });
  }
});

// Rasxotlar ro'yxati (faqat ko'rish, yaratish yo'q)
router.get('/rasxot', async (req, res) => {
  try {
    const user = await resolveKassir(req.query.token);
    if (!user) return res.status(401).json({ ok: false, error: 'Notog\'ri havola' });
    const allowed = parseAllowedObyekt(user.obyekt);
    const filter = {};
    if (req.query.status) filter.status = req.query.status;
    const all = await store.getRasxotRequests(filter);
    const data = allowed.includes('Barchasi') ? all : all.filter(r => allowed.includes(r.obyekt));
    res.json({ ok: true, data });
  } catch (e) {
    res.status(500).json({ ok: false, error: e.message });
  }
});

// Jurnal yozuvlari
router.get('/jurnal', async (req, res) => {
  try {
    const user = await resolveKassir(req.query.token);
    if (!user) return res.status(401).json({ ok: false, error: 'Notog\'ri havola' });
    const allowed = parseAllowedObyekt(user.obyekt);
    const all = await store.getJurnal();
    const data = allowed.includes('Barchasi') ? all : all.filter(j => allowed.includes(j.obyekt));
    res.json({ ok: true, data });
  } catch (e) { res.status(500).json({ ok: false, error: e.message }); }
});

// Mahsulotlar katalogi (qoldiq uchun)
router.get('/katalog', async (req, res) => {
  try {
    const user = await resolveKassir(req.query.token);
    if (!user) return res.status(401).json({ ok: false, error: 'Notog\'ri havola' });
    const data = await store.getKatalog();
    res.json({ ok: true, data });
  } catch (e) { res.status(500).json({ ok: false, error: e.message }); }
});

module.exports = router;
