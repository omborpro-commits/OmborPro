/**
 * migrate-passwords.js — bir martalik parol migratsiyasi
 *
 * public.users dagi $2 bilan boshlanmaydigan (ochiq-matn) barcha parollarni
 * bcrypt bilan hashlaydi. Allaqachon hashlangan parollarga tegmaydi.
 *
 * Ishlatish:  node migrate-passwords.js
 *
 * Xavfsiz: idempotent — qayta-qayta ishga tushirsa ham hashlangan parollarni
 * qayta hashlamaydi, eski loginlar ishlashda davom etadi (lazy migration ham bor).
 */
require('dotenv').config();
const bcrypt = require('bcryptjs');
const { pool } = require('./database/ulanish');

const HASH_RE = /^\$2[aby]?\$/;

async function main() {
  const { rows } = await pool.query('SELECT login, pass FROM public.users');
  let hashed = 0, skipped = 0;

  for (const u of rows) {
    const p = u.pass || '';
    if (!p) { skipped++; continue; }                 // parol yo'q
    if (HASH_RE.test(p)) { skipped++; continue; }     // allaqachon hash

    const h = await bcrypt.hash(p, 10);
    await pool.query(
      'UPDATE public.users SET pass = $1, updated_at = NOW() WHERE login = $2',
      [h, u.login]
    );
    hashed++;
    console.log(`  ✓ ${u.login} — hashlandi`);
  }

  console.log(`\nTayyor: ${hashed} ta parol hashlandi, ${skipped} ta o'tkazib yuborildi (allaqachon hash / bo'sh).`);
  await pool.end();
}

main().catch((e) => {
  console.error('Migratsiya xatosi:', e.message);
  process.exit(1);
});
