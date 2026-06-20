/**
 * Bootstrap route — Barcha ma'lumotlarni yuklash
 */
const router = require('express').Router();
const store = require('../store');
const { authMiddleware } = require('../middleware/auth');

// GET /api/bootstrap
router.get('/', authMiddleware, async (req, res) => {
  try {
    const userRole = req.user.role;
    const user = await store.getUser(req.user.login) || {};
    const isAdmin = userRole === 'admin' || userRole === 'owner';

    // Allowed obyektni to'g'ri formatda olish
    let allowedObyekt = user.obyekt || 'Barchasi';
    if (typeof allowedObyekt === 'string') {
      try {
        allowedObyekt = JSON.parse(allowedObyekt);
      } catch (e) {
        allowedObyekt = [allowedObyekt];
      }
    }
    if (!Array.isArray(allowedObyekt)) {
      allowedObyekt = [allowedObyekt];
    }
    if (Array.isArray(allowedObyekt) && allowedObyekt.length === 0) {
      allowedObyekt = ['Barchasi'];
    }

    const users = await store.getUsers();
    let jurnal = await store.getJurnal();
    let history = await store.getHistory();
    const katalog = await store.getKatalog();
    let obyektlar = await store.getObyektlar();
    const omborlar = await store.getOmborlar();
    const firms = await store.getFirms();
    const settings = await store.getSettings();
    let transfers = await store.getTransfers();
    let inventarizatsiya = await store.getInventarizatsiya();
    const minStock = await store.getMinStock();
    const debtors = await store.getDebtors();
    const creditors = await store.getCreditors();
    const payments = await store.getPayments();
    const schotlar = await store.getSchotlar();
    let nakladnoylar = await store.getNakladnoyList({}).catch(() => []);

    // Obyekt → bog'langan hisob raqamlari xaritasi (zayavkada default schot uchun)
    const obyektConfigs = await store.getAllObyektConfigs();
    const obyektSchotMap = {};
    const obyektImageMap = {};
    const obyektLocMap = {};
    for (const c of obyektConfigs) {
      const s = c.settings || {};
      if ((Array.isArray(s.schotlar) && s.schotlar.length) || s.asosiy_schot) {
        obyektSchotMap[c.name] = { schotlar: s.schotlar || [], asosiy_schot: s.asosiy_schot || '' };
      }
      if (s.image) obyektImageMap[c.name] = s.image;
      if (s.manzil || s.location_url) obyektLocMap[c.name] = { manzil: s.manzil || '', location_url: s.location_url || '' };
    }

    if (!isAdmin && !allowedObyekt.includes('Barchasi')) {
      jurnal = jurnal.filter(r => allowedObyekt.includes(r.obyekt));
      history = history.filter(r => allowedObyekt.includes(r.obyekt));
      transfers = transfers.filter(r => allowedObyekt.includes(r.from) || allowedObyekt.includes(r.to));
      inventarizatsiya = inventarizatsiya.filter(r => allowedObyekt.includes(r.obyekt));
      obyektlar = obyektlar.filter(o => allowedObyekt.includes(o) || o === 'Barchasi');
      nakladnoylar = (nakladnoylar || []).filter(n => allowedObyekt.includes(n.obyekt));
    }

    const safeUsers = {};
    Object.entries(users).forEach(([login, data]) => {
      // Obyektni to'g'ri formatda qaytarish
      let obyektValue = data.obyekt || 'Barchasi';
      if (typeof obyektValue === 'string') {
        try {
          obyektValue = JSON.parse(obyektValue);
        } catch (e) {
          obyektValue = [obyektValue];
        }
      }
      if (!Array.isArray(obyektValue)) {
        obyektValue = [obyektValue];
      }

      safeUsers[login] = {
        login,
        role: data.role || 'free',
        tarif: data.tarif || 'free',
        active: data.active !== false,
        obyekt: obyektValue,
        ombor: data.ombor || 'Barchasi',
        telegramId: data.telegram_id || '',
        canEditJurnal: !!data.can_edit_jurnal,
        canDeleteJurnal: !!data.can_delete_jurnal,
        canAssignZayavka: !!data.can_assign_zayavka,
        canAccessKirimChiqim: !!data.can_access_kirim_chiqim,
        can_create_rasxot: !!data.can_create_rasxot,
        can_approve_rasxot: !!data.can_approve_rasxot,
        obyekt_permissions: data.obyekt_permissions || {},
        block: data.block || '',
        // worker_token faqat admin/owner ko'ra oladi
        workerToken: isAdmin ? (data.worker_token || null) : null
      };
    });

    const allObyektlar = await store.getObyektlar();

    res.json({
      ok: true,
      users: safeUsers,
      jurnal,
      history,
      katalog,
      obyektlar,
      allObyektlar,
      omborlar,
      firms,
      settings,
      transfers,
      inventarizatsiya,
      minStock,
      debtors,
      creditors,
      payments,
      schotlar,
      obyektSchotMap,
      obyektImageMap,
      obyektLocMap,
      nakladnoylar
    });
  } catch (e) {
    res.status(500).json({ ok: false, error: e.message });
  }
});

module.exports = router;