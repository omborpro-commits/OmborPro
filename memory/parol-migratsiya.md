---
name: parol-migratsiya
description: Parollar bcrypt bilan hashlandi; deploy'dan keyin migratsiya skripti
metadata:
  type: project
---

Parollar endi `bcryptjs` bilan hashlanadi (`utils/parol.js` — `hashlangan`/`hashParol`/`parolTekshir`). Barcha login/parol tekshiruvlari `parolTekshir`'ga o'tkazilgan (auth.js, worker/kassir/boshliq/prorab/skladchi.js).

**Why:** ilgari parollar ochiq matnda saqlanardi (`user.pass !== password`), bazaga kira olgan kishi hammasini ko'rardi.

**How to apply:** Deploy'dan keyin bir marta `node migrate-passwords.js` ishga tushirish mumkin (public.users dagi ochiq-matn parollarni hashlaydi). Majburiy emas — `parolTekshir` ichida lazy migration bor: birinchi muvaffaqiyatli login'da parol avtomatik hashlanadi. `upsertUser` yangi parolni avtomatik hashlaydi.
