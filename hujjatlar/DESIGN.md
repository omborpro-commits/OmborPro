---
name: OmborPro
description: Ombor boshqaruvi tizimi — aniq, professional, tezkor
colors:
  accent: "#6366f1"
  accent-light: "#818cf8"
  green: "#10b981"
  green-light: "#34d399"
  red: "#ef4444"
  red-light: "#f87171"
  orange: "#f59e0b"
  cyan: "#06b6d4"
  bg-primary: "#060910"
  bg-secondary: "#0d1520"
  bg-card: "#0d1420"
  text-primary: "#f8fafc"
  text-secondary: "#b0bec5"
  text-muted: "#64748b"
  border: "#1e2d3d"
typography:
  display:
    fontFamily: "Inter, -apple-system, Segoe UI, sans-serif"
    fontSize: "28px"
    fontWeight: 800
    lineHeight: 1.2
    letterSpacing: "-0.5px"
  headline:
    fontFamily: "Inter, -apple-system, sans-serif"
    fontSize: "20px"
    fontWeight: 700
    lineHeight: 1.3
  title:
    fontFamily: "Inter, -apple-system, sans-serif"
    fontSize: "16px"
    fontWeight: 700
    lineHeight: 1.4
  body:
    fontFamily: "Inter, -apple-system, sans-serif"
    fontSize: "13px"
    fontWeight: 400
    lineHeight: 1.6
  label:
    fontFamily: "Inter, -apple-system, sans-serif"
    fontSize: "11px"
    fontWeight: 600
    letterSpacing: "0.5px"
rounded:
  sm: "10px"
  md: "16px"
  lg: "24px"
  xl: "32px"
  full: "9999px"
spacing:
  xs: "8px"
  sm: "12px"
  md: "16px"
  lg: "24px"
  xl: "32px"
  "2xl": "48px"
components:
  button-primary:
    backgroundColor: "linear-gradient(135deg, {colors.accent}, #8b5cf6)"
    textColor: "#ffffff"
    rounded: "{rounded.md}"
    padding: "12px 24px"
  button-primary-hover:
    backgroundColor: "linear-gradient(135deg, #4f46e5, {colors.accent})"
    textColor: "#ffffff"
  button-primary-active:
    backgroundColor: "linear-gradient(135deg, {colors.accent}, #8b5cf6)"
    textColor: "#ffffff"
  button-outline:
    backgroundColor: "transparent"
    textColor: "{colors.text-secondary}"
    rounded: "{rounded.md}"
    padding: "12px 24px"
  stat-card:
    backgroundColor: "{colors.bg-card}"
    textColor: "{colors.text-primary}"
    rounded: "{rounded.lg}"
    padding: "24px"
  input:
    backgroundColor: "rgba(25, 35, 50, 0.7)"
    textColor: "{colors.text-primary}"
    rounded: "{rounded.sm}"
    padding: "12px 16px"
---

# Design System: OmborPro

## 1. Overview

**Creative North Star: "The Control Room"**

OmborPro — aviatsiya boshqaruv markazidan ilhom olingan dashboard: hamma narsa ko'rinadi, hamma narsa o'z joyida, hech narsa keraksiz e'tiborni tortmaydi. Foydalanuvchi tizimga kirganda ulkan hajmdagi ma'lumotni bir qarashda anglaydi — bu faqat aniq vizual ierarxiya, to'g'ri rang kodlash va nol ortiqcha bezak orqali erishiladi.

Rang palitrasining asosi juda to'q ko'k-qora (#060910) — bu niqob emas, balki mazmunni oldingi planga olib chiqadigan sahna. Faqat zarur joylarda chaqnab turuvchi indigo aksent (#6366f1) e'tiborni to'g'ri joylarga yo'naltiradi. Yashil, qizil va to'q sariq — faqat holat ko'rsatuvchi semafor vazifasini bajaradi, bezak emas.

Tizim "jiddiy, professional" deb ta'riflangan — bu "zerikarli" degani emas. Bu "har piksel o'z vazifasini biladi" degani.

**Key Characteristics:**
- Zichlik + nafislik: ko'p ma'lumot, lekin tiqilinmagan
- Holat ranglari semafor tizimi sifatida — yashil=kirdi, qizil=chiqdi, sariq=kutmoqda
- Aksent rangning tejalgan ishlatilishi — rarligi uning kuchini oshiradi
- 260px yon panel + asosiy kontent maydoni — klassik control room layout
- Animatsiyalar 300ms dan oshmaydi — tezlik ishonch yaratadi

## 2. Colors: The Control Room Palette

To'q zamin ustida aniq signallar — har rang o'z vazifasini biladi, hech biri shunchaki bezak emas.

### Primary
- **Command Indigo** (#6366f1 / oklch(57% 0.22 264)): Asosiy aksent. Faol holat, primary tugmalar, fokus halqasi, navigatsiya belgilash. Ekranning ≤10% ni egallaydi — tejalganligida kuch bor.
- **Lifted Indigo** (#818cf8): Command Indigo ning hover va light state versiyasi. Aktiv nav elementi matni, badge'lar.

### Secondary (Holat ranglari — semafor)
- **Clearance Green** (#10b981): Kirim, muvaffaqiyat, tasdiqlash. Faqat ijobiy holat uchun.
- **Alert Red** (#ef4444): Chiqim, xato, rad etish. Faqat muammo/ogohlantirish uchun.
- **Pending Amber** (#f59e0b): Kutmoqda holat, ogohlantirish, e'tibor kerak.
- **Data Cyan** (#06b6d4): Statistik ma'lumot, ikkilamchi grafik rang.

### Neutral
- **Deep Space** (#060910): Asosiy fon. Sof qora emas — to'q ko'k-qora tint.
- **Night Panel** (#0d1520): Ikkilamchi fon, sidebar, card zamin.
- **Ghost Card** (rgba(13, 20, 32, 0.85)): Card foni, backdrop-blur bilan birga.
- **Ice Text** (#f8fafc): Asosiy matn. Sof oq emas — nozik ko'k tint.
- **Mist Text** (#b0bec5): Ikkilamchi matn, labellar.
- **Smoke Text** (#64748b): Muted matn, placeholder.

### Named Rules
**The One Signal Rule.** Indigo faqat bitta element uchun bir vaqtda ishlatilsin: ya aktiv nav, ya primary button, ya fokus ring — hech qachon barchasi bir vaqtda ko'zni to'ldirmasin.

**The Semafor Rule.** Yashil va qizil faqat holat bildirish uchun. Ularni dekorativ ishlatish butun semafor tizimini buzadi.

## 3. Typography

**Display / Headline / Body Font:** Inter (−apple-system, Segoe UI, sans-serif)
**Mono Font:** SF Mono, Cascadia Code, Fira Code — faqat raqamlar va kod uchun

**Character:** Inter — texnik aniqlik va insoniylashtirilgan qirralar muvozanati. Kichik o'lchamda ham o'qilishi mukammal, dashboard uchun ideal tanlov.

### Hierarchy
- **Display** (800 og'irlik, 28px, -0.5px letter-spacing): Sahifa sarlavhalari, modal sarlavhalari.
- **Headline** (700, 20px, 1.3 line-height): Section sarlavhalari, top-header title.
- **Title** (700, 16px, 1.4): Card sarlavhalari, tab sarlavhalari.
- **Body** (400, 13px, 1.6): Jadval mazmuni, forma qiymatlari, asosiy kontent. Max 75ch.
- **Label** (600, 11px, 0.5px letter-spacing, UPPERCASE): Forma labellari, badge'lar, nav section sarlavhalari.

### Named Rules
**The Uppercase Label Rule.** 11px dan kichik matn faqat UPPERCASE va 0.5px+ letter-spacing bilan. Bu o'lchamda kichik harflar bulaniq ko'rinadi.

## 4. Elevation

OmborPro **qatlamli zichlik** modelidan foydalanadi: rangning to'qligi chuqurlikni bildiradi. To'q fon (#060910) — eng past qatlam; card (#0d1420) — bir pog'ona yuqori; modal — eng yuqori. Soyalar dekorativ emas, balki struktural — element "qalqib chiqdi" degan signaldir.

### Shadow Vocabulary
- **Ambient** (`0 2px 8px rgba(0,0,0,0.3)`): Resting card, subtle separation.
- **Lifted** (`0 4px 24px rgba(0,0,0,0.4)`): Hover holati, dropdown.
- **Float** (`0 8px 40px rgba(0,0,0,0.5)`): Modal, dialog, popover.
- **Glow** (`0 0 30px rgba(99,102,241,0.4)`): Primary action, aktiv element — e'tiborni tortuvchi signal.

### Named Rules
**The Flat-By-Default Rule.** Elementlar tinch holatda tekis. Soya faqat holat o'zgarishida paydo bo'ladi (hover, focus, modal ochilish).

## 5. Components

### Buttons
Confident va tactile — bosilganda seziladi.
- **Shape:** 16px radius (var(--radius-md))
- **Primary:** Indigo-to-violet gradient, 12px 24px padding, oq matn, 800 og'irlik label
- **Hover:** translateY(-1px) + kuchaytrilgan gradient glow (200ms ease-out)
- **Active:** scale(0.97) — Emil Kowalski tamoyili: bosilish jismoniy his qildiriladi
- **Outline:** Shaffof fon, border-color border, hover da accent rangga o'tadi
- **Ghost/Small (btn-sm):** 8px 16px, 10px radius, 11px font

### Cards
Mazmun konteyneri — bezak emas, tashkilotchi.
- **Corner:** 24px radius (var(--radius-lg)) — premium, yumshoq
- **Background:** rgba(13, 20, 32, 0.85) + backdrop-filter: blur
- **Border:** 1px solid rgba(148, 163, 184, 0.28) — ko'rinadigan, lekin og'ir emas
- **Hover:** translateY(-2px) + shadow-md — faqat kliklanadigan cardlarda
- **Internal Padding:** 24px

### Inputs / Fields
- **Style:** rgba(25, 35, 50, 0.7) fon, 1px border, 10px radius
- **Focus:** Accent rang border + 3px accent-dim focus ring (box-shadow: 0 0 0 3px)
- **Placeholder:** text-muted (#64748b)
- **Size:** 12px 16px padding, 13px font

### Navigation (Sidebar)
- **Width:** 260px, position fixed
- **Background:** rgba(6, 9, 16, 0.98) + backdrop-filter: blur(20px)
- **Nav item resting:** color text-secondary, 12px 14px padding, 16px radius
- **Nav item hover:** background rgba(99,102,241,0.12), color text — transform yo'q (tez-tez bosiladi)
- **Nav item active:** background rgba(99,102,241,0.20), color accent-light, 3px left accent indicator
- **Transition:** background-color 100ms ease, color 100ms ease — faqat rang, transform emas

### Stat Cards
Dashboard asosiy ko'rsatkichlari uchun.
- **Top accent stripe:** 3px top border, har card o'z rangida (accent/green/red/orange)
- **Icon block:** 44px × 44px, 16px radius, rang-dim fon
- **Value:** 28px, 800 og'irlik, -0.5px letter-spacing
- **Hover:** translateY(-2px) — animatsiya yo'q, faqat hover effekt (kuniga ko'p ko'rinadi)

### Badges / Status Pills
- **Shape:** 9999px radius (full pill)
- **Kirim:** rgba(16,185,129,0.25) fon, #34d399 matn
- **Chiqim:** rgba(239,68,68,0.25) fon, #f87171 matn
- **Pro:** rgba(245,158,11,0.25) fon, #fbbf24 matn
- **Size:** 4px 12px, 11px, 700 og'irlik

## 6. Do's and Don'ts

### Do:
- **Do** holat ranglarini (yashil/qizil/sariq) faqat semafor vazifasida ishlat — kirim, chiqim, pending.
- **Do** animatsiyalarni 300ms dan qisqa ushla — tezlik ishonch yaratadi.
- **Do** har bosiladigan elementga `:active { transform: scale(0.97) }` qo'sh — jismoniy press feedback.
- **Do** `transition: transform, opacity, border-color, box-shadow` — hech qachon `transition: all`.
- **Do** nav item hover'da faqat rang o'zgartir — transform ishlatma, chunki tez-tez bosiladi.
- **Do** modal va form animatsiyalarida `scale(0.95)` dan boshlang — `scale(0.9)` juda dramatik.
- **Do** sidebar va stat-card'larda entrance animatsiya ishlatma — ular har sahifada ko'rinadi.
- **Do** custom easing ishlatl: `cubic-bezier(0.23, 1, 0.32, 1)` — standart `ease` juda zaif.
- **Do** touch target'larni ≥44px ushla — skladchi va prorab mobilda ishlaydi.

### Don't:
- **Don't** SAP/1C ko'rinishi — og'ir, ko'hna, murakkab navigatsiya. Bu Control Room, buxgalteriya dasturi emas.
- **Don't** haddan ziyod gradient, neon va glassmorphism — startup marketing feel beradi, professional tool emas.
- **Don't** Excel/spreadsheet feel — vizual ierarxiyasiz, "quruq" interfeys.
- **Don't** `border-left` yoki `border-right` ni 1px dan katta rang aksent sifatida ishlat — bu card, list item yoki alert uchun hech qachon to'g'ri emas.
- **Don't** `background-clip: text` bilan gradient matn — dekorativ, ma'nosiz; o'rniga solid rang ishlatl.
- **Don't** `transition: all` — layout reflow'larni triggerlaydi, performansni buzadi.
- **Don't** modal'dan oldin inline/progressive alternativalarni o'ylamasdan modal ochaver — modal ko'p hollarda dangasalik.
- **Don't** sof qora (#000) yoki sof oq (#fff) ishlatma — har neytralni brand hue tomon nozik tint ber.
- **Don't** bir xil o'lchamdagi card grid'larni qayta-qayta ishlat — icon+heading+text, icon+heading+text... bu AI slop belgisi.
