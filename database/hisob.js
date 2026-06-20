const { query } = require('./ulanish');
const { uid, clean, dateUz, strField } = require('./yordamchi');

async function getJurnal() {
  const res = await query('SELECT * FROM jurnal ORDER BY created_at DESC');
  return res.rows;
}

async function computeQoldiq(jurnal, obyektFilter) {
  const q = {};
  jurnal.forEach(r => {
    const n = clean(r.mahsulot);
    if (!n) return;
    const rowObyekt = clean(r.obyekt) || 'Barchasi';
    if (obyektFilter && obyektFilter !== 'Barchasi' && rowObyekt !== obyektFilter) return;
    if (!q[n]) q[n] = { kirim: 0, chiqim: 0, qoldiq: 0, kirimSumma: 0, chiqimSumma: 0, narx: 0 };
    const m = Number(r.miqdor) || 0;
    const s = Number(r.summa) || 0;
    if (r.tur === 'Kirim') {
      q[n].kirim += m;
      q[n].kirimSumma += s;
      q[n].qoldiq += m;
    } else {
      q[n].chiqim += m;
      q[n].chiqimSumma += s;
      q[n].qoldiq -= m;
    }
  });
  Object.keys(q).forEach(nom => {
    const data = q[nom];
    const productEntries = jurnal.filter(r => clean(r.mahsulot) === nom && r.tur === 'Kirim');
    let remaining = data.qoldiq;
    let totalCost = 0;
    for (const entry of productEntries) {
      if (remaining <= 0.0001) break;
      const m = Number(entry.miqdor) || 0;
      const s = Number(entry.summa) || 0;
      if (m > 0) {
        const take = Math.min(m, remaining);
        totalCost += take * (s / m);
        remaining -= take;
      }
    }
    data.narx = remaining <= 0.0001 && data.qoldiq > 0 ? Math.round(totalCost / data.qoldiq) : 0;
  });
  return q;
}

async function calculateFifo(mahsulot, obyekt, requestedMiqdor) {
  const jurnal = await getJurnal();
  const pName = clean(mahsulot);
  const pObyekt = clean(obyekt) || 'Barchasi';
  const productJournal = jurnal.filter(r => clean(r.mahsulot) === pName && clean(r.obyekt) === pObyekt);
  const kirims = productJournal.filter(r => r.tur === 'Kirim');
  const chiqims = productJournal.filter(r => r.tur === 'Chiqim');
  let totalChiqim = chiqims.reduce((sum, r) => sum + (Number(r.miqdor) || 0), 0);
  let chunks = [];
  let remainingToFulfill = Number(requestedMiqdor);
  for (let k of kirims) {
    if (remainingToFulfill <= 0.0001) break;
    let kMiqdor = Number(k.miqdor) || 0;
    if (totalChiqim >= kMiqdor) {
      totalChiqim -= kMiqdor;
      continue;
    }
    let availableHere = kMiqdor - totalChiqim;
    totalChiqim = 0;
    let take = Math.min(availableHere, remainingToFulfill);
    let narx = Number(k.narx) || 0;
    chunks.push({ miqdor: take, narx });
    remainingToFulfill -= take;
  }
  if (remainingToFulfill > 0.0001) {
    const qObj = await computeQoldiq(jurnal, pObyekt);
    const mavjud = qObj[pName]?.qoldiq || 0;
    throw new Error(`Yetarli qoldiq yo'q. Mahsulot: ${pName}, So'ralgan: ${requestedMiqdor}, Mavjud: ${mavjud}`);
  }
  return chunks;
}

module.exports = { computeQoldiq, calculateFifo };
