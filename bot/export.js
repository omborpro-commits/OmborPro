/**
 * export.js — Telegram bot uchun Excel (xlsx) fayl yasovchi.
 *
 * jsPDF standart shriftlari kirill/o'zbek harflarini qo'llamagani uchun
 * fayl eksporti Excel formatida (xlsx, to'liq Unicode) qilinadi.
 */
let XLSX = null;
try { XLSX = require('xlsx'); } catch (e) { /* package.json da bor */ }

function num(n) { return Number(n) || 0; }

// Akt-sverka statement qatorlarini (sana bo'yicha) tuzadi
// data: { firmaName, jRows, payRows }
function aksSverkaStatement(data) {
  const rows = [];
  for (const r of data.jRows || []) {
    if (r.tur === 'Kirim') {
      rows.push({ sana: r.sana || '', izoh: r.mahsulot || 'Mol kelishi', debet: num(r.summa), kredit: 0, _d: r._d });
    } else {
      rows.push({ sana: r.sana || '', izoh: 'Vozvrat: ' + (r.mahsulot || ''), debet: 0, kredit: num(r.summa), _d: r._d });
    }
  }
  for (const b of data.payRows || []) {
    rows.push({ sana: b.sana || '', izoh: b.doc_number || b.info || "To'lov", debet: 0, kredit: num(b.summa), _d: b._d });
  }
  rows.sort((a, b) => {
    const ta = a._d ? a._d.getTime() : 0;
    const tb = b._d ? b._d.getTime() : 0;
    return ta - tb;
  });
  return rows;
}

// Akt-sverka Excel buferi
function buildAksSverkaExcel(data) {
  if (!XLSX) throw new Error('xlsx kutubxonasi yo\'q');
  const stmt = aksSverkaStatement(data);

  const aoa = [];
  aoa.push(['AKT-SVERKA']);
  aoa.push(['Firma:', data.firmaName || '']);
  if (data.phone) aoa.push(['Telefon:', data.phone]);
  if (data.davrLabel) aoa.push(['Davr:', data.davrLabel]);
  aoa.push([]);
  aoa.push(['№', 'Sana', 'Izoh / Hujjat', 'Mol kelishi (debet)', "To'lov (kredit)", 'Saldo']);

  let saldo = 0;
  stmt.forEach((r, i) => {
    saldo += r.debet - r.kredit;
    aoa.push([i + 1, r.sana, r.izoh, r.debet || '', r.kredit || '', saldo]);
  });

  aoa.push([]);
  aoa.push(['', '', 'JAMI:', num(data.kirimSum), num(data.tolovSum) + num(data.vozvratSum), num(data.qarz)]);
  aoa.push(['', '', 'Saldo izohi:', data.qarz > 0.5 ? 'Biz firmaga qarzdormiz' : (data.qarz < -0.5 ? 'Firma bizga qarzdor' : 'Teng')]);

  const ws = XLSX.utils.aoa_to_sheet(aoa);
  ws['!cols'] = [{ wch: 5 }, { wch: 12 }, { wch: 42 }, { wch: 18 }, { wch: 18 }, { wch: 18 }];
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Akt-sverka');
  return XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' });
}

// Umumiy jadval eksporti (sarlavha + qatorlar)
// title, headers[], rows[][]
function buildTableExcel(title, headers, rows, meta) {
  if (!XLSX) throw new Error('xlsx kutubxonasi yo\'q');
  const aoa = [];
  if (title) aoa.push([title]);
  for (const [k, v] of Object.entries(meta || {})) aoa.push([k, v]);
  if (aoa.length) aoa.push([]);
  aoa.push(headers);
  for (const r of rows) aoa.push(r);
  const ws = XLSX.utils.aoa_to_sheet(aoa);
  ws['!cols'] = headers.map(h => ({ wch: Math.max(12, String(h).length + 2) }));
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, (title || 'Hisobot').slice(0, 28));
  return XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' });
}

module.exports = { buildAksSverkaExcel, buildTableExcel, aksSverkaStatement };
