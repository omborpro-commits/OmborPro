# OmborPro — AI Handoff Hujjati

> **Maqsad:** Yangi AI sessiya bu hujjatni o'qib darhol davom etishi uchun. Barcha kontekst shu yerda — yana o'rganish kerak emas.

**Oxirgi yangilanish:** 2026-05-15  
**Loyiha root:** `c:\Users\jamol\Desktop\code\demo\OmborPro - Copy`  
**Git:** `skladlarbetterbest-maker/OmborPro-Server` (branch: `main`, auto-deploy → Render)

---

## 1. Loyiha arxitekturasi (qisqacha)

```
Node.js + Express + PostgreSQL (JSONB ko'p)
Frontend: vanilla JS modullar (public/js/*.js), index.html SPA
Rollar: user | snabjenec | skladchi | prorab | admin | owner
Tariflar: free | pro | pro+
Auth: JWT (middleware/auth.js) + worker_token (public URL'lar)
```

### Asosiy fayllar

| Fayl | Qatorlar | Vazifa |
|------|----------|--------|
| `store.js` | 1613 | Barcha DB logika — yagona joy |
| `server.js` | ~130 | Express setup, barcha route registratsiyasi |
| `middleware/auth.js` | — | JWT, adminOnly, ownerOnly, minRole |
| `routes/rasxot.js` | 224 | Rasxot CRUD + brigada API |
| `routes/skladchi.js` | 400 | Skladchi public URL API (token auth) |
| `routes/prorab.js` | 119 | Prorab public URL API (token auth) |
| `routes/settings.js` | — | Obyekt config + user ruxsatlari |
| `public/js/rasxot.js` | 591 | Rasxot frontend moduli (SPA ichida) |
| `public/skladchi.html` | 790 | Skladchi mobil sahifa (/skladchi/:token) |
| `public/prorab.html` | 372 | Prorab mobil sahifa (/prorab/:token) |

### server.js route registratsiyasi (to'liq ro'yxat)

```js
app.use('/api/auth', ...)
app.use('/api/bootstrap', ...)
app.use('/api/journal', ...)
app.use('/api/products', ...)
app.use('/api/users', ...)
app.use('/api/reports', ...)
app.use('/api/settings', ...)
app.use('/api/warehouse', ...)
app.use('/api/telegram', ...)
app.use('/api/zayavka', ...)
app.use('/api/worker', ...)
app.use('/api/postavshik', ...)
app.use('/api/bank', ...)
app.use('/api/rasxot', ...)       // ← yangi
app.use('/api/skladchi', ...)     // ← yangi
app.use('/api/prorab', ...)       // ← yangi

app.get('/snabjenec/:token', ...)
app.get('/postavshik/:token', ...)
app.get('/nakladnoy/:token', ...)
app.get('/skladchi/:token', ...)  // ← yangi
app.get('/prorab/:token', ...)    // ← yangi
```

---

## 2. DB Schema — hozirgi holat

### `users` jadvalidagi barcha ustunlar (muhimlari)

```sql
login, pass, telegram_id, block, active, role, tarif,
obyekt JSONB,                -- ["Obyekt A", "Obyekt B"] yoki string
ombor,
can_edit_jurnal BOOLEAN,     -- ESKI flag (backward compat, ishlatilmaydi yangi kodda)
can_delete_jurnal BOOLEAN,   -- ESKI flag
can_assign_zayavka BOOLEAN,  -- ESKI flag
can_access_kirim_chiqim BOOLEAN, -- ESKI flag
can_create_rasxot BOOLEAN,   -- ESKI flag
can_approve_rasxot BOOLEAN,  -- ESKI flag
obyekt_permissions JSONB,    -- YANGI RBAC v2: {"ObyektA": {"kirim":true, ...}}
worker_token VARCHAR(64),    -- joriy asosiy token (public URL uchun)
worker_tokens JSONB,         -- ["tokenA","tokenB",...] — barcha tokenlar, hech qachon o'chmasin
tarif VARCHAR(20)
```

### `obyekt_config` jadvali

```sql
name VARCHAR(100) PRIMARY KEY,
require_prorab_approval BOOLEAN DEFAULT true,  -- false bo'lsa skladchi rasxot yaratsa darhol approve
settings JSONB DEFAULT '{}'
```

### `brigades` jadvali

```sql
id VARCHAR(50) PRIMARY KEY,
name VARCHAR(255),
phone VARCHAR(50),
obyekt VARCHAR(100),
izoh TEXT,
active BOOLEAN DEFAULT true
```

### `rasxot_requests` jadvali

```sql
id VARCHAR(50) PRIMARY KEY,
status VARCHAR(20) DEFAULT 'pending',   -- pending | approved | rejected
brigada_id, brigada_name,
obyekt VARCHAR(100),
skladchi_login, skladchi_at,
prorab_login, prorab_at,
items JSONB,   -- [{mahsulot, miqdor, olv, qoldiq_at_create}]
izoh TEXT,
reject_reason TEXT,
jurnal_ids JSONB  -- approved bo'lganda yozilgan jurnal ID'lari
```

---

## 3. RBAC v2 — hasPerm() tizimi

### `store.hasPerm(user, obyekt, action)` — store.js, line 1478

Tekshirish tartibi:
1. `admin` yoki `owner` → har doim `true`
2. `user.obyekt_permissions[obyekt][action]` — aniq `true/false`
3. `user.obyekt_permissions['Barchasi'][action]` — wildcard
4. **Role default'lari:**
   - `skladchi` → `['kirim', 'chiqim', 'transfer', 'rasxot_create', 'zayavka', 'dashboard', 'ostatok', 'jurnal_view']`
   - `prorab` → `['rasxot_approve', 'dashboard', 'ostatok', 'jurnal_view']`
   - `snabjenec` → `['dashboard', 'ostatok', 'jurnal_view']`
5. Legacy flag'lar (`can_access_kirim_chiqim`, `can_edit_jurnal`, va h.k.) — backward compat

### `PERM_ACTIONS` whitelist

```js
['dashboard','kirim','chiqim','ostatok','zayavka','jurnal_view','jurnal_edit',
 'jurnal_delete','rasxot_create','rasxot_approve','transfer','inventarizatsiya',
 'hisobot','moliya']
```

### Frontend helper — `app.js`

```js
App.canDoAction(action, obyekt)   // RBAC check (hasPerm mirror)
App.hasAnyPerm(actionsArray)      // or-check bir nechta action
```

---

## 4. worker_token tizimi — multi-token

**Muammo bo'lgan:** `regenerateWorkerToken` eski token ustidan yangi yozgan → eski linklar ishlashdan to'xtagandi.

**Hozir qanday ishlaydi (store.js, line 431-448):**

```js
// regenerateWorkerToken(login):
// 1. Yangi token yaratadi
// 2. worker_token = yangi token  (asosiy)
// 3. worker_tokens = worker_tokens || [yangiToken]  (append, overwrite emas!)

// getUserByWorkerToken(token):
// WHERE worker_token = $1
//   OR worker_tokens @> jsonb_build_array($1::text)
// → va va eski tokenlar ham ishlaydi
```

**upsertUser:** `snabjenec`, `skladchi`, `prorab` rollari uchun token yo'q bo'lsa avto-yaratiladi, `worker_tokens` array'ga ham qo'shiladi.

---

## 5. Rasxot moduli — to'liq holat

### Backend: `routes/rasxot.js` (224 qator)

```
GET  /api/rasxot?status=&obyekt=         — list (RBAC filtered)
GET  /api/rasxot/:id
POST /api/rasxot                          — skladchi yaratadi
POST /api/rasxot/:id/approve              — prorab tasdiqlaydi
POST /api/rasxot/:id/reject               — prorab rad etadi (body: {reason})
GET  /api/rasxot/brigades?obyekt=
POST /api/rasxot/brigades
PUT  /api/rasxot/brigades/:id
DELETE /api/rasxot/brigades/:id
```

Approve bo'lganda `store.approveRasxotRequest` → FIFO narx bilan jurnal'ga Chiqim yozadi.

### Frontend: `public/js/rasxot.js` (591 qator)

4 ta view bor (`Rasxot._hideAll()` boshqaradi):

| View ID | Ko'rsatilganda |
|---------|----------------|
| `rxr-view-hub` | Boshlang'ich hub — 4 ta karta |
| `rxr-view-new` | Yangi rasxot yaratish formasi |
| `rxr-view-list` | Rasxotlar tarixi (filter: status, obyekt, brigada) |
| `rxr-view-brigades` | Brigadalar CRUD |
| `rxr-view-hisobot` | **YANGI** — Brigadalar hisoboti (accordion) |

**`rxr-view-hisobot` tafsilotlari:**
- Filter: obyekt, brigada, holat (status), sana dan-gacha
- `Rasxot.showHisobot()` → `Rasxot.renderHisobot()` → `Rasxot._applyHisobotFilter()`
- Har brigada uchun accordion karta — ichida materialar jadvali
- Pastda summary chips (hamma materiallar yig'indi)
- Hub kartasi: "📊 Brigadalar hisoboti" onclick

---

## 6. Skladchi public sahifa — `public/skladchi.html` (790 qator)

**URL:** `/skladchi/:token`  
**Auth:** `worker_token` + parol (sessiyada `localStorage`'da saqlanadi)

### Tablar
- **Kirim tab:** Prixod jurnali (GET /api/skladchi/products)
- **Chiqim tab:**
  - Sub-tab: "Yangi Rasxot" — brigada tanlash, mahsulot qidirish+qoldiq, cart, confirm modal
  - Sub-tab: **"Tarixi"** (YANGI) — o'zining rasxotlari, filter: barchasi/pending/approved/rejected

### Muhim funksiyalar (skladchi.html ichida)

```js
loadPendingBadge()    // Hub kartasidagi badge (pending count)
loadMyRasxot()        // GET /api/skladchi/my-rasxot?status=
setRxrFilter(f)       // Filter o'zgartirish + qayta yuklash
renderMyRasxot()      // Render (global _myRasxot array)
```

### Backend endpointlar — `routes/skladchi.js`

```
POST /api/skladchi/login          — token + parol auth
GET  /api/skladchi/me             — user info
GET  /api/skladchi/products       — katalog
GET  /api/skladchi/brigades       — brigadalar
GET  /api/skladchi/qoldiq?mahsulot=&obyekt=   — qoldiq
GET  /api/skladchi/obyektlar      — ruxsat berilgan obyektlar
POST /api/skladchi/rasxot         — yangi rasxot (qoldiq validatsiya bilan)
GET  /api/skladchi/my-rasxot?status=   — o'zining rasxotlari (line 114)
```

---

## 7. Prorab public sahifa — `public/prorab.html` (372 qator)

**URL:** `/prorab/:token`  
**Auth:** `worker_token` + parol

### UI tarkibi
- **Stats bar:** 3 ta clickable stat karta — Pending / Approved / Rejected sonlari
- **Filter tablar:** Pending | Approved | Rejected
- **Rasxot kartalar:**
  - Colored left-border: sariq=pending, yashil=approved, qizil=rejected
  - Brigada nomi, obyekt, items ro'yxati, skladchi kim yozgan
  - Reject bo'lsa sabab ko'rinadi
- **Custom confirm modal** (browser confirm() yo'q) — bottom-sheet style
- **Custom reject modal** — textarea bilan sabab kiritish
- **Refresh tugmasi**

### Backend endpointlar — `routes/prorab.js` (119 qator)

```
POST /api/prorab/login
GET  /api/prorab/me
GET  /api/prorab/rasxot?status=pending|approved|rejected&token=
POST /api/prorab/rasxot/:id/approve  (body: {token, pass})
POST /api/prorab/rasxot/:id/reject   (body: {token, pass, reason})
```

---

## 8. Settings — Obyekt config UI

### `public/js/settings.js`
- `renderObyektlar()` — har obyekt yonida ⚙️ tugma
- `Settings.openObyektConfig(name)` — modal ochadi

### Modal tarkibi (index.html ichida)
- **Tab 1: Sozlamalar** — `require_prorab_approval` toggle → `PUT /api/settings/obyekt-config/:name`
- **Tab 2: Foydalanuvchi ruxsatlari** — matritsa checkboxlar (13 ta action) → `PUT /api/settings/user-perms`

### Backend: `routes/settings.js`
```
GET /api/settings/obyekt-config
GET /api/settings/obyekt-config/:name
PUT /api/settings/obyekt-config/:name   — {require_prorab_approval, settings}
PUT /api/settings/user-perms            — {login, obyekt, perms:{action:bool}}
```

---

## 9. Admin panel

- `public/js/admin.js` — user kartada eski checkbox'lar olib tashlangan (canEditJurnal va h.k.)
- Faqat qolganlar: login, parol, rol, tarif, obyekt (multi-select), active toggle
- Eslatma qo'shilgan: "Ruxsatlar: Sozlamalar → Obyektlar ⚙️ dan boshqariladi"

---

## 10. Texnik nuanslar

```js
// store.js helpers (export qilingan)
store.uid('PREFIX')                    // Random ID: "BRG_abc123"
store.dateUz()                         // "15-05-2026" format
store.calculateFifo(mahsulot, obyekt, miqdor)  // FIFO narx hisoblash
store.hasPerm(user, obyekt, action)    // RBAC check
store.getObyektConfig(name)            // {name, require_prorab_approval, settings}
store.upsertObyektConfig(name, cfg)
store.setUserObyektPerms(login, obyekt, perms)  // JSONB merge
store.clearUserObyektPerms(login, obyekt)
store.getBrigades(filter)
store.upsertBrigade(data)
store.getRasxotRequests(filter)        // filter: {status, obyekt, skladchi_login}
store.getRasxotById(id)
store.createRasxotRequest(data)        // auto-approve if require_prorab_approval=false
store.approveRasxotRequest(id, prorabLogin)  // FIFO → jurnal Chiqim
store.rejectRasxotRequest(id, prorabLogin, reason)
store.regenerateWorkerToken(login)     // append to array, old links work
store.getUserByWorkerToken(token)      // checks both worker_token AND worker_tokens[]

// Logger
const log = require('./utils/logger')('modulName')
log.info('xabar', {meta})
log.error('xato', {error: e.message})

// Frontend global
App.currentUser      // login qilgan user
App.data             // {users, katalog, firms, obyektlar, ...}
App.canDoAction(action, obyekt)
App.hasAnyPerm(actionsArray)
API.get/post/put/delete  // fetch wrapper (token auto)
```

---

## 11. Commit tarixi (so'nggi sessiyalar)

| Hash | Xabar |
|------|-------|
| `bc0ce30` | fix(token): worker_tokens array — eski tokenlar ishlaydi |
| `1cdd39b` | feat(rasxot): Brigadalar hisoboti moduli qo'shildi |
| `29f5a68` | feat: RBAC v2 + Rasxot UI + Skladchi/Prorab (18 fayl) |
| `cf16110` | feat: routes/prorab.js qo'shish |
| `2b4bed8` | fix(perm): skladchi kirim/chiqim/transfer default ruxsatlari |
| `8f27dda` | Update task progress and add Rasxot frontend |
| `930deaf` | feat(rbac): Etap 1 — obyekt_permissions JSONB + obyekt_config |

---

## 12. KEYINGI ISH — shu yerdan davom eting

### Qolgan yagona task: Telegram bot xabarnoma integratsiyasi

**Maqsad:** Rasxot yaratilganda / approve / reject bo'lganda TG xabar ketsin.

**Qanday ishlashi kerak:**
1. Skladchi yangi rasxot yaratsa → obyektdagi barcha prorab'larga TG xabar
2. Prorab approve qilsa → складchi'ga TG xabar ("✅ Tasdiqlandi")
3. Prorab reject qilsa → skladchi'ga TG xabar ("❌ Rad etildi: [sabab]")

**Mavjud TG infrastructure (`bot/index.js`):**
- `sendTelegramNotification(login, message)` — yoki shunga o'xshash helper allaqachon bor
- Yoki `bot.sendMessage(chatId, text)` — foydalanuvchining `telegram_id`'si `users.telegram_id`'dan olinadi

**Qo'shish joylari:**
- `store.js` → `createRasxotRequest()` tugagach → prorab'larga xabar
- `store.js` → `approveRasxotRequest()` tugagach → skladchi'ga xabar
- `store.js` → `rejectRasxotRequest()` tugagach → skladchi'ga xabar

**YOKI** `routes/rasxot.js`, `routes/prorab.js` ichida — store call'dan keyin.

**Bot helper qanday chaqiriladi:**
```js
// bot/index.js ni ko'ring — sendNotification yoki botInstance export qilinganmi?
// Misol uchun routes/zayavka.js da TG xabar qanday yuborilgan — o'sha pattern'ni ishlating
```

**BIRINCHI NAVBATDA:** `routes/zayavka.js` ni o'qing — u yerda TG notifikatsiya qanday yuborilgan, o'sha patternni rasxot uchun takrorlang.

---

**TAYYOR! Telegram integratsiyadan boshlang.**
