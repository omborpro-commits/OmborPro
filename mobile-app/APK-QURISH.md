# 📱 OmborPro telefon ilovasi (APK) — 0 dan qo'llanma

Bu papka saytni **Android ilovasiga** (`.apk`) o'raydi. Ilova ochilganda
`/kirish` sahifasi ko'rinadi — **bitta login+parol** orqali har kim
(boshliq, skladchi, prorab, snabjenec, kassir, admin) o'z paneliga kiradi.

> Eslatma: APK qurish uchun **Android Studio** kerak. Bu biroz vaqt oladi.
> Tezroq yo'l kerak bo'lsa — pastdagi "PWA (oson yo'l)" bo'limiga qarang.

---

## 0. Avval serverni internetga joylang
Ilova **sizning serveringizga** ulanadi. Shuning uchun sayt internetda
ishlayotgan bo'lishi kerak (masalan `https://ombor.sizning-domen.uz`).
Telefon brauzerida `https://.../kirish` ochilsa — tayyor.

---

## 1. Kerakli dasturlarni o'rnatish (bir marta)
1. **Node.js** — https://nodejs.org (LTS).
2. **Android Studio** — https://developer.android.com/studio
   - O'rnatishda "Android SDK" va "Android Virtual Device" belgilarini qoldiring.
3. **Java (JDK)** — Android Studio bilan birga keladi, alohida shart emas.

---

## 2. Server manzilini yozish
`mobile-app/capacitor.config.json` faylini oching va shu qatorni
o'z saytingizga o'zgartiring:
```json
"url": "https://SIZNING-SERVERINGIZ.uz/kirish",
```
Masalan: `"url": "https://ombor.example.uz/kirish",`

---

## 3. Ilovani tayyorlash (terminalda)
`mobile-app` papkasida quyidagilarni ketma-ket bajaring:
```bash
cd mobile-app
npm install
npx cap add android
npx cap sync android
```

---

## 4. APK ni qurish (Android Studio'da)
```bash
npx cap open android
```
Android Studio ochiladi. Keyin:
1. Yuqori menyu: **Build → Build Bundle(s) / APK(s) → Build APK(s)**.
2. Qurilgach pastda "locate" tugmasi chiqadi → bosing.
3. `app-debug.apk` faylini topasiz. Shu faylni telefonga yuborib o'rnatasiz.
   (Telefonda "Noma'lum manbalardan o'rnatish" ruxsatini yoqing.)

Tayyor! Ilova ikonkasi telefonda paydo bo'ladi.

---

## 5. Ilova nomi va ikonkasini o'zgartirish (ixtiyoriy)
- **Nomi:** `capacitor.config.json` dagi `"appName"`.
- **Ikonka:** Android Studio'da `app` ustiga o'ng tugma →
  **New → Image Asset** → rasm tanlang.

---

## 6. Play Market'ga qo'yish (keyinroq)
Play Market uchun **imzolangan (signed)** APK/AAB kerak:
**Build → Generate Signed Bundle / APK** → yangi "keystore" yarating
(parolini saqlang!). So'ng Google Play Console (bir martalik $25) orqali
yuklaysiz.

---

## 🟢 PWA (oson yo'l — Android Studio shart emas)
Agar APK qiyin bo'lsa, telefonda bevosita o'rnatsa ham bo'ladi:
1. Telefon **Chrome** brauzerida `https://.../kirish` ni oching.
2. Menyu (⋮) → **"Bosh ekranga qo'shish" / "Add to Home screen"**.
3. Ikonka chiqadi — ilovadek to'liq ekran ochiladi.

Bu eng tez yo'l. Xohlasangiz keyin APK ham qilamiz.
