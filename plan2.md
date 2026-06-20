# plan2.md — Firmalar hisoboti, To'lov rejasi va Snabjens kalendari (to'liq texnik reja)

> **Bu fayl `plan2.md` sifatida repo root (`OmborPro4.3/plan2.md`) ga saqlanadi.** U Sonnet ijrochiga
> beriladi — shuning uchun har qadam aniq fayl yo'li, funksiya nomi, SQL va kod skeleti bilan yozilgan.
> Sonnet: **mavjud naqshlardan chetga chiqma.** Yangi narsa o'ylab topma — quyidagi mavjud
> funksiyalarni qayta ishlat.

---

## Context — nima uchun

`plan.md` da boshliq (direktor) 3 ta yangi ehtiyojni yozgan:

1. **Dashboardda "Firmalar hisoboti"** — firmalarga jami qancha qarzdormiz, ro'yxat kattadan kichikka,
   qidiruv, har firma uchun kirim/chiqim (chiqim = bankdan o'tgan to'lov + vozvrat), va jami ustiga
   2 marta bosilganda Hisobotlar bo'limiga o'tib firma nomi bo'yicha filtrlanishi.
2. **Zayavka yetkazish sanasi + Snabjens kalendari** — snabjenec zayavkani tartiblaganda yuk aniq qaysi
   kunda kelishini kiritadi; bu kalendarda ko'rinadi. Yuk summasini kunlar/haftalarga bo'lib to'lash
   jadvali (kunlik/haftada 2-3 marta/oylik) va kunlik to'lov kalendari (12 oy → oy → kun).
3. **Firmalarga to'lov rejasi (Excel ko'rinish)** — snabjenec bugun qancha to'lanishi kerakligini reja
   qiladi, **buxgalter** real to'langan summani kiritadi (snabjenec buxgalter maydoniga tegolmaydi).
   Chap tomonda bugungi to'lovlar, o'ng tomonda tarix (history). Tarixni tahrirlash alohida ruxsat.

**Tasdiqlangan qarorlar (foydalanuvchidan):**
- Uchala funksiya bitta to'liq rejada.
- **Yangi rol qo'shiladi: `buxgalter`.**
- Firma balansi backendda hisoblanadi — bot dagi `computeFirmaBalances` logikasi umumiy modulga
  chiqarilib API orqali beriladi (frontendda takrorlanmaydi).

**Asosiy g'oya (muhim):** Feature 2b (yukni bo'lib to'lash jadvali) va Feature 3 (Excel to'lov board)
**bitta** ma'lumot manbasidan ishlaydi — yangi `tolov_reja` jadvali. Snabjenec reja qatorlarini yaratadi
(`reja_summa`), buxgalter fakt to'lovni yozadi (`fakt_summa`). Board, kalendar va 12-oylik ko'rinish —
hammasi shu jadvalning turli ko'rinishlari.

---

## Loyiha naqshlari (Sonnet BUNGA AMAL QIL)

**Backend DB qatlami** (`database/*.js`): har modul `const { query } = require('./ulanish')` va
`const { uid, clean } = require('./yordamchi')` ishlatadi. `uid('PREFIX')` ID beradi. Modul funksiyalarini
`module.exports` qiladi, keyin `database/index.js` da `const xMod = require('./x')` + spread `...xMod`
orqali `store` ga qo'shiladi. Frontend `store.funcName()` deb chaqiradi.

**Jadval yaratish**: `database/jadvallar.js` ichida `initTables()` da `CREATE TABLE IF NOT EXISTS ...`.
Mavjud jadvalga ustun: `try { await query(\`ALTER TABLE x ADD COLUMN IF NOT EXISTS ...\`); } catch(e) {}`.

**Route fayli** (`routes/*.js`): `express.Router()`, `const store = require('../store')`,
`const { authMiddleware } = require('../middleware/auth')`. Pattern uchun **`routes/zadanya.js` ni nusxa ol** —
`currentUser(req)` va `can(user, obyekt, action)` (store.hasPerm chaqiradi). Har handler `{ ok:true, data }`
yoki `res.status(4xx).json({ ok:false, error })` qaytaradi. Routerni `server.js` ga
`app.use('/api/<nom>', require('./routes/<nom>'))` bilan ro'yxatdan o'tkaz (130–156 qatorlar oralig'i).

**Ruxsat** (`database/ruxsat.js`): `PERM_CATALOG` ga bo'lim qo'shiladi; `ROLE_DEFAULTS` ga rol standartlari.
Tekshiruv `hasPerm(user, obyekt, action)`. Frontend mirror: `public/js/app.js` `App.canDoAction(action, obyekt)`.

**Frontend modul** (`public/js/*.js`): global obyekt (`const X = {...}; window.X = X;`). `App.data` —
bootstrap yuklagan global ma'lumot (`App.data.firms`, `.jurnal`, `.obyektlar`, ...). API chaqiruv —
`API.get/post/put/patch/del(url)` yoki `public/js/api.js` ga method qo'shib. Kalendar UI uchun
**`public/js/zadanya.js` ni namuna ol** (oylik grid, `_navOy`, `_renderBody`, modal infratuzilma).

**Tab qo'shish** (`public/js/app.js`): (a) `index.html` ga `<button class="nav-item" ...>` + `<div class="tab-panel" id="tab-X">`; (b) `showDashboard()` da nav ko'rinishini ruxsat bilan gate qilish
(295–298 qatordagi `nav-zadanya` namunasi); (c) `switchTab()` dagi `case` dispatch (1120–1136) yoki
672-qatordagi inline `if (name==='zadanya') Zadanya.init();` namunasi.

**Skriptni ulash**: yangi `public/js/*.js` fayl `index.html` oxiridagi `<script src="/js/...">` ro'yxatiga
qo'shilishi shart (zadanya.js qayerda ulanganini grep qil: `grep -n "js/zadanya.js" public/index.html`).

**Pul formati**: `Utils.formatSum(n)`, `Utils.formatCompact(n)`, `Utils.formatNumber(n)` (public/js/utils.js).
**HTML escape**: `Utils.escapeHtml(s)`.

---

## PHASE 0 — Yangi rol: `buxgalter` (boshqa phase lardan OLDIN)

Buxgalter — real to'lovni kiritadigan rol. Quyidagi **barcha** joylarga qo'shilsin:

### 0.1 `database/ruxsat.js`
- `PERM_CATALOG` (5–28 qatorlar) ga yangi bo'lim qo'sh (PHASE 2 da ham kerak):
  ```js
  { key: 'tolov', label: '💸 To\'lov rejasi', acts: ['view', 'plan', 'pay', 'edit'] },
  ```
  Ma'no: `tolov_view` ko'rish, `tolov_plan` snabjenec reja qo'yadi, `tolov_pay` buxgalter to'laydi,
  `tolov_edit` tarixni tahrirlash.
- `ROLE_DEFAULTS` (67–93) ga `buxgalter` qo'sh:
  ```js
  buxgalter: ['dashboard', 'dashboard_view', 'ostatok', 'hisobot',
              'tolov_view', 'tolov_pay', 'tolov_edit',
              'bank_view', 'bank_edit', 'moliya_view', 'moliya_edit',
              'firma_view', 'zadanya_view'],
  ```
- `snabjenec` standartiga (77-qator) `'tolov_view', 'tolov_plan'` qo'sh.
- `prorab`/`boshliq`/`pto` larga (ko'rish uchun) `'tolov_view'` qo'sh (boshliq allaqachon barcha `_view`
  oladi — tekshir; agar kerak bo'lsa qo'lda qo'shma).

### 0.2 `routes/users.js`
- ~94-qator (admin rol o'rnatishi): `['user','skladchi','prorab','snabjenec']` → `'buxgalter'` qo'sh.
- ~165-qator (token qayta yaratish ro'yxati): `['snabjenec','skladchi','prorab','kassir','boshliq']` ga
  `'buxgalter'` qo'sh (agar buxgalterga token-URL kerak bo'lsa; xohlamasa qoldir).

### 0.3 `public/js/admin.js`
- `roleLabel` map (~44-qator) ga: `buxgalter:'💸 Buxgalter'`.
- Rol `<option>` ro'yxati (~80-qator atrofida, kassir optiondan keyin):
  ```html
  <option value="buxgalter" ${dataRole==='buxgalter'?'selected':''}>💸 Buxgalter</option>
  ```
- ~122 va ~134 qatordagi rol massivlariga `'buxgalter'` qo'sh (token/obyekt UI ko'rinishi uchun).

### 0.4 `public/js/app.js`
- `showDashboard()` (223+) sidebar role badge bloki (239–244) ga buxgalter holati (ixtiyoriy):
  ```js
  else if (role === 'buxgalter') { roleEl.textContent = 'BUXGALTER'; roleEl.className = 'sidebar-user-role role-buxgalter'; }
  ```
- `_roleDefaults(role)` funksiyasi `App.canDoAction` ichida ishlatiladi — u backenddagi `ROLE_DEFAULTS` ni
  mirror qiladi. **`public/js/app.js` da `_roleDefaults` ni top** (grep: `grep -n "_roleDefaults" public/js/app.js`)
  va `buxgalter` standartlarini 0.1 dagi ro'yxat bilan bir xil qilib qo'sh.

### 0.5 `public/css/style.css` (ixtiyoriy)
- `.role-buxgalter { ... }` — boshqa `.role-*` namunasiga o'xshatib rang ber.

**Test (Phase 0):** Serverni qayta ishga tushir → Admin panelda yangi user yaratganda "Buxgalter" roli
chiqishi va saqlanishi kerak. Xato bo'lmasligi uchun `database/ruxsat.js` sintaksisini tekshir.

---

## PHASE 1 — Dashboard "Firmalar hisoboti"

### 1.1 Backend: `computeFirmaBalances` ni umumiy modulga chiqarish
Hozir u **`bot/hisobot.js`** (46–79 qator) ichida. Uni `store` qatlamiga ko'chiramiz.

1. **Yangi fayl `database/firma_hisob.js`** yarat:
   ```js
   const { query } = require('./ulanish');

   // Matnni faqat harf/raqamga keltiradi (firma nomlarini solishtirish uchun)
   function normAlnum(s) {
     return String(s == null ? '' : s).toLowerCase().replace(/[^a-z0-9а-яё]/g, '');
   }

   // Firma balanslari: Kirim (biz qarzdormiz) − Vozvrat − bank to'lovlari.
   // Manba: jurnal (tomon=firma) + bank_entries (kontragent/INN mos).
   // store.* funksiyalar bilan emas, to'g'ridan-to'g'ri DB dan o'qiymiz (circular require yo'q).
   async function computeFirmaBalances() {
     const firms      = (await query('SELECT * FROM firms WHERE active = true ORDER BY name')).rows;
     const jurnal     = (await query('SELECT tur, summa, tomon FROM jurnal')).rows;
     const bankRows   = (await query('SELECT kontragent, inn, summa FROM bank_entries')).rows;

     const out = [];
     for (const f of firms) {
       const fNorm = normAlnum(f.name);
       if (!fNorm) continue;
       let kirim = 0, vozvrat = 0, tolov = 0;
       for (const r of jurnal) {
         const tn = normAlnum(r.tomon);
         if (!tn) continue;
         if (tn === fNorm || tn.includes(fNorm) || fNorm.includes(tn)) {
           const s = Number(r.summa) || 0;
           if (r.tur === 'Kirim') kirim += s; else vozvrat += s;
         }
       }
       const inn = String(f.inn || '').trim();
       for (const b of bankRows) {
         const kn = normAlnum(b.kontragent);
         const matchName = kn && (kn.includes(fNorm) || fNorm.includes(kn));
         const matchInn  = inn && String(b.inn || '').trim() === inn;
         if (matchName || matchInn) tolov += Number(b.summa) || 0;
       }
       const balance = kirim - vozvrat - tolov; // >0 = biz qarzdormiz
       if (Math.abs(balance) > 0.5 || kirim > 0.5 || tolov > 0.5) {
         out.push({ name: f.name, inn: f.inn || '', kirim, vozvrat, tolov, balance });
       }
     }
     out.sort((a, b) => b.balance - a.balance);
     return out;
   }

   module.exports = { computeFirmaBalances, normAlnum };
   ```
2. **`database/index.js`**: `const firmaHisobMod = require('./firma_hisob');` qo'sh va `...firmaHisobMod,`
   spread ga qo'sh (20-qator atrofida zadanyaMod yonida).
3. **`bot/hisobot.js`**: lokal `computeFirmaBalances` (46–79) ni o'chirib, yuqoridan import qil:
   `const { computeFirmaBalances } = require('../store');` (fayl boshida, `store` allaqachon import qilingan —
   `store.computeFirmaBalances` deb ishlat). `normAlnum` lokal qolaversa ham bo'ladi.
   `moliyaHisobot` (167) ichidagi `computeFirmaBalances()` chaqiruvini `store.computeFirmaBalances()` ga o'zgartir.

### 1.2 Backend: API endpoint
`routes/reports.js` ga qo'sh (mavjud route fayl — `app.use('/api/reports', ...)` allaqachon ulangan):
```js
// GET /api/reports/firma-balances — firmalarga qarz balanslari (kattadan kichikka)
router.get('/firma-balances', authMiddleware, async (req, res) => {
  try {
    const data = await store.computeFirmaBalances();
    const jamiQarz = data.filter(b => b.balance > 0.5).reduce((s, b) => s + b.balance, 0);
    res.json({ ok: true, data, jamiQarz });
  } catch (e) {
    res.status(500).json({ ok: false, error: e.message });
  }
});
```
> `routes/reports.js` da `authMiddleware` va `store` import qilinganini tekshir; bo'lmasa qo'sh.
> Yangi route ni **`/filtered` kabi `:param` route lardan oldin** qo'y (konflikt bo'lmasligi uchun).

`public/js/api.js` ga method (128-qator atrofida, Reports bo'limida):
```js
async getFirmaBalances() { return this.get('/api/reports/firma-balances'); },
```

### 1.3 Frontend: Dashboard paneli
**`public/index.html`**: `#tab-dashboard` (yoki `dashboard-page`) ichida, mavjud `#dash-obyekt-grid` va
`#dash-cargo-board` yonida yangi konteyner qo'sh:
```html
<div class="card" id="dash-firma-card" style="margin-top:20px">
  <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:12px">
    <div class="card-title">💸 Firmalar hisoboti</div>
    <div id="dash-firma-total" class="mono" style="font-weight:700;cursor:pointer"
         ondblclick="Dashboard.gotoFirmaReport()" title="Hisobotga o'tish — 2 marta bosing"></div>
  </div>
  <div id="dash-firma-body"></div>
</div>
```

**`public/js/dashboard.js`**: `render()` (10–13) ga `this.loadFirmaBalances();` qo'sh. Yangi metodlar:
```js
async loadFirmaBalances() {
  const body = document.getElementById('dash-firma-body');
  const totalEl = document.getElementById('dash-firma-total');
  if (!body) return;
  let res;
  try { res = await API.getFirmaBalances(); } catch (e) { return; }
  if (!res || res.ok === false) { body.innerHTML = '<div class="empty-state"><div class="empty-state-text">Ruxsat yo\'q yoki ma\'lumot yo\'q</div></div>'; return; }
  this._firmaBalances = res.data || [];
  if (totalEl) totalEl.textContent = Utils.formatSum(res.jamiQarz || 0) + " so'm qarz";
  this._renderFirmaList('');
},

_renderFirmaList(search) {
  const body = document.getElementById('dash-firma-body');
  if (!body) return;
  const q = (search || '').toLowerCase().trim();
  // faqat biz qarzdor (balance>0) — kattadan kichikka (allaqachon sort qilingan)
  let rows = (this._firmaBalances || []).filter(b => b.balance > 0.5);
  if (q) rows = rows.filter(b => (b.name || '').toLowerCase().includes(q));
  const head = `
    <div style="margin-bottom:10px">
      <input class="f-input" id="dash-firma-search" placeholder="🔍 Firma qidirish..."
             oninput="Dashboard._renderFirmaList(this.value)" value="${Utils.escapeHtml(search || '')}">
    </div>`;
  const table = rows.length ? `
    <div class="table-wrap" style="max-height:420px;overflow:auto">
      <table><thead><tr>
        <th>Firma</th>
        <th style="text-align:right">Kirim</th>
        <th style="text-align:right">Chiqim</th>
        <th style="text-align:right">Qarz</th>
      </tr></thead><tbody>
      ${rows.map(b => `
        <tr ondblclick="Dashboard.gotoFirmaReport('${this._attr(b.name)}')" style="cursor:pointer"
            title="Hisobotda ko'rish — 2 marta bosing">
          <td>${Utils.escapeHtml(b.name)}</td>
          <td class="mono" style="text-align:right;color:var(--green)">${Utils.formatCompact(b.kirim)}</td>
          <td class="mono" style="text-align:right;color:var(--red)">${Utils.formatCompact((b.tolov||0)+(b.vozvrat||0))}</td>
          <td class="mono" style="text-align:right;font-weight:700;color:var(--orange)">${Utils.formatCompact(b.balance)}</td>
        </tr>`).join('')}
      </tbody></table>
    </div>` : '<div class="empty-state"><div class="empty-state-text">Qarz yo\'q</div></div>';
  body.innerHTML = head + table;
  // input fokusini saqlash (qayta render bo'lganda)
  const inp = document.getElementById('dash-firma-search');
  if (inp && q) { inp.focus(); inp.setSelectionRange(inp.value.length, inp.value.length); }
},

// Jami yoki firma qatori 2 marta bosilganda → Hisobotlar tabiga o'tib firma bo'yicha filtrlash
gotoFirmaReport(name) {
  const navBtn = document.getElementById('nav-hisobot');
  App.switchTab('hisobot', navBtn);
  setTimeout(() => {
    const f = document.getElementById('report-firma');
    if (f) f.value = name || '';
    if (window.Reports && Reports.generate) Reports.generate();
  }, 50);
},
```
> **`chiqim` = `tolov + vozvrat`** (boshliq aytgani: bankdan o'tgan pul + vozvrat). `qarz = balance`.
> `gotoFirmaReport` — `Reports.gotoJurnal` (reports.js 109–126) naqshini takrorlaydi.

**Test (Phase 1):** Dashboard → "Firmalar hisoboti" kartasi; jami qarz ko'rinadi; qidiruv ishlaydi;
firma qatorini 2 marta bossang Hisobotlar ochilib `report-firma` to'ladi va jadval filtrlanadi.

---

## PHASE 2 — `tolov_reja` ma'lumot qatlami + API (Feature 2b & 3 uchun umumiy)

### 2.1 Jadval — `database/jadvallar.js` (`initTables` oxiriga, log.info dan oldin)
```js
// ── TO'LOV REJASI (firmalarga to'lov) ──
// Snabjenec reja qatorlarini yaratadi (reja_summa), buxgalter fakt to'lovni yozadi (fakt_summa).
// Bir "plan_group" = bitta yukni/firmani bo'lib to'lash jadvali (bir nechta sanali qator).
await query(`CREATE TABLE IF NOT EXISTS tolov_reja (
  id VARCHAR(50) PRIMARY KEY,
  obyekt VARCHAR(100),
  firma_id VARCHAR(50),
  firma_nomi VARCHAR(255) NOT NULL,
  nakladnoy_id VARCHAR(50),
  plan_group VARCHAR(50),
  jami_summa NUMERIC(15,2) DEFAULT 0,
  sana VARCHAR(20) NOT NULL,            -- rejalashtirilgan to'lov sanasi YYYY-MM-DD
  reja_summa NUMERIC(15,2) DEFAULT 0,   -- shu kunda to'lanishi REJALANGAN summa
  fakt_summa NUMERIC(15,2) DEFAULT 0,   -- buxgalter kiritgan REAL to'langan summa
  fakt_sana VARCHAR(20),                -- real to'langan sana
  status VARCHAR(20) DEFAULT 'rejada',  -- rejada | tolandi | qisman
  izoh TEXT,
  created_by VARCHAR(100),              -- snabjenec
  paid_by VARCHAR(100),                 -- buxgalter
  created_at TIMESTAMP DEFAULT NOW(),
  updated_at TIMESTAMP DEFAULT NOW()
)`);
try { await query(`CREATE INDEX IF NOT EXISTS tolov_reja_sana_idx ON tolov_reja(sana)`); } catch(e) {}
try { await query(`CREATE INDEX IF NOT EXISTS tolov_reja_firma_idx ON tolov_reja(firma_nomi)`); } catch(e) {}
try { await query(`CREATE INDEX IF NOT EXISTS tolov_reja_obyekt_idx ON tolov_reja(obyekt)`); } catch(e) {}
```

### 2.2 DB modul — yangi fayl `database/tolov.js`
```js
const { query } = require('./ulanish');
const { uid, clean } = require('./yordamchi');

// filter: { obyekt, oy:'YYYY-MM', firma_nomi, from:'YYYY-MM-DD', to:'YYYY-MM-DD' }
async function getTolovReja(filter = {}) {
  const conds = [], params = [];
  if (filter.obyekt && filter.obyekt !== 'Barchasi') { params.push(filter.obyekt); conds.push(`obyekt = $${params.length}`); }
  if (filter.firma_nomi) { params.push(filter.firma_nomi); conds.push(`firma_nomi = $${params.length}`); }
  if (filter.oy && /^\d{4}-\d{2}$/.test(filter.oy)) { params.push(filter.oy + '-%'); conds.push(`sana LIKE $${params.length}`); }
  if (filter.from) { params.push(filter.from); conds.push(`sana >= $${params.length}`); }
  if (filter.to)   { params.push(filter.to);   conds.push(`sana <= $${params.length}`); }
  const where = conds.length ? 'WHERE ' + conds.join(' AND ') : '';
  const res = await query(`SELECT * FROM tolov_reja ${where} ORDER BY sana, firma_nomi`, params);
  return res.rows;
}

async function getTolovById(id) {
  const res = await query('SELECT * FROM tolov_reja WHERE id = $1', [id]);
  return res.rows[0] || null;
}

// Bitta reja qatori (snabjenec yoki board qo'lda qo'shadi)
async function createTolovReja(d) {
  const id = uid('TLV');
  const res = await query(`
    INSERT INTO tolov_reja (id, obyekt, firma_id, firma_nomi, nakladnoy_id, plan_group,
      jami_summa, sana, reja_summa, izoh, created_by, created_at, updated_at)
    VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,NOW(),NOW()) RETURNING *
  `, [id, d.obyekt || null, d.firma_id || null, clean(d.firma_nomi || ''), d.nakladnoy_id || null,
      d.plan_group || id, Number(d.jami_summa) || 0, d.sana, Number(d.reja_summa) || 0,
      d.izoh || null, d.created_by || null]);
  return res.rows[0];
}

// Yukni bo'lib to'lash: bitta plan_group ostida bir nechta sanali qator generatsiya qilish.
// installments: [{ sana, summa }]  (frontend generatsiya qiladi)
async function createTolovPlan({ obyekt, firma_id, firma_nomi, nakladnoy_id, jami_summa, installments, created_by }) {
  const group = uid('TPG');
  const out = [];
  for (const it of (installments || [])) {
    if (!it.sana || !(Number(it.summa) > 0)) continue;
    const row = await createTolovReja({
      obyekt, firma_id, firma_nomi, nakladnoy_id, plan_group: group,
      jami_summa: Number(jami_summa) || 0, sana: it.sana, reja_summa: Number(it.summa), created_by
    });
    out.push(row);
  }
  return { plan_group: group, rows: out };
}

// Snabjenec rejasini tahrirlash (faqat reja maydonlari)
async function updateTolovReja(id, d) {
  const allowed = ['obyekt', 'firma_nomi', 'sana', 'reja_summa', 'izoh', 'jami_summa', 'nakladnoy_id'];
  const fields = [], params = [];
  for (const k of allowed) if (d[k] !== undefined) { params.push(d[k] === '' ? null : d[k]); fields.push(`${k} = $${params.length}`); }
  if (!fields.length) return getTolovById(id);
  fields.push('updated_at = NOW()'); params.push(id);
  const res = await query(`UPDATE tolov_reja SET ${fields.join(', ')} WHERE id = $${params.length} RETURNING *`, params);
  return res.rows[0] || null;
}

// Buxgalter fakt to'lovni yozadi (faqat fakt maydonlari + status avtomatik)
async function setTolovFakt(id, { fakt_summa, fakt_sana, paid_by, izoh }) {
  const row = await getTolovById(id);
  if (!row) return null;
  const fakt = Number(fakt_summa) || 0;
  const reja = Number(row.reja_summa) || 0;
  const status = fakt <= 0 ? 'rejada' : (fakt + 0.5 >= reja ? 'tolandi' : 'qisman');
  const res = await query(`
    UPDATE tolov_reja SET fakt_summa = $2, fakt_sana = $3, paid_by = $4,
      izoh = COALESCE($5, izoh), status = $6, updated_at = NOW()
    WHERE id = $1 RETURNING *
  `, [id, fakt, fakt_sana || row.sana, paid_by || null, izoh ?? null, status]);
  return res.rows[0] || null;
}

async function deleteTolovReja(id) { await query('DELETE FROM tolov_reja WHERE id = $1', [id]); return true; }

// 12 oylik xulosa: { 'YYYY-MM': { reja, fakt, qoldiq, count } }
async function getTolovYillik(year, obyekt) {
  const params = [year + '-%'];
  let where = `sana LIKE $1`;
  if (obyekt && obyekt !== 'Barchasi') { params.push(obyekt); where += ` AND obyekt = $${params.length}`; }
  const res = await query(`
    SELECT substring(sana,1,7) AS oy, SUM(reja_summa) AS reja, SUM(fakt_summa) AS fakt, COUNT(*) AS cnt
    FROM tolov_reja WHERE ${where} GROUP BY oy ORDER BY oy
  `, params);
  return res.rows;
}

module.exports = {
  getTolovReja, getTolovById, createTolovReja, createTolovPlan,
  updateTolovReja, setTolovFakt, deleteTolovReja, getTolovYillik,
};
```
`database/index.js`: `const tolovMod = require('./tolov');` + `...tolovMod,` spread.

### 2.3 Route — yangi fayl `routes/tolov.js`
`routes/zadanya.js` ni namuna ol. Ruxsat amallari:
- `GET /` (ro'yxat/kalendar) → `tolov_view`
- `GET /yillik` (12 oy xulosa) → `tolov_view`
- `POST /` (bitta reja qator) va `POST /plan` (bo'lib to'lash) → `tolov_plan`
- `PUT /:id` (reja tahrirlash) → `tolov_plan` (yoki tarix bo'lsa `tolov_edit` — pastga qara)
- `PATCH /:id/fakt` (buxgalter fakt) → `tolov_pay`
- `DELETE /:id` → `tolov_edit`

```js
const express = require('express');
const router = express.Router();
const store = require('../store');
const log = require('../utils/logger')('tolov');
const { authMiddleware } = require('../middleware/auth');

async function currentUser(req) {
  const u = req.user || {};
  if (['admin', 'owner'].includes(u.role)) return { login: u.login, role: u.role };
  return (await store.getUser(u.login)) || { login: u.login, role: u.role };
}
function can(user, obyekt, action) {
  if (!user) return false;
  if (['admin', 'owner'].includes(user.role)) return true;
  return store.hasPerm(user, obyekt || '', action);
}
const today = () => new Date().toISOString().slice(0, 10);

router.get('/', authMiddleware, async (req, res) => {
  try {
    const user = await currentUser(req);
    const { obyekt, oy, firma_nomi, from, to } = req.query;
    if (!can(user, obyekt, 'tolov_view')) return res.status(403).json({ ok:false, error:"Ruxsat yo'q" });
    const data = await store.getTolovReja({ obyekt, oy, firma_nomi, from, to });
    res.json({ ok: true, data });
  } catch (e) { log.error('tolov list', { error: e.message }); res.status(500).json({ ok:false, error:e.message }); }
});

router.get('/yillik', authMiddleware, async (req, res) => {
  try {
    const user = await currentUser(req);
    const { year, obyekt } = req.query;
    if (!can(user, obyekt, 'tolov_view')) return res.status(403).json({ ok:false, error:"Ruxsat yo'q" });
    const data = await store.getTolovYillik(year || String(new Date().getFullYear()), obyekt);
    res.json({ ok: true, data });
  } catch (e) { res.status(500).json({ ok:false, error:e.message }); }
});

router.post('/', authMiddleware, async (req, res) => {
  try {
    const user = await currentUser(req);
    const b = req.body || {};
    if (!b.firma_nomi || !b.sana) return res.status(400).json({ ok:false, error:'firma_nomi va sana kerak' });
    if (!can(user, b.obyekt, 'tolov_plan')) return res.status(403).json({ ok:false, error:"Reja: ruxsat yo'q" });
    const row = await store.createTolovReja({ ...b, created_by: user.login });
    res.json({ ok: true, data: row });
  } catch (e) { res.status(500).json({ ok:false, error:e.message }); }
});

router.post('/plan', authMiddleware, async (req, res) => {
  try {
    const user = await currentUser(req);
    const b = req.body || {};
    if (!b.firma_nomi || !Array.isArray(b.installments) || !b.installments.length)
      return res.status(400).json({ ok:false, error:'firma_nomi va installments kerak' });
    if (!can(user, b.obyekt, 'tolov_plan')) return res.status(403).json({ ok:false, error:"Reja: ruxsat yo'q" });
    const data = await store.createTolovPlan({ ...b, created_by: user.login });
    res.json({ ok: true, data });
  } catch (e) { res.status(500).json({ ok:false, error:e.message }); }
});

router.put('/:id', authMiddleware, async (req, res) => {
  try {
    const user = await currentUser(req);
    const row = await store.getTolovById(req.params.id);
    if (!row) return res.status(404).json({ ok:false, error:'Topilmadi' });
    // Tarixiy (o'tgan sanali) qatorni faqat tolov_edit tahrirlay oladi
    const isPast = row.sana < today();
    const needed = isPast ? 'tolov_edit' : 'tolov_plan';
    if (!can(user, row.obyekt, needed)) return res.status(403).json({ ok:false, error:"Tahrirlash: ruxsat yo'q" });
    const data = await store.updateTolovReja(row.id, req.body || {});
    res.json({ ok: true, data });
  } catch (e) { res.status(500).json({ ok:false, error:e.message }); }
});

router.patch('/:id/fakt', authMiddleware, async (req, res) => {
  try {
    const user = await currentUser(req);
    const row = await store.getTolovById(req.params.id);
    if (!row) return res.status(404).json({ ok:false, error:'Topilmadi' });
    if (!can(user, row.obyekt, 'tolov_pay')) return res.status(403).json({ ok:false, error:"To'lov: ruxsat yo'q" });
    const data = await store.setTolovFakt(row.id, { ...req.body, paid_by: user.login });
    res.json({ ok: true, data });
  } catch (e) { res.status(500).json({ ok:false, error:e.message }); }
});

router.delete('/:id', authMiddleware, async (req, res) => {
  try {
    const user = await currentUser(req);
    const row = await store.getTolovById(req.params.id);
    if (!row) return res.status(404).json({ ok:false, error:'Topilmadi' });
    if (!can(user, row.obyekt, 'tolov_edit')) return res.status(403).json({ ok:false, error:"O'chirish: ruxsat yo'q" });
    await store.deleteTolovReja(row.id);
    res.json({ ok: true });
  } catch (e) { res.status(500).json({ ok:false, error:e.message }); }
});

module.exports = router;
```
`server.js` (156-qatordan keyin): `app.use('/api/tolov', require('./routes/tolov'));`

`public/js/api.js` ga (ixtiyoriy, lekin tavsiya) method qo'shma — `API.get/post/...` to'g'ridan ishlatamiz.

**Test (Phase 2):** `POST /api/tolov` (snabjenec login bilan) reja yaratadi; `PATCH /:id/fakt`
(buxgalter login) fakt yozadi; snabjenec `PATCH /fakt` ga 403 olishi kerak; `GET /api/tolov/yillik?year=2026`
oylik xulosa qaytaradi.

---

## PHASE 3 — Firmalarga to'lov board (Excel ko'rinish) — Feature 3

Yangi tab **"To'lov rejasi"**. Chap = bugungi to'lovlar, o'ng = tarix. Firmalar tepadan pastga,
yonida qarzi va bugun to'lanishi kerak; o'ngda history.

### 3.1 HTML/nav/tab
- `index.html` nav ga (nav-hisobot yonida):
  ```html
  <button class="nav-item" onclick="App.switchTab('tolov', this)" id="nav-tolov">
    <span class="nav-icon">💸</span> <span>To'lov rejasi</span>
  </button>
  ```
- `index.html` tab panel: `<div class="tab-panel" id="tab-tolov"><div id="tolov-root"></div></div>`
- `app.js showDashboard()`: nav gate (295-namuna):
  ```js
  const canTolov = isAdmOwn || ['snabjenec','buxgalter','boshliq'].includes(role) || App.hasAnyPerm(['tolov_view','tolov_plan','tolov_pay']);
  const navTolov = document.getElementById('nav-tolov');
  if (navTolov) navTolov.style.display = canTolov ? 'flex' : 'none';
  ```
- `app.js switchTab()` case (1130-namuna): `case 'tolov': if (window.TolovBoard) TolovBoard.init(); break;`
  (yoki 672-qatordagi inline `if (name==='tolov') TolovBoard.init();`).
- `index.html` script ro'yxatiga `<script src="/js/tolov.js"></script>` qo'sh (zadanya.js yonida).

### 3.2 `public/js/tolov.js` — board modul
Asosiy mantiq:
- Obyekt + sana tanlovi (default bugun). `App.canDoAction('tolov_plan'/'tolov_pay'/'tolov_edit', obyekt)`
  bilan tugmalarni gate qil.
- **Chap panel (bugun):** bugungi sanaga (`sana == today`) tegishli `tolov_reja` qatorlari, firma bo'yicha.
  Har qator: firma nomi, **Qarz** (PHASE 1 `getFirmaBalances` dan o'sha firma `balance`), **Reja summa**
  (snabjenec, `tolov_plan` bo'lsa inline tahrir), **Fakt summa** (buxgalter, `tolov_pay` bo'lsa inline input;
  snabjenec uchun faqat ko'rinadi, `disabled`).
- **O'ng panel (tarix):** `sana < today` qatorlar, sanadan teskari tartibda; `tolov_edit` bo'lsa tahrir/o'chir.
- Yuqorida "➕ Reja qo'shish" (`tolov_plan`) — firma, sana, summa; va "📅 Bo'lib to'lash" (PHASE 4 generator modali).

Skelet (zadanya.js modal/escape yordamchilarini nusxa ol):
```js
const TolovBoard = {
  _obyekt: '', _sana: '', _rows: [], _balances: {},

  async init() {
    const root = document.getElementById('tolov-root');
    if (!root) return;
    this._obyektlar = (App.data?.obyektlar || []).filter(o => o && o !== 'Barchasi');
    if (!this._obyekt) this._obyekt = this._obyektlar[0] || 'Barchasi';
    if (!this._sana) this._sana = new Date().toISOString().slice(0,10);
    await this._loadBalances();
    await this._load();
    this._render();
  },
  _can(a) { return App.canDoAction && App.canDoAction(a, this._obyekt); },
  async _loadBalances() {
    try {
      const res = await API.getFirmaBalances();
      this._balances = {};
      (res?.data || []).forEach(b => { this._balances[b.name] = b.balance; });
    } catch (e) { this._balances = {}; }
  },
  async _load() {
    const q = `?obyekt=${encodeURIComponent(this._obyekt)}`;
    const res = await API.get('/api/tolov' + q);
    this._rows = res?.data || [];
  },
  _render() { /* chap (bugun) + o'ng (tarix) jadval; quyidagi handlerlarni ishlat */ },

  // Snabjenec reja qatori qo'shadi
  async addReja() {
    if (!this._can('tolov_plan')) return alert("Ruxsat yo'q");
    // modal: firma (App.data.firms datalist), sana, reja_summa
    // POST /api/tolov { obyekt, firma_nomi, sana, reja_summa, jami_summa }
  },
  // Buxgalter fakt yozadi
  async saveFakt(id, faktSumma) {
    if (!this._can('tolov_pay')) return alert("Ruxsat yo'q");
    const res = await API.patch('/api/tolov/' + id + '/fakt', { fakt_summa: Number(faktSumma), fakt_sana: this._sana });
    if (res?.ok) { await this._load(); this._render(); } else alert(res?.error || 'Xato');
  },
  async editReja(id, field, val) {
    if (!this._can('tolov_plan')) return alert("Ruxsat yo'q");
    const res = await API.put('/api/tolov/' + id, { [field]: field==='reja_summa' ? Number(val) : val });
    if (res?.ok) { await this._load(); this._render(); } else alert(res?.error || 'Xato');
  },
  async delRow(id) {
    if (!this._can('tolov_edit')) return alert("Ruxsat yo'q");
    if (!confirm("O'chirilsinmi?")) return;
    const res = await API.del('/api/tolov/' + id);
    if (res?.ok) { await this._load(); this._render(); } else alert(res?.error || 'Xato');
  },
};
window.TolovBoard = TolovBoard;
```
**MUHIM ruxsat qoidasi (board UI):** Fakt input snabjenec uchun `disabled` (faqat `tolov_pay` bo'lsa
tahrirlanadi); Reja input buxgalter uchun `disabled` (faqat `tolov_plan` bo'lsa). Backend allaqachon
buni majburlaydi (PHASE 2.3) — UI shunchaki tugmalarni yashiradi/disable qiladi.

**Test (Phase 3):** snabjenec login → reja qo'sha oladi, fakt input disabled; buxgalter login → fakt
yoza oladi, reja input disabled; tarix (o'tgan sana) faqat `tolov_edit` bilan tahrirlanadi; qarz ustuni
PHASE 1 balansidan to'g'ri ko'rinadi.

---

## PHASE 4 — To'lov kalendari (12 oy → oy → kun) + bo'lib to'lash generatori — Feature 2b

`tolov_reja` ni kalendar sifatida ko'rsatish. **`public/js/zadanya.js` kalendar gridini namuna ol.**

### 4.1 Bo'lib to'lash generatori (modal — TolovBoard ichida yoki alohida)
Foydalanuvchi kiritadi: firma, jami_summa, boshlanish sanasi, **chastota**
(`kunlik | haftalik | hafta2 | hafta3 | oylik`) va **bo'laklar soni** (yoki tugash sanasi).
Frontend `installments = [{ sana, summa }]` generatsiya qiladi, keyin `POST /api/tolov/plan` yuboradi.

Generator yordamchi (toza, deterministik — Sonnet shuni ishlat):
```js
// chastota intervalini kunlarda beradi; hafta2/hafta3 — haftada 2/3 marta (interval taxminiy)
function genInstallments(jami, startSana, chastota, bolaklar) {
  const total = Number(jami) || 0;
  const n = Math.max(1, Number(bolaklar) || 1);
  const stepDays = { kunlik: 1, hafta3: 2, hafta2: 3, haftalik: 7, oylik: 30 }[chastota] || 7;
  const per = Math.floor((total / n) * 100) / 100;     // teng bo'lak (2 kasr)
  const out = [];
  const d = new Date(startSana + 'T00:00:00');
  let sum = 0;
  for (let i = 0; i < n; i++) {
    const summa = (i === n - 1) ? Math.round((total - sum) * 100) / 100 : per; // oxirgisi qoldiqni yopadi
    sum += per;
    out.push({ sana: d.toISOString().slice(0, 10), summa });
    if (chastota === 'oylik') d.setMonth(d.getMonth() + 1);
    else d.setDate(d.getDate() + stepDays);
  }
  return out;
}
```
> `oylik` uchun `setMonth`, qolganlari uchun `setDate(+stepDays)`. Oxirgi bo'lak yaxlitlash qoldig'ini yopadi.

### 4.2 Kalendar ko'rinishlari
Yangi tab **"To'lov kalendari"** (yoki TolovBoard ichida "Kalendar" ko'rinishi tugmasi). Uch daraja:
1. **12-oylik:** `GET /api/tolov/yillik?year=YYYY&obyekt=` → 12 ta karta, har birida `reja`/`fakt`/qoldiq.
   Oy kartasini bossang (2-darajaga).
2. **Oylik grid (zadanya namunasi):** `GET /api/tolov?obyekt=&oy=YYYY-MM`. Har kun yacheykasida o'sha
   kunning jami `reja_summa` si (chip). Kunni bossang (3-daraja).
3. **Kunlik detal:** o'sha kundagi qatorlar + **firmalar hisobi** (PHASE 1 balanslari) shu yerda chiqadi
   (boshliq "yacheykaga kirganda firmalar hisbi chiqaversin" degani).

Kalendar gridini `Zadanya._renderBody` (zadanya.js 102–168) dan deyarli aynan ko'chir, faqat:
- `byDay` ni `reja_summa` yig'indisi bilan to'ldir (sana = `row.sana`).
- chip matni: `Utils.formatCompact(kunReja) + " so'm"`.
- `onclick` → kunlik detal modalini och.
- 12-oylik va oy navigatsiyasi uchun `_navOy`/`_oyLabel`/`_WD`/`_MON` ni o'sha holicha qayta ishlat.

`index.html` ga nav/tab (PHASE 3.1 kabi) yoki TolovBoard ichida ko'rinish almashtirgich qo'sh.
Yangi modul bo'lsa `public/js/tolov-kalendar.js` + script tag + `switchTab` case.

**Test (Phase 4):** Bo'lib to'lash modalida jami=1,200,000, chastota=haftalik, bo'laklar=4 →
4 ta qator (har biri 300,000, oxirgisi qoldiqni yopadi) hosil bo'ladi; kalendarda 4 ta hafta yacheykasida
ko'rinadi; 12-oylik xulosada to'g'ri yig'indi; kun yacheykasiga kirsang o'sha kun qatorlari + firmalar
hisobi chiqadi.

---

## PHASE 5 — Zayavka yetkazish sanasi + Snabjens vazifasi kalendari — Feature 2a

Snabjenec zayavkani tartiblaganda yuk **aniq qaysi kunda kelishini** kiritadi va bu kalendarda ko'rinadi.

### 5.1 DB — yetkazish sanasi ustuni
`database/jadvallar.js` (zayavka ALTER lar yonida, 280–289):
```js
try { await query(`ALTER TABLE zayavka ADD COLUMN IF NOT EXISTS yetkazish_sana VARCHAR(20)`); } catch(e) {}
```
`database/zakazlar.js` `updateZayavka` (mavjud) `allowed`/UPDATE ro'yxatiga `yetkazish_sana` qo'sh
(faylni ochib `updateZayavka` ni topib, boshqa maydonlar yonida qo'sh).

### 5.2 Backend — assign/update da sanani qabul qilish
`routes/zayavka.js` da snabjenec zayavkani tartiblaydigan handler (assign yoki update) `yetkazish_sana`
ni `req.body` dan o'qib `store.updateZayavka(id, { yetkazish_sana })` ga uzatsin. (Faylni ochib mavjud
`/:id/assign` yoki `PUT /:id` handlerga `yetkazish_sana` ni qo'sh.)

### 5.3 Frontend — snabjenec UI da sana kiritish
`public/js/zayavka.js` da snabjenec zayavkani tartiblash/assign qiladigan formaga `<input type="date"
id="zay-yetkazish">` qo'sh va assign/update chaqiruviga `yetkazish_sana` ni qo'sh. (Mavjud assign
funksiyasini grep qil: `grep -n "assign" public/js/zayavka.js`.)

### 5.4 "Snabjens vazifasi" — kalendar
Eng kam kodli yo'l: **mavjud Zadanya kalendarini kengaytirish** — `Zadanya._load()` dan keyin o'sha
obyekt/oy uchun `GET /api/zayavka?obyekt=...` (yoki yangi `?oy=`) chaqirib, `yetkazish_sana` bor
zayavkalarni kalendarga 🚚 chip sifatida qo'shish. Chip bosilganda yuk tafsiloti modal.
- `Zadanya._renderBody` `byDay` ni to'ldirganda, zayavka `yetkazish_sana` larni ham `starts` ga
  o'xshash alohida `delivery` massivga sol va chip rang `🚚` bilan chiz.
- Bu obyektda bitta kalendarda **prorab ishlari (zadanya) + snabjenec yuklari** birga ko'rinadi —
  boshliq aytgani.

> Muqobil (agar Zadanyaga aralashtirish murakkab bo'lsa): To'lov kalendariga (PHASE 4) yetkazish chiplarini
> qo'sh. Lekin tavsiya — Zadanya kalendariga qo'shish (chunki "bitta obyektda sanalar bo'yicha" talab).

**Test (Phase 5):** snabjenec zayavkani tartiblaganda yetkazish sanasini kiritadi → Zadanya
kalendarida o'sha kunda 🚚 chip; chip bosilsa yuk tafsiloti; prorab zadanyalari bilan birga ko'rinadi.

---

## Yakuniy tekshiruv (end-to-end)

1. `node server.js` (yoki `npm start`) — `initTables` xatosiz, "Barcha jadvallar tayyor" log; `tolov_reja`
   yaratilgani va `zayavka.yetkazish_sana` qo'shilganini tekshir.
2. **Phase 0:** Admin → user yaratish → "Buxgalter" roli tanlanadi va saqlanadi.
3. **Phase 1:** admin/boshliq login → Dashboard "Firmalar hisoboti": jami qarz, qidiruv, 2 marta bosish →
   Hisobotlar firma bo'yicha filtrlangan.
4. **Phase 2/3:** snabjenec → reja qo'shadi (fakt disabled); buxgalter → fakt yozadi (reja disabled);
   tarix faqat `tolov_edit` bilan o'zgaradi. 403 lar to'g'ri.
5. **Phase 4:** bo'lib to'lash generatori; 12-oy → oy → kun navigatsiya; kun yacheykasida firmalar hisobi.
6. **Phase 5:** zayavka yetkazish sanasi → Zadanya kalendarida 🚚 chip.
7. Brauzer konsolida JS xato yo'q; har API `{ ok:true }` qaytaradi; ruxsatsiz rollarga 403.

## Tavsiya etilgan ish tartibi
**Phase 0 → 1 → 2 → 3 → 4 → 5.** Har phase dan keyin serverni qayta ishga tushirib sinab ko'r,
keyin keyingisiga o't. Phase 2 (ma'lumot qatlami) Phase 3 va 4 uchun poydevor — uni mustahkam qil.

## O'zgaradigan/yaratiladigan fayllar (qisqa ro'yxat)
- **Yangi:** `database/firma_hisob.js`, `database/tolov.js`, `routes/tolov.js`, `public/js/tolov.js`,
  (ixtiyoriy) `public/js/tolov-kalendar.js`.
- **O'zgaradi:** `database/index.js`, `database/jadvallar.js`, `database/ruxsat.js`, `database/zakazlar.js`,
  `bot/hisobot.js`, `routes/reports.js`, `routes/zayavka.js`, `routes/users.js`, `server.js`,
  `public/index.html`, `public/js/api.js`, `public/js/app.js`, `public/js/admin.js`,
  `public/js/dashboard.js`, `public/js/zadanya.js`, `public/js/zayavka.js`, (ixtiyoriy) `public/css/style.css`.

---

