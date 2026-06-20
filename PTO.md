# PTO moduli — holat va reja

> Maqsad: Smeta daraxtini **ish turlari**ga bo'lish, normadan avto-sarf, joydan-joyga ko'chirish.
> Daraxt: **Obyekt → Blok → Qavat → Ish turi → Material**

---

## ✅ BO'LDI (mavjud)

- `pto_smeta` jadval: obyekt/blok/qavat/padez/mahsulot/olv/miqdor — tekis ro'yxat
- Smeta daraxti UI: Obyekt → Blok → Qavat → Material (yig'indi + fakt + qolgan + %)
- `ish_turlari` jadval: parent_id (bosqich) + normalar JSONB (1 birlikka material)
- Limitlar (bosqich/qavat darajasigacha), M-29 (norma vs fakt), Tahlil, Taqsimlash (brigada→bosqich)
- Excel import: ish-turlari, smeta-rows, limits
- Endpointlar: `/smeta-tree`, `/smeta` (CRUD), `/ish-turlari`, `/limits`, `/hajmlar`, `/m29`, `/tahlil`, `/assignments`

---

## 📄 HUJJAT-FORMALAR (hammasi kerak)

| Forma | Nima | Holat |
|---|---|---|
| **М-29** | Material sarfi (norma vs fakt) | ✅ bor |
| **КС-2** (Forma 2) | Bajarilgan ishlar dalolatnomasi (akt) | ⬜ |
| **КС-3** (Forma 3) | Bajarilgan ishlar qiymati spravkasi | ⬜ |
| **КС-6** | Umumiy ishlar jurnali | ⬜ |
| **КС-6а** | Bajarilgan ishlar hisobi jurnali | ⬜ |
| **М-19** | Material qoldiq hisoboti | ⬜ (qisman ombor qoldig'ida) |
| **Forma 5** | (aniqlanmagan — namuna kerak) | ⬜ |

> КС-2 → КС-3 zanjiri: ish hajmi×narx = bajarilgan summa. Bular ish-turi qatlami + narx ustuni bo'lgach quriladi.

---

## ⬜ QOLDI — Asosiy feature (ish turi qatlami) — 🔨 BOSHLANDI

### DB (`database/jadvallar.js`)
- [x] `pto_smeta` ga ustun: `ish_turi`, `ish_turi_id`, `koeff`, `narx`, `kod` (jadvallar.js, ADD COLUMN IF NOT EXISTS)
- [x] Eski qatorlar `ish_turi=NULL` → "— Boshqa —" guruhi (buzilmaydi)

### Backend (`routes/pto.js`)
- [x] `POST /smeta` ga `ish_turi, ish_turi_id, koeff, narx, kod` qabul qildirildi
- [x] `PUT /smeta/:id` — dinamik (ish_turi/koeff/narx/kod ham tahrir bo'ladi)
- [x] `POST /smeta/copy` — qatorlarni nusxalash (A blok→B blok, ixtiyoriy ishTuri filtri)
- [x] `POST /smeta/from-norma` — `normalar` × hajm × koeff = miqdor → avto-yaratish (avto-sarf)
- [x] `smeta-tree` — `SELECT *` orqali yangi ustunlar avtomatik keladi

### Frontend (`public/js/pto.js`)
- [x] `_renderQavatNode` → ish turi bo'yicha guruhlash + `_renderIshTuriGroup`
- [x] Qavat toolbar: "+ Ish turi (normadan)", "+ Material (qo'lda)", "📋 Ko'chirish"
- [x] Add-formaga tahrirlanadigan "Ish turi" inputi (datalist)
- [x] `_doFromNorma`, `_doCopy` handlerlari
- [ ] ⚠️ TEST: brauzerda sinab ko'rish (norma×hajm, ko'chirish, guruhlash) — hali qilinmadi

---

## ⬜ QOLDI — PTO to'liqligi (prioritet bo'yicha)

**Birinchi (busiz hisobot ishonarsiz):**
- [ ] **#1 Chiqindi/yo'qotish koeff.** — armatura ~2-3%, beton ~1.5%; norma ustiga. (`ish_turlari.normalar` ga `koeff` maydoni)
- [ ] **#2 O'lchov birligi konvertatsiyasi** — armatura pog'.metr↔tonna (diametr og'irligi). Smeta vs ombor birligi mos kelmasa M-29 noto'g'ri.
- [ ] **#4 Narx/summa** — hozir faqat miqdor. Budjet so'm = miqdor×narx; plan-narx vs fakt-narx farqi.

**Keyin (sen aytgan, qabul qilingan):**
- [ ] Mahsulot davlat standart narxi (GOST reference narx)
- [ ] Mahsulot kodi (GOST/katalog kodi)

**Keyingi bosqich:**
- [ ] #5 Smeta versiyalash / o'zgartirish tarixi (kim/qachon/sabab)
- [ ] #6 Bajarilgan ish akti (КС-2, qavat % bajarildi → hajm shundan keladi)
- [ ] #3 Mehnat normasi (chel-soat / ЕНиР) — ish haqi/odam-soat
- [ ] #7 Material almashtirish/ekvivalent (M300↔M350)
- [ ] #8 Vozvrat materiallar (opalubka qayta ishlatish — aylanma)
- [ ] #9 Norma manbasi havolasi (ГЭСН/ЕНиР/ГОСТ raqami)

---

## 👷 PRORAB JURNALI (yo'naltirish jurnali) — 🔨 BOSHLANDI

> Konsepsiya: 2-jurnal. Jurnal-1 = skladchi (xomchot, kirim+chiqim). Jurnal-2 = prorab — **faqat chiqim**, har chiqim qaysi ishga (ish_turi) ketganini belgilaydi. Narx/kirim/nakladnoy **takrorlanmaydi** — `jurnal_id` orqali jurnal-1 ga havola, timeline shundan.
> Qaror (user): **alohida jadval**, **prorab qo'lda ish_turi belgilaydi**, **menyu-menyu detal**.

### DB (`jadvallar.js`)
- [x] `prorab_jurnal` jadval: jurnal_id (UNIQUE→bir chiqim bir marta), abyom_id, obyekt/blok/qavat, mahsulot/miqdor/olv, ish_turi, status, prorab_login, izoh
- [x] `ruxsat.js`: prorab roliga `prorab_jurnal` ruxsati qo'shildi

### Backend (`routes/prorab.js`, JWT)
- [x] `GET /jurnal/pending?obyekt=` — hali yo'naltirilmagan chiqimlar (jurnal chiqim − prorab_jurnal)
- [x] `POST /jurnal/assign` `{jurnal_id, ish_turi, izoh}` — yo'naltirish (+ jurnal.ish_turi ni ham yangilaydi)
- [x] `GET /jurnal?obyekt=` — yo'naltirilgan qatorlar (daraxt uchun)
- [x] `PUT /jurnal/:id`, `DELETE /jurnal/:id` (bekor qilish → pending ga qaytadi)
- [x] `GET /jurnal/timeline?obyekt=&mahsulot=[&blok=&qavat=]` — kirim+chiqim tarixi (qachon keldi/chiqdi)
- [x] `GET /ish-turlari` — prorab dropdown uchun (pto_view talab qilmaydi)

### Frontend (`public/js/prorab-jurnal.js` + index.html nav/tab + app.js)
- [x] Yangi nav `👷 Prorab jurnali` (admin/owner/prorab/pto/`prorab_jurnal` ko'radi)
- [x] Pending jadval: ish_turi tanlab "Yo'naltir"
- [x] Daraxt: blok→qavat→ish_turi→material, summa bilan
- [x] Material bosilsa timeline ochiladi (kirim/chiqim, sana, narx, nakladnoy)
- [x] "↩️" bekor qilish
- [ ] ⚠️ TEST: server restart (jadval+perm) → prorab login → pending yo'naltir → tree → timeline

### Keyin (prorab jurnali bo'yicha)
- [ ] Brigadir dalolatnomasi nakladnoy ko'rinishi (rasxot_requests dan, URL bilan)
- [ ] PTO smeta (budjet) vs prorab fakt (chiqim) solishtiruv — ish_turi kesimida
- [ ] Token-portal (mobil prorab) uchun ham shu jurnal (hozir faqat JWT asosiy ilova)

---

## Keyingi qadam
1. Prorab jurnalini brauzerda test qilish (yuqoridagi ⚠️).
2. PTO smeta: narx/summa UI (#4), koeff (#1), birlik konvertatsiya (#2).
3. КС-2/КС-3 formalar (ish-turi qatlami + narx tayyor bo'lgach).
Diqqat: DB model bir marta to'g'ri qurilgan — narx/koeff/kod ustunlari pto_smeta da bor, prorab_jurnal jurnal-1 ga havola qiladi.
