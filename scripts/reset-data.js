/**
 * scripts/reset-data.js — Ma'lumotlarni tozalash (lokal kompyuterda yoki serverda).
 *
 * ⚠️  O'chirilgan ma'lumot qaytarib bo'lmaydi! Foydalanuvchilar va obyektlar saqlanadi.
 *
 * ── HAMMASINI tozalash ──
 *     node scripts/reset-data.js TASDIQLASH
 *
 * ── FAQAT ba'zilarini tozalash (--only) ──
 *     node scripts/reset-data.js --only=jurnal TASDIQLASH
 *     node scripts/reset-data.js --only=jurnal,bank,katalog TASDIQLASH
 *
 * Mavjud nomlar (--only uchun):
 *     jurnal, tarix, katalog, firma, bank, tolov, debitor, kreditor,
 *     transfer, zayavka, nakladnoy, inventar, rasxot, brigada, abyom
 *
 * Serverda (Docker):  oldiga "docker compose exec app " qo'shing:
 *     docker compose exec app node scripts/reset-data.js --only=jurnal TASDIQLASH
 */
require('dotenv').config();
const store = require('../store');

// Mantiqiy nom → o'chiriladigan jadvallar (FK tartibi: bola jadval avval)
const GROUPS = {
  jurnal:    ['jurnal'],
  tarix:     ['history'],
  katalog:   ['katalog'],
  firma:     ['firms'],
  bank:      ['bank_entries'],
  tolov:     ['payments'],
  debitor:   ['debtors'],
  kreditor:  ['creditors'],
  transfer:  ['transfers'],
  zayavka:   ['zayavka'],
  nakladnoy: ['nakladnoy_items', 'nakladnoy'],
  inventar:  ['inv_links', 'inventarizatsiya'],
  rasxot:    ['rasxot_requests'],
  brigada:   ['brigade_payments', 'brigades'],
  abyom:     ['abyom'],
};

async function deleteTables(tables) {
  const deleted = {};
  for (const t of tables) {
    try {
      const res = await store.query(`DELETE FROM ${t}`);
      deleted[t] = res.rowCount;
    } catch (e) {
      deleted[t] = `xato: ${e.message}`;
    }
  }
  return deleted;
}

async function main() {
  const args = process.argv.slice(2);
  const confirm = args.includes('TASDIQLASH');
  const onlyArg = (args.find(a => a.startsWith('--only=')) || '').split('=')[1] || '';
  const schemaArg = (args.find(a => a.startsWith('--schema=')) || '').split('=')[1] || process.env.RESET_SCHEMA || '';

  // --only ni jadvallarga aylantiramiz
  let onlyTables = null;
  if (onlyArg) {
    onlyTables = [];
    for (const name of onlyArg.split(',').map(s => s.trim().toLowerCase()).filter(Boolean)) {
      if (!GROUPS[name]) {
        console.error(`❌ Noma'lum nom: "${name}". Mavjud: ${Object.keys(GROUPS).join(', ')}`);
        process.exit(1);
      }
      for (const t of GROUPS[name]) if (!onlyTables.includes(t)) onlyTables.push(t);
    }
  }

  const target = schemaArg || 'public';
  const nima = onlyTables ? onlyArg : 'HAMMASI (jurnal, katalog, firma, bank, ... )';

  if (!confirm) {
    console.log('\n⚠️  Bu ma\'lumotlarni butunlay o\'chiradi (qaytarib bo\'lmaydi):');
    console.log('   →', nima);
    console.log('   Saqlanadi: foydalanuvchilar va obyektlar.');
    console.log(`   Schema: "${target}"`);
    console.log('\nIshga tushirish uchun oxiriga TASDIQLASH qo\'shing:');
    console.log(`   node scripts/reset-data.js ${onlyArg ? `--only=${onlyArg} ` : ''}TASDIQLASH`);
    process.exit(1);
  }

  console.log(`\n🗑️  Tozalanmoqda (${target}): ${nima}`);
  const run = () => onlyTables ? deleteTables(onlyTables) : store.resetOperationalData();
  const result = schemaArg ? await store.withOrgContext(schemaArg, run) : await run();

  console.log('✅ Natija:');
  for (const [t, n] of Object.entries(result)) console.log(`   ${t}: ${n}`);
  process.exit(0);
}

main().catch(e => { console.error('❌ Xato:', e.message); process.exit(1); });
