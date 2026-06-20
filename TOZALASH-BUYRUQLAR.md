# 🗑️ Ma'lumotlarni tozalash buyruqlari (faqat o'zim uchun)

> ⚠️ Bu buyruqlar ma'lumotni **butunlay o'chiradi, qaytarib bo'lmaydi.**
> Ishlatishdan oldin backup oling (eng pastda).
> **Foydalanuvchilar va obyektlar** bu buyruqlarda o'chmaydi.

Har bir bo'limda 2 ko'rinish bor:
- **Serverda (Docker):** keyin, ilova serverga chiqqach ishlaydi
- **SQL:** psql ichida yoki istalgan SQL oynasida

Baza nomi: `omborpro` · foydalanuvchi: `postgres`

---

## 💻 HOZIR — o'z kompyuterimda (eng oson yo'l)

Ilova hozir kompyuteringizda ishlayapti. `docker ...` buyruqlari hali **ishlamaydi** (ular keyin, serverda). Kompyuterda **Node skript** ishlatiladi — parolni `.env` dan o'zi oladi.

1. **PowerShell** oching va loyiha papkasiga kiring:
   ```
   cd "C:\Users\jamol\Desktop\code\OmborPro-Server-main\OmborPro4.3"
   ```
2. Tozalash buyrug'ini yozing:

   **Faqat bittasini** (masalan jurnal):
   ```
   node scripts/reset-data.js --only=jurnal TASDIQLASH
   ```
   **Bir nechtasini** birga:
   ```
   node scripts/reset-data.js --only=jurnal,bank,katalog TASDIQLASH
   ```
   **Hammasini** (noldan boshlash):
   ```
   node scripts/reset-data.js TASDIQLASH
   ```

> 💡 `TASDIQLASH` so'zini yozmasangiz — hech narsa o'chmaydi, faqat nima o'chishini ko'rsatadi (xavfsiz tekshirish).

**`--only=` uchun nomlar:**
`jurnal`, `tarix`, `katalog`, `firma`, `bank`, `tolov`, `debitor`, `kreditor`, `transfer`, `zayavka`, `nakladnoy`, `inventar`, `rasxot`, `brigada`, `abyom`

> ℹ️ Skript FK (bog'liqlik) tartibini o'zi to'g'rilaydi — masalan `--only=nakladnoy` avtomatik avval `nakladnoy_items`, keyin `nakladnoy` ni o'chiradi.

---

## 📜 Jurnal (kirim / chiqim yozuvlari)
```
docker compose exec db psql -U postgres -d omborpro -c "DELETE FROM jurnal;"
```
SQL: `DELETE FROM jurnal;`

## 🕓 Tarix (jurnal o'zgarishlar tarixi)
```
docker compose exec db psql -U postgres -d omborpro -c "DELETE FROM history;"
```
SQL: `DELETE FROM history;`

## 📦 Mahsulotlar katalogi
```
docker compose exec db psql -U postgres -d omborpro -c "DELETE FROM katalog;"
```
SQL: `DELETE FROM katalog;`

## 🏢 Firmalar (kontragentlar)
```
docker compose exec db psql -U postgres -d omborpro -c "DELETE FROM firms;"
```
SQL: `DELETE FROM firms;`

## 🏦 Bank (import qilingan vipiska)
```
docker compose exec db psql -U postgres -d omborpro -c "DELETE FROM bank_entries;"
```
SQL: `DELETE FROM bank_entries;`

## 💸 To'lovlar
```
docker compose exec db psql -U postgres -d omborpro -c "DELETE FROM payments;"
```
SQL: `DELETE FROM payments;`

## 🔻 Debitorlar
```
docker compose exec db psql -U postgres -d omborpro -c "DELETE FROM debtors;"
```
SQL: `DELETE FROM debtors;`

## 🔺 Kreditorlar
```
docker compose exec db psql -U postgres -d omborpro -c "DELETE FROM creditors;"
```
SQL: `DELETE FROM creditors;`

## 🔄 Transferlar
```
docker compose exec db psql -U postgres -d omborpro -c "DELETE FROM transfers;"
```
SQL: `DELETE FROM transfers;`

## 📋 Zayavkalar
```
docker compose exec db psql -U postgres -d omborpro -c "DELETE FROM zayavka;"
```
SQL: `DELETE FROM zayavka;`

## 📄 Nakladnoylar  (avval items, keyin asosiy — FK tartibi muhim!)
```
docker compose exec db psql -U postgres -d omborpro -c "DELETE FROM nakladnoy_items; DELETE FROM nakladnoy;"
```
SQL:
```sql
DELETE FROM nakladnoy_items;
DELETE FROM nakladnoy;
```

## 📊 Inventarizatsiya  (avval inv_links, keyin asosiy)
```
docker compose exec db psql -U postgres -d omborpro -c "DELETE FROM inv_links; DELETE FROM inventarizatsiya;"
```
SQL:
```sql
DELETE FROM inv_links;
DELETE FROM inventarizatsiya;
```

## 🧾 Rasxot so'rovlari
```
docker compose exec db psql -U postgres -d omborpro -c "DELETE FROM rasxot_requests;"
```
SQL: `DELETE FROM rasxot_requests;`

## 👷 Brigadalar  (avval to'lovlari, keyin brigadalar)
```
docker compose exec db psql -U postgres -d omborpro -c "DELETE FROM brigade_payments; DELETE FROM brigades;"
```
SQL:
```sql
DELETE FROM brigade_payments;
DELETE FROM brigades;
```

## 🧱 Abyom
```
docker compose exec db psql -U postgres -d omborpro -c "DELETE FROM abyom;"
```
SQL: `DELETE FROM abyom;`

---

## 🔁 HAMMASINI birato'la tozalash (noldan boshlash)
FK tartibi avtomatik to'g'ri bo'lishi uchun tayyor skript orqali:
```
docker compose exec app node scripts/reset-data.js TASDIQLASH
```
Lokal (kompyuterda):
```
node scripts/reset-data.js TASDIQLASH
```

---

## 💾 Avval BACKUP olish (tavsiya etiladi!)
Kompyuterda (PowerShell — PostgreSQL versiyangizga qarab `16` ni o'zgartiring):
```
& "C:\Program Files\PostgreSQL\16\bin\pg_dump.exe" -U postgres -h localhost -d omborpro -Fc -f backup.dump
```
Tiklash:
```
& "C:\Program Files\PostgreSQL\16\bin\pg_restore.exe" -U postgres -h localhost -d omborpro --clean --if-exists backup.dump
```

Serverda:
```
docker compose exec db pg_dump -U postgres -Fc omborpro > backup_$(date +%F).dump
```
Tiklash (agar xato bo'lsa):
```
docker compose cp backup_2026-06-17.dump db:/tmp/b.dump
docker compose exec db pg_restore -U postgres -d omborpro --clean --if-exists /tmp/b.dump
```

---

### ℹ️ Eslatma — FK (bog'liqlik) xatosi
Agar `DELETE FROM ...` da `violates foreign key constraint` xatosi chiqsa,
demak boshqa jadval bu jadvalga bog'langan — avval o'sha bog'liq jadvalni tozalang
(masalan `nakladnoy` dan oldin `nakladnoy_items`). Yuqorida shunday jadvallar
juftlab berilgan. Eng ishonchlisi — "HAMMASINI tozalash" skripti, u tartibni o'zi to'g'rilaydi.
