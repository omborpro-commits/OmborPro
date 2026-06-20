const { query, pool, _orgStorage } = require('./ulanish');
const { uid, clean, dateUz } = require('./yordamchi');

// Transaction ichidagi client uchun org-context search_path ni o'rnatadi
// (query() bilan bir xil xatti-harakat; org schema bo'lmasa public).
async function setSearchPath(client) {
  const schema = _orgStorage.getStore();
  if (schema) {
    await client.query(`SET search_path TO "${schema}",public`);
  } else {
    await client.query('SET search_path TO public');
  }
}

async function getBrigades(filter) {
  let sql = 'SELECT * FROM brigades WHERE active = true';
  const params = [];
  if (filter && filter.obyekt && filter.obyekt !== 'Barchasi') {
    sql += ` AND (obyekt = $${params.length + 1} OR obyekt IS NULL OR obyekt = '')`;
    params.push(filter.obyekt);
  }
  sql += ' ORDER BY name';
  const res = await query(sql, params);
  return res.rows;
}

async function getBrigadeById(id) {
  const res = await query('SELECT * FROM brigades WHERE id = $1', [id]);
  return res.rows[0] || null;
}

async function upsertBrigade(data) {
  const name = clean(data.name);
  if (!name) throw new Error('Brigada nomi kerak');
  const phone = data.phone || '';
  const obyekt = data.obyekt || '';
  const izoh = data.izoh || '';

  if (data.id) {
    const res = await query(`
      UPDATE brigades SET name = $1, phone = $2, obyekt = $3, izoh = $4, updated_at = NOW()
      WHERE id = $5 RETURNING *
    `, [name, phone, obyekt, izoh, data.id]);
    if (res.rows[0]) return res.rows[0];
  }

  const id = uid('BRG');
  const token = require('crypto').randomBytes(24).toString('hex');
  const res = await query(`
    INSERT INTO brigades (id, name, phone, obyekt, izoh, token, active, created_at, updated_at)
    VALUES ($1, $2, $3, $4, $5, $6, true, NOW(), NOW())
    RETURNING *
  `, [id, name, phone, obyekt, izoh, token]);
  return res.rows[0];
}

async function getBrigadeByToken(token) {
  if (!token || typeof token !== 'string' || token.length < 16) return null;
  const res = await query('SELECT * FROM brigades WHERE token = $1 AND active = true LIMIT 1', [token]);
  return res.rows[0] || null;
}

// Eski brigadalar uchun token bo'lmasa yaratib beradi
async function ensureBrigadeToken(id) {
  const res = await query('SELECT token FROM brigades WHERE id = $1', [id]);
  if (res.rows[0] && res.rows[0].token) return res.rows[0].token;
  const token = require('crypto').randomBytes(24).toString('hex');
  await query('UPDATE brigades SET token = $1, updated_at = NOW() WHERE id = $2', [token, id]);
  return token;
}

async function deleteBrigade(id) {
  await query('UPDATE brigades SET active = false, updated_at = NOW() WHERE id = $1', [id]);
}

async function getRasxotRequests(filter) {
  let sql = 'SELECT * FROM rasxot_requests';
  const params = [];
  const conds = [
    `(status != 'approved' OR jurnal_ids IS NULL OR EXISTS (
      SELECT 1 FROM jurnal j
      WHERE j.id IN (
        SELECT jsonb_array_elements_text(CASE WHEN jsonb_typeof(jurnal_ids) = 'array' THEN jurnal_ids ELSE '[]'::jsonb END)
      )
    ))`
  ];
  if (filter && filter.status) { conds.push(`status = $${params.length + 1}`); params.push(filter.status); }
  if (filter && filter.obyekt && filter.obyekt !== 'Barchasi') { conds.push(`obyekt = $${params.length + 1}`); params.push(filter.obyekt); }
  if (filter && filter.skladchi_login) { conds.push(`skladchi_login = $${params.length + 1}`); params.push(filter.skladchi_login); }
  if (filter && filter.prorab_login) { conds.push(`prorab_login = $${params.length + 1}`); params.push(filter.prorab_login); }
  if (conds.length) sql += ' WHERE ' + conds.join(' AND ');
  sql += ' ORDER BY created_at DESC';
  const res = await query(sql, params);
  return res.rows;
}

async function getRasxotById(id) {
  const res = await query('SELECT * FROM rasxot_requests WHERE id = $1', [id]);
  return res.rows[0] || null;
}

async function createRasxotRequest(data) {
  const id = uid('RXR');
  const brigada_id = data.brigada_id || null;
  const brigada_name = clean(data.brigada_name || '');
  const obyekt = clean(data.obyekt || '');
  const skladchi_login = data.skladchi_login || '';
  const items = Array.isArray(data.items) ? data.items : [];
  const izoh = data.izoh || '';
  const blok = data.blok || null;
  const qavat = data.qavat || null;
  const padez = data.padez || null;

  const res = await query(`
    INSERT INTO rasxot_requests (id, status, brigada_id, brigada_name, obyekt, skladchi_login, skladchi_at, items, izoh, blok, qavat, padez, created_at)
    VALUES ($1, 'pending', $2, $3, $4, $5, NOW(), $6::jsonb, $7, $8, $9, $10, NOW())
    RETURNING *
  `, [id, brigada_id, brigada_name, obyekt, skladchi_login, JSON.stringify(items), izoh, blok, qavat, padez]);
  return res.rows[0];
}

async function approveRasxotRequest(id, prorabLogin, ishTuri) {
  const { calculateFifo } = require('./hisob');
  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    const rxrRes = await client.query('SELECT * FROM rasxot_requests WHERE id = $1 FOR UPDATE', [id]);
    const rxr = rxrRes.rows[0];
    if (!rxr) throw new Error('Rasxot topilmadi');
    if (rxr.status !== 'pending') throw new Error(`Rasxot allaqachon ${rxr.status}`);

    const items = Array.isArray(rxr.items) ? rxr.items : JSON.parse(rxr.items || '[]');
    const finalIshTuri = ishTuri || rxr.ish_turi || null;
    const jurnalIds = [];
    const sana = dateUz();

    for (const item of items) {
      const mahsulot = clean(item.mahsulot);
      const miqdor = Number(item.miqdor) || 0;
      if (!mahsulot || miqdor <= 0) continue;

      let narx = 0;
      let summa = 0;
      try {
        const chunks = await calculateFifo(mahsulot, rxr.obyekt, miqdor);
        const totalCost = chunks.reduce((s, c) => s + c.miqdor * c.narx, 0);
        narx = miqdor > 0 ? Math.round(totalCost / miqdor) : 0;
        summa = Math.round(totalCost);
      } catch (fifoErr) {
        await client.query('ROLLBACK');
        throw fifoErr;
      }

      // FIFO tannarxi 0 bo'lsa ham chiqimga ruxsat beramiz (narxsiz material kiritilishi mumkin).
      // Bunda chiqim narx=0, summa=0 bilan yoziladi.

      const jrnId = uid('JRN');
      await client.query(`
        INSERT INTO jurnal (id, sana, tur, mahsulot, miqdor, narx, summa, tomon, obyekt, izoh, blok, qavat, ish_turi, operator, created_at)
        VALUES ($1, $2, 'Chiqim', $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, NOW())
      `, [jrnId, sana, mahsulot, miqdor, narx, summa, rxr.brigada_name, rxr.obyekt,
          `Rasxot ${rxr.id}${rxr.blok ? ' | ' + rxr.blok + (rxr.qavat ? '/' + rxr.qavat : '') : ''}`,
          rxr.blok || null, rxr.qavat || null, finalIshTuri, prorabLogin]);
      jurnalIds.push(jrnId);
    }

    const updRes = await client.query(`
      UPDATE rasxot_requests SET status = 'approved', prorab_login = $1, prorab_at = NOW(),
        jurnal_ids = $2::jsonb
      WHERE id = $3 RETURNING *
    `, [prorabLogin, JSON.stringify(jurnalIds), id]);

    await client.query('COMMIT');
    return updRes.rows[0];
  } catch (e) {
    await client.query('ROLLBACK');
    throw e;
  } finally {
    client.release();
  }
}

async function rejectRasxotRequest(id, prorabLogin, reason) {
  const res = await query(`
    UPDATE rasxot_requests SET status = 'rejected', prorab_login = $1, prorab_at = NOW(),
      reject_reason = $2
    WHERE id = $3 AND status = 'pending' RETURNING *
  `, [prorabLogin || '', reason || '', id]);
  if (!res.rows[0]) throw new Error('Rasxot topilmadi yoki allaqachon jarayonlangan');
  return res.rows[0];
}

async function resetOperationalData() {
  const tables = [
    'rasxot_requests', 'brigades', 'brigade_payments', 'abyom', 'bank_entries', 'nakladnoy_items',
    'nakladnoy', 'zayavka', 'inventarizatsiya', 'inv_links',
    'transfers', 'payments', 'debtors', 'creditors', 'history', 'jurnal',
    'firms', 'katalog',
  ];
  const deleted = {};
  for (const table of tables) {
    try {
      const res = await query(`DELETE FROM ${table}`);
      deleted[table] = res.rowCount;
    } catch (e) {
      deleted[table] = `xato: ${e.message}`;
    }
  }
  return deleted;
}

async function createBrigadePayment(data) {
  const id = uid('PAY');
  const res = await query(`
    INSERT INTO brigade_payments (id, brigada_id, brigada_name, obyekt, blok, qavat, tur, summa, sana, izoh, image_url, operator, created_at)
    VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, NOW()) RETURNING *
  `, [id, data.brigada_id || null, clean(data.brigada_name || ''), data.obyekt || '', data.blok || null, data.qavat || null,
      data.tur || 'oylik', Number(data.summa) || 0, data.sana || '', data.izoh || '', data.image_url || null, data.operator || '']);
  return res.rows[0];
}

async function getBrigadePayments(filter) {
  let sql = 'SELECT * FROM brigade_payments';
  const params = []; const conds = [];
  if (filter && filter.brigada_id) { conds.push(`brigada_id = $${params.length+1}`); params.push(filter.brigada_id); }
  if (filter && filter.obyekt && filter.obyekt !== 'Barchasi') { conds.push(`obyekt = $${params.length+1}`); params.push(filter.obyekt); }
  if (filter && filter.tur) { conds.push(`tur = $${params.length+1}`); params.push(filter.tur); }
  if (filter && filter.dan) { conds.push(`sana >= $${params.length+1}`); params.push(filter.dan); }
  if (filter && filter.gacha) { conds.push(`sana <= $${params.length+1}`); params.push(filter.gacha); }
  if (conds.length) sql += ' WHERE ' + conds.join(' AND ');
  sql += ' ORDER BY created_at DESC';
  const res = await query(sql, params);
  return res.rows;
}

async function updateBrigadePayment(id, data) {
  const fields = []; const params = []; let i = 1;
  const allowed = ['brigada_id', 'brigada_name', 'obyekt', 'blok', 'qavat', 'tur', 'summa', 'sana', 'izoh', 'image_url'];
  for (const key of allowed) {
    if (data[key] !== undefined) {
      fields.push(`${key} = $${i++}`);
      params.push(key === 'summa' ? (Number(data[key]) || 0) : data[key]);
    }
  }
  if (!fields.length) return getBrigadePayments({}).then(rows => rows.find(r => r.id === id));
  params.push(id);
  const res = await query(`UPDATE brigade_payments SET ${fields.join(', ')} WHERE id = $${i} RETURNING *`, params);
  return res.rows[0];
}

async function deleteBrigadePayment(id) {
  await query('DELETE FROM brigade_payments WHERE id = $1', [id]);
}

// ───────────── ABYOM (bajarilgan ishlar dalolatnomasi) ─────────────

async function createAbyom(data) {
  const id = uid('AVG');
  const qr_token = require('crypto').randomBytes(12).toString('hex');
  const lines = Array.isArray(data.lines) ? data.lines : [];
  const jIds = Array.isArray(data.jurnal_ids) ? data.jurnal_ids : [];
  const res = await query(`
    INSERT INTO abyom (id, brigada_id, brigada_name, obyekt, lines, izoh, image_url, jami_summa, paid_summa, status, qr_token, created_by, jurnal_ids, created_at, updated_at)
    VALUES ($1, $2, $3, $4, $5::jsonb, $6, $7, $8, 0, 'pending', $9, $10, $11::jsonb, NOW(), NOW())
    RETURNING *
  `, [id, data.brigada_id || null, clean(data.brigada_name || ''), data.obyekt || '',
      JSON.stringify(lines), data.izoh || '', data.image_url || null, Number(data.jami_summa) || 0,
      qr_token, data.created_by || '', JSON.stringify(jIds)]);
  return res.rows[0];
}

async function getAbyomList(filter) {
  let sql = 'SELECT * FROM abyom';
  const params = []; const conds = [];
  if (filter && filter.status) { conds.push(`status = $${params.length+1}`); params.push(filter.status); }
  if (filter && filter.brigada_id) { conds.push(`brigada_id = $${params.length+1}`); params.push(filter.brigada_id); }
  if (filter && filter.obyekt && filter.obyekt !== 'Barchasi') { conds.push(`obyekt = $${params.length+1}`); params.push(filter.obyekt); }
  if (conds.length) sql += ' WHERE ' + conds.join(' AND ');
  sql += ' ORDER BY created_at DESC';
  const res = await query(sql, params);
  return res.rows;
}

async function getAbyomById(id) {
  const res = await query('SELECT * FROM abyom WHERE id = $1', [id]);
  return res.rows[0] || null;
}

async function getAbyomByQr(qrToken) {
  const res = await query('SELECT * FROM abyom WHERE qr_token = $1', [qrToken]);
  return res.rows[0] || null;
}

async function approveAbyom(id, prorabLogin) {
  const client = await pool.connect();
  try {
    await setSearchPath(client);
    await client.query('BEGIN');

    const avgRes = await client.query('SELECT jurnal_ids FROM abyom WHERE id = $1 FOR UPDATE', [id]);
    const avg = avgRes.rows[0];
    const jIds = avg ? (Array.isArray(avg.jurnal_ids) ? avg.jurnal_ids :
      (typeof avg.jurnal_ids === 'string' ? JSON.parse(avg.jurnal_ids || '[]') : [])) : [];

    const res = await client.query(`
      UPDATE abyom SET status = 'jarayonda', prorab_login = $1, prorab_at = NOW(), updated_at = NOW()
      WHERE id = $2 AND status = 'pending' RETURNING *
    `, [prorabLogin || '', id]);
    if (!res.rows[0]) throw new Error('Abyom topilmadi yoki allaqachon jarayonlangan');

    // Jurnal entry'larni bloklash — status yangilash bilan bitta transaction'da
    if (jIds.length) {
      await client.query(`UPDATE jurnal SET abyom_id = $1 WHERE id = ANY($2::text[]) AND abyom_id IS NULL`, [id, jIds]);
    }

    await client.query('COMMIT');
    return res.rows[0];
  } catch (e) {
    await client.query('ROLLBACK');
    throw e;
  } finally {
    client.release();
  }
}

async function rejectAbyom(id, prorabLogin, reason) {
  const res = await query(`
    UPDATE abyom SET status = 'rejected', prorab_login = $1, prorab_at = NOW(), reject_reason = $2, updated_at = NOW()
    WHERE id = $3 AND status = 'pending' RETURNING *
  `, [prorabLogin || '', reason || '', id]);
  if (!res.rows[0]) throw new Error('Abyom topilmadi yoki allaqachon jarayonlangan');
  return res.rows[0];
}

// Kassa to'lovi: brigade_payments ga yozadi va abyom paid_summa/status ni yangilaydi
async function payAbyom(id, amount, operator) {
  const avg = await getAbyomById(id);
  if (!avg) throw new Error('Abyom topilmadi');
  if (avg.status !== 'jarayonda') throw new Error('Faqat tasdiqlangan (jarayondagi) abyomga to\'lov mumkin');
  const amt = Number(amount) || 0;
  if (amt <= 0) throw new Error('To\'lov summasi noto\'g\'ri');
  const already = Number(avg.paid_summa) || 0;
  const jami = Number(avg.jami_summa) || 0;
  const newPaid = already + amt;
  // Ortiqcha to'lovni bloklash (butun so'm bo'yicha taqqoslash)
  if (Math.round(newPaid) > Math.round(jami)) {
    throw new Error(`Ortiqcha to'lov: qoldiq ${Math.round(jami - already).toLocaleString('uz-UZ')} so'm`);
  }

  // brigade_payments ga avans yozamiz (blok/qavat: bitta line bo'lsa o'shandan)
  const lines = Array.isArray(avg.lines) ? avg.lines : [];
  const oneLine = lines.length === 1 ? lines[0] : null;
  await createBrigadePayment({
    brigada_id: avg.brigada_id, brigada_name: avg.brigada_name, obyekt: avg.obyekt,
    blok: oneLine ? oneLine.blok : null, qavat: oneLine ? oneLine.qavat : null,
    tur: 'avans', summa: amt, sana: dateUz(),
    izoh: `Abyom ${avg.id} to'lovi`, operator: operator || ''
  });
  // avans yozuviga abyom_id ni bog'laymiz (oxirgi yozuv)
  try { await query(`UPDATE brigade_payments SET abyom_id = $1 WHERE id = (SELECT id FROM brigade_payments WHERE brigada_id = $2 AND abyom_id IS NULL ORDER BY created_at DESC LIMIT 1)`, [avg.id, avg.brigada_id]); } catch(e) {}

  const newStatus = Math.round(newPaid) >= Math.round(jami) ? 'yopildi' : 'jarayonda';
  const res = await query(`
    UPDATE abyom SET paid_summa = $1, status = $2, updated_at = NOW() WHERE id = $3 RETURNING *
  `, [newPaid, newStatus, id]);
  return res.rows[0];
}

async function updateAbyom(id, data) {
  const fields = [], p = [];
  for (const k of ['obyekt','izoh','image_url']) {
    if (data[k] !== undefined) { p.push(data[k]); fields.push(`${k}=$${p.length}`); }
  }
  if (data.lines !== undefined) { p.push(JSON.stringify(Array.isArray(data.lines)?data.lines:[])); fields.push(`lines=$${p.length}::jsonb`); }
  if (data.jami_summa !== undefined) { p.push(Number(data.jami_summa)||0); fields.push(`jami_summa=$${p.length}`); }
  if (data.jurnal_ids !== undefined) { p.push(JSON.stringify(Array.isArray(data.jurnal_ids)?data.jurnal_ids:[])); fields.push(`jurnal_ids=$${p.length}::jsonb`); }
  if (!fields.length) return getAbyomById(id);
  fields.push('updated_at=NOW()'); p.push(id);
  const res = await query(`UPDATE abyom SET ${fields.join(',')} WHERE id=$${p.length} AND status='pending' RETURNING *`, p);
  if (!res.rows[0]) throw new Error('Abyom topilmadi yoki faqat pending holatida tahrirlash mumkin');
  return res.rows[0];
}
async function hardDeleteAbyom(id) {
  const res = await query(`DELETE FROM abyom WHERE id=$1 AND status='pending' RETURNING id`, [id]);
  if (!res.rows[0]) throw new Error('Abyom topilmadi yoki o\'chirib bo\'lmaydi');
}

// ─── ISHCHILAR (oylik xodimlar) ───
async function getIshchilar(filter = {}) {
  let sql = 'SELECT * FROM ishchilar WHERE active = true';
  const p = [];
  if (filter.obyekt) { sql += ` AND obyekt=$${p.length+1}`; p.push(filter.obyekt); }
  sql += ' ORDER BY name';
  return (await query(sql, p)).rows;
}
async function getIshchiById(id) {
  return (await query('SELECT * FROM ishchilar WHERE id=$1', [id])).rows[0] || null;
}
async function createIshchi(data) {
  const id = uid('ISH');
  return (await query(
    'INSERT INTO ishchilar (id,name,phone,obyekt,oylik,active,created_at,updated_at) VALUES ($1,$2,$3,$4,$5,true,NOW(),NOW()) RETURNING *',
    [id, data.name||'', data.phone||'', data.obyekt||'', Number(data.oylik)||0]
  )).rows[0];
}
async function updateIshchi(id, data) {
  const fields = [], p = [];
  for (const k of ['name','phone','obyekt']) {
    if (data[k] !== undefined) { p.push(data[k]); fields.push(`${k}=$${p.length}`); }
  }
  if (data.oylik !== undefined) { p.push(Number(data.oylik)||0); fields.push(`oylik=$${p.length}`); }
  if (data.active !== undefined) { p.push(data.active); fields.push(`active=$${p.length}`); }
  if (!fields.length) return getIshchiById(id);
  fields.push('updated_at=NOW()'); p.push(id);
  return (await query(`UPDATE ishchilar SET ${fields.join(',')} WHERE id=$${p.length} RETURNING *`, p)).rows[0];
}
async function deleteIshchi(id) {
  await query('UPDATE ishchilar SET active=false,updated_at=NOW() WHERE id=$1', [id]);
}

async function getIshchiPayments(filter = {}) {
  let sql = 'SELECT * FROM ishchi_payments WHERE 1=1';
  const p = [];
  if (filter.ishchi_id) { sql += ` AND ishchi_id=$${p.length+1}`; p.push(filter.ishchi_id); }
  if (filter.month_year) { sql += ` AND month_year=$${p.length+1}`; p.push(filter.month_year); }
  sql += ' ORDER BY created_at DESC';
  return (await query(sql, p)).rows;
}
async function createIshchiPayment(data) {
  const id = uid('IPY');
  return (await query(
    'INSERT INTO ishchi_payments (id,ishchi_id,ishchi_name,obyekt,blok,qavat,tur,summa,sana,month_year,izoh,image_url,created_at) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,NOW()) RETURNING *',
    [id, data.ishchi_id||null, data.ishchi_name||'', data.obyekt||'', data.blok||null, data.qavat||null,
     data.tur||'avans', Number(data.summa)||0, data.sana||null, data.month_year||null, data.izoh||'', data.image_url||null]
  )).rows[0];
}
async function updateIshchiPayment(id, data) {
  const fields = [], p = [];
  for (const k of ['tur','sana','month_year','izoh','image_url','obyekt','blok','qavat','ishchi_name']) {
    if (data[k] !== undefined) { p.push(data[k]); fields.push(`${k}=$${p.length}`); }
  }
  if (data.summa !== undefined) { p.push(Number(data.summa)||0); fields.push(`summa=$${p.length}`); }
  if (!fields.length) return;
  p.push(id);
  return (await query(`UPDATE ishchi_payments SET ${fields.join(',')} WHERE id=$${p.length} RETURNING *`, p)).rows[0];
}
async function deleteIshchiPayment(id) {
  await query('DELETE FROM ishchi_payments WHERE id=$1', [id]);
}

module.exports = { getBrigades, getBrigadeById, getBrigadeByToken, ensureBrigadeToken, upsertBrigade, deleteBrigade, getRasxotRequests, getRasxotById, createRasxotRequest, approveRasxotRequest, rejectRasxotRequest, resetOperationalData, createBrigadePayment, getBrigadePayments, updateBrigadePayment, deleteBrigadePayment, createAbyom, getAbyomList, getAbyomById, getAbyomByQr, approveAbyom, rejectAbyom, payAbyom, updateAbyom, hardDeleteAbyom, getIshchilar, getIshchiById, createIshchi, updateIshchi, deleteIshchi, getIshchiPayments, createIshchiPayment, updateIshchiPayment, deleteIshchiPayment };
