/**
 * Postavshik (Yetkazib beruvchi) Public API
 * Autentifikatsiya — URL token orqali (postavshik_token)
 * Snabjenec firma uchun nakladnoy yaratadi → postavshik shu URL bilan kiradi
 * Oxirida narxlar va miqdorlarni kiritib bitta "Tasdiqlash" tugmasi bosadi
 */
const express = require('express');
const router = express.Router();
const store = require('../store');
const log = require('../utils/logger')('postavshik');
let QRCode = null;
try { QRCode = require('qrcode'); } catch (e) { log.warn('qrcode lib not available', { error: e.message }); }

async function genQrDataUrl(text) {
  if (!QRCode || !text) return null;
  try {
    return await QRCode.toDataURL(text, { width: 360, margin: 1, errorCorrectionLevel: 'M' });
  } catch (e) {
    log.warn('QR generation failed', { error: e.message });
    return null;
  }
}

async function resolveNakladnoy(token) {
  if (!token || typeof token !== 'string' || token.length < 16) return null;
  return await store.getNakladnoyByToken(token);
}

// GET /api/postavshik/:token — nakladnoy va items
router.get('/:token', async (req, res) => {
  try {
    const nkl = await resolveNakladnoy(req.params.token);
    if (!nkl) return res.status(404).json({ ok: false, error: 'Nakladnoy topilmadi yoki havola eskirgan' });

    const items = await store.getNakladnoyItems(nkl.id);
    const qrDataUrl = await genQrDataUrl(nkl.qr_payload || ('NKL:' + nkl.id + ':' + nkl.postavshik_token));

    res.json({
      ok: true,
      data: {
        nakladnoy: {
          id: nkl.id,
          snabjenec_login: nkl.snabjenec_login,
          firma_nomi: nkl.firma_nomi,
          obyekt: nkl.obyekt,
          schot_nomi: nkl.schot_nomi || '',
          schot_inn: nkl.schot_inn || '',
          status: nkl.status,
          total_summa: Number(nkl.total_summa) || 0,
          self_delivery: !!nkl.self_delivery,
          izoh: nkl.izoh || '',
          qr_payload: nkl.qr_payload,
          qr_dataurl: qrDataUrl,
          confirmed_at: nkl.confirmed_at,
          accepted_at: nkl.accepted_at,
          created_at: nkl.created_at
        },
        items: items.map(i => ({
          id: i.id,
          mahsulot: i.mahsulot,
          miqdor: Number(i.miqdor) || 0,
          olv: i.olv || '',
          narx: Number(i.narx) || 0,
          summa: Number(i.summa) || 0,
          obyekt: i.obyekt || '',
          izoh: i.izoh || '',
          image_path: i.zayavka_image_path || ''
        }))
      }
    });
  } catch (e) {
    log.error('postavshik get failed', { error: e.message });
    res.status(500).json({ ok: false, error: e.message });
  }
});

// POST /api/postavshik/:token/confirm  body: { items: [{ id, narx, miqdor? }] }
// Postavshik narxlarni kiritib bitta marta tasdiqlaydi → status='confirmed'
router.post('/:token/confirm', async (req, res) => {
  try {
    const nkl = await resolveNakladnoy(req.params.token);
    if (!nkl) return res.status(404).json({ ok: false, error: 'Nakladnoy topilmadi' });
    if (nkl.status !== 'pending') {
      return res.status(400).json({ ok: false, error: 'Bu nakladnoy allaqachon tasdiqlangan' });
    }
    const items = Array.isArray(req.body?.items) ? req.body.items : [];
    if (!items.length) return res.status(400).json({ ok: false, error: 'Mahsulot bo\'sh' });

    // Validatsiya: narx >= 0
    for (const it of items) {
      const n = Number(it.narx);
      if (!isFinite(n) || n < 0) {
        return res.status(400).json({ ok: false, error: `Noto'g'ri narx (item ${it.id})` });
      }
      if (it.miqdor != null && it.miqdor !== '') {
        const m = Number(it.miqdor);
        if (!isFinite(m) || m < 0) {
          return res.status(400).json({ ok: false, error: `Noto'g'ri miqdor (item ${it.id})` });
        }
      }
    }

    const updated = await store.confirmNakladnoyByPostavshik(req.params.token, items);
    log.info('Nakladnoy confirmed by postavshik', { id: nkl.id, firma: nkl.firma_nomi, total: updated.total_summa });
    res.json({ ok: true, data: updated });
  } catch (e) {
    log.error('postavshik confirm failed', { error: e.message, stack: e.stack });
    res.status(500).json({ ok: false, error: e.message });
  }
});

module.exports = router;
