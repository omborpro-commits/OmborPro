# OmborPro 4.3 — To'liq Texnik Hujjat

Qurilish kompaniyalari uchun ombor boshqaruv tizimi.  
Stack: **Node.js · Express · PostgreSQL · JWT · Telegram Bot · Capacitor (mobile)**

---

## Ishga tushirish

```bash
npm install
node server.js
```

`.env` faylida bo'lishi shart:
```
DATABASE_URL=postgres://user:pass@host:5432/dbname
JWT_SECRET=uzingiz_o_ylab_topgan_kalit
PORT=3000                     # ixtiyoriy, standart 3000
DATABASE_SSL=false            # localhost uchun false, masofaviy DB uchun true
DISABLE_TG_BOTS=1             # Telegram botlarni o'chirish uchun (test vaqtida)
AI_API_KEY=                   # OpenAI-compatible API kalit (ovozli buyruq intenti uchun)
AI_BASE_URL=https://api.bluesminds.com/v1   # OpenAI-compatible bazaviy URL
AI_MODEL=gpt-4o-mini          # intent tasniflash modeli
PYTHON_BIN=python             # ovoz→matn uchun Python (SpeechRecognition+av+numpy kerak)
```

Portlar:
- **HTTP 3000** — asosiy panel (`/app`)
- **HTTPS 3443** — `certs/key.pem` + `certs/cert.pem` bo'lsa avtomatik yoqiladi (kamera/QR uchun)

---

## Loyiha tuzilmasi

```
OmborPro4.3/
├── server.js               # Kirish nuqtasi — middleware, route mount, HTTP/HTTPS
├── store.js                # database/ ni re-export qiladi
├── config/index.js         # PORT, JWT_SECRET, JWT_EXPIRES, DATA_DIR, ADMIN_KEY
│
├── database/               # Barcha DB mantiq shu papkada
│   ├── ulanish.js          # Pool, query(), withOrgContext() — AsyncLocalStorage
│   ├── jadvallar.js        # initTables() — barcha CREATE TABLE / ALTER TABLE
│   ├── yordamchi.js        # uid(), clean(), dateUz(), strField()
│   ├── hodimlar.js         # users CRUD, worker_token, telegram_id
│   ├── jurnal.js           # jurnal CRUD + history (audit log)
│   ├── hisob.js            # computeQoldiq(), calculateFifo()
│   ├── katalog.js          # products (katalog), obyektlar, omborlar
│   ├── firmalar.js         # firms (kontragentlar/yetkazib beruvchilar)
│   ├── sozlamalar.js       # settings (key-value juftlik)
│   ├── ombor.js            # transfers, inventarizatsiya, inv_links, min_stock
│   ├── moliya.js           # debtors, creditors, payments, bank_entries
│   ├── ishchi.js           # brigades, rasxot_requests, brigade_payments, ishchilar
│   ├── telegram-modul.js   # telegram_bots, telegram_sessions
│   ├── ruxsat.js           # hasPerm(), PERM_CATALOG, PERM_ACTIONS, obyekt_config
│   ├── buyurtma.js         # orders (tarif so'rovlari)
│   ├── zakazlar.js         # zayavka + nakladnoy + nakladnoy_items
│   ├── sotuv.js            # sotuv_records
│   └── transfer_req.js     # transfer_requests (ombor o'rtasida so'rov tizimi)
│
├── routes/                 # /api/<nom> — har bir fayl alohida Express router
│   ├── auth.js             # /api/auth — login, register, JWT, org schema
│   ├── bootstrap.js        # /api/bootstrap — init ma'lumotlar
│   ├── journal.js          # /api/journal — kirim/chiqim CRUD + FIFO kaskad
│   ├── products.js         # /api/products — katalog CRUD
│   ├── users.js            # /api/users — foydalanuvchilar boshqaruvi
│   ├── reports.js          # /api/reports — summary, qoldiq, filtered
│   ├── settings.js         # /api/settings — sozlamalar + obyekt_config + RBAC
│   ├── warehouse.js        # /api/warehouse — transfer, inventar, debitor/kreditor, to'lov, mobile
│   ├── telegram.js         # /api/telegram — bot CRUD, xabar yuborish
│   ├── zayavka.js          # /api/zayavka — buyurtma CRUD + status
│   ├── worker.js           # /api/worker — snabjenec: nakladnoy, zayavka taqsimlash
│   ├── postavshik.js       # /api/postavshik — yetkazib beruvchi URL portali
│   ├── bank.js             # /api/bank — bank yozuvlari + XLS bulk import
│   ├── rasxot.js           # /api/rasxot — brigada CRUD + rasxot so'rovlari
│   ├── sotuv.js            # /api/sotuv — sotuv yozuvlari
│   ├── upload.js           # /api/upload — rasm yuklash
│   ├── skladchi.js         # /api/skladchi — worker-token API (skladchi paneli)
│   ├── prorab.js           # /api/prorab — prorab paneli (rasxot tasdiqlash)
│   ├── abyom.js            # /api/abyom — bajarilgan ish dalolatnomasi
│   ├── kassir.js           # /api/kassir — abyom to'lovlari, QR
│   ├── boshliq.js          # /api/boshliq — director paneli (faqat o'qish)
│   ├── ishchilar.js        # /api/ishchilar — ishchi xodimlar
│   ├── orders.js           # /api/orders — tarif so'rovlari (landing)
│   └── storage.js          # /api/storage — disk kvota, orfan rasmlar
│
├── middleware/
│   ├── auth.js             # authMiddleware (JWT→withOrgContext), adminOnly, minRole, ownerOnly
│   └── lang.js             # i18next til middleware
│
├── bot/
│   ├── index.js            # Telegram bot manager — polling, kirim/chiqim wizard, QR qabul, voice
│   ├── hisobot.js          # Boshliq hisobotlari — kunlik/moliya, avto-hisobot scheduler, notifyBoshliq
│   ├── voice.js            # Ovozli buyruq: STT (Python/Google) + AI intent tasniflash
│   └── ovoz2text.py        # OGG → o'zbekcha matn (Google Speech API uz-UZ, PyAV dekodlash)
│
├── utils/
│   ├── storage.js          # Mahalliy rasm: saveImage, deleteImage, getUsage, listOrphans
│   ├── logger.js           # Winston-based logger
│   ├── mailer.js           # Nodemailer — email xabarnoma
│   ├── parol.js            # bcrypt: parolTekshir() + lazy migration
│   └── zip.js              # nakladnoy ZIP arxiv
│
├── locales/
│   ├── uz/                 # O'zbek tili
│   ├── ru/                 # Rus tili
│   └── en/                 # Ingliz tili
│
├── mobile-app/             # Capacitor — Android/iOS ilova
│   ├── capacitor.config.json
│   ├── APK-QURISH.md       # Android APK yig'ish bo'yicha qo'llanma
│   └── www/                # Web assets (mobile uchun)
│
├── public/                 # Frontend HTML/JS/CSS
│   ├── index.html          # Admin panel (landing)
│   ├── boshliq.html        # Boshliq (direktor) paneli
│   ├── snabjenec.html      # Snabjenec paneli
│   ├── skladchi.html       # Skladchi paneli
│   ├── prorab.html         # Prorab paneli
│   ├── kassir.html         # Kassir paneli
│   ├── abyom.html          # Abyomchi (brigada) paneli
│   ├── postavshik.html     # Postavshik portali (URL token)
│   ├── sotuvchi-panel.html # Sotuvchi paneli
│   ├── nakladnoy.html      # Nakladnoy print/view
│   ├── inventar-mobile.html # Mobil inventarizatsiya
│   ├── kirish.html         # Login sahifasi
│   ├── landing.html        # Tashqi landing page
│   ├── prezentatsiya.html  # Tizim taqdimoti (slaydlar)
│   ├── js/                 # Frontend JavaScript
│   └── css/                # Stillar
│
├── storage/                # Mahalliy rasm saqlash
│   └── {org_schema}/
│       ├── nakladnoy/      # Doimiy rasmlar
│       └── zayavka/        # Vaqtinchalik (kirimda o'chadi)
│
├── certs/                  # HTTPS (key.pem, cert.pem) — bo'lsa avtomatik yoqiladi
├── data/                   # i18n va boshqa statik ma'lumotlar
├── .env                    # Muhit o'zgaruvchilari (gitga qo'shmang)
└── package.json
```

---

## Ma'lumotlar bazasi jadvallari

### Public schema (barcha tashkilotlar uchun umumiy)

| Jadval | Maqsad |
|--------|--------|
| `public.organizations` | Tashkilotlar (id, schema_name, plan, trial_expires_at) |
| `public.global_users` | Global foydalanuvchilar (login → org_schema bog'liq) |
| `public.orders` | Tarif so'rovlari (landing saytdan keladi) |

### Org schema (har tashkilot uchun alohida)

| Jadval | Asosiy ustunlar |
|--------|----------------|
| `users` | login, pass (bcrypt), role, obyekt (JSONB), worker_token, telegram_id, obyekt_permissions (JSONB) |
| `jurnal` | id, sana, tur (Kirim/Chiqim), mahsulot, miqdor, narx, summa, tomon, obyekt, operator |
| `history` | jurnal o'zgarishlari tarixi — action (edit/delete), newvalues (JSONB) |
| `katalog` | Mahsulotlar ro'yxati (nom, olv — o'lchov birligi) |
| `firms` | Firmalar/kontragentlar (name, inn, phone, telegram) |
| `obyektlar` | Obyektlar ro'yxati |
| `omborlar` | Omborlar ro'yxati |
| `settings` | key-value sozlamalar |
| `transfers` | Ombor o'rtasida o'tkazma (fromObyekt → toObyekt) |
| `transfer_requests` | Transfer so'rovlari (pending→confirmed/rejected) |
| `inventarizatsiya` | Inventar natijalari (haqiqiy vs tizim) |
| `inv_links` | Mobil inventarizatsiya token linklari |
| `min_stock` | Minimal qoldiq ogohlantirishlari |
| `nakladnoy` | Yetkazib berish nakladnoylari (postavshik_token, status: pending/confirmed/accepted) |
| `nakladnoy_items` | Nakladnoy pozitsiyalari (mahsulot, miqdor, narx, zayavka_id) |
| `zayavka` | Buyurtmalar (status: pending/keldi/kelmadi, image_path) |
| `rasxot_requests` | Brigada uchun material chiqarish (status: pending/approved/rejected) |
| `brigades` | Brigadalar (name, phone, obyekt, brigade_token) |
| `brigade_payments` | Brigada to'lovlari |
| `abyom` | Bajarilgan ish dalolatnomasi (lines JSONB, jami_summa, status: draft/submitted/approved/rejected/paid) |
| `debtors` | Debitorlar (qarzdorlar) |
| `creditors` | Kreditorlar (bizga qarzdorlar) |
| `payments` | To'lovlar |
| `bank_entries` | Bank ko'chirmalari (XLS import, doc_number bo'yicha duplikat tekshiruv) |
| `sotuv_records` | Sotuv yozuvlari |
| `ishchilar` | Ishchi xodimlar |
| `ishchi_payments` | Ishchi xodim to'lovlari |
| `obiekt_config` | Obyekt sozlamalari (require_prorab_approval, obyekt_type, default_markup/usluga/nds) |
| `telegram_bots` | Telegram bot tokenlari va sozlamalari |
| `telegram_sessions` | Bot foydalanuvchi sessiyalari (state machine) |

---

## Rollar tizimi

### Rol darajalari (past → yuqori)

| Rol | Daraja | Tavsif |
|-----|--------|--------|
| `ishchi` | 0 | Oddiy xodim |
| `skladchi` | 1 | Ombor xodimi |
| `sotuvchi` | 2 | Sotuv xodimi |
| `prorab` | 3 | Qurilish ustasi |
| `snabjenec` | — | Ta'minot bo'lim xodimi |
| `kassir` | — | Kassir |
| `boshliq` | — | Direktor (faqat ko'rish) |
| `admin` | 4 | Tizim administratori |
| `owner` | 4+ | Tizim egasi (barcha huquq) |

### Maxsus tokenli rollar (login/parol shart emas)
- **Postavshik** — `nakladnoy.postavshik_token` orqali faqat o'z nakladnoyini ko'radi va tasdiqlaydi
- **Abyomchi** — `brigades.brigade_token` orqali o'z brigadasi materiallarini ko'radi
- **Kassir** — `users.worker_token` orqali abyom to'lovlarini bajaradi
- **Boshliq** — `users.worker_token` orqali faqat o'qish rejimida kiradi

### RBAC — Ruxsatlar tizimi (`database/ruxsat.js`)

Ruxsatlar ikki darajada tekshiriladi:

1. **Rol standartlari** — `ROLE_DEFAULTS` ro'yxatidagi ruxsatlar:
   - `skladchi`: kirim/chiqim/transfer/inventar/rasxot_create/zayavka/qoldiq
   - `prorab`: rasxot_approve/abyom_approve/qoldiq
   - `snabjenec`: zayavka/qoldiq/jurnal_view
   - `kassir`: dashboard
   - `boshliq`: barcha `*_view` ruxsatlar (faqat o'qish)

2. **Matritsa ruxsatlar** — `users.obyekt_permissions (JSONB)`:
   ```json
   {
     "Obyekt-1": { "kirim_create": true, "chiqim_create": true },
     "Barchasi": { "hisobot_view": true }
   }
   ```

Ruxsat kalitlari (`PERM_CATALOG`):
- `dashboard_view`, `kirim_view/create/edit/delete`, `chiqim_view/create/edit/delete`
- `transfer_view/create`, `rasxot_view/create/approve`, `abyom_view/approve`
- `kassa_view/pay`, `ishhaqi_view/create/edit`, `jurnal_view/edit/delete`
- `qoldiq_view`, `hisobot_view`, `charts_view`, `zayavka_view/create/assign`
- `sotuv_view/create`, `inventar_view/create`, `bank_view/edit`, `moliya_view/edit`

---

## API endpointlar

### Autentifikatsiya
```
POST /api/auth/login          # login + parol → JWT token
POST /api/auth/register       # yangi tashkilot ro'yxatdan o'tish
GET  /api/auth/me             # joriy foydalanuvchi ma'lumotlari
```

### Jurnal (Kirim/Chiqim)
```
GET    /api/journal           # barcha yozuvlar (filtr: obyekt, tur, sana)
POST   /api/journal           # yangi kirim yoki chiqim
PUT    /api/journal/:id       # tahrirlash (FIFO kaskad qayta hisoblash)
DELETE /api/journal/:id       # o'chirish (history'ga ko'chiradi)
GET    /api/journal/history   # o'zgarishlar tarixi
```

### Mahsulotlar
```
GET    /api/products          # katalog
POST   /api/products          # yangi mahsulot
PUT    /api/products/:id      # tahrirlash
DELETE /api/products/:id      # o'chirish
```

### Hisobotlar
```
GET /api/reports/summary      # umumiy: totalKirim, totalChiqim, balans, mahsulotlar
GET /api/reports/qoldiq       # qoldiqlar (obyekt bo'yicha filtr)
GET /api/reports/filtered     # filtrlangan: from, to, type, firma, product, user, obyekt
```

### Ombor operatsiyalari
```
GET    /api/warehouse/transfers              # transferlar ro'yxati
POST   /api/warehouse/transfers              # yangi transfer (FIFO bilan)
GET    /api/warehouse/inventarizatsiya       # inventar ro'yxati
POST   /api/warehouse/inventarizatsiya       # yangi inventar (diff hisoblash)
DELETE /api/warehouse/inventarizatsiya/:id   # o'chirish
GET    /api/warehouse/debtors                # debitorlar
POST   /api/warehouse/debtors                # yangi debitor
GET    /api/warehouse/creditors              # kreditorlar
POST   /api/warehouse/creditors              # yangi kreditor
GET    /api/warehouse/payments               # to'lovlar
POST   /api/warehouse/payments               # yangi to'lov
POST   /api/warehouse/mobile/token          # mobil inventar uchun token yaratish
GET    /api/warehouse/mobile/data/:token    # mobil inventar ma'lumotlari
POST   /api/warehouse/mobile/submit         # mobil inventar natijalari
```

### Zayavka (Buyurtmalar)
```
GET    /api/zayavka           # ro'yxat (filtr: status, obyekt, accepted)
POST   /api/zayavka           # yangi zayavka
PUT    /api/zayavka/:id       # tahrirlash
PATCH  /api/zayavka/:id/status  # holat: pending | keldi | kelmadi
DELETE /api/zayavka/:id       # o'chirish
```

### Snabjenec (Worker)
```
GET  /api/worker/zayavka                    # biriktirilgan zayavkalar
POST /api/worker/zayavka/assign             # zayavka taqsimlash
POST /api/worker/nakladnoy                  # yangi nakladnoy yaratish
GET  /api/worker/nakladnoy                  # nakladnoylar ro'yxati
GET  /api/worker/nakladnoy/:id              # bitta nakladnoy
POST /api/worker/nakladnoy/:id/send         # postavshikga yuborish (token URL)
```

### Postavshik portali
```
GET  /api/postavshik/:token           # nakladnoy + items (tokenli kirish)
POST /api/postavshik/:token/confirm   # narxlarni kiritib tasdiqlash (bir marta)
```

### Rasxot va Brigadalar
```
GET    /api/rasxot/brigades           # brigadalar
POST   /api/rasxot/brigades           # yangi brigada
PUT    /api/rasxot/brigades/:id       # tahrirlash
DELETE /api/rasxot/brigades/:id       # o'chirish
POST   /api/rasxot/brigades/:id/token # brigade_token yaratish/olish
GET    /api/rasxot                    # rasxot so'rovlari
POST   /api/rasxot                    # yangi rasxot (skladchi)
PATCH  /api/rasxot/:id/approve        # prorab tasdiqlaydi → jurnal avtomatik
PATCH  /api/rasxot/:id/reject         # rad etish
```

### Abyom (Bajarilgan ish dalolatnomasi)
```
GET  /api/abyom/me?token=...          # brigada ma'lumotlari (tokenli)
GET  /api/abyom/materials?token=...   # brigada uchun mavjud materiallar
POST /api/abyom?token=...             # yangi abyom yaratish (brigada)
GET  /api/abyom/list                  # barcha abyomlar (admin/prorab)
POST /api/abyom/:id/approve           # tasdiqlash (prorab/admin)
POST /api/abyom/:id/reject            # rad etish
POST /api/abyom/:id/pay               # to'lov kiritish (kassir/admin)
GET  /api/abyom/by-qr/:qrToken        # QR orqali abyom topish
```

### Kassir
```
POST /api/kassir/login          # tokenli login
GET  /api/kassir/me?token=...   # sessiya tekshiruvi
GET  /api/kassir/abyom?token=.. # to'lov kutayotgan abyomlar
POST /api/kassir/pay?token=...  # to'lov amalga oshirish
```

### Boshliq (Direktor)
```
POST /api/boshliq/login         # parol orqali login
POST /api/boshliq/login-pass    # login+parol orqali (token qaytaradi)
GET  /api/boshliq/me            # sessiya tekshiruvi
GET  /api/boshliq/dashboard     # umumiy statistika
GET  /api/boshliq/jurnal        # jurnalni ko'rish
GET  /api/boshliq/qoldiq        # qoldiqlarni ko'rish
GET  /api/boshliq/nakladnoy     # nakladnoylarni ko'rish
GET  /api/boshliq/users         # xodimlarni ko'rish
```

### Skladchi (Worker token)
```
POST /api/skladchi/login              # tokenli login
GET  /api/skladchi/me?token=...       # sessiya tekshiruvi
GET  /api/skladchi/products?token=... # mahsulotlar katalogi
GET  /api/skladchi/qoldiq?token=...   # qoldiqlar
GET  /api/skladchi/nakladnoy/:token   # nakladnoy ko'rish
POST /api/skladchi/nakladnoy/:id/accept  # nakladnoyni qabul qilish
POST /api/skladchi/rasxot?token=...   # rasxot so'rash
```

### Bank
```
GET    /api/bank              # yozuvlar (faqat admin)
POST   /api/bank              # yangi yozuv
POST   /api/bank/bulk         # XLS import (duplikat tekshiruv: doc_number + sana)
PUT    /api/bank/:id          # tahrirlash
DELETE /api/bank/:id          # o'chirish
```

### Foydalanuvchilar
```
GET    /api/users             # ro'yxat
POST   /api/users             # yangi foydalanuvchi
PUT    /api/users/:login      # tahrirlash
DELETE /api/users/:login      # o'chirish
POST   /api/users/:login/token  # worker_token yangilash
```

### Sozlamalar
```
GET  /api/settings            # barcha sozlamalar
POST /api/settings            # yangilash (key-value)
GET  /api/settings/obyekt-config     # obyekt konfiguratsiyalari
POST /api/settings/obyekt-config     # upsert
GET  /api/settings/perms/:login      # foydalanuvchi ruxsatlari
POST /api/settings/perms/:login      # ruxsatlarni yangilash
```

### Boshqa
```
GET  /api/qr?text=...&size=160  # Server tomonda QR PNG generatsiya (tashqi servis yo'q)
GET  /api/translations/:lang    # Til faylini qaytaradi (uz/ru/en)
GET  /api/health                # Server holati tekshiruvi
GET  /api/bootstrap             # Birinchi ochilishda zarur ma'lumotlar
```

---

## Frontend sahifalari va yo'llamalari

| URL | Fayl | Rol |
|-----|------|-----|
| `/` yoki `/landing` | `landing.html` | Ommaviy landing page |
| `/login` yoki `/kirish` | `kirish.html` | Umumiy login |
| `/app` | `index.html` | Admin panel |
| `/snabjenec/:token` | `snabjenec.html` | Snabjenec paneli (tokenli) |
| `/postavshik/:token` | `postavshik.html` | Postavshik portali (tokenli) |
| `/nakladnoy/:token` | `nakladnoy.html` | Nakladnoy print/ko'rish |
| `/skladchi/:token` | `skladchi.html` | Skladchi paneli (tokenli) |
| `/prorab/:token` | `prorab.html` | Prorab paneli (tokenli) |
| `/abyom/:token` | `abyom.html` | Abyomchi paneli (tokenli) |
| `/kassir/:token` | `kassir.html` | Kassir paneli (tokenli) |
| `/boshliq` yoki `/boshliq/:token` | `boshliq.html` | Boshliq paneli |
| `/prezentatsiya` | `prezentatsiya.html` | Tizim taqdimoti (10 slayd) |

---

## Asosiy algoritmlar

### FIFO narx hisoblash (`database/hisob.js`)

Tovar chiqarilganda narx FIFO (First In, First Out) usulida hisoblanadi:
1. Ushbu mahsulotning barcha KIRIM larini vaqt bo'yicha tartiblaydi
2. So'ralgan miqdorni eng qadimgi kirimdan boshlab "yeb chiqadi"
3. Har bo'lak uchun `miqdor × narx` ni qo'shib borib umumiy tannarxni chiqaradi
4. Agar bir partiya yetmasa keyingi partiyadan oladi (multi-chunk)

FIFO kaskad yangilash (`routes/journal.js` → `_fifoRecascade()`):
- Kirim narxi o'zgarganda shu mahsulotning keyingi barcha chiqimlari qayta hisoblanadi
- Faqat `abyom_id` bo'lmagan chiqimlar yangilanadi (bloklanganlar o'zgartirilmaydi)

### Rasm oqimi

1. Zayavka/nakladnoy rasmi → `POST /api/upload` → `storage/{schema}/zayavka/` (vaqtinchalik)
2. Snabjenec/postavshik rasmni `image_path` orqali ko'radi
3. Kirim amalga oshganda (nakladnoy accept) → vaqtinchalik rasm `storage/{schema}/nakladnoy/` ga ko'chiriladi (doimiy)
4. Admin → Sozlamalar → Xotira: orfan rasmlarni tozalash

### Ko'p tashkilot (Multi-tenant)

- Har tashkilot uchun PostgreSQL da alohida schema yaratiladi (`createOrgSchema()`)
- `withOrgContext(schema, cb)` — AsyncLocalStorage yordamida joriy so'rov uchun schemani belgilaydi
- JWT tokenida `orgSchema` maydoni bo'lsa — `authMiddleware` avtomatik `withOrgContext` ishlatadi
- Worker-token yo'llamalari (skladchi/snabjenec/postavshik) `public` schemada ishlaydi

### Parol himoyasi (bcrypt + lazy migration)

`utils/parol.js` → `parolTekshir(plain, hash, onMigrate)`:
1. Hash `$2` bilan boshlanasa — bcrypt.compare()
2. Aks holda — ochiq-matn taqqoslash (eski tizim)
3. Ochiq-matn to'g'ri bo'lsa — `onMigrate(newHash)` chaqiriladi → bcrypt hashga o'tkaziladi
4. Foydalanuvchi hech narsa sezmaydі

---

## Telegram Bot (`bot/index.js`)

### Imkoniyatlar
- `/start` → kirish kodi so'rash → login/parol
- `/dashboard` — statistika
- `/report` — qoldiqlar (top 30)
- `/kunlik` — kunlik hisobot (faqat boshliq/admin/owner)
- `/moliya` — moliya hisoboti: debitor/kreditor (faqat boshliq/admin/owner)
- `/kirim` / `/chiqim` — step-by-step wizard (mahsulot → miqdor → narx → tomon → obyekt → tasdiq)
- `/NewFirm`, `/NewProduct` — yangi firma/mahsulot qo'shish
- Rasm yuborish → QR kod o'qish → nakladnoy qabul qilish

### Boshliq (direktor) hisobot moduli (`bot/hisobot.js`)

Bot orqali direktor uchun avtomatik va so'rov bo'yicha hisobotlar:

**Hisobot oladigan rollar:** `boshliq`, `admin`, `owner` (telegram_id bog'langan bo'lishi shart — ya'ni botga bir marta login qilgan bo'lishi kerak).

**1. So'rov bo'yicha hisobotlar** (menyu tugmasi yoki buyruq):
- `📅 Kunlik hisobot` / `/kunlik` — bugungi kirim/chiqim soni va summasi, saldo, obyektlar kesimi, eng katta 5 amaliyot, operatorlar
- `💰 Moliya` / `/moliya` — debitorlar/kreditorlar soni va jami, sof holat, eng katta 5 debitor/kreditor

**2. Avtomatik kunlik hisobot (scheduler):**
- Har kuni belgilangan vaqtda (standart **20:00**) barcha boshliqlarga kunlik hisobot yuboriladi
- `initAllBots()` ichida ishga tushadi, har 30 soniyada vaqtni tekshiradi, kuniga 1 marta yuboradi

**3. Avtomatik event-xabarlar** (`notifyBoshliq()`):
- Botda kirim/chiqim saqlanganda → boshliqlarga xabar (amalni qilgan odamning o'ziga yuborilmaydi)
- Bot orqali nakladnoy qabul qilinganda → boshliqlarga xabar
- Panel orqali kirim/chiqim qo'shilganda (`POST /api/journal`) → boshliqlarga xabar
- Boshqa joydan ham chaqirish mumkin: `require('../bot').notifyBoshliq(text)`

**Sozlamalar** (`settings` jadvali, `POST /api/settings` orqali o'zgartiriladi):

| Kalit | Standart | Tavsif |
|-------|----------|--------|
| `bot_auto_report` | yoqilgan | `'0'` qilsa avtomatik kunlik hisobot o'chadi |
| `bot_auto_report_time` | `20:00` | Kunlik hisobot yuborish vaqti (`HH:MM`) |
| `bot_notify_boshliq` | yoqilgan | `'0'` qilsa kirim/chiqim event-xabarlari o'chadi |

### Ovozli buyruq moduli (`bot/voice.js` + `bot/ovoz2text.py`)

Botga **ovozli xabar** yuborilsa, bot uni buyruq sifatida tushunadi va bajaradi.
Misol: 🎤 *"Menga kunlik hisobot qilib ber"* → bot kunlik hisobotni yuboradi.

**Oqim:**
1. Telegram voice (OGG) yuklab olinadi
2. `bot/ovoz2text.py` (Python: PyAV + SpeechRecognition) — Google Speech API `uz-UZ` orqali matnga aylantiradi (o'zbekcha uchun eng aniq variant; Whisper small/medium sinovda zaif chiqqan)
3. Matn AI ga yuboriladi (`AI_BASE_URL` + `AI_MODEL`, OpenAI-compatible chat/completions) — qaysi funksiya so'ralganini aniqlaydi
4. AI ishlamasa (kredit/internet) — kalit so'z bo'yicha zaxira aniqlash ishlaydi
5. Intent bajariladi (rol tekshiruvi bilan)

**Intentlar:** `kunlik_hisobot`, `moliya_hisobot` (faqat boshliq/admin/owner), `qoldiq_hisobot`, `dashboard`, `yordam`, `nomalum`

**Talablar:** serverda Python 3.10+ va `pip install SpeechRecognition av numpy`.
PyAudio KERAK EMAS (Python 3.13+ da build bo'lmaydi); mikrofon ishlatilmaydi, faqat fayl dekodlanadi.

**Har bot uchun alohida AI sozlamalari (admin panel):**
- Admin panel → Telegram Botlar → bot kartochkasida **⚙️ AI** tugmasi
- Maydonlar: AI Base URL, Model ID, API kalit — `telegram_bots` jadvalida saqlanadi
  (`ai_base_url`, `ai_model`, `ai_api_key` ustunlari)
- API kalit frontend'ga hech qachon qaytarilmaydi (faqat `aiKeySet: true/false`)
- Bot sozlamalari bo'sh bo'lsa `.env` dagi `AI_API_KEY`/`AI_BASE_URL`/`AI_MODEL` ishlatiladi
- AI umuman ishlamasa — kalit so'z bo'yicha zaxira aniqlash

**Tarmoq chidamliligi:** Telegram'dan fayl yuklab olish (voice/QR rasm) 3 marta
qayta uriniladi (ETIMEDOUT kabi uzilishlarga qarshi), har urinishda 20s timeout.

### Nakladnoy QR qabul jarayoni (bot)
1. Foydalanuvchi nakladnoy QR rasmini botga yuboradi
2. Bot `jimp` + `jsQR` yordamida rasmdan QR ni o'qiydi
3. `NKL:<id>:<token>` formatini tekshiradi
4. Nakladnoy `confirmed` holatida bo'lsa — tasdiqlash so'raladi
5. Tasdiqlash → barcha items jurnal'ga `Kirim` sifatida yoziladi → zayavkalar `keldi` belgilanadi

### Bildirishnomalar
- `notifyUserByLogin(login, text)` — istalgan foydalanuvchiga Telegram xabari
- `notifyAssignment(login, zayavkalar)` — zayavka biriktirildi xabari (takroriy mahsulotlar jamlanadi)

---

## Muhim konfiguratsiya



                        <!-- Xavfli zona (To'liq tozalash) UI'dan olib tashlandi.
                             Reset endi faqat serverda CLI orqali: node scripts/reset-data.js -->
    




### Obyekt sozlamalari (`obyekt_config`)
Har obyekt uchun alohida sozlash mumkin:
- `require_prorab_approval` — rasxot uchun prorab tasdiqlik majburiy (standart: true)
- `obyekt_type` — `quruvchi` | `savdo` | boshqa
- `default_markup` — standart ustama foiz
- `default_usluga` — standart xizmat foiz
- `default_nds` — standart NDS foiz

### Server himoya sozlamalari
- `helmet` — HTTP xavfsizlik headerlari (CSP o'chirilgan, LAN HTTP uchun)
- `compression` — gzip siqish
- `morgan` — HTTP so'rov logging
- Cache-Control: `no-store` barcha `/api` so'rovlari uchun
- CORS — ochiq (development uchun; production da cheklang)
- JSON limit: 25MB (rasm yuklash uchun)

---

## Bazani tozalash (faqat test uchun)

```sql
-- psql yoki SQL Editor orqali
TRUNCATE TABLE
  rasxot_requests, brigades, brigade_payments, abyom, bank_entries,
  nakladnoy_items, nakladnoy, zayavka, inventarizatsiya, inv_links,
  transfer_requests, transfers, payments, debtors, creditors,
  history, jurnal, sotuv_records, firms, katalog
CASCADE;
```

**O'chirilmaydi:** `users`, `obyektlar`, `omborlar`, `settings`, `telegram_bots`, `obiekt_config`

---

## Loyihani kengaytirish — qo'shimcha qilish mumkin bo'lgan narsalar

- [ ] **Voice modul** — `bot/voice.js` stub fayl tayyor; `GROQ_API_KEY` ni `.env` ga qo'shib qayta yoqish mumkin (Whisper + Llama)
- [ ] **Mobile APK** — `mobile-app/APK-QURISH.md` bo'yicha Capacitor orqali Android APK yig'ish
- [ ] **HTTPS sertifikat** — `certs/key.pem` + `certs/cert.pem` qo'yilsa port 3443 avtomatik yoqiladi
- [ ] **Email bildirishnoma** — `utils/mailer.js` tayyor; SMTP sozlamalarini `settings` ga qo'shish kerak
- [ ] **Min stock ogohlantirish** — `min_stock` jadvali bor, front-end ulash qolgan
- [ ] **Sotuv moduli** — `sotuv_records` jadvali va `routes/sotuv.js` mavjud, UI kengaytirish mumkin

---

*Oxirgi yangilash: OmborPro 4.3 — voice modul o'chirildi, prezentatsiya qo'shildi.*
