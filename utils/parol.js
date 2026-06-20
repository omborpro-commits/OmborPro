/**
 * Parol xavfsizligi — bcrypt hashlash va tekshirish
 *
 * Orqaga moslik: eski ochiq-matnli parollar ham ishlaydi. To'g'ri kelganda
 * avtomatik hashlab qo'yiladi (lazy migration) — onMigrate callback orqali.
 */
const bcrypt = require('bcryptjs');

const ROUNDS = 10;

// Berilgan qiymat bcrypt hash ($2a / $2b / $2y ...) bo'lsa true
function hashlangan(value) {
  return typeof value === 'string' && /^\$2[aby]?\$/.test(value);
}

// Ochiq-matn parolni hashlaydi
async function hashParol(plain) {
  return bcrypt.hash(String(plain == null ? '' : plain), ROUNDS);
}

/**
 * Parolni tekshiradi.
 * @param {string} kiritilgan - foydalanuvchi kiritgan parol
 * @param {string} stored     - bazadagi qiymat (hash yoki eski ochiq-matn)
 * @param {function} [onMigrate] - ochiq-matn to'g'ri kelsa chaqiriladi: (yangiHash) => Promise
 * @returns {Promise<boolean>}
 */
async function parolTekshir(kiritilgan, stored, onMigrate) {
  const k = String(kiritilgan == null ? '' : kiritilgan);
  const s = String(stored == null ? '' : stored);
  if (!s) return false; // parol o'rnatilmagan

  if (hashlangan(s)) {
    return bcrypt.compare(k, s);
  }

  // Eski ochiq-matn — to'g'ridan-to'g'ri taqqoslab, keyin hashlab qo'yamiz
  const ok = k === s;
  if (ok && typeof onMigrate === 'function') {
    try {
      await onMigrate(await hashParol(k));
    } catch (e) {
      // Migratsiya xatosi login jarayonini buzmasligi kerak
    }
  }
  return ok;
}

module.exports = { hashlangan, hashParol, parolTekshir };
