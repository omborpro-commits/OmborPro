# Task 2 — OmborPro sotuv sayti rejasi

Maqsad: OmborPro uchun alohida marketing va sotuv sayti tayyorlash. Bu sayt asosiy app bilan aralashmaydi va alohida `landing/` papkada yoki alohida repo sifatida yuritiladi.

## 1. Maqsad

Sayt quyidagilar uchun ishlaydi:
- mahsulotni tushuntirish
- tariflarni ko'rsatish
- demo yoki lead yig'ish
- Telegram yoki forma orqali aloqa olish
- OmborPro'ni Excel va oddiy ombor yuritish usullaridan afzal ekanini ko'rsatish

## 2. Texnik yo'nalish

Tavsiya:
- Framework: `Astro` yoki `SvelteKit`
- Alternativ: oddiy `HTML/CSS/JS`
- Hosting: `Render Static Site` yoki `GitHub Pages`
- Til: `UZ / RU / EN`
- SEO: statik render, meta teglar, OpenGraph

## 3. Sayt tuzilishi

Asosiy sahifalar:
- `/` — bosh sahifa
- `/features` — imkoniyatlar
- `/pricing` — tariflar
- `/demo` — demo va misollar
- `/contact` — aloqa
- `/blog` — ixtiyoriy

## 4. Hero bo'limi

Taklif qilingan matn:
- Sarlavha: `Omboringizni telefondan boshqaring — 24/7`
- Subtitle: `PostgreSQL, Telegram bot va real-time hisobotlar bilan ombor nazorati`
- CTA:
  - `Bepul sinab ko'rish`
  - `Demo ko'rish`

Trust bloklari:
- foydalanuvchilar soni
- boshqarilgan mahsulot hajmi
- real case yoki sharhlar

## 5. Asosiy imkoniyatlar

Saytda alohida bo'lim sifatida ko'rsatish kerak:
- Real-time kirim/chiqim
- FIFO hisob
- PostgreSQL bazasi
- Telegram bot
- Ko'p obyektli boshqaruv
- Mobil inventarizatsiya
- Hisobotlar va chartlar
- Qarzdor/kreditor moduli
- Tahrirlash tarixi
- Zayavka va snabjenec tizimi
- Bank import va aks sverka

## 6. Tariflar

Taklif qilingan narx modeli:

| Tarif | Narx | Izoh |
|------|------|------|
| FREE | 0 so'm | asosiy ko'rish va cheklangan foydalanish |
| PRO | 149 000 so'm / oy | hisobotlar, kirim/chiqim, Telegram |
| PRO+ | 349 000 so'm / oy | inventarizatsiya, chartlar, premium workflow |
| ENTERPRISE | kelishilgan | custom integratsiya va maxsus support |

Qo'shimcha eslatma:
- `SNABJENEC` alohida pullik tarif emas
- u `PRO+` ichidagi rol yoki workflow sifatida ko'rsatiladi

## 7. PRO+ uchun marketing matni

Asosiy urg'u:
- individual yondashuv
- onboarding
- biznesga moslashtirish
- prioritet support
- cheksiz snabjenec workflow

Taklif:

> PRO+ tarifi bilan siz faqat dastur emas, jarayonni yo'lga qo'yish xizmatini ham olasiz.
> OmborPro jamoasi sizning ish jarayoningizga moslashadi: bot, hisobot, rollar va zayavka oqimi ehtiyojingizga qarab sozlanadi.

## 8. Snabjenec pozitsiyasi

Landing'da snabjenecni alohida ta'kidlash kerak:
- tokenli URL orqali kiradi
- parol bilan himoyalangan
- zayavkani ko'radi
- miqdorni tahrirlashi mumkin
- Telegram orqali xabar oladi

Bu feature OmborPro'ni oddiy ombor dasturlaridan ajratib turadigan muhim nuqta.

## 9. i18n strukturasi

Taklif qilinadigan tuzilma:

```text
landing/
├── i18n/
│   ├── uz.json
│   ├── ru.json
│   └── en.json
├── pages/
├── assets/
│   ├── img/
│   ├── css/
│   └── js/
└── components/
```

Til tanlash:
- header ichida
- tanlangan til `localStorage` ga yoziladi

## 10. Konversiya elementlari

Qo'shish tavsiya etiladi:
- testimonials
- ROI kalkulyator
- FAQ
- Excel vs OmborPro comparison
- demo video
- live chat yoki Telegram CTA
- case study bloklari

## 11. Bajarish bosqichlari

Taklif qilingan ketma-ketlik:
1. Wireframe
2. Copywriting
3. Dizayn
4. Statik sahifalar
5. i18n
6. Lead forma
7. SEO
8. Deploy

Taxminiy muddat:
- 7 dan 10 kungacha

## 12. Marketing kanallari

Mos yo'nalishlar:
- Telegram kanal
- Instagram reels
- YouTube tutorial
- cold outreach
- mahalliy savdo ko'rgazmalari

## 13. Joriy holat

Hozircha bu hujjat reja holatida.

Amaliy status:
- asosiy app ichida bir nechta bugfixlar qilingan
- landing hali implement qilinmagan
- keyingi bosqich: dizayn va texnologiyani yakuniy tanlash
