/**
 * Worker (Snabjenec) Public API
 * Autentifikatsiya — URL token orqali (worker_token)
 * Hech qanday JWT/cookie talab qilinmaydi
 */
const express = require('express');
const router = express.Router();
const store = require('../store');
const log = require('../utils/logger')('worker');
const { parolTekshir } = require('../utils/parol');

// Token -> user (snabjenec) mapping
async function resolveWorker(token) {
  if (!token || typeof token !== 'string' || token.length < 16) return null;
  const user = await store.getUserByWorkerToken(token);
  if (!user) return null;
  if (user.role !== 'snabjenec') return null;
  if (user.active === false) return null;
  return user;
}

// Parol tekshiruvi (token + pass — qo'shimcha xavfsizlik qatlami)
async function verifyPass(user, pass) {
  if (!user || !pass) return false;
  return parolTekshir(pass, user.pass, (hash) => store.updateUserPassHash(user.login, hash));
}

// POST /api/worker/login  body: { token, pass }
// Snabjenec sahifaga kirayotganda parolni tasdiqlaydi
router.post('/login', async (req, res) => {
  try {
    const { token, pass } = req.body || {};
    const user = await resolveWorker(token);
    if (!user) return res.status(401).json({ ok: false, error: 'Noto\'g\'ri yoki eskirgan havola' });
    if (!await verifyPass(user, pass)) {
      return res.status(401).json({ ok: false, error: 'Parol noto\'g\'ri' });
    }
    res.json({ ok: true, worker: { login: user.login } });
  } catch (e) {
    log.error('worker login failed', { error: e.message });
    res.status(500).json({ ok: false, error: e.message });
  }
});

// GET /api/worker/zayavka?token=xxx
// Ushbu snabjenecga biriktirilgan kutilayotgan zayavkalar
router.get('/zayavka', async (req, res) => {
  try {
    const token = req.query.token;
    const user = await resolveWorker(token);
    if (!user) return res.status(401).json({ ok: false, error: 'Noto\'g\'ri yoki eskirgan havola' });

    const all = await store.getZayavka();
    const mine = all.filter(z =>
      z.assigned_to === user.login &&
      z.status === 'pending'
    );

    // Snabjenec faqat eng kerakli ma'lumotlarni ko'radi
    const data = mine.map(z => ({
      id: z.id,
      sana: z.sana,
      mahsulot: z.mahsulot,
      miqdor: Number(z.miqdor) || 0,
      olv: z.olv || '',
      obyekt: z.obyekt || '',
      izoh: z.izoh || '',
      narx: Number(z.narx) || 0,
      schot_nomi: z.schot_nomi || '',
      assigned_at: z.assigned_at
    }));

    res.json({
      ok: true,
      worker: { login: user.login },
      data
    });
  } catch (e) {
    log.error('worker list failed', { error: e.message });
    res.status(500).json({ ok: false, error: e.message });
  }
});

// POST /api/worker/zayavka/:id/confirm  body: { token, pass, narx, miqdor? }
// Mahsulotni olib kelinganligini tasdiqlash: narx + (ixtiyoriy) miqdor
// Snabjenec ko'proq olib kelishi mumkin — shunda miqdorni o'zgartiradi
router.post('/zayavka/:id/confirm', async (req, res) => {
  try {
    const { token, pass, narx, miqdor } = req.body || {};
    const user = await resolveWorker(token);
    if (!user) return res.status(401).json({ ok: false, error: 'Noto\'g\'ri havola' });
    if (!await verifyPass(user, pass)) {
      return res.status(401).json({ ok: false, error: 'Parol noto\'g\'ri' });
    }

    const all = await store.getZayavka();
    const zyv = all.find(z => z.id === req.params.id);
    if (!zyv) return res.status(404).json({ ok: false, error: 'Zayavka topilmadi' });
    if (zyv.assigned_to !== user.login) {
      return res.status(403).json({ ok: false, error: 'Bu zayavka sizga biriktirilmagan' });
    }
    if (zyv.status !== 'pending') {
      return res.status(400).json({ ok: false, error: 'Zayavka allaqachon yopilgan' });
    }

    const narxNum = Number(narx);
    if (!isFinite(narxNum) || narxNum < 0) {
      return res.status(400).json({ ok: false, error: 'Narxni to\'g\'ri kiriting' });
    }

    const updates = {
      status: 'keldi',
      narx: narxNum,
      resolved_by: user.login,
      resolved_at: new Date()
    };

    // Miqdorni tahrirlash (kam yoki ko'p bo'lishi mumkin — snabjenec aniq miqdorni kiritadi)
    if (miqdor !== undefined && miqdor !== null && miqdor !== '') {
      const miqdorNum = Number(miqdor);
      if (!isFinite(miqdorNum) || miqdorNum <= 0) {
        return res.status(400).json({ ok: false, error: 'Miqdorni to\'g\'ri kiriting' });
      }
      updates.miqdor = miqdorNum;
    }

    const row = await store.updateZayavka(req.params.id, updates);

    log.info('Worker confirmed zayavka', { id: req.params.id, worker: user.login, narx: narxNum, miqdor: updates.miqdor });
    res.json({ ok: true, data: row });
  } catch (e) {
    log.error('worker confirm failed', { error: e.message });
    res.status(500).json({ ok: false, error: e.message });
  }
});

// POST /api/worker/zayavka/:id/decline  body: { token, reason? }
// Mahsulotni keltira olmaganini bildirish
router.post('/zayavka/:id/decline', async (req, res) => {
  try {
    const { token, pass } = req.body || {};
    const user = await resolveWorker(token);
    if (!user) return res.status(401).json({ ok: false, error: 'Noto\'g\'ri havola' });
    if (!await verifyPass(user, pass)) {
      return res.status(401).json({ ok: false, error: 'Parol noto\'g\'ri' });
    }

    const all = await store.getZayavka();
    const zyv = all.find(z => z.id === req.params.id);
    if (!zyv) return res.status(404).json({ ok: false, error: 'Topilmadi' });
    if (zyv.assigned_to !== user.login) {
      return res.status(403).json({ ok: false, error: 'Sizga biriktirilmagan' });
    }

    const row = await store.updateZayavka(req.params.id, {
      status: 'kelmadi',
      resolved_by: user.login,
      resolved_at: new Date()
    });

    log.info('Worker declined zayavka', { id: req.params.id, worker: user.login });
    res.json({ ok: true, data: row });
  } catch (e) {
    log.error('worker decline failed', { error: e.message });
    res.status(500).json({ ok: false, error: e.message });
  }
});

// ════════════════════════════════════════════════════════════════
// NAKLADNOY (Yuk xati) — snabjenec firmalarga taqsimlash
// ════════════════════════════════════════════════════════════════

// GET /api/worker/firms?token=xxx — kontragentlar (firmalar) ro'yxati
router.get('/firms', async (req, res) => {
  try {
    const user = await resolveWorker(req.query.token);
    if (!user) return res.status(401).json({ ok: false, error: 'Noto\'g\'ri havola' });
    const firms = await store.getFirms();
    res.json({ ok: true, data: firms.map(f => ({ id: f.id, name: f.name, phone: f.phone || '', inn: f.inn || '' })) });
  } catch (e) {
    log.error('worker firms failed', { error: e.message });
    res.status(500).json({ ok: false, error: e.message });
  }
});

// GET /api/worker/obyektlar?token=xxx
router.get('/obyektlar', async (req, res) => {
  try {
    const user = await resolveWorker(req.query.token);
    if (!user) return res.status(401).json({ ok: false, error: 'Noto\'g\'ri havola' });
    const list = await store.getObyektlar();
    res.json({ ok: true, data: list });
  } catch (e) {
    res.status(500).json({ ok: false, error: e.message });
  }
});

// GET /api/worker/zayavka-undistributed?token=xxx
// Hali nakladnoy'ga taqsimlanmagan biriktirilgan zayavkalar
router.get('/zayavka-undistributed', async (req, res) => {
  try {
    const user = await resolveWorker(req.query.token);
    if (!user) return res.status(401).json({ ok: false, error: 'Noto\'g\'ri havola' });

    const all = await store.getZayavka();
    const mine = all.filter(z => z.assigned_to === user.login && z.status === 'pending');

    // Nakladnoy items'da bor zayavka_id'larni topib filter qilamiz
    if (!mine.length) return res.json({ ok: true, data: [] });
    const ids = mine.map(z => z.id);
    const params = ids.map((_, i) => `$${i+1}`).join(',');
    const used = await store.query(
      `SELECT DISTINCT zayavka_id FROM nakladnoy_items WHERE zayavka_id IN (${params})`,
      ids
    );
    const usedSet = new Set(used.rows.map(r => r.zayavka_id));
    const pending = mine.filter(z => !usedSet.has(z.id));

    // Katalog rasmlarini olish
    const prodNames = [...new Set(pending.map(z => z.mahsulot).filter(Boolean))];
    const katalogImages = {};
    if (prodNames.length) {
      try {
        const pParams = prodNames.map((_, i) => `$${i + 1}`).join(',');
        const kRes = await store.query(`SELECT nom, images FROM katalog WHERE nom IN (${pParams})`, prodNames);
        kRes.rows.forEach(r => { katalogImages[r.nom] = Array.isArray(r.images) ? r.images : (r.images ? JSON.parse(r.images) : []); });
      } catch (e) { /* images optional */ }
    }

    res.json({
      ok: true,
      data: pending.map(z => ({
        id: z.id, sana: z.sana, mahsulot: z.mahsulot,
        miqdor: Number(z.miqdor) || 0, olv: z.olv || '',
        obyekt: z.obyekt || '', izoh: z.izoh || '',
        tomon: z.tomon || '', operator: z.operator || '',
        schot_id: z.schot_id || '', schot_nomi: z.schot_nomi || '',
        created_at: z.created_at || null, assigned_at: z.assigned_at || null,
        assignment_group: z.assignment_group || null,
        image_path: z.image_path || '',
        // Skladchi yuklagan vaqtinchalik rasm birinchi, keyin katalog rasmlari
        images: [z.image_path, ...(katalogImages[z.mahsulot] || [])].filter(Boolean)
      }))
    });
  } catch (e) {
    log.error('worker zayavka-undistributed failed', { error: e.message });
    res.status(500).json({ ok: false, error: e.message });
  }
});

// POST /api/worker/distribute
// body: { token, pass, distributions: [{ firma_nomi, firma_id?, obyekt?, self_delivery?, izoh?, items:[{ zayavka_id, mahsulot, miqdor, olv, obyekt }] }] }
// Har bir distribution alohida nakladnoy yaratadi
router.post('/distribute', async (req, res) => {
  try {
    const { token, pass, distributions } = req.body || {};
    const user = await resolveWorker(token);
    if (!user) return res.status(401).json({ ok: false, error: 'Noto\'g\'ri havola' });
    if (!await verifyPass(user, pass)) {
      return res.status(401).json({ ok: false, error: 'Parol noto\'g\'ri' });
    }
    if (!Array.isArray(distributions) || !distributions.length) {
      return res.status(400).json({ ok: false, error: 'distributions bo\'sh' });
    }

    // Tekshirish: zayavka_id'lar haqiqatdan ham shu snabjenec'ga biriktirilganmi
    const allZyv = await store.getZayavka();
    const myZyvMap = new Map(allZyv.filter(z => z.assigned_to === user.login && z.status === 'pending').map(z => [z.id, z]));

    // Schot INN ni topish uchun: id -> inn xaritasi
    const schotInnMap = {};
    try {
      const schotlar = await store.getSchotlar();
      schotlar.forEach(s => { schotInnMap[s.id] = s.inn || ''; });
    } catch (e) { /* schotlar ixtiyoriy */ }

    const created = [];
    for (const d of distributions) {
      if (!d.firma_nomi || !Array.isArray(d.items) || !d.items.length) {
        log.warn('distribute: skipped empty distribution', { firma: d.firma_nomi });
        continue;
      }
      // Faqat haqiqiy biriktirilgan zayavkalarni qoldiramiz
      const validItems = d.items.filter(it => {
        if (!it.zayavka_id) return false;
        const z = myZyvMap.get(it.zayavka_id);
        if (!z) {
          log.warn('distribute: zayavka not mine or not pending', { id: it.zayavka_id, worker: user.login });
          return false;
        }
        return true;
      }).map(it => {
        const z = myZyvMap.get(it.zayavka_id);
        return {
          zayavka_id: it.zayavka_id,
          mahsulot: it.mahsulot || z.mahsulot,
          miqdor: Number(it.miqdor) || Number(z.miqdor) || 0,
          olv: it.olv || z.olv || '',
          obyekt: it.obyekt || z.obyekt || '',
          izoh: it.izoh || z.izoh || ''
        };
      });
      if (!validItems.length) continue;

      // To'lov hisob raqami — bog'langan zayavkalardan meros (birinchi to'ldirilgani)
      let schotNomi = '';
      let schotInn = '';
      for (const it of validItems) {
        const z = myZyvMap.get(it.zayavka_id);
        if (z && z.schot_nomi) {
          schotNomi = z.schot_nomi;
          schotInn = schotInnMap[z.schot_id] || '';
          break;
        }
      }

      const nkl = await store.createNakladnoy({
        snabjenec_login: user.login,
        firma_id: d.firma_id || null,
        firma_nomi: d.firma_nomi,
        obyekt: d.obyekt || validItems[0].obyekt || '',
        self_delivery: !!d.self_delivery,
        izoh: d.izoh || '',
        created_by: user.login,
        schot_nomi: schotNomi,
        schot_inn: schotInn,
        items: validItems
      });
      // Linked zayavkalarning obyektini nakladnoy obyektiga moslashtir — skladchi to'g'ri ko'rsin
      if (nkl.obyekt) {
        for (const it of validItems) {
          if (it.zayavka_id) {
            await store.updateZayavka(it.zayavka_id, { obyekt: nkl.obyekt }).catch(() => {});
          }
        }
      }
      created.push({ id: nkl.id, firma: nkl.firma_nomi, token: nkl.postavshik_token, items: validItems.length });
      log.info('Nakladnoy created', { id: nkl.id, firma: nkl.firma_nomi, snabjenec: user.login, items: validItems.length });
    }

    if (!created.length) {
      return res.status(400).json({ ok: false, error: 'Hech qanday nakladnoy yaratilmadi (mahsulot yoki firma yo\'q)' });
    }
    res.json({ ok: true, data: { created } });
  } catch (e) {
    log.error('worker distribute failed', { error: e.message, stack: e.stack });
    res.status(500).json({ ok: false, error: e.message });
  }
});

// GET /api/worker/nakladnoy?token=xxx  — snabjenec o'z nakladnoy ro'yxati
router.get('/nakladnoy', async (req, res) => {
  try {
    const user = await resolveWorker(req.query.token);
    if (!user) return res.status(401).json({ ok: false, error: 'Noto\'g\'ri havola' });
    const list = await store.getNakladnoyList({ snabjenec_login: user.login });
    res.json({
      ok: true,
      data: list.map(n => ({
        id: n.id,
        firma_nomi: n.firma_nomi,
        obyekt: n.obyekt,
        schot_nomi: n.schot_nomi || '',
        schot_inn: n.schot_inn || '',
        status: n.status,
        total_summa: Number(n.total_summa) || 0,
        self_delivery: !!n.self_delivery,
        postavshik_token: n.postavshik_token,
        confirmed_at: n.confirmed_at,
        accepted_at: n.accepted_at,
        created_at: n.created_at
      }))
    });
  } catch (e) {
    log.error('worker nakladnoy list failed', { error: e.message });
    res.status(500).json({ ok: false, error: e.message });
  }
});

// GET /api/worker/nakladnoy/:id?token=xxx  — bitta nakladnoy + items
router.get('/nakladnoy/:id', async (req, res) => {
  try {
    const user = await resolveWorker(req.query.token);
    if (!user) return res.status(401).json({ ok: false, error: 'Noto\'g\'ri havola' });
    const nkl = await store.getNakladnoyById(req.params.id);
    if (!nkl) return res.status(404).json({ ok: false, error: 'Topilmadi' });
    if (nkl.snabjenec_login !== user.login) {
      return res.status(403).json({ ok: false, error: 'Bu nakladnoy sizga tegishli emas' });
    }
    const items = await store.getNakladnoyItems(nkl.id);
    res.json({ ok: true, data: { nakladnoy: nkl, items } });
  } catch (e) {
    log.error('worker nakladnoy detail failed', { error: e.message });
    res.status(500).json({ ok: false, error: e.message });
  }
});

// DELETE /api/worker/nakladnoy/:id  — pending nakladnoy ni bekor qilish
router.delete('/nakladnoy/:id', async (req, res) => {
  try {
    const user = await resolveWorker(req.query.token);
    if (!user) return res.status(401).json({ ok: false, error: 'Noto\'g\'ri havola' });
    const pass = req.query.pass || (req.body || {}).pass;
    if (!await verifyPass(user, pass)) return res.status(401).json({ ok: false, error: 'Parol noto\'g\'ri' });

    const nkl = await store.getNakladnoyById(req.params.id);
    if (!nkl) return res.status(404).json({ ok: false, error: 'Nakladnoy topilmadi' });
    if (nkl.snabjenec_login !== user.login) return res.status(403).json({ ok: false, error: 'Bu nakladnoy sizga tegishli emas' });
    if (nkl.status !== 'pending') return res.status(400).json({ ok: false, error: 'Faqat kutilayotgan nakladnoyni bekor qilish mumkin' });

    await store.deleteNakladnoy(nkl.id);
    log.info('Nakladnoy deleted', { id: nkl.id, by: user.login });
    res.json({ ok: true });
  } catch (e) {
    log.error('worker nakladnoy delete failed', { error: e.message });
    res.status(500).json({ ok: false, error: e.message });
  }
});

// PUT /api/worker/nakladnoy/:id  — pending nakladnoyni tahrirlash (firma, obyekt, izoh, self_delivery)
router.put('/nakladnoy/:id', async (req, res) => {
  try {
    const user = await resolveWorker(req.query.token);
    if (!user) return res.status(401).json({ ok: false, error: 'Noto\'g\'ri havola' });
    const { pass, firma_nomi, obyekt, izoh, self_delivery } = req.body || {};
    if (!await verifyPass(user, pass)) return res.status(401).json({ ok: false, error: 'Parol noto\'g\'ri' });

    const nkl = await store.getNakladnoyById(req.params.id);
    if (!nkl) return res.status(404).json({ ok: false, error: 'Nakladnoy topilmadi' });
    if (nkl.snabjenec_login !== user.login) return res.status(403).json({ ok: false, error: 'Bu nakladnoy sizga tegishli emas' });
    if (nkl.status !== 'pending') return res.status(400).json({ ok: false, error: 'Faqat kutilayotgan nakladnoyni tahrirlash mumkin' });
    if (!firma_nomi) return res.status(400).json({ ok: false, error: 'Firma nomi kerak' });

    const newObyekt = obyekt || nkl.obyekt || '';
    const updated = await store.query(
      `UPDATE nakladnoy SET firma_nomi=$1, obyekt=$2, izoh=$3, self_delivery=$4, updated_at=NOW()
       WHERE id=$5 AND status='pending' RETURNING *`,
      [firma_nomi, newObyekt, izoh ?? nkl.izoh ?? '', !!self_delivery, nkl.id]
    );
    if (!updated.rows[0]) return res.status(400).json({ ok: false, error: 'Yangilanmadi' });
    // Linked zayavkalarning obyektini ham yangilaymiz
    if (newObyekt && newObyekt !== nkl.obyekt) {
      const items = await store.getNakladnoyItems(nkl.id);
      for (const it of items) {
        if (it.zayavka_id) {
          await store.updateZayavka(it.zayavka_id, { obyekt: newObyekt }).catch(() => {});
        }
      }
    }
    log.info('Nakladnoy updated', { id: nkl.id, by: user.login });
    res.json({ ok: true, data: updated.rows[0] });
  } catch (e) {
    log.error('worker nakladnoy update failed', { error: e.message });
    res.status(500).json({ ok: false, error: e.message });
  }
});

module.exports = router;
