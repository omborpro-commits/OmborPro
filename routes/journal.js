/**
 * Journal routes — Kirim / Chiqim CRUD
 */
const router = require('express').Router();
const { authMiddleware } = require('../middleware/auth');
const store = require('../store');
const storage = require('../utils/storage');
const { query } = require('../database/ulanish');

// Avtomatik nakladnoy raqam: NKL-08.06.2026-a3f2
function autoNklNo(sana) {
  const d = sana ? String(sana).replace(/\//g, '.').replace(/-/g, '.') : new Date().toLocaleDateString('uz-UZ');
  const rand = require('crypto').randomBytes(2).toString('hex');
  return `NKL-${d}-${rand}`;
}

// base64 data:image → /storage/ path ga o'tkazish (bir xil base64 uchun cache)
async function saveNakladnoyImg(img, cache) {
  if (!img || !img.startsWith('data:')) return img || null;
  if (cache && cache.has(img)) return cache.get(img);
  try {
    const saved = await storage.saveImage({ kind: 'nakladnoy', base64: img, prefix: 'nkl-admin' });
    if (cache) cache.set(img, saved.url);
    return saved.url;
  } catch (_e) {
    return null;
  }
}

// FIFO cascade: KIRIM narx o'zgarganda downstream Chiqimlarni qayta hisoblash
async function _fifoRecascade(mahsulot, obyekt) {
  if (!mahsulot || !obyekt) return;
  const allJ = await store.getJurnal();
  const cl = (s) => String(s||'').replace(/\s+/g,' ').trim();
  const mah = cl(mahsulot);

  // Ushbu mahsulot+obyekt uchun BARCHA Kirimlar (sana bo'yicha tartiblangan)
  const kirimlar = allJ
    .filter(j => j.tur === 'Kirim' && cl(j.mahsulot||'') === mah && j.obyekt === obyekt)
    .sort((a,b) => String(a.sana||a.created_at||'').localeCompare(String(b.sana||b.created_at||'')));

  // BARCHA Chiqimlar (abyom-bloklanganlari ham kiradi, faqat narx 0 bo'lganlari yangilanadi)
  const chiqimlar = allJ
    .filter(j => j.tur === 'Chiqim' && cl(j.mahsulot||'') === mah && j.obyekt === obyekt)
    .sort((a,b) => {
      const da = String(a.sana||a.created_at||''), db = String(b.sana||b.created_at||'');
      return da !== db ? da.localeCompare(db) : String(a.id||'').localeCompare(String(b.id||''));
    });

  if (!chiqimlar.length) return;

  // FIFO stack: har bir KIRIM dan qolgan stock
  const stack = kirimlar.map(k => ({ miqdor: Number(k.miqdor)||0, narx: Number(k.narx)||0 }));

  for (const c of chiqimlar) {
    // Ushbu CHIQIM uchun FIFO narxini hisoblash
    let rem = Number(c.miqdor)||0;
    let cost = 0;
    // Stack nusxasida hisoblash (original stack ni iste'mol qilmaslik uchun)
    const snap = stack.map(s => ({...s}));
    while (rem > 0 && snap.length > 0) {
      const take = Math.min(rem, snap[0].miqdor);
      cost += take * snap[0].narx;
      rem -= take;
      snap[0].miqdor -= take;
      if (snap[0].miqdor <= 0) snap.shift();
    }
    const newNarx = (Number(c.miqdor)||0) > 0 ? Math.round(cost / (Number(c.miqdor)||1)) : 0;
    const newSumma = Math.round(cost);

    // Original stackni iste'mol qilish (keyingi chiqim uchun)
    let consume = Number(c.miqdor)||0;
    while (consume > 0 && stack.length > 0) {
      const take = Math.min(consume, stack[0].miqdor);
      stack[0].miqdor -= take;
      consume -= take;
      if (stack[0].miqdor <= 0) stack.shift();
    }

    // Faqat abyom bilan bloklangan bo'lmagan va narx farq qiladigan yozuvlarni yangilash
    if (!c.abyom_id && (newNarx !== (Number(c.narx)||0) || newSumma !== (Number(c.summa)||0))) {
      await store.updateJurnalEntry(c.id, { narx: newNarx, summa: newSumma }).catch(()=>{});
    }
  }
}

// tur (Kirim/Chiqim/Transfer) -> talab qilinadigan "create" ruxsat kaliti
function actionForTur(tur) {
  if (tur === 'Chiqim') return 'chiqim_create';
  if (tur === 'Transfer') return 'transfer_create';
  return 'kirim_create';
}

// Foydalanuvchini yuklab req.fullUser ga biriktiradi (obyekt_permissions bilan).
// Aniq (obyekt + tur bo'yicha) ruxsat tekshiruvi handler ichida store.hasPerm orqali bo'ladi.
async function loadUserForEntry(req, res, next) {
  const role = req.user.role;
  if (role === 'admin' || role === 'owner') { req.fullUser = req.user; return next(); }
  const user = await store.getUser(req.user.login);
  if (!user) return res.status(403).json({ ok: false, error: 'Foydalanuvchi topilmadi' });
  req.fullUser = user;
  next();
}

// Berilgan obyekt va tur uchun yozuv kiritish huquqini tekshiradi
function canEnter(req, obyekt, tur) {
  return store.hasPerm(req.fullUser, obyekt || 'Barchasi', actionForTur(tur));
}

// GET /api/journal — barcha yozuvlar (RBAC bilan)
router.get('/', authMiddleware, async (req, res) => {
  const users = await store.getUsers();
  const userData = users[req.user.login] || {};
  let userObyekt = userData.obyekt || 'Barchasi';
  // Array bo'lsa stringga aylantirish
  if (Array.isArray(userObyekt)) {
    userObyekt = userObyekt.includes('Barchasi') ? 'Barchasi' : userObyekt[0] || 'Barchasi';
  }
  const isAdmin = req.user.role === 'admin' || req.user.role === 'owner';

  let jurnal = await store.getJurnal();

  if (!isAdmin && userObyekt !== 'Barchasi') {
    jurnal = jurnal.filter(r => r.obyekt === userObyekt);
  }

  res.json({ ok: true, data: jurnal });
});

// POST /api/journal — yangi yozuv qo'shish
router.post('/', authMiddleware, loadUserForEntry, async (req, res) => {
  try {
    const { tur, mahsulot, miqdor, narx, summa, tomon, obyekt, izoh, blok, qavat,
            nakladnoy_id } = req.body;
    let { nakladnoy_img, nakladnoy_no } = req.body;
    if (!mahsulot || !miqdor) return res.status(400).json({ ok: false, error: 'Mahsulot va miqdor kerak' });
    // Kirimda firma (tomon) majburiy
    if ((tur || 'Kirim') === 'Kirim' && !nakladnoy_id && !(tomon && String(tomon).trim())) {
      return res.status(400).json({ ok: false, error: 'Kirim uchun firma nomi majburiy' });
    }
    // Kirimda nakladnoy RASMI majburiy (nakladnoy id orqali kelganlar bundan mustasno)
    if ((tur || 'Kirim') === 'Kirim' && !nakladnoy_img && !nakladnoy_id) {
      return res.status(400).json({ ok: false, error: 'Kirim uchun nakladnoy rasmi majburiy' });
    }
    // base64 bo'lsa diskka saqlash
    nakladnoy_img = await saveNakladnoyImg(nakladnoy_img, null);
    // Kirimda nakladnoy_no bo'sh bo'lsa avtomatik raqam
    if ((tur || 'Kirim') === 'Kirim' && !nakladnoy_no && nakladnoy_img && !nakladnoy_id) {
      nakladnoy_no = autoNklNo(req.body.sana);
    }

    const users = await store.getUsers();
    const userData = users[req.user.login] || {};
    let userObyekt = userData.obyekt || 'Barchasi';
    // Array bo'lsa stringga aylantirish
    if (Array.isArray(userObyekt)) {
      userObyekt = userObyekt.includes('Barchasi') ? 'Barchasi' : userObyekt[0] || 'Barchasi';
    }
    const isAdmin = req.user.role === 'admin' || req.user.role === 'owner';

    let targetObyekt = store.clean(obyekt || 'Barchasi');
    if (!isAdmin && userObyekt !== 'Barchasi' && targetObyekt !== userObyekt) {
      targetObyekt = userObyekt;
    }

    // Obyekt + tur bo'yicha aniq ruxsat tekshiruvi (obyekt sozlamalaridagi ruxsatlar)
    if (!canEnter(req, targetObyekt, tur)) {
      return res.status(403).json({ ok: false, error: `${tur || 'Kirim'} qilish huquqi yo'q (${targetObyekt})` });
    }

    // PTO: Chiqim uchun blok/ish_turi majburiylik + limit tekshiruvi
    const { limit_sabab } = req.body;
    let ish_turi = req.body.ish_turi;
    if (tur === 'Chiqim') {
      const cfg = await store.getObyektConfig(targetObyekt);
      const blocks = (cfg?.settings?.blocks) || [];
      if (blocks.length > 0) {
        if (!blok) return res.status(400).json({ ok: false, error: 'Blok tanlanishi shart (obyektda bloklar sozlangan)' });
        const blokObj = blocks.find(b => b.name === blok);
        const etajlar = blokObj?.etajlar || [];
        if (etajlar.length > 0 && !qavat) {
          return res.status(400).json({ ok: false, error: 'Qavat (etaj) tanlanishi shart' });
        }
      }
      // PTO: brigada (tomon) biriktirilgan bo'lsa — joy/bosqich ruxsati + bosqichni avto-belgilash
      try {
        if (tomon) {
          const asgs = (await query(
            'SELECT * FROM pto_assignments WHERE active=true AND obyekt=$1 AND LOWER(brigada_name)=LOWER($2)',
            [targetObyekt, store.clean(tomon)]
          )).rows;
          if (asgs.length) {
            const match = asgs.find(a =>
              (!a.blok  || a.blok  === (blok  || '')) &&
              (!a.qavat || a.qavat === (qavat || '')) &&
              (!ish_turi || a.bosqich === ish_turi)
            );
            if (!match) {
              return res.status(403).json({ ok: false,
                error: `"${tomon}" brigadasi ${blok || targetObyekt}${qavat ? '/' + qavat : ''} uchun biriktirilmagan. PTO → Taqsimlash da biriktiring.` });
            }
            if (!ish_turi) ish_turi = match.bosqich; // bosqichni avto-belgilash → limit/M-29 jurnalga tegadi
          }
        }
      } catch (_e) { /* assignment jadvali bo'lmasa oqim buzilmasin */ }

      // Limit tekshiruvi
      const ptoRoutes = require('./pto');
      const limCheck = await ptoRoutes.checkLimit(targetObyekt, blok || null, store.clean(mahsulot), Number(miqdor), { qavat: qavat || null, bosqich: ish_turi || null });
      if (limCheck && limCheck.oshdi && !limit_sabab) {
        return res.status(409).json({
          ok: false, limitWarning: true,
          mahsulot: limCheck.mahsulot, limit: limCheck.limit,
          ishlatilgan: limCheck.ishlatilgan, qoladi: limCheck.qoladi,
          error: `Limit oshmoqda: ${limCheck.mahsulot} uchun qolgan: ${limCheck.qoladi}`
        });
      }
    }

    await store.upsertProduct(mahsulot, req.body.olv || '');
    // Faqat Kirim/Vozvrat da tomon = firma → firmalar katalogiga qo'shiladi.
    // Chiqim/Transfer da tomon = brigada/qabul qiluvchi — firmaga QO'SHILMAYDI.
    if (tomon && ((tur || 'Kirim') === 'Kirim' || tur === 'Vozvrat')) await store.upsertFirm(tomon);

    const isChiqim = (tur === 'Chiqim');
    let chunks = [];

    if (isChiqim) {
      try {
        chunks = await store.calculateFifo(mahsulot, targetObyekt, Number(miqdor));
      } catch (err) {
        return res.status(400).json({ ok: false, error: err.message });
      }
    } else {
      chunks = [{ miqdor: Number(miqdor), narx: Number(narx) || 0 }];
    }

    const results = [];
    for (let i = 0; i < chunks.length; i++) {
      const chunk = chunks[i];
      const entry = await store.addJurnalEntry({
        tur: tur || 'Kirim',
        sana: req.body.sana || new Date().toLocaleDateString('uz-UZ'),
        mahsulot: store.clean(mahsulot),
        miqdor: chunk.miqdor,
        narx: chunk.narx,
        summa: chunk.miqdor * chunk.narx,
        tomon: store.clean(tomon || ''),
        obyekt: targetObyekt,
        izoh: store.clean(izoh || '') + (chunks.length > 1 ? ` (Qism ${i + 1})` : ''),
        blok: blok || null,
        qavat: qavat || null,
        operator: req.user?.login || 'system',
        nakladnoy_id: nakladnoy_id || null,
        nakladnoy_no: nakladnoy_no || null,
        nakladnoy_img: nakladnoy_img || null,
        ish_turi: ish_turi || null,
        limit_sabab: limit_sabab || null
      });
      results.push(entry);
    }

    // Boshliqlarga Telegram xabar (fire-and-forget, xato bo'lsa ham javobni buzmaydi)
    try {
      const botMgr = require('../bot');
      const jami = results.reduce((s, r) => s + (Number(r.summa) || 0), 0);
      const fmtN = (n) => new Intl.NumberFormat('ru-RU').format(Math.round(Number(n) || 0));
      botMgr.notifyBoshliq(
        `🔔 *${tur || 'Kirim'}* (panel)\n📦 ${store.clean(mahsulot)} — ${fmtN(miqdor)}\n💰 ${fmtN(jami)} so'm\n🏢 ${targetObyekt}\n👤 ${req.user?.login || 'system'}`
      ).catch(() => {});
    } catch (_) {}

    res.json({ ok: true, data: results[0], count: results.length, allData: results });
  } catch (e) {
    res.status(500).json({ ok: false, error: e.message });
  }
});

// POST /api/journal/bulk — ko'plab yozuvlarni qo'shish
router.post('/bulk', authMiddleware, loadUserForEntry, async (req, res) => {
  try {
    const { records } = req.body;
    if (!Array.isArray(records) || records.length === 0) {
      return res.status(400).json({ ok: false, error: 'records massivi kerak' });
    }

    const results = [];
    const errors = [];
    const _imgCache = new Map(); // bir xil base64 bir marta saqlansin

    for (let recIndex = 0; recIndex < records.length; recIndex++) {
      const rec = { ...records[recIndex] };
      if (!rec.mahsulot || !rec.miqdor) continue;
      // Kirimda firma (tomon) majburiy
      if ((rec.tur || 'Kirim') === 'Kirim' && !rec.nakladnoy_id && !(rec.tomon && String(rec.tomon).trim())) {
        errors.push(`Qator ${recIndex + 1}: Kirim uchun firma nomi majburiy`);
        continue;
      }
      // Kirimda nakladnoy RASMI majburiy
      if ((rec.tur || 'Kirim') === 'Kirim' && !rec.nakladnoy_img && !rec.nakladnoy_id) {
        errors.push(`Qator ${recIndex + 1}: Kirim uchun nakladnoy rasmi majburiy`);
        continue;
      }
      // Obyekt + tur bo'yicha aniq ruxsat tekshiruvi (obyekt sozlamalaridagi ruxsatlar)
      const recObyekt = store.clean(rec.obyekt || 'Barchasi');
      if (!canEnter(req, recObyekt, rec.tur)) {
        errors.push(`Qator ${recIndex + 1}: ${rec.tur || 'Kirim'} qilish huquqi yo'q (${recObyekt})`);
        continue;
      }

      // PTO: Chiqim uchun blok/ish_turi majburiylik + limit tekshiruvi (bulk)
      if (rec.tur === 'Chiqim') {
        try {
          const cfg = await store.getObyektConfig(recObyekt);
          const blocks = (cfg?.settings?.blocks) || [];
          if (blocks.length > 0 && !rec.blok) {
            errors.push(`Qator ${recIndex + 1}: Blok tanlanishi shart`);
            continue;
          }
          if (blocks.length > 0 && rec.blok) {
            const blokObj = blocks.find(b => b.name === rec.blok);
            if ((blokObj?.etajlar || []).length > 0 && !rec.qavat) {
              errors.push(`Qator ${recIndex + 1}: Qavat tanlanishi shart`);
              continue;
            }
          }
          const ptoRoutes = require('./pto');
          const limCheck = await ptoRoutes.checkLimit(recObyekt, rec.blok || null, store.clean(rec.mahsulot), Number(rec.miqdor), { qavat: rec.qavat || null, bosqich: rec.ish_turi || null });
          if (limCheck && limCheck.oshdi && !rec.limit_sabab) {
            errors.push(`Qator ${recIndex + 1}: Limit oshmoqda (${limCheck.mahsulot}, qoladi: ${limCheck.qoladi}). limit_sabab yuboring.`);
            continue;
          }
        } catch (_e) { /* limit xato bo'lsa o'tkazib yuborish */ }
      }

      await store.upsertProduct(rec.mahsulot, rec.olv || '');
      // Faqat Kirim/Vozvrat da tomon = firma. Chiqim/Transfer da tomon = brigada — qo'shilmaydi.
      if (rec.tomon && ((rec.tur || 'Kirim') === 'Kirim' || rec.tur === 'Vozvrat')) await store.upsertFirm(rec.tomon);

      // base64 nakladnoy rasmini diskka saqlash
      rec.nakladnoy_img = await saveNakladnoyImg(rec.nakladnoy_img, _imgCache);
      // Kirimda nakladnoy_no bo'sh bo'lsa avtomatik raqam (bir kirim uchun bir xil)
      if ((rec.tur || 'Kirim') === 'Kirim' && !rec.nakladnoy_no && rec.nakladnoy_img && !rec.nakladnoy_id) {
        rec.nakladnoy_no = _imgCache.get('_nklno_' + rec.nakladnoy_img)
          || (() => { const n = autoNklNo(rec.sana); _imgCache.set('_nklno_' + rec.nakladnoy_img, n); return n; })();
      }

      const isChiqim = (rec.tur === 'Chiqim');
      let chunks = [];

      if (isChiqim) {
        try {
          chunks = await store.calculateFifo(rec.mahsulot, rec.obyekt, Number(rec.miqdor));
        } catch (err) {
          errors.push(`Qator ${recIndex + 1}: ${err.message}`);
          continue;
        }
      } else {
        chunks = [{ miqdor: Number(rec.miqdor), narx: Number(rec.narx) || 0 }];
      }

      for (let i = 0; i < chunks.length; i++) {
        const chunk = chunks[i];
        const entry = await store.addJurnalEntry({
          tur: rec.tur || 'Kirim',
          sana: rec.sana || new Date().toLocaleDateString('uz-UZ'),
          mahsulot: store.clean(rec.mahsulot),
          miqdor: chunk.miqdor,
          narx: chunk.narx,
          summa: chunk.miqdor * chunk.narx,
          tomon: store.clean(rec.tomon || ''),
          obyekt: store.clean(rec.obyekt || 'Barchasi'),
          izoh: store.clean(rec.izoh || '') + (chunks.length > 1 ? ` (Qism ${i + 1})` : ''),
          operator: req.user?.login || 'system',
          blok: rec.blok || null,
          qavat: rec.qavat || null,
          nakladnoy_id: rec.nakladnoy_id || null,
          nakladnoy_no: rec.nakladnoy_no || null,
          nakladnoy_img: rec.nakladnoy_img || null,
          ish_turi: rec.ish_turi || null,
          limit_sabab: rec.limit_sabab || null
        });
        results.push(entry);
      }
    }

    if (errors.length > 0 && results.length === 0) {
      return res.status(400).json({ ok: false, error: errors.join('\n') });
    }

    res.json({ ok: true, count: results.length, data: results, errors });
  } catch (e) {
    res.status(500).json({ ok: false, error: e.message });
  }
});

// PUT /api/journal/:id — yozuvni yangilash (RBAC bilan)
router.put('/:id', authMiddleware, async (req, res) => {
  try {
    const id = req.params.id;
    const jurnal = await store.getJurnal();
    const index = jurnal.findIndex(r => r.id === id);
    if (index === -1) {
      return res.status(404).json({ ok: false, error: 'Yozuv topilmadi' });
    }

    const users = await store.getUsers();
    const userData = users[req.user.login] || {};
    let userObyekt = userData.obyekt || 'Barchasi';
    // Array bo'lsa stringga aylantirish
    if (Array.isArray(userObyekt)) {
      userObyekt = userObyekt.includes('Barchasi') ? 'Barchasi' : userObyekt[0] || 'Barchasi';
    }
    const isAdmin = req.user.role === 'admin' || req.user.role === 'owner';
    const recordObyekt = jurnal[index].obyekt || 'Barchasi';

    if (!isAdmin && userObyekt !== 'Barchasi' && recordObyekt !== userObyekt) {
      return res.status(403).json({ ok: false, error: 'Siz faqat o\'z obyektingizdagi yozuvlarni tahrirlashingiz mumkin' });
    }
    // Jurnalni tahrirlash ruxsati (skladchi standartida yo'q; obyekt sozlamasidan beriladi)
    if (!isAdmin && !store.hasPerm(userData, recordObyekt, 'jurnal_edit')) {
      return res.status(403).json({ ok: false, error: 'Jurnalni tahrirlash huquqi yo\'q' });
    }

    const old = { ...jurnal[index] };
    if (old.abyom_id) {
      return res.status(403).json({ ok: false, error: `Bu yozuv tasdiqlangan abyomga bog'langan (${old.abyom_id}) — tahrirlash mumkin emas` });
    }
    const updates = {};
    ['sana', 'tur', 'obyekt', 'mahsulot', 'miqdor', 'narx', 'summa', 'tomon', 'izoh', 'blok', 'qavat', 'nakladnoy_id', 'nakladnoy_no', 'nakladnoy_img', 'ish_turi'].forEach(key => {
      if (req.body[key] !== undefined) updates[key] = req.body[key];
    });
    // narx yoki miqdor o'zgartirilsa — summa ni qayta hisoblash
    if (updates.narx !== undefined || updates.miqdor !== undefined) {
      const miqdor = Number(updates.miqdor ?? jurnal[index].miqdor) || 0;
      const narx   = Number(updates.narx   ?? jurnal[index].narx)   || 0;
      if (miqdor > 0 && narx > 0) {
        const calc = miqdor * narx;
        // Agar client summa yuborilmagan yoki 0 bo'lsa — avtomatik hisoblaymiz
        if (!updates.summa || Number(updates.summa) === 0) updates.summa = calc;
      }
    }
    updates.editedBy = req.user?.login || 'system';
    updates.editedAt = new Date().toISOString();

    const updated = await store.updateJurnalEntry(id, updates);

    await store.addHistoryEntry({
      action: 'edit',
      ...old,
      newValues: updates,
      editedBy: req.user?.login || 'system'
    });

    // KIRIM narx o'zgarganda → downstream CHIQIMlarni qayta hisoblash (FIFO cascade)
    if (old.tur === 'Kirim' && updates.narx !== undefined) {
      _fifoRecascade(old.mahsulot, old.obyekt).catch(() => {});
    }

    res.json({ ok: true, data: updated });
  } catch (e) {
    res.status(500).json({ ok: false, error: e.message });
  }
});

// DELETE /api/journal/:id — yozuvni o'chirish (RBAC bilan)
router.delete('/:id', authMiddleware, async (req, res) => {
  try {
    const id = req.params.id;
    const jurnal = await store.getJurnal();
    const record = jurnal.find(r => r.id === id);
    if (!record) return res.status(404).json({ ok: false, error: 'Yozuv topilmadi' });

    const users = await store.getUsers();
    const userData = users[req.user.login] || {};
    let userObyekt = userData.obyekt || 'Barchasi';
    // Array bo'lsa stringga aylantirish
    if (Array.isArray(userObyekt)) {
      userObyekt = userObyekt.includes('Barchasi') ? 'Barchasi' : userObyekt[0] || 'Barchasi';
    }
    const isAdmin = req.user.role === 'admin' || req.user.role === 'owner';
    const recordObyekt = record.obyekt || 'Barchasi';

    if (!isAdmin && userObyekt !== 'Barchasi' && recordObyekt !== userObyekt) {
      return res.status(403).json({ ok: false, error: 'Siz faqat o\'z obyektingizdagi yozuvlarni o\'chirishingiz mumkin' });
    }
    // Jurnaldan o'chirish ruxsati (skladchi standartida yo'q; obyekt sozlamasidan beriladi)
    if (!isAdmin && !store.hasPerm(userData, recordObyekt, 'jurnal_delete')) {
      return res.status(403).json({ ok: false, error: 'Jurnaldan o\'chirish huquqi yo\'q' });
    }
    if (record.abyom_id) {
      return res.status(403).json({ ok: false, error: `Bu yozuv tasdiqlangan abyomga bog'langan (${record.abyom_id}) — o'chirish mumkin emas` });
    }

    const removed = await store.deleteJurnalEntry(id);
    if (!removed) return res.status(404).json({ ok: false, error: 'Yozuv topilmadi' });

    await store.addHistoryEntry({
      action: 'delete',
      ...removed,
      deletedBy: req.user?.login || 'system'
    });

    res.json({ ok: true, data: removed });
  } catch (e) {
    res.status(500).json({ ok: false, error: e.message });
  }
});

// POST /api/journal/restore/:historyIndex — tarixdan tiklash (RBAC bilan)
router.post('/restore/:historyIndex', authMiddleware, async (req, res) => {
  try {
    const histIdx = parseInt(req.params.historyIndex);
    const history = await store.getHistory();
    if (histIdx < 0 || histIdx >= history.length) {
      return res.status(404).json({ ok: false, error: 'Tarix yozuvi topilmadi' });
    }

    const users = await store.getUsers();
    const userData = users[req.user.login] || {};
    let userObyekt = userData.obyekt || 'Barchasi';
    // Array bo'lsa stringga aylantirish
    if (Array.isArray(userObyekt)) {
      userObyekt = userObyekt.includes('Barchasi') ? 'Barchasi' : userObyekt[0] || 'Barchasi';
    }
    const isAdmin = req.user.role === 'admin' || req.user.role === 'owner';
    const entryObyekt = history[histIdx].obyekt || 'Barchasi';

    if (!isAdmin && userObyekt !== 'Barchasi' && entryObyekt !== userObyekt) {
      return res.status(403).json({ ok: false, error: 'Siz faqat o\'z obyektingizdagi yozuvlarni tiklashingiz mumkin' });
    }

    const entry = history[histIdx];
    const restored = await store.addJurnalEntry({
      tur: entry.tur,
      sana: entry.sana,
      mahsulot: entry.mahsulot,
      miqdor: entry.miqdor,
      narx: entry.narx,
      summa: entry.summa,
      tomon: entry.tomon,
      obyekt: entry.obyekt,
      izoh: entry.izoh,
      operator: entry.operator,
      nakladnoy_id: entry.nakladnoy_id,
      nakladnoy_no: entry.nakladnoy_no,
      nakladnoy_img: entry.nakladnoy_img,
      restoredBy: req.user?.login || 'system'
    });

    await store.deleteHistoryEntry(entry.id);

    res.json({ ok: true, data: restored });
  } catch (e) {
    res.status(500).json({ ok: false, error: e.message });
  }
});

module.exports = router;