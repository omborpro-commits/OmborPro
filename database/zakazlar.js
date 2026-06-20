const { query, pool } = require('./ulanish');
const { uid, strField, dateUz } = require('./yordamchi');

async function getZayavka(filter) {
  let sql = 'SELECT * FROM zayavka';
  const params = []; const conds = [];
  if (filter && filter.status) { conds.push(`status = $${params.length+1}`); params.push(filter.status); }
  if (filter && filter.obyekt && filter.obyekt !== 'Barchasi') { conds.push(`obyekt = $${params.length+1}`); params.push(filter.obyekt); }
  if (filter && filter.accepted === false) { conds.push('accepted_at IS NULL'); }
  if (filter && filter.accepted === true)  { conds.push('accepted_at IS NOT NULL'); }
  if (conds.length) sql += ' WHERE ' + conds.join(' AND ');
  sql += ' ORDER BY created_at DESC';
  const res = await query(sql, params);
  return res.rows;
}

async function addZayavka(entry) {
  const id = uid('ZYV');
  const mahsulot = strField(entry.mahsulot);
  const obyekt = strField(entry.obyekt);
  const tomon = strField(entry.tomon);
  const res = await query(`
    INSERT INTO zayavka (id, sana, mahsulot, miqdor, olv, obyekt, tomon, izoh, status, operator, image_path, batch_id, schot_id, schot_nomi, created_at)
    VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, NOW())
    RETURNING *
  `, [id, entry.sana || dateUz(), mahsulot, Number(entry.miqdor) || 0, entry.olv || '',
      obyekt, tomon, entry.izoh || '', entry.status || 'pending', entry.operator || '', entry.image_path || null,
      entry.batch_id || null, entry.schot_id || null, strField(entry.schot_nomi || '')]);
  return res.rows[0];
}

async function updateZayavka(id, updates) {
  const allowed = ['sana','mahsulot','miqdor','olv','obyekt','tomon','izoh','status','resolved_by','resolved_at','assigned_to','assigned_at','assignment_group','narx','accepted_by','accepted_at','kirim_id','image_path','schot_id','schot_nomi','yetkazish_sana'];
  const fields = []; const values = []; let idx = 1;
  for (const [k, v] of Object.entries(updates)) {
    if (!allowed.includes(k)) continue;
    fields.push(`${k} = $${idx}`);
    values.push(['mahsulot','obyekt','tomon','schot_nomi'].includes(k) ? strField(v) : v);
    idx++;
  }
  if (!fields.length) return null;
  fields.push('updated_at = NOW()');
  values.push(id);
  const res = await query(`UPDATE zayavka SET ${fields.join(', ')} WHERE id = $${idx} RETURNING *`, values);
  return res.rows[0];
}

async function setZayavkaStatus(id, status, by) {
  const res = await query(`
    UPDATE zayavka
    SET status = $1, resolved_by = $2, resolved_at = NOW(), updated_at = NOW()
    WHERE id = $3 RETURNING *
  `, [status, by || '', id]);
  return res.rows[0];
}

async function deleteZayavka(id) {
  await query('DELETE FROM zayavka WHERE id = $1', [id]);
}

async function getNakladnoyList(filter = {}) {
  let sql = 'SELECT * FROM nakladnoy';
  const params = []; const conds = [];
  if (filter.snabjenec_login) { conds.push(`snabjenec_login = $${params.length+1}`); params.push(filter.snabjenec_login); }
  if (filter.status) { conds.push(`status = $${params.length+1}`); params.push(filter.status); }
  if (filter.id) { conds.push(`id = $${params.length+1}`); params.push(filter.id); }
  if (conds.length) sql += ' WHERE ' + conds.join(' AND ');
  sql += ' ORDER BY created_at DESC';
  const res = await query(sql, params);
  return res.rows;
}

async function getNakladnoyById(id) {
  const res = await query('SELECT * FROM nakladnoy WHERE id = $1', [id]);
  return res.rows[0] || null;
}

async function getNakladnoyByToken(token) {
  if (!token) return null;
  const res = await query('SELECT * FROM nakladnoy WHERE postavshik_token = $1', [token]);
  return res.rows[0] || null;
}

async function getNakladnoyItems(nakladnoyId) {
  // Zayavka rasmini ham olib kelamiz (postavshik/skladchi ko'rishi uchun)
  const res = await query(`
    SELECT ni.*, z.image_path AS zayavka_image_path
    FROM nakladnoy_items ni
    LEFT JOIN zayavka z ON z.id = ni.zayavka_id
    WHERE ni.nakladnoy_id = $1
    ORDER BY ni.created_at
  `, [nakladnoyId]);
  return res.rows;
}

async function createNakladnoy(data) {
  const id = uid('NKL');
  const token = require('crypto').randomBytes(24).toString('hex');
  const qrPayload = `NKL:${id}:${token}`;
  const created_by = data.created_by || data.snabjenec_login || '';
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const ins = await client.query(`
      INSERT INTO nakladnoy (id, snabjenec_login, firma_id, firma_nomi, obyekt, postavshik_token, status, self_delivery, izoh, qr_payload, created_by, schot_nomi, schot_inn, created_at, updated_at)
      VALUES ($1,$2,$3,$4,$5,$6,'pending',$7,$8,$9,$10,$11,$12,NOW(),NOW())
      RETURNING *
    `, [id, data.snabjenec_login, data.firma_id || null, strField(data.firma_nomi), strField(data.obyekt || ''),
        token, !!data.self_delivery, data.izoh || '', qrPayload, created_by,
        strField(data.schot_nomi || ''), data.schot_inn || '']);
    const items = Array.isArray(data.items) ? data.items : [];
    for (const it of items) {
      const itemId = uid('NIT');
      await client.query(`
        INSERT INTO nakladnoy_items (id, nakladnoy_id, zayavka_id, mahsulot, miqdor, olv, obyekt, izoh, created_at)
        VALUES ($1,$2,$3,$4,$5,$6,$7,$8,NOW())
      `, [itemId, id, it.zayavka_id || null, strField(it.mahsulot), Number(it.miqdor) || 0,
          it.olv || '', strField(it.obyekt || ''), it.izoh || '']);
    }
    await client.query('COMMIT');
    return ins.rows[0];
  } catch (e) {
    await client.query('ROLLBACK');
    throw e;
  } finally {
    client.release();
  }
}

async function confirmNakladnoyByPostavshik(token, itemsUpdate) {
  const nkl = await getNakladnoyByToken(token);
  if (!nkl) throw new Error('Nakladnoy topilmadi');
  if (nkl.status !== 'pending') throw new Error('Bu nakladnoy allaqachon tasdiqlangan');

  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    let total = 0;
    for (const upd of (itemsUpdate || [])) {
      const narx = Number(upd.narx) || 0;
      const miqdorRow = await client.query('SELECT miqdor FROM nakladnoy_items WHERE id = $1 AND nakladnoy_id = $2', [upd.id, nkl.id]);
      if (!miqdorRow.rows[0]) continue;
      const miqdor = upd.miqdor != null && upd.miqdor !== '' ? Number(upd.miqdor) : Number(miqdorRow.rows[0].miqdor) || 0;
      const summa = narx * miqdor;
      total += summa;
      await client.query(`
        UPDATE nakladnoy_items SET narx = $1, miqdor = $2, summa = $3
        WHERE id = $4 AND nakladnoy_id = $5
      `, [narx, miqdor, summa, upd.id, nkl.id]);
    }
    const upd = await client.query(`
      UPDATE nakladnoy SET status = 'confirmed', total_summa = $1, confirmed_at = NOW(), updated_at = NOW()
      WHERE id = $2 RETURNING *
    `, [total, nkl.id]);
    await client.query('COMMIT');
    return upd.rows[0];
  } catch (e) {
    await client.query('ROLLBACK');
    throw e;
  } finally {
    client.release();
  }
}

async function acceptNakladnoyBySkladchi(id, acceptedBy, photoUrl) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const nklRes = await client.query('SELECT * FROM nakladnoy WHERE id = $1 FOR UPDATE', [id]);
    const nkl = nklRes.rows[0];
    if (!nkl) throw new Error('Nakladnoy topilmadi');
    if (nkl.accepted_at) throw new Error('Nakladnoy allaqachon qabul qilingan');

    const itemsRes = await client.query('SELECT * FROM nakladnoy_items WHERE nakladnoy_id = $1 ORDER BY created_at', [id]);
    const items = itemsRes.rows;
    if (!items.length) throw new Error('Nakladnoy ichida mahsulot yoq');

    const createdJurnalIds = [];
    const tempImagePaths = [];  // kirim bo'lgan zayavkalarning vaqtinchalik rasmlari (route o'chiradi)
    const skipped = [];         // admin tomonidan allaqachon qabul qilingan zayavkalar
    for (const item of items) {
      // Ikki marta kirimni oldini olish: zayavka admin paneldan allaqachon qabul qilingan bo'lsa o'tkazib yuboramiz
      if (item.zayavka_id) {
        const chk = await client.query('SELECT accepted_at FROM zayavka WHERE id = $1', [item.zayavka_id]);
        if (chk.rows[0] && chk.rows[0].accepted_at) { skipped.push(item.mahsulot); continue; }
      }
      const jurnalId = uid('JRN');
      const mahsulot = strField(item.mahsulot);
      const obyekt = strField(item.obyekt || nkl.obyekt || '');
      const tomon = strField(nkl.firma_nomi || '');
      const miqdor = Number(item.miqdor) || 0;
      const narx = Number(item.narx) || 0;
      const summa = Number(item.summa) || +(miqdor * narx).toFixed(2);
      await client.query(`
        INSERT INTO jurnal (id, sana, tur, mahsulot, miqdor, narx, summa, tomon, obyekt, izoh, operator, nakladnoy_id, nakladnoy_no, nakladnoy_img, created_at)
        VALUES ($1, $2, 'Kirim', $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, NOW())
      `, [jurnalId, dateUz(), mahsulot, miqdor, narx, summa, tomon, obyekt, `Nakladnoy: ${nkl.id}`, acceptedBy || '', nkl.id, nkl.id, photoUrl || null]);
      createdJurnalIds.push(jurnalId);

      if (item.zayavka_id) {
        const zRes = await client.query(`
          UPDATE zayavka
          SET accepted_by = $1, accepted_at = NOW(), kirim_id = $2, updated_at = NOW()
          WHERE id = $3 RETURNING image_path
        `, [acceptedBy || '', jurnalId, item.zayavka_id]);
        const imgPath = zRes.rows[0] && zRes.rows[0].image_path;
        if (imgPath) tempImagePaths.push(imgPath);
      }
    }

    const updRes = await client.query(`
      UPDATE nakladnoy
      SET status = 'accepted', accepted_by = $1, accepted_at = NOW(),
          photo_url = COALESCE($2, photo_url), updated_at = NOW()
      WHERE id = $3 RETURNING *
    `, [acceptedBy || '', photoUrl || null, id]);

    await client.query('COMMIT');
    return { ...updRes.rows[0], jurnal_ids: createdJurnalIds, temp_image_paths: tempImagePaths, skipped };
  } catch (e) {
    await client.query('ROLLBACK');
    throw e;
  } finally {
    client.release();
  }
}

async function updateNakladnoyPhoto(id, photoUrl) {
  const res = await query('UPDATE nakladnoy SET photo_url = $1, updated_at = NOW() WHERE id = $2 RETURNING *', [photoUrl, id]);
  return res.rows[0] || null;
}

async function deleteNakladnoy(id) {
  await query('DELETE FROM nakladnoy WHERE id = $1', [id]);
}

module.exports = { getZayavka, addZayavka, updateZayavka, setZayavkaStatus, deleteZayavka, getNakladnoyList, getNakladnoyById, getNakladnoyByToken, getNakladnoyItems, createNakladnoy, confirmNakladnoyByPostavshik, acceptNakladnoyBySkladchi, updateNakladnoyPhoto, deleteNakladnoy };
