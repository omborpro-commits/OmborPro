const express = require('express');
const router = express.Router();
const store = require('../store');
const storage = require('../utils/storage');
const transferNakladnoy = require('../utils/transferNakladnoy');
const log = require('../utils/logger')('skladchi');
const { parolTekshir } = require('../utils/parol');

// Parol tekshiruvi (bcrypt + eski ochiq-matn uchun lazy migration)
function verifyPass(user, pass) {
  return parolTekshir(pass, user.pass, (hash) => store.updateUserPassHash(user.login, hash));
}

function parseAllowedObyekt(obyekt) {
  let allowed = obyekt || 'Barchasi';
  if (typeof allowed === 'string') {
    try { allowed = JSON.parse(allowed); } catch (e) { allowed = [allowed]; }
  }
  if (!Array.isArray(allowed)) allowed = [allowed];
  if (!allowed.length) allowed = ['Barchasi'];
  return allowed;
}

function hasAnyObjectPerm(user, action) {
  if (!user || !action) return false;
  if (['admin', 'owner', 'skladchi'].includes(user.role)) return true;
  const allowed = parseAllowedObyekt(user.obyekt);
  if (allowed.includes('Barchasi') && store.hasPerm(user, 'Barchasi', action)) return true;
  return allowed.some((obyekt) => store.hasPerm(user, obyekt, action));
}

async function resolveSkladchi(token, action) {
  if (!token || typeof token !== 'string' || token.length < 16) return null;
  const user = await store.getUserByWorkerToken(token);
  if (!user) return null;
  if (user.active === false) return null;
  if (['skladchi', 'boshliq', 'admin', 'owner'].includes(user.role)) return user;
  if (!action) return null;
  if (!hasAnyObjectPerm(user, action)) return null;
  return user;
}

router.post('/login', async (req, res) => {
  try {
    const token = req.body?.token || req.query?.token || '';
    const { pass } = req.body || {};
    const user = await resolveSkladchi(token);
    if (!user) return res.status(401).json({ ok: false, error: 'Notogri yoki eskirgan havola' });
    if (!await verifyPass(user, pass)) {
      return res.status(401).json({ ok: false, error: 'Parol notogri' });
    }
    res.json({ ok: true, user: { login: user.login, obyekt: user.obyekt || 'Barchasi' } });
  } catch (e) {
    log.error('skladchi login failed', { error: e.message });
    res.status(500).json({ ok: false, error: e.message });
  }
});

router.get('/me', async (req, res) => {
  try {
    const user = await resolveSkladchi(req.query.token);
    if (!user) return res.status(401).json({ ok: false, error: 'Notogri havola' });
    const obyekt = parseAllowedObyekt(user.obyekt);
    res.json({ ok: true, user: { login: user.login, obyekt } });
  } catch (e) {
    res.status(500).json({ ok: false, error: e.message });
  }
});

router.get('/products', async (req, res) => {
  try {
    const user = await resolveSkladchi(req.query.token);
    if (!user) return res.status(401).json({ ok: false, error: 'Notogri havola' });
    const katalog = await store.getKatalog();
    res.json({ ok: true, data: katalog.map(p => ({ id: p.id, nom: p.nom, olv: p.olv || '' })) });
  } catch (e) {
    res.status(500).json({ ok: false, error: e.message });
  }
});

router.get('/brigades', async (req, res) => {
  try {
    const user = await resolveSkladchi(req.query.token);
    if (!user) return res.status(401).json({ ok: false, error: 'Notogri havola' });
    const data = await store.getBrigades({ obyekt: req.query.obyekt || '' });
    res.json({ ok: true, data });
  } catch (e) {
    res.status(500).json({ ok: false, error: e.message });
  }
});

router.post('/brigades', async (req, res) => {
  try {
    const { token, pass, name } = req.body || {};
    const user = await resolveSkladchi(token);
    if (!user) return res.status(401).json({ ok: false, error: 'Notogri havola' });
    if (!await verifyPass(user, pass)) {
      return res.status(401).json({ ok: false, error: 'Parol notogri' });
    }
    if (!name || !name.trim()) return res.status(400).json({ ok: false, error: 'Brigada nomi kerak' });
    const data = await store.upsertBrigade({ name: name.trim() });
    res.json({ ok: true, data });
  } catch (e) {
    log.error('skladchi create brigade failed', { error: e.message });
    res.status(500).json({ ok: false, error: e.message });
  }
});

router.get('/qoldiq', async (req, res) => {
  try {
    const user = await resolveSkladchi(req.query.token);
    if (!user) return res.status(401).json({ ok: false, error: 'Notogri havola' });
    const obyekt = req.query.obyekt || '';
    if (!obyekt) return res.json({ ok: true, data: {} });
    const jurnal = await store.getJurnal();
    const qoldiq = await store.computeQoldiq(jurnal, obyekt);
    const out = {};
    for (const [nom, v] of Object.entries(qoldiq)) {
      out[nom] = { qoldiq: Number(v.qoldiq) || 0, olv: v.olv || '' };
    }
    res.json({ ok: true, data: out });
  } catch (e) {
    res.status(500).json({ ok: false, error: e.message });
  }
});

router.get('/obyektlar', async (req, res) => {
  try {
    const user = await resolveSkladchi(req.query.token);
    if (!user) return res.status(401).json({ ok: false, error: 'Notogri havola' });
    const obyektlar = await store.getObyektlar();
    const allowed = parseAllowedObyekt(user.obyekt);
    const filtered = allowed.includes('Barchasi') ? obyektlar : obyektlar.filter(o => allowed.includes(o));
    // data = ruxsat etilgan (kirim/chiqim/qayerdan uchun); allData = BARCHA obyekt (transfer "qayerga" uchun)
    res.json({ ok: true, data: filtered.filter(o => o !== 'Barchasi'), allData: obyektlar.filter(o => o !== 'Barchasi') });
  } catch (e) {
    res.status(500).json({ ok: false, error: e.message });
  }
});

// GET /api/skladchi/my-rasxot — skladchi o'zining rasxot tarixini ko'radi
router.get('/my-rasxot', async (req, res) => {
  try {
    const user = await resolveSkladchi(req.query.token);
    if (!user) return res.status(401).json({ ok: false, error: 'Notogri havola' });
    const filter = { skladchi_login: user.login };
    if (req.query.status) filter.status = req.query.status;
    const data = await store.getRasxotRequests(filter);
    res.json({ ok: true, data });
  } catch (e) {
    log.error('my-rasxot failed', { error: e.message });
    res.status(500).json({ ok: false, error: e.message });
  }
});

router.post('/rasxot', async (req, res) => {
  try {
    const { token, pass, brigada_id, brigada_name, obyekt, items, izoh, blok, qavat } = req.body || {};
    const user = await resolveSkladchi(token);
    if (!user) return res.status(401).json({ ok: false, error: 'Notogri havola' });
    if (!await verifyPass(user, pass)) {
      return res.status(401).json({ ok: false, error: 'Parol notogri' });
    }
    if (!store.hasPerm(user, obyekt, 'rasxot_create')) {
      return res.status(403).json({ ok: false, error: 'Rasxot yaratish ruxsati yoq' });
    }
    if (!obyekt) return res.status(400).json({ ok: false, error: 'Obyekt tanlash kerak' });
    if (!brigada_name && !brigada_id) return res.status(400).json({ ok: false, error: 'Brigada tanlash kerak' });
    if (!items || !Array.isArray(items) || !items.length) return res.status(400).json({ ok: false, error: 'Kamida 1 mahsulot kerak' });

    const jurnal = await store.getJurnal();
    const qoldiq = await store.computeQoldiq(jurnal, obyekt);
    for (const item of items) {
      const nom = store.clean(item.mahsulot);
      const miqdor = Number(item.miqdor) || 0;
      const mavjud = qoldiq[nom]?.qoldiq || 0;
      if (miqdor > mavjud) {
        return res.status(400).json({ ok: false, error: `"${nom}" uchun qoldiq yetmaydi. So\'ralgan: ${miqdor}, Mavjud: ${mavjud}` });
      }
    }

    let finalBrigadaName = brigada_name || '';
    if (brigada_id && !finalBrigadaName) {
      const brg = await store.getBrigadeById(brigada_id);
      if (brg) finalBrigadaName = brg.name;
    }

    const rasxot = await store.createRasxotRequest({
      brigada_id, brigada_name: finalBrigadaName, obyekt,
      skladchi_login: user.login, items, izoh,
      blok: blok || null,
      qavat: qavat || null
    });

    const cfg = await store.getObyektConfig(obyekt);
    if (cfg && cfg.require_prorab_approval === false) {
      try {
        const approved = await store.approveRasxotRequest(rasxot.id, 'system');
        return res.json({ ok: true, data: approved, autoApproved: true });
      } catch (e) {
        log.error('skladchi auto-approve failed', { error: e.message, id: rasxot.id });
      }
    }

    res.json({ ok: true, data: rasxot });
  } catch (e) {
    log.error('skladchi create rasxot failed', { error: e.message });
    res.status(500).json({ ok: false, error: e.message });
  }
});

router.get('/zayavka', async (req, res) => {
  try {
    const user = await resolveSkladchi(req.query.token);
    if (!user) return res.status(401).json({ ok: false, error: 'Notogri havola' });
    const allowed = parseAllowedObyekt(user.obyekt);
    const all = await store.getZayavka();
    const filtered = allowed.includes('Barchasi')
      ? all.filter(z => z.status === 'pending')
      : all.filter(z => z.status === 'pending' && allowed.includes(z.obyekt));
    res.json({ ok: true, data: filtered.map(z => ({
      id: z.id, sana: z.sana, mahsulot: z.mahsulot, miqdor: Number(z.miqdor)||0,
      olv: z.olv||'', obyekt: z.obyekt||'', izoh: z.izoh||'', narx: Number(z.narx)||0,
      operator: z.operator || '', status: z.status || 'pending'
    })) });
  } catch (e) {
    res.status(500).json({ ok: false, error: e.message });
  }
});

router.post('/zayavka/:id/confirm', async (req, res) => {
  try {
    const { token, pass, narx, miqdor } = req.body || {};
    const user = await resolveSkladchi(token);
    if (!user) return res.status(401).json({ ok: false, error: 'Notogri havola' });
    if (!await verifyPass(user, pass)) {
      return res.status(401).json({ ok: false, error: 'Parol notogri' });
    }
    const all = await store.getZayavka();
    const zyv = all.find(z => z.id === req.params.id);
    if (!zyv) return res.status(404).json({ ok: false, error: 'Zayavka topilmadi' });
    if (!store.hasPerm(user, zyv.obyekt, 'zayavka')) {
      return res.status(403).json({ ok: false, error: 'Zayavka bilan ishlash ruxsati yoq' });
    }
    if (zyv.status !== 'pending') return res.status(400).json({ ok: false, error: 'Zayavka allaqachon yopilgan' });
    const narxNum = Number(narx);
    if (!isFinite(narxNum) || narxNum < 0) return res.status(400).json({ ok: false, error: 'Narxni togri kiriting' });
    const updates = { status: 'keldi', narx: narxNum, resolved_by: user.login, resolved_at: new Date() };
    if (miqdor !== undefined && miqdor !== null && miqdor !== '') {
      const miqdorNum = Number(miqdor);
      if (!isFinite(miqdorNum) || miqdorNum <= 0) return res.status(400).json({ ok: false, error: 'Miqdorni togri kiriting' });
      updates.miqdor = miqdorNum;
    }
    const row = await store.updateZayavka(req.params.id, updates);
    res.json({ ok: true, data: row });
  } catch (e) {
    log.error('skladchi zayavka confirm failed', { error: e.message, id: req.params.id });
    res.status(500).json({ ok: false, error: e.message });
  }
});

router.post('/zayavka/create', async (req, res) => {
  try {
    const { token, pass, obyekt, items, firma } = req.body || {};
    const user = await resolveSkladchi(token);
    if (!user) return res.status(401).json({ ok: false, error: 'Notogri havola' });
    if (!await verifyPass(user, pass)) return res.status(401).json({ ok: false, error: 'Parol notogri' });
    if (!store.hasPerm(user, obyekt, 'zayavka')) return res.status(403).json({ ok: false, error: 'Bu obyekt uchun zayavka ruxsati yoq' });
    if (!obyekt || !items || !items.length) return res.status(400).json({ ok: false, error: 'Obyekt va mahsulotlar kerak' });
    const sana = store.dateUz();
    const batch_id = store.uid('BCH');
    const created = [];
    for (const it of items) {
      const row = await store.addZayavka({
        sana, mahsulot: it.mahsulot, miqdor: Number(it.miqdor) || 0,
        olv: it.olv || '', obyekt, izoh: it.izoh || '',
        tomon: firma || '', status: 'pending', operator: user.login,
        image_path: it.image_path || null, batch_id
      });
      created.push(row.id);
    }
    res.json({ ok: true, data: { ids: created, count: created.length } });
  } catch (e) {
    log.error('skladchi zayavka create failed', { error: e.message });
    res.status(500).json({ ok: false, error: e.message });
  }
});

router.get('/zayavka/all', async (req, res) => {
  try {
    const user = await resolveSkladchi(req.query.token);
    if (!user) return res.status(401).json({ ok: false, error: 'Notogri havola' });
    const allowed = parseAllowedObyekt(user.obyekt);
    const all = await store.getZayavka();
    const filtered = allowed.includes('Barchasi') ? all : all.filter(z => allowed.includes(z.obyekt));
    res.json({ ok: true, data: filtered.map(z => ({
      id: z.id, sana: z.sana, mahsulot: z.mahsulot, miqdor: Number(z.miqdor)||0,
      olv: z.olv||'', obyekt: z.obyekt||'', izoh: z.izoh||'',
      tomon: z.tomon||'', narx: Number(z.narx)||0, status: z.status||'pending',
      operator: z.operator || '', resolved_by: z.resolved_by || '', resolved_at: z.resolved_at || null,
      accepted_by: z.accepted_by || '', accepted_at: z.accepted_at || null, created_at: z.created_at || null,
      image_path: z.image_path || null, batch_id: z.batch_id || null
    })) });
  } catch (e) {
    res.status(500).json({ ok: false, error: e.message });
  }
});

router.get('/firms', async (req, res) => {
  try {
    const user = await resolveSkladchi(req.query.token);
    if (!user) return res.status(401).json({ ok: false, error: 'Notogri havola' });
    const firms = await store.getFirms();
    res.json({ ok: true, data: firms.map(f => ({ id: f.id, name: f.name })) });
  } catch (e) {
    res.status(500).json({ ok: false, error: e.message });
  }
});

router.get('/obyekt-config', async (req, res) => {
  try {
    const user = await resolveSkladchi(req.query.token);
    if (!user) return res.status(401).json({ ok: false, error: 'Notogri havola' });
    const name = req.query.name || '';
    if (!name) return res.status(400).json({ ok: false, error: 'Obyekt nomi kerak' });
    const data = await store.getObyektConfig(name);
    res.json({ ok: true, data });
  } catch (e) {
    res.status(500).json({ ok: false, error: e.message });
  }
});

router.get('/omborlar', async (req, res) => {
  try {
    const user = await resolveSkladchi(req.query.token);
    if (!user) return res.status(401).json({ ok: false, error: 'Notogri havola' });
    const omborlar = await store.getOmborlar();
    res.json({ ok: true, data: omborlar });
  } catch (e) {
    res.status(500).json({ ok: false, error: e.message });
  }
});

router.get('/nakladnoy/:token', async (req, res) => {
  try {
    const user = await resolveSkladchi(req.query.token);
    if (!user) return res.status(401).json({ ok: false, error: 'Notogri havola' });
    const nkl = await store.getNakladnoyByToken(req.params.token);
    if (!nkl) return res.status(404).json({ ok: false, error: 'Nakladnoy topilmadi' });
    if (!store.hasPerm(user, nkl.obyekt, 'kirim')) {
      return res.status(403).json({ ok: false, error: 'Bu obyekt uchun kirim ruxsati yoq' });
    }
    const items = await store.getNakladnoyItems(nkl.id);
    res.json({ ok: true, data: { nakladnoy: nkl, items } });
  } catch (e) {
    res.status(500).json({ ok: false, error: e.message });
  }
});

router.post('/nakladnoy/:id/accept', async (req, res) => {
  try {
    const { token, pass } = req.body || {};
    const user = await resolveSkladchi(token);
    if (!user) return res.status(401).json({ ok: false, error: 'Notogri havola' });
    if (!await verifyPass(user, pass)) {
      return res.status(401).json({ ok: false, error: 'Parol notogri' });
    }
    const nkl = await store.getNakladnoyById(req.params.id);
    if (!nkl) return res.status(404).json({ ok: false, error: 'Nakladnoy topilmadi' });
    if (!store.hasPerm(user, nkl.obyekt, 'kirim')) {
      return res.status(403).json({ ok: false, error: 'Bu obyekt uchun kirim qilish ruxsati yoq' });
    }
    if (nkl.accepted_at) {
      return res.status(400).json({ ok: false, error: 'Nakladnoy allaqachon qabul qilingan' });
    }

    // Qabul qilishda mahsulot rasmi majburiy (doimiy saqlanadi)
    const { image_base64 } = req.body || {};
    if (!image_base64) {
      return res.status(400).json({ ok: false, error: 'Mahsulot rasmini yuboring (majburiy)' });
    }
    let photoUrl = '';
    try {
      const saved = await storage.saveImage({ kind: 'nakladnoy', base64: image_base64, prefix: 'nkl' });
      photoUrl = saved.url;
    } catch (e) {
      return res.status(400).json({ ok: false, error: e.message });
    }

    const data = await store.acceptNakladnoyBySkladchi(req.params.id, user.login, photoUrl);

    // Kirim bo'ldi → bog'langan vaqtinchalik mahsulot rasmlarini o'chiramiz
    if (Array.isArray(data.temp_image_paths) && data.temp_image_paths.length) {
      for (const p of data.temp_image_paths) {
        try { await storage.deleteImage(p); } catch (e) {}
      }
    }
    res.json({ ok: true, data });
  } catch (e) {
    log.error('skladchi accept nakladnoy failed', { error: e.message, id: req.params.id });
    res.status(500).json({ ok: false, error: e.message });
  }
});

router.get('/my-kirim', async (req, res) => {
  try {
    const user = await resolveSkladchi(req.query.token);
    if (!user) return res.status(401).json({ ok: false, error: 'Notogri havola' });
    const allowed = parseAllowedObyekt(user.obyekt);
    const jurnal = await store.getJurnal();
    let rows = jurnal.filter(j => j.tur === 'Kirim' && j.operator === user.login);
    if (!allowed.includes('Barchasi')) {
      rows = rows.filter(j => allowed.includes(j.obyekt));
    }
    rows.sort((a, b) => new Date(b.created_at || 0) - new Date(a.created_at || 0));
    res.json({ ok: true, data: rows.slice(0, 150) });
  } catch (e) {
    log.error('my-kirim failed', { error: e.message });
    res.status(500).json({ ok: false, error: e.message });
  }
});

router.post('/products', async (req, res) => {
  try {
    const { token, pass, nom, olv } = req.body || {};
    const user = await resolveSkladchi(token);
    if (!user) return res.status(401).json({ ok: false, error: 'Notogri havola' });
    if (!await verifyPass(user, pass)) return res.status(401).json({ ok: false, error: 'Parol notogri' });
    if (!nom || !nom.trim()) return res.status(400).json({ ok: false, error: 'Mahsulot nomi kerak' });
    if (!olv || !olv.trim()) return res.status(400).json({ ok: false, error: "O'lchov birligi kerak" });
    const result = await store.upsertProduct(nom.trim(), olv.trim(), '');
    res.json({ ok: true, data: result });
  } catch (e) {
    log.error('skladchi add product failed', { error: e.message });
    res.status(500).json({ ok: false, error: e.message });
  }
});

router.post('/kirim', async (req, res) => {
  try {
    const { token, pass, mahsulot, olv, miqdor, narx, summa, tomon, obyekt, izoh,
            nakladnoy_image_base64, nakladnoy_no, mahsulot_image_base64 } = req.body || {};
    const user = await resolveSkladchi(token);
    if (!user) return res.status(401).json({ ok: false, error: 'Notogri havola' });
    if (!await verifyPass(user, pass)) {
      return res.status(401).json({ ok: false, error: 'Parol notogri' });
    }
    if (!store.hasPerm(user, obyekt, 'kirim')) {
      return res.status(403).json({ ok: false, error: 'Kirim qilish ruxsati yoq' });
    }
    if (!mahsulot || !obyekt) return res.status(400).json({ ok: false, error: 'Mahsulot va obyekt kerak' });
    // Nakladnoy RASMI majburiy (raqam ixtiyoriy)
    if (!nakladnoy_image_base64) {
      return res.status(400).json({ ok: false, error: 'Kirim uchun nakladnoy rasmi majburiy' });
    }

    let fullIzoh = izoh || '';
    let nakladnoyImgUrl = null;
    if (nakladnoy_image_base64) {
      try {
        const saved = await storage.saveImage({ kind: 'nakladnoy', base64: nakladnoy_image_base64, prefix: 'nkl-manual' });
        nakladnoyImgUrl = saved.url;
        fullIzoh = [fullIzoh, 'nkl:' + saved.url].filter(Boolean).join(' | ');
      } catch (e) {
        return res.status(400).json({ ok: false, error: 'Nakladnoy rasmi yuklanmadi: ' + e.message });
      }
    }
    if (mahsulot_image_base64) {
      try {
        const saved = await storage.saveImage({ kind: 'zayavka', base64: mahsulot_image_base64, prefix: 'mahsulot-manual' });
        fullIzoh = [fullIzoh, 'img:' + saved.url].filter(Boolean).join(' | ');
      } catch (e) {
        return res.status(400).json({ ok: false, error: 'Mahsulot rasmi yuklanmadi: ' + e.message });
      }
    }

    if (mahsulot && olv) await store.upsertProduct(mahsulot, olv, '').catch(() => {});

    const sana = store.dateUz();
    const jrnId = store.uid('JRN');
    const data = await store.addJurnalEntry({
      id: jrnId, sana, tur: 'Kirim', mahsulot, miqdor: Number(miqdor) || 0,
      narx: Number(narx) || 0, summa: Number(summa) || 0,
      tomon: tomon || '', obyekt, izoh: fullIzoh, operator: user.login,
      nakladnoy_no: (nakladnoy_no && String(nakladnoy_no).trim()) || null,
      nakladnoy_img: nakladnoyImgUrl
    });
    res.json({ ok: true, data });
  } catch (e) {
    log.error('skladchi kirim failed', { error: e.message });
    res.status(500).json({ ok: false, error: e.message });
  }
});

// VOZVRAT (firmaga qaytarish) — zaxiradan kamayadi, jurnalga tur='Vozvrat' bo'lib tushadi
router.post('/vozvrat', async (req, res) => {
  try {
    const { token, pass, items, firma, obyekt, izoh } = req.body || {};
    const user = await resolveSkladchi(token);
    if (!user) return res.status(401).json({ ok: false, error: 'Notogri havola' });
    if (!await verifyPass(user, pass)) {
      return res.status(401).json({ ok: false, error: 'Parol notogri' });
    }
    if (!store.hasPerm(user, obyekt, 'kirim')) {
      return res.status(403).json({ ok: false, error: 'Vozvrat qilish uchun ruxsat yoq' });
    }
    if (!obyekt || !Array.isArray(items) || !items.length) {
      return res.status(400).json({ ok: false, error: 'Obyekt va mahsulotlar kerak' });
    }

    // Qoldiqni tekshiramiz (manfiyga tushmasin)
    const jurnal = await store.getJurnal();
    const qoldiq = await store.computeQoldiq(jurnal, obyekt);
    const sana = store.dateUz();
    const out = [];
    for (const it of items) {
      const mahsulot = String(it.mahsulot || '').trim();
      const miqdor = Number(it.miqdor) || 0;
      if (!mahsulot || miqdor <= 0) continue;
      const mavjud = qoldiq[mahsulot]?.qoldiq || 0;
      if (miqdor > mavjud) {
        return res.status(400).json({ ok: false, error: `"${mahsulot}" uchun qoldiq yetmaydi. Soralgan: ${miqdor}, Mavjud: ${mavjud}` });
      }
      const narx = Number(it.narx) || 0;
      const data = await store.addJurnalEntry({
        id: store.uid('JRN'), sana, tur: 'Vozvrat', mahsulot, miqdor,
        narx, summa: miqdor * narx, tomon: firma || '', obyekt,
        izoh: izoh || '', operator: user.login
      });
      out.push(data);
    }
    if (!out.length) return res.status(400).json({ ok: false, error: 'Yaroqli mahsulot yoq' });
    res.json({ ok: true, count: out.length, data: out });
  } catch (e) {
    log.error('skladchi vozvrat failed', { error: e.message });
    res.status(500).json({ ok: false, error: e.message });
  }
});

router.post('/transfer', async (req, res) => {
  try {
    const { token, pass, from, to, items, izoh } = req.body || {};
    const user = await resolveSkladchi(token);
    if (!user) return res.status(401).json({ ok: false, error: 'Notogri havola' });
    if (!await verifyPass(user, pass)) return res.status(401).json({ ok: false, error: 'Parol notogri' });
    if (!store.hasPerm(user, from, 'transfer')) return res.status(403).json({ ok: false, error: 'Transfer qilish ruxsati yoq' });
    if (!from || !to) return res.status(400).json({ ok: false, error: 'From va to obyekt kerak' });
    if (from === to) return res.status(400).json({ ok: false, error: 'Bir xil obyektga transfer mumkin emas' });
    if (!items || !Array.isArray(items) || !items.length) return res.status(400).json({ ok: false, error: 'Kamida 1 mahsulot kerak' });

    const jurnal = await store.getJurnal();
    const qoldiq = await store.computeQoldiq(jurnal, from);
    for (const item of items) {
      const nom = store.clean(item.mahsulot);
      const miqdor = Number(item.miqdor) || 0;
      const mavjud = qoldiq[nom]?.qoldiq || 0;
      if (miqdor > mavjud) {
        return res.status(400).json({ ok: false, error: `"${nom}" uchun qoldiq yetmaydi (${from}). Bor: ${mavjud}, Kerak: ${miqdor}` });
      }
    }

    const result = await store.addTransferRequest({
      from_obyekt: from, to_obyekt: to,
      items: items.map(i => ({ mahsulot: store.clean(i.mahsulot), miqdor: Number(i.miqdor) || 0, olv: i.olv || '' })),
      operator: user.login, izoh: izoh || ''
    });
    res.json({ ok: true, data: result });
  } catch (e) {
    log.error('skladchi transfer failed', { error: e.message });
    res.status(500).json({ ok: false, error: e.message });
  }
});

router.get('/transfer-requests', async (req, res) => {
  try {
    const user = await resolveSkladchi(req.query.token);
    if (!user) return res.status(401).json({ ok: false, error: 'Notogri havola' });
    const allowed = parseAllowedObyekt(user.obyekt);
    const all = await store.getTransferRequestsByObyektlar(allowed);
    res.json({ ok: true, data: all });
  } catch (e) {
    res.status(500).json({ ok: false, error: e.message });
  }
});

router.post('/transfer-requests/:id/confirm', async (req, res) => {
  try {
    const { token, pass } = req.body || {};
    const user = await resolveSkladchi(token);
    if (!user) return res.status(401).json({ ok: false, error: 'Notogri havola' });
    if (!await verifyPass(user, pass)) return res.status(401).json({ ok: false, error: 'Parol notogri' });

    const req2 = await store.getTransferRequestById(req.params.id);
    if (!req2) return res.status(404).json({ ok: false, error: 'Transfer topilmadi' });
    if (req2.status !== 'pending') return res.status(400).json({ ok: false, error: 'Transfer allaqachon ' + req2.status });
    if (!store.hasPerm(user, req2.to_obyekt, 'transfer') && !store.hasPerm(user, req2.from_obyekt, 'transfer')) {
      return res.status(403).json({ ok: false, error: 'Bu transferni tasdiqlash ruxsati yoq' });
    }

    // Re-check stock
    const jurnal = await store.getJurnal();
    const qoldiq = await store.computeQoldiq(jurnal, req2.from_obyekt);
    for (const item of req2.items) {
      const nom = store.clean(item.mahsulot);
      const mavjud = qoldiq[nom]?.qoldiq || 0;
      if ((Number(item.miqdor) || 0) > mavjud) {
        return res.status(400).json({ ok: false, error: `"${nom}" uchun ${req2.from_obyekt} da qoldiq yetmaydi. Bor: ${mavjud}` });
      }
    }

    const sana = store.dateUz();

    // Qabul qilindi → nakladnoy PDF yasab, Telegram transfer guruhiga yuboramiz.
    // PDF url jurnal qatorlariga (nakladnoy_img) yoziladi → jurnalda 📄 havola.
    let pdfUrl = null;
    try {
      const r = await transferNakladnoy.sendTransferNakladnoy({
        sana, from_obyekt: req2.from_obyekt, to_obyekt: req2.to_obyekt,
        items: req2.items, nakladnoy_token: req2.nakladnoy_token,
        operator: req2.operator, confirmed_by: user.login
      });
      pdfUrl = r.pdfUrl;
    } catch (e) { log.warn('transfer nakladnoy yuborilmadi', { error: e.message }); }

    for (const item of req2.items) {
      const mahsulot = store.clean(item.mahsulot);
      const miqdor = Number(item.miqdor) || 0;
      let chunks = [];
      try { chunks = await store.calculateFifo(mahsulot, req2.from_obyekt, miqdor); }
      catch (err) { chunks = [{ miqdor, narx: 0 }]; }

      for (const chunk of chunks) {
        await store.addJurnalEntry({
          tur: 'Chiqim', sana, mahsulot,
          miqdor: chunk.miqdor, narx: chunk.narx, summa: chunk.miqdor * chunk.narx,
          tomon: `Transfer → ${req2.to_obyekt}`, obyekt: req2.from_obyekt,
          izoh: `Transfer: ${req2.from_obyekt} → ${req2.to_obyekt}${req2.izoh ? '. ' + req2.izoh : ''}`,
          operator: user.login, nakladnoy_img: pdfUrl, nakladnoy_id: req2.nakladnoy_token
        });
        await store.addJurnalEntry({
          tur: 'Kirim', sana, mahsulot,
          miqdor: chunk.miqdor, narx: chunk.narx, summa: chunk.miqdor * chunk.narx,
          tomon: `Transfer ← ${req2.from_obyekt}`, obyekt: req2.to_obyekt,
          izoh: `Transfer: ${req2.from_obyekt} → ${req2.to_obyekt}${req2.izoh ? '. ' + req2.izoh : ''}`,
          operator: user.login, nakladnoy_img: pdfUrl, nakladnoy_id: req2.nakladnoy_token
        });
      }
    }

    const confirmed = await store.confirmTransferRequest(req.params.id, user.login);
    res.json({ ok: true, data: confirmed });
  } catch (e) {
    log.error('transfer confirm failed', { error: e.message });
    res.status(500).json({ ok: false, error: e.message });
  }
});

router.post('/transfer-requests/:id/cancel', async (req, res) => {
  try {
    const { token, pass } = req.body || {};
    const user = await resolveSkladchi(token);
    if (!user) return res.status(401).json({ ok: false, error: 'Notogri havola' });
    if (!await verifyPass(user, pass)) return res.status(401).json({ ok: false, error: 'Parol notogri' });
    const req2 = await store.getTransferRequestById(req.params.id);
    if (!req2) return res.status(404).json({ ok: false, error: 'Transfer topilmadi' });
    if (req2.status !== 'pending') return res.status(400).json({ ok: false, error: 'Transfer allaqachon ' + req2.status });
    if (!store.hasPerm(user, req2.from_obyekt, 'transfer') && !store.hasPerm(user, req2.to_obyekt, 'transfer')) {
      return res.status(403).json({ ok: false, error: 'Bu transferni bekor qilish ruxsati yoq' });
    }
    const cancelled = await store.cancelTransferRequest(req.params.id, user.login);
    res.json({ ok: true, data: cancelled });
  } catch (e) {
    res.status(500).json({ ok: false, error: e.message });
  }
});

router.get('/transfer-request-by-token/:token', async (req, res) => {
  try {
    const user = await resolveSkladchi(req.query.token);
    if (!user) return res.status(401).json({ ok: false, error: 'Notogri havola' });
    const req2 = await store.getTransferRequestByToken(req.params.token);
    if (!req2) return res.status(404).json({ ok: false, error: 'Nakladnoy topilmadi' });
    res.json({ ok: true, data: req2 });
  } catch (e) {
    res.status(500).json({ ok: false, error: e.message });
  }
});

// POST /api/skladchi/upload-product-image
// body: { token, image_base64, product_name?, zayavka_id? }
// Mahsulot rasmi VAQTINCHALIK saqlanadi (storage/{schema}/zayavka) — kirimdan keyin o'chadi.
router.post('/upload-product-image', async (req, res) => {
  try {
    const { token, image_base64, zayavka_id } = req.body || {};
    const user = await resolveSkladchi(token);
    if (!user) return res.status(401).json({ ok: false, error: 'Noto\'g\'ri havola' });
    if (!image_base64) return res.status(400).json({ ok: false, error: 'Rasm kerak' });

    let url;
    try {
      const saved = await storage.saveImage({ kind: 'zayavka', base64: image_base64, prefix: 'mahsulot' });
      url = saved.url;
    } catch (e) {
      return res.status(400).json({ ok: false, error: e.message });
    }

    // Agar zayavka_id berilgan bo'lsa — vaqtinchalik rasmni o'sha zayavkaga bog'laymiz
    if (zayavka_id) {
      try { await store.updateZayavka(zayavka_id, { image_path: url }); }
      catch (e) { log.warn('zayavka image_path bog\'lanmadi', { zayavka_id, error: e.message }); }
    }

    res.json({ ok: true, url, image_path: url, link: url });
  } catch (e) {
    log.error('skladchi upload-product-image failed', { error: e.message });
    res.status(500).json({ ok: false, error: e.message });
  }
});

module.exports = router;
