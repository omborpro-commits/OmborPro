/**
 * Abyom routes — bajarilgan ishlar dalolatnomasi
 *  - Abyomchi (brigada token orqali): obyekt/material ko'radi, abyom yaratadi
 *  - Prorab/Admin: tasdiqlaydi yoki rad etadi
 *  - Kassa (owner/admin): QR orqali ochib to'lov kiritadi
 */
const router = require('express').Router();
const { authMiddleware } = require('../middleware/auth');
const store = require('../store');
const storage = require('../utils/storage');
const log = require('../utils/logger')('abyom');

// ───────────── ABYOMCHI (brigada token) ─────────────

async function resolveBrigade(token) {
  if (!token) return null;
  return await store.getBrigadeByToken(token);
}

// ───────────── Filtr yordamchilari (blok/qavat + sana) ─────────────

// Sanani YYYY-MM-DD (ISO) ga keltiradi. Jurnal sanasi uz-UZ formatda ("13/06/2026"),
// date input esa ISO ("2026-06-13") beradi — lug'atli (lexicographic) taqqoslash uchun
// ikkalasini ham bir formatga keltirmasak filtr noto'g'ri ishlaydi.
function sanaToISO(s) {
  if (!s) return '';
  s = String(s).trim();
  let m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);            // ISO
  if (m) return `${m[1]}-${m[2].padStart(2, '0')}-${m[3].padStart(2, '0')}`;
  m = s.match(/^(\d{1,2})[./-](\d{1,2})[./-](\d{4})/);        // DD/MM/YYYY (uz-UZ)
  if (m) return `${m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}`;
  return s.slice(0, 10);
}

// Yozuv sanasini ISO ko'rinishda qaytaradi (avval sana, bo'lmasa created_at).
function jDateIso(j) {
  if (j && j.sana) { const iso = sanaToISO(j.sana); if (iso) return iso; }
  if (j && j.created_at) { try { return new Date(j.created_at).toISOString().slice(0, 10); } catch (e) {} }
  return '';
}

// Form'dan kelgan blok/qavat qatorlarini normallashtiradi. Bo'sh bo'lsa null (filtrsiz).
function parseLines(raw) {
  if (!Array.isArray(raw)) return null;
  const out = raw.map(l => ({
    blok: store.clean(l && l.blok || '').toLowerCase(),
    qavat: store.clean(l && l.qavat || '').toLowerCase(),
  })).filter(l => l.blok);
  return out.length ? out : null;
}

// Jurnal yozuvi tanlangan qatorlarga mosmi? Ierarxik: blok mos kelishi shart,
// qavat faqat ko'rsatilgan bo'lsa tekshiriladi (blok tanlanib qavat tanlanmasa —
// shu blokdagi barcha qavatlar mos keladi).
function matchLines(parsed, j) {
  if (!parsed) return true;
  const jb = store.clean(j.blok || '').toLowerCase();
  const jq = store.clean(j.qavat || '').toLowerCase();
  return parsed.some(l => l.blok === jb && (!l.qavat || l.qavat === jq));
}

// GET /api/abyom/me?token — brigada + obyektlar
router.get('/me', async (req, res) => {
  try {
    const brg = await resolveBrigade(req.query.token);
    if (!brg) return res.status(401).json({ ok: false, error: 'Notog\'ri yoki eskirgan havola' });
    let obyektlar = (await store.getObyektlar()).filter(o => o !== 'Barchasi');
    if (brg.obyekt && brg.obyekt !== 'Barchasi' && brg.obyekt.trim()) obyektlar = [brg.obyekt];
    res.json({ ok: true, brigada: { id: brg.id, name: brg.name, phone: brg.phone || '' }, obyektlar });
  } catch (e) {
    log.error('abyom me failed', { error: e.message });
    res.status(500).json({ ok: false, error: e.message });
  }
});

// Brigada uchun chiqim jurnal IDs ni to'plash (brigada_id YOKI nomi bo'yicha)
async function _getBrigadeJurnalIds(brigadeId, brigadeName, obyekt) {
  const ids = new Set();
  const nameClean = store.clean(brigadeName || '').toLowerCase();

  // 1) Tasdiqlangan rasxot-so'rovlar orqali (aniq bog'langan jurnal_ids)
  const allRxr = await store.getRasxotRequests({ status: 'approved' });
  const matched = allRxr.filter(r => {
    const matchId = brigadeId && r.brigada_id === brigadeId;
    const matchName = nameClean && store.clean(r.brigada_name || '').toLowerCase() === nameClean;
    if (!matchId && !matchName) return false;
    if (obyekt && r.obyekt !== obyekt) return false;
    return true;
  });
  for (const r of matched) {
    let jids = r.jurnal_ids;
    if (typeof jids === 'string') { try { jids = JSON.parse(jids); } catch(e) { jids = []; } }
    if (Array.isArray(jids)) jids.forEach(id => ids.add(id));
  }

  // 2) To'g'ridan-to'g'ri jurnaldagi Chiqim yozuvlari (tomon = brigada nomi).
  //    Ba'zi chiqimlar rasxot-so'rovsiz, brigada nomi 'tomon'ga yozilib qo'lda yaratiladi —
  //    ular rasxot_requests da bo'lmaydi, shuning uchun nom bo'yicha ham topamiz.
  if (nameClean) {
    const jurnal = await store.getJurnal();
    for (const j of jurnal) {
      if (j.tur !== 'Chiqim') continue;
      if (store.clean(j.tomon || '').toLowerCase() !== nameClean) continue;
      if (obyekt && j.obyekt !== obyekt) continue;
      ids.add(j.id);
    }
  }
  return ids;
}

// Abyomga tegishli jurnal ID'larni aniqlash (submit/edit paytida)
async function _resolveAbyomJurnalIds(brg, obyekt, lines, fromDate, excludeAbyomId) {
  const allJurnalIds = await _getBrigadeJurnalIds(brg.id, brg.name, obyekt);
  if (!allJurnalIds.size) return [];

  // Allaqachon boshqa abyomga bog'langan ID'larni olib tashlash
  const existingAbyoms = await store.getAbyomList({ brigada_id: brg.id });
  const claimedIds = new Set();
  for (const av of existingAbyoms) {
    if (av.status === 'rejected') continue;
    if (excludeAbyomId && av.id === excludeAbyomId) continue; // edit paytida o'zini o'zi chiqarma
    let jids = av.jurnal_ids;
    if (typeof jids === 'string') { try { jids = JSON.parse(jids); } catch(e) { jids = []; } }
    if (Array.isArray(jids)) jids.forEach(id => claimedIds.add(id));
  }

  // Lines filter (blok/qavat — ierarxik moslik)
  const parsedLines = parseLines(lines);
  const fromIso = fromDate ? sanaToISO(fromDate) : '';

  const jurnal = await store.getJurnal();
  const result = [];
  for (const j of jurnal) {
    if (!allJurnalIds.has(j.id) || j.tur !== 'Chiqim') continue;
    if (claimedIds.has(j.id)) continue;
    if (j.abyom_id && j.abyom_id !== excludeAbyomId) continue; // boshqa abyomda bloklangan
    if (!matchLines(parsedLines, j)) continue;
    if (fromIso) { const jd = jDateIso(j); if (jd && jd < fromIso) continue; }
    result.push(j.id);
  }
  return result;
}

// GET /api/abyom/materials?token&obyekt&lines=JSON&from=YYYY-MM-DD
router.get('/materials', async (req, res) => {
  try {
    const brg = await resolveBrigade(req.query.token);
    if (!brg) return res.status(401).json({ ok: false, error: 'Notog\'ri havola' });
    const obyekt = req.query.obyekt || '';
    const fromDate = req.query.from || null;

    // Lines filter (blok/qavat — ierarxik moslik)
    let parsedLines = null;
    if (req.query.lines) {
      try { parsedLines = parseLines(JSON.parse(req.query.lines)); } catch(e) {}
    }
    const fromIso = fromDate ? sanaToISO(fromDate) : '';

    // Find journal IDs via rasxot_requests (avoids tomon name mismatch)
    const jurnalIds = await _getBrigadeJurnalIds(brg.id, brg.name, obyekt);
    if (!jurnalIds.size) return res.json({ ok: true, data: [] });

    // Boshqa abyomlar tomonidan allaqachon claimed bo'lgan ID'larni aniqlash
    const existingAbyoms = await store.getAbyomList({ brigada_id: brg.id });
    const claimedIds = new Set();
    for (const av of existingAbyoms) {
      if (av.status === 'rejected') continue;
      let jids = av.jurnal_ids;
      if (typeof jids === 'string') { try { jids = JSON.parse(jids); } catch(e) { jids = []; } }
      if (Array.isArray(jids)) jids.forEach(id => claimedIds.add(id));
    }

    const jurnal = await store.getJurnal();
    const katalog = await store.getKatalog();
    const olvOf = (nom) => { const k = katalog.find(x => x.nom === nom); return k ? (k.olv || '') : ''; };
    const map = {};
    for (const j of jurnal) {
      if (!jurnalIds.has(j.id)) continue;
      if (j.tur !== 'Chiqim') continue;
      if (claimedIds.has(j.id)) continue; // boshqa abyomda ishlatilgan
      if (j.abyom_id) continue;           // bloklangan (tasdiqlangan abyomda)
      if (!matchLines(parsedLines, j)) continue;
      if (fromIso) { const jd = jDateIso(j); if (jd && jd < fromIso) continue; }
      const lok = [j.blok, j.qavat].filter(Boolean).join('/');
      const nom = j.mahsulot || ''; if (!nom) continue;
      if (!map[nom]) map[nom] = { mahsulot: nom, olv: olvOf(nom), miqdor: 0, summa: 0, bloklar: new Set() };
      map[nom].miqdor += Number(j.miqdor) || 0;
      map[nom].summa += Number(j.summa) || (Number(j.miqdor) * Number(j.narx)) || 0;
      if (lok) map[nom].bloklar.add(lok);
    }
    const data = Object.values(map).map(m => ({ ...m, bloklar: [...m.bloklar] }));
    res.json({ ok: true, data });
  } catch (e) {
    log.error('abyom materials failed', { error: e.message });
    res.status(500).json({ ok: false, error: e.message });
  }
});

// GET /api/abyom/:id/materials?token — dalolatnoma materiallari (abyom.jurnal_ids dan)
router.get('/:id/materials', async (req, res) => {
  try {
    const brg = await resolveBrigade(req.query.token);
    if (!brg) return res.status(401).json({ ok: false, error: 'Notog\'ri havola' });
    const avg = await store.getAbyomById(req.params.id);
    if (!avg || avg.brigada_id !== brg.id) return res.status(403).json({ ok: false, error: 'Ruxsat yo\'q' });

    // abyom.jurnal_ids dan o'qi (agar bor bo'lsa) — aniq bog'langan entry'lar
    let storedIds = avg.jurnal_ids;
    if (typeof storedIds === 'string') { try { storedIds = JSON.parse(storedIds); } catch(e) { storedIds = []; } }
    const hasStoredIds = Array.isArray(storedIds) && storedIds.length > 0;

    const jurnal = await store.getJurnal();
    const katalog = await store.getKatalog();
    const olvOf = (nom) => { const k = katalog.find(x => x.nom === nom); return k ? (k.olv || '') : ''; };
    const map = {};

    if (hasStoredIds) {
      // To'g'ridan-to'g'ri stored ID'lardan o'qi (eng aniq)
      const idSet = new Set(storedIds);
      for (const j of jurnal) {
        if (!idSet.has(j.id) || j.tur !== 'Chiqim') continue;
        const nom = j.mahsulot || ''; if (!nom) continue;
        if (!map[nom]) map[nom] = { mahsulot: nom, olv: olvOf(nom), miqdor: 0, summa: 0 };
        map[nom].miqdor += Number(j.miqdor) || 0;
        map[nom].summa += Number(j.summa) || (Number(j.miqdor) * Number(j.narx)) || 0;
      }
    } else {
      // Eski abyomlar uchun fallback: brigada+obyekt+sana bo'yicha
      const jurnalIds = await _getBrigadeJurnalIds(brg.id, avg.brigada_name, avg.obyekt);
      const avgDate = jDateIso(avg);
      for (const j of jurnal) {
        if (!jurnalIds.has(j.id) || j.tur !== 'Chiqim') continue;
        if (avgDate) { const jd = jDateIso(j); if (jd && jd > avgDate) continue; }
        const nom = j.mahsulot || ''; if (!nom) continue;
        if (!map[nom]) map[nom] = { mahsulot: nom, olv: olvOf(nom), miqdor: 0, summa: 0 };
        map[nom].miqdor += Number(j.miqdor) || 0;
        map[nom].summa += Number(j.summa) || (Number(j.miqdor) * Number(j.narx)) || 0;
      }
    }
    res.json({ ok: true, data: Object.values(map) });
  } catch (e) {
    res.status(500).json({ ok: false, error: e.message });
  }
});

// PUT /api/abyom/:id — brigador pending abyomini tahrirlaydi
router.put('/:id', async (req, res) => {
  try {
    const brg = await resolveBrigade(req.body?.token || req.query?.token);
    if (!brg) return res.status(401).json({ ok: false, error: 'Notog\'ri havola' });
    const avg = await store.getAbyomById(req.params.id);
    if (!avg || avg.brigada_id !== brg.id) return res.status(403).json({ ok: false, error: 'Ruxsat yo\'q' });
    const { obyekt, lines, izoh, jami_summa, image_base64, from_date } = req.body || {};
    let image_url = avg.image_url;
    if (image_base64) {
      try { const s = await storage.saveImage({ kind: 'nakladnoy', base64: image_base64, prefix: 'abyom-doc' }); image_url = s.url; } catch(e) {}
    }
    // Edit paytida jurnal_ids qayta hisoblanadi
    const jurnal_ids = await _resolveAbyomJurnalIds(brg, obyekt || avg.obyekt, lines || avg.lines, from_date, req.params.id);
    const data = await store.updateAbyom(req.params.id, { obyekt, lines, izoh, jami_summa, image_url, jurnal_ids });
    res.json({ ok: true, data });
  } catch (e) {
    res.status(400).json({ ok: false, error: e.message });
  }
});

// DELETE /api/abyom/:id — brigador pending abyomini o'chiradi
router.delete('/:id', async (req, res) => {
  try {
    const brg = await resolveBrigade(req.query?.token || req.body?.token);
    if (!brg) return res.status(401).json({ ok: false, error: 'Notog\'ri havola' });
    const avg = await store.getAbyomById(req.params.id);
    if (!avg || avg.brigada_id !== brg.id) return res.status(403).json({ ok: false, error: 'Ruxsat yo\'q' });
    await store.hardDeleteAbyom(req.params.id);
    res.json({ ok: true });
  } catch (e) {
    res.status(400).json({ ok: false, error: e.message });
  }
});

// GET /api/abyom/blocks?token&obyekt — obyekt bloklari (blok/qavat tanlash uchun)
router.get('/blocks', async (req, res) => {
  try {
    const brg = await resolveBrigade(req.query.token);
    if (!brg) return res.status(401).json({ ok: false, error: 'Notog\'ri havola' });
    const cfg = await store.getObyektConfig(req.query.obyekt || '');
    const blocks = (cfg && cfg.settings && cfg.settings.blocks) ? cfg.settings.blocks : [];
    res.json({ ok: true, data: blocks });
  } catch (e) {
    res.status(500).json({ ok: false, error: e.message });
  }
});

// GET /api/abyom/mine?token — shu brigada abyomlari
router.get('/mine', async (req, res) => {
  try {
    const brg = await resolveBrigade(req.query.token);
    if (!brg) return res.status(401).json({ ok: false, error: 'Notog\'ri havola' });
    const data = await store.getAbyomList({ brigada_id: brg.id });
    res.json({ ok: true, data });
  } catch (e) {
    res.status(500).json({ ok: false, error: e.message });
  }
});

// POST /api/abyom?token — yangi abyom yaratish
router.post('/', async (req, res) => {
  try {
    const brg = await resolveBrigade(req.body?.token || req.query?.token);
    if (!brg) return res.status(401).json({ ok: false, error: 'Notog\'ri havola' });
    const { obyekt, lines, izoh, jami_summa, image_base64, from_date } = req.body || {};
    if (!obyekt) return res.status(400).json({ ok: false, error: 'Obyekt tanlang' });
    if (!Array.isArray(lines) || !lines.length) return res.status(400).json({ ok: false, error: 'Kamida bitta blok/qavat qo\'shing' });
    if (!jami_summa || Number(jami_summa) <= 0) return res.status(400).json({ ok: false, error: 'Jami summani kiriting' });

    let image_url = null;
    if (image_base64) {
      try {
        const saved = await storage.saveImage({ kind: 'nakladnoy', base64: image_base64, prefix: 'abyom-doc' });
        image_url = saved.url;
      } catch (imgErr) { log.warn('abyom rasm saqlanmadi', { error: imgErr.message }); }
    }

    // Qaysi jurnal entry'lar bu abyomga tegishli ekanini aniqlash
    const jurnal_ids = await _resolveAbyomJurnalIds(brg, obyekt, lines, from_date);

    const data = await store.createAbyom({
      brigada_id: brg.id, brigada_name: brg.name, obyekt,
      lines, izoh: izoh || '', image_url, jami_summa, created_by: brg.name, jurnal_ids
    });
    res.json({ ok: true, data });
  } catch (e) {
    log.error('createAbyom failed', { error: e.message });
    res.status(500).json({ ok: false, error: e.message });
  }
});

// ───────────── PRORAB / ADMIN ─────────────

function isProrabOrAdmin(user) {
  return user && ['admin', 'owner', 'prorab'].includes(user.role);
}
function isKassa(user) {
  return user && ['admin', 'owner'].includes(user.role);
}

// GET /api/abyom/:id/materials-admin — prorab/admin uchun abyom materiallari (JWT)
router.get('/:id/materials-admin', authMiddleware, async (req, res) => {
  try {
    const avg = await store.getAbyomById(req.params.id);
    if (!avg) return res.status(404).json({ ok: false, error: 'Abyom topilmadi' });
    const jurnal = await store.getJurnal();
    const katalog = await store.getKatalog();
    const olvOf = (nom) => { const k = katalog.find(x => x.nom === nom); return k ? (k.olv || '') : ''; };
    const map = {};
    let storedIds = avg.jurnal_ids;
    if (typeof storedIds === 'string') { try { storedIds = JSON.parse(storedIds); } catch(e) { storedIds = []; } }
    const idSet = new Set(Array.isArray(storedIds) ? storedIds : []);
    if (idSet.size) {
      for (const j of jurnal) {
        if (!idSet.has(j.id) || j.tur !== 'Chiqim') continue;
        const nom = j.mahsulot || ''; if (!nom) continue;
        if (!map[nom]) map[nom] = { mahsulot: nom, olv: olvOf(nom), miqdor: 0, summa: 0 };
        map[nom].miqdor += Number(j.miqdor) || 0;
        map[nom].summa += Number(j.summa) || (Number(j.miqdor) * Number(j.narx)) || 0;
      }
    } else {
      // Fallback: brigada+obyekt bo'yicha
      const allRxr = await store.getRasxotRequests({ status: 'approved' });
      const clean = s => (s || '').toLowerCase().trim();
      const matched = allRxr.filter(r =>
        r.obyekt === avg.obyekt && (r.brigada_id === avg.brigada_id || clean(r.brigada_name) === clean(avg.brigada_name))
      );
      const jids = new Set();
      for (const r of matched) {
        let ids = r.jurnal_ids;
        if (typeof ids === 'string') { try { ids = JSON.parse(ids); } catch(e) { ids = []; } }
        if (Array.isArray(ids)) ids.forEach(id => jids.add(id));
      }
      const avgDate = jDateIso(avg);
      for (const j of jurnal) {
        if (!jids.has(j.id) || j.tur !== 'Chiqim') continue;
        if (avgDate) { const jd = jDateIso(j); if (jd && jd > avgDate) continue; }
        const nom = j.mahsulot || ''; if (!nom) continue;
        if (!map[nom]) map[nom] = { mahsulot: nom, olv: olvOf(nom), miqdor: 0, summa: 0 };
        map[nom].miqdor += Number(j.miqdor) || 0;
        map[nom].summa += Number(j.summa) || (Number(j.miqdor) * Number(j.narx)) || 0;
      }
    }
    res.json({ ok: true, data: Object.values(map) });
  } catch (e) { res.status(500).json({ ok: false, error: e.message }); }
});

// GET /api/abyom/list?status= — prorab/admin uchun ro'yxat
router.get('/list', authMiddleware, async (req, res) => {
  try {
    if (!isProrabOrAdmin(req.user)) return res.status(403).json({ ok: false, error: 'Ruxsat yo\'q' });
    const filter = {};
    if (req.query.status) filter.status = req.query.status;
    if (req.query.obyekt) filter.obyekt = req.query.obyekt;
    const data = await store.getAbyomList(filter);
    res.json({ ok: true, data });
  } catch (e) {
    log.error('abyom list failed', { error: e.message });
    res.status(500).json({ ok: false, error: e.message });
  }
});

// GET /api/abyom/by-qr/:qrToken — kassa QR orqali ochadi
router.get('/by-qr/:qrToken', authMiddleware, async (req, res) => {
  try {
    if (!isKassa(req.user)) return res.status(403).json({ ok: false, error: 'Kassa ruxsati yo\'q' });
    const data = await store.getAbyomByQr(req.params.qrToken);
    if (!data) return res.status(404).json({ ok: false, error: 'Abyom topilmadi' });
    res.json({ ok: true, data });
  } catch (e) {
    res.status(500).json({ ok: false, error: e.message });
  }
});

// POST /api/abyom/:id/approve — prorab tasdiqlaydi
router.post('/:id/approve', authMiddleware, async (req, res) => {
  try {
    if (!isProrabOrAdmin(req.user)) return res.status(403).json({ ok: false, error: 'Ruxsat yo\'q' });
    const data = await store.approveAbyom(req.params.id, req.user.login);
    log.info('Abyom approved', { id: req.params.id, by: req.user.login });
    res.json({ ok: true, data });
  } catch (e) {
    res.status(400).json({ ok: false, error: e.message });
  }
});

// POST /api/abyom/:id/reject — prorab rad etadi
router.post('/:id/reject', authMiddleware, async (req, res) => {
  try {
    if (!isProrabOrAdmin(req.user)) return res.status(403).json({ ok: false, error: 'Ruxsat yo\'q' });
    const data = await store.rejectAbyom(req.params.id, req.user.login, req.body?.reason);
    res.json({ ok: true, data });
  } catch (e) {
    res.status(400).json({ ok: false, error: e.message });
  }
});

// POST /api/abyom/:id/pay — kassa to'lov kiritadi
router.post('/:id/pay', authMiddleware, async (req, res) => {
  try {
    if (!isKassa(req.user)) return res.status(403).json({ ok: false, error: 'Kassa ruxsati yo\'q' });
    const data = await store.payAbyom(req.params.id, req.body?.amount, req.user.login);
    log.info('Abyom payment', { id: req.params.id, amount: req.body?.amount, by: req.user.login });
    res.json({ ok: true, data });
  } catch (e) {
    res.status(400).json({ ok: false, error: e.message });
  }
});

module.exports = router;
