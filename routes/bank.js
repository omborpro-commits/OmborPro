/**
 * Bank routes — Bank XLS import, CRUD, aks sverka
 */
const router = require('express').Router();
const { authMiddleware, adminOnly } = require('../middleware/auth');
const store = require('../store');

// GET /api/bank — barcha bank yozuvlarini olish (faqat admin/owner)
router.get('/', authMiddleware, adminOnly, async (req, res) => {
  try {
    const data = await store.getBankEntries();
    res.json({ ok: true, data });
  } catch (e) {
    res.status(500).json({ ok: false, error: e.message });
  }
});

// POST /api/bank — yangi bank yozuvi qo'shish (bitta) (faqat admin/owner)
router.post('/', authMiddleware, adminOnly, async (req, res) => {
  try {
    const entry = { ...req.body, operator: req.user.login };
    const data = await store.addBankEntry(entry);
    res.json({ ok: true, data });
  } catch (e) {
    res.status(500).json({ ok: false, error: e.message });
  }
});

// POST /api/bank/bulk — ko'p yozuvlarni birdan yuklash (XLS import) (faqat admin/owner)
router.post('/bulk', authMiddleware, adminOnly, async (req, res) => {
  try {
    const { entries } = req.body;
    if (!entries || !Array.isArray(entries)) {
      return res.status(400).json({ ok: false, error: 'entries array kerak' });
    }

    let added = 0, skipped = 0, errors = 0;
    const results = [];

    for (const entry of entries) {
      try {
        // Duplikat tekshirish: doc_number + sana
        const exists = await store.checkBankEntryExists(entry.doc_number, entry.sana);
        if (exists) {
          skipped++;
          continue;
        }
        const data = await store.addBankEntry({ ...entry, operator: req.user.login });
        results.push(data);
        added++;
      } catch (e) {
        // Unique constraint xatosi — skip
        if (e.code === '23505') {
          skipped++;
        } else {
          errors++;
        }
      }
    }

    res.json({ ok: true, added, skipped, errors, total: entries.length });
  } catch (e) {
    res.status(500).json({ ok: false, error: e.message });
  }
});

// DELETE /api/bank/:id — bank yozuvini o'chirish (faqat admin/owner)
router.delete('/:id', authMiddleware, adminOnly, async (req, res) => {
  try {
    const data = await store.deleteBankEntry(req.params.id);
    if (!data) return res.status(404).json({ ok: false, error: 'Topilmadi' });
    res.json({ ok: true, data });
  } catch (e) {
    res.status(500).json({ ok: false, error: e.message });
  }
});

// PUT /api/bank/:id — bank yozuvini tahrirlash (faqat admin/owner)
router.put('/:id', authMiddleware, adminOnly, async (req, res) => {
  try {
    const data = await store.updateBankEntry(req.params.id, req.body);
    if (!data) return res.status(404).json({ ok: false, error: 'Topilmadi' });
    res.json({ ok: true, data });
  } catch (e) {
    res.status(500).json({ ok: false, error: e.message });
  }
});

// GET /api/bank/sverka — aks sverka (bank entries vs firms INN) (faqat admin/owner)
router.get('/sverka', authMiddleware, adminOnly, async (req, res) => {
  try {
    const bankEntries = await store.getBankEntries();
    const firms = await store.getFirms();

    // INN bo'yicha firmalarni map qilish
    const firmsByInn = {};
    firms.forEach(f => {
      if (f.inn) firmsByInn[f.inn] = f;
    });

    // Har bir bank entry uchun INN orqali firma topish
    const sverka = bankEntries.map(entry => {
      const matchedFirm = entry.inn ? firmsByInn[entry.inn] : null;
      return {
        ...entry,
        matched: !!matchedFirm,
        firmName: matchedFirm ? matchedFirm.name : null,
        firmId: matchedFirm ? matchedFirm.id : null
      };
    });

    res.json({ ok: true, data: sverka });
  } catch (e) {
    res.status(500).json({ ok: false, error: e.message });
  }
});

// GET /api/bank/:id/journal â€” mos firma va jurnal yozuvlari
router.get('/:id/journal', authMiddleware, adminOnly, async (req, res) => {
  try {
    const data = await store.getBankEntryJournalMatches(req.params.id);
    if (!data) return res.status(404).json({ ok: false, error: 'Topilmadi' });
    res.json({ ok: true, data });
  } catch (e) {
    res.status(500).json({ ok: false, error: e.message });
  }
});

module.exports = router;
