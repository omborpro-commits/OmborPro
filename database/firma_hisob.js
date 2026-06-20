const { query } = require('./ulanish');

// Matnni faqat harf/raqamga keltiradi (firma nomlarini solishtirish uchun)
function normAlnum(s) {
  return String(s == null ? '' : s).toLowerCase().replace(/[^a-z0-9а-яёa-z]/gi, '').replace(/\s/g, '');
}

// Firma balanslari: Kirim (biz qarzdormiz) − Vozvrat − bank to'lovlari.
// Manba: jurnal (tomon=firma) + bank_entries (kontragent/INN mos).
async function computeFirmaBalances() {
  const firms    = (await query('SELECT * FROM firms WHERE active = true ORDER BY name')).rows;
  const jurnal   = (await query('SELECT tur, summa, tomon FROM jurnal')).rows;
  const bankRows = (await query('SELECT kontragent, inn, summa FROM bank_entries')).rows;

  const out = [];
  for (const f of firms) {
    const fNorm = normAlnum(f.name);
    if (!fNorm) continue;
    let kirim = 0, vozvrat = 0, tolov = 0;
    for (const r of jurnal) {
      const tn = normAlnum(r.tomon);
      if (!tn) continue;
      if (tn === fNorm || tn.includes(fNorm) || fNorm.includes(tn)) {
        const s = Number(r.summa) || 0;
        if (r.tur === 'Kirim') kirim += s; else vozvrat += s;
      }
    }
    const inn = String(f.inn || '').trim();
    for (const b of bankRows) {
      const kn = normAlnum(b.kontragent);
      const matchName = kn && (kn.includes(fNorm) || fNorm.includes(kn));
      const matchInn  = inn && String(b.inn || '').trim() === inn;
      if (matchName || matchInn) tolov += Number(b.summa) || 0;
    }
    const balance = kirim - vozvrat - tolov; // >0 = biz qarzdormiz
    if (Math.abs(balance) > 0.5 || kirim > 0.5 || tolov > 0.5) {
      out.push({ name: f.name, inn: f.inn || '', kirim, vozvrat, tolov, balance });
    }
  }
  out.sort((a, b) => b.balance - a.balance);
  return out;
}

module.exports = { computeFirmaBalances, normAlnum };
