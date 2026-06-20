const { query } = require('./ulanish');
const { uid, clean, dateUz } = require('./yordamchi');

async function getDebtors() {
  const res = await query('SELECT * FROM debtors ORDER BY created_at DESC');
  return res.rows;
}

async function addDebtor(entry) {
  const id = uid('DBT');
  const name = entry.name || entry.firma || '';
  const { phone, address, summa, izoh } = entry;
  const res = await query(`
    INSERT INTO debtors (id, name, phone, address, summa, izoh, created_at)
    VALUES ($1, $2, $3, $4, $5, $6, NOW())
    RETURNING *
  `, [id, name, phone || '', address || '', summa, izoh || '']);
  return res.rows[0];
}

async function updateDebtor(id, updates) {
  const fields = [];
  const values = [];
  let idx = 1;
  for (const [key, value] of Object.entries(updates)) {
    fields.push(`${key} = $${idx}`);
    values.push(value);
    idx++;
  }
  fields.push('updated_at = NOW()');
  values.push(id);
  const res = await query(`UPDATE debtors SET ${fields.join(', ')} WHERE id = $${idx} RETURNING *`, values);
  return res.rows[0];
}

async function getCreditors() {
  const res = await query('SELECT * FROM creditors ORDER BY created_at DESC');
  return res.rows;
}

async function addCreditor(entry) {
  const id = uid('CRD');
  const name = entry.name || entry.firma || '';
  const { phone, address, summa, izoh } = entry;
  const res = await query(`
    INSERT INTO creditors (id, name, phone, address, summa, izoh, created_at)
    VALUES ($1, $2, $3, $4, $5, $6, NOW())
    RETURNING *
  `, [id, name, phone || '', address || '', summa, izoh || '']);
  return res.rows[0];
}

async function updateCreditor(id, updates) {
  const fields = [];
  const values = [];
  let idx = 1;
  for (const [key, value] of Object.entries(updates)) {
    fields.push(`${key} = $${idx}`);
    values.push(value);
    idx++;
  }
  fields.push('updated_at = NOW()');
  values.push(id);
  const res = await query(`UPDATE creditors SET ${fields.join(', ')} WHERE id = $${idx} RETURNING *`, values);
  return res.rows[0];
}

async function getPayments() {
  const res = await query('SELECT * FROM payments ORDER BY created_at DESC');
  return res.rows;
}

async function addPayment(entry) {
  const id = uid('PAY');
  const tur = entry.tur || entry.type || '';
  const name = entry.name || entry.firma || '';
  const { sana, summa, izoh, operator } = entry;
  const res = await query(`
    INSERT INTO payments (id, sana, tur, name, summa, izoh, operator, created_at)
    VALUES ($1, $2, $3, $4, $5, $6, $7, NOW())
    RETURNING *
  `, [id, sana || dateUz(), tur, name, summa, izoh || '', operator]);
  return res.rows[0];
}

async function getBankEntries() {
  const res = await query('SELECT * FROM bank_entries ORDER BY sana DESC, created_at DESC');
  return res.rows;
}

async function addBankEntry(entry) {
  const id = uid('BNK');
  const { sana, doc_number, summa, info, kontragent, inn, tur, operator } = entry;
  const res = await query(`
    INSERT INTO bank_entries (id, sana, doc_number, summa, info, kontragent, inn, tur, operator, created_at)
    VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, NOW())
    RETURNING *
  `, [id, sana || '', doc_number || '', summa || 0, info || '', kontragent || '', inn || '', tur || 'debit', operator || '']);
  return res.rows[0];
}

async function checkBankEntryExists(doc_number, sana) {
  if (!doc_number) return false;
  const res = await query('SELECT id FROM bank_entries WHERE doc_number = $1 AND sana = $2 LIMIT 1', [doc_number, sana || '']);
  return res.rows.length > 0;
}

async function deleteBankEntry(id) {
  const res = await query('DELETE FROM bank_entries WHERE id = $1 RETURNING *', [id]);
  return res.rows[0];
}

async function updateBankEntry(id, updates) {
  const allowed = new Set(['sana', 'doc_number', 'summa', 'info', 'kontragent', 'inn', 'tur']);
  const fields = [];
  const values = [];
  let idx = 1;
  for (const [key, value] of Object.entries(updates || {})) {
    if (!allowed.has(key)) continue;
    fields.push(`${key} = $${idx}`);
    values.push(value);
    idx++;
  }
  if (fields.length === 0) {
    const cur = await query('SELECT * FROM bank_entries WHERE id = $1', [id]);
    return cur.rows[0];
  }
  values.push(id);
  const res = await query(`UPDATE bank_entries SET ${fields.join(', ')} WHERE id = $${idx} RETURNING *`, values);
  return res.rows[0];
}

async function getBankEntryJournalMatches(bankEntryId) {
  const bankRes = await query(`
    SELECT b.*, f.id AS firm_id, f.name AS firm_name
    FROM bank_entries b
    LEFT JOIN firms f
      ON NULLIF(TRIM(b.inn), '') IS NOT NULL
     AND TRIM(f.inn) = TRIM(b.inn)
    WHERE b.id = $1
    LIMIT 1
  `, [bankEntryId]);

  const entry = bankRes.rows[0];
  if (!entry) return null;

  if (!entry.firm_name) {
    return { entry, firm: null, journal: [] };
  }

  const journalRes = await query(`
    SELECT *
    FROM jurnal
    WHERE LOWER(TRIM(tomon)) = LOWER(TRIM($1))
    ORDER BY created_at DESC
  `, [entry.firm_name]);

  return {
    entry,
    firm: { id: entry.firm_id, name: entry.firm_name },
    journal: journalRes.rows
  };
}

module.exports = { getDebtors, addDebtor, updateDebtor, getCreditors, addCreditor, updateCreditor, getPayments, addPayment, getBankEntries, addBankEntry, checkBankEntryExists, deleteBankEntry, updateBankEntry, getBankEntryJournalMatches };
