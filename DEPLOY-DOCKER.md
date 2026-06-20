# 🚀 OmborPro — Serverga (VPS) Docker bilan oddiy o'rnatish

> Bu — **eng oson yo'l**. Domen shart emas, Nginx sozlash shart emas.
> Hamma narsa (Node.js, PostgreSQL, Python/ovoz) **Docker** ichida avtomatik o'rnatiladi.
> (Qo'lda, kengaytirilgan variant uchun: `DEPLOY.md`)

---

## 1-qadam. VPS sotib olish

Ubuntu 22.04 yoki 24.04 tanlang:
- **Hetzner** (~€4/oy) — hetzner.com/cloud
- **DigitalOcean** (~$6/oy) — digitalocean.com
- O'zbekistondagi provayderlar ham bo'ladi

Minimal: **1-2 vCPU, 2 GB RAM, 20 GB disk**.
Sotib olgach: **IP manzil**, **root login**, **parol** olasiz.

---

## 2-qadam. Serverga ulanish (SSH)

Windows PowerShell:
```
ssh root@SERVER_IP
```
Provayder bergan parolni kiriting (yozayotganda ko'rinmaydi — yozib Enter).

---

## 3-qadam. Docker o'rnatish (bitta buyruq)

```
curl -fsSL https://get.docker.com | sh
```
Tekshirish:
```
docker --version && docker compose version
```

---

## 4-qadam. Loyihani serverga ko'chirish

O'z kompyuteringizdan (Windows PowerShell, loyiha papkangizda):
```
scp -r "C:\Users\jamol\Desktop\code\OmborPro-Server-main\OmborPro4.3" root@SERVER_IP:/root/omborpro
```
Keyin serverda:
```
cd /root/omborpro
```

---

## 5-qadam. Sozlamalar (.env) faylini tayyorlash

```
cp .env.server.example .env
nano .env
```
`CHANGE_ME` joylarini to'ldiring:
- **DB_PASSWORD** — yangi parol o'ylab toping (masalan `Omb0rPro2026xKq`)
- **DATABASE_URL** — ichidagi parolni AYNAN shu DB_PASSWORD qiling
- **JWT_SECRET** — yaratish: alohida `openssl rand -hex 32` buyrug'ini ishlating, natijani qo'ying
- **APP_URL** — `http://SERVER_IP`

Saqlash: `Ctrl+O`, `Enter`; chiqish: `Ctrl+X`.

---

## 6-qadam. Ishga tushirish 🎉

```
docker compose up -d --build
```
Birinchi marta 3-5 daqiqa (yuklab oladi). Tugagach:
```
docker compose ps
docker compose logs -f app    # chiqish: Ctrl+C
```
Brauzerda: **http://SERVER_IP**

---

## 7-qadam. Eski ma'lumotlarni ko'chirish (kompyuteringizdan → serverga)

Bazangiz hozir kompyuteringizda. Ko'chiramiz:

**A) Kompyuterda** (PowerShell) — bazani faylga oling:
```
& "C:\Program Files\PostgreSQL\16\bin\pg_dump.exe" -U postgres -h localhost -d omborpro -Fc -f omborpro.dump
```
> Postgres versiyangiz boshqa bo'lsa `16` ni o'zgartiring. Parol so'rasa lokal parolingizni kiriting.

**B) Faylni serverga yuboring:**
```
scp omborpro.dump root@SERVER_IP:/root/omborpro/
```

**C) Serverda — tiklang:**
```
cd /root/omborpro
docker compose cp omborpro.dump db:/tmp/omborpro.dump
docker compose exec db pg_restore -U postgres -d omborpro --clean --if-exists /tmp/omborpro.dump
docker compose restart app
```
Tamom — barcha ma'lumotlar serverda.

---

## 8-qadam (ixtiyoriy). Domen + HTTPS

Domeningiz bo'lsa: DNS `A` yozuvini server IP ga yo'naltiring va menga ayting —
Caddy reverse-proxy qo'shib, HTTPS'ni avtomatik yoqib beraman (bepul Let's Encrypt).

---

## 🔧 Foydali buyruqlar

| Maqsad | Buyruq |
|---|---|
| Loglar | `docker compose logs -f app` |
| Qayta yurgizish | `docker compose restart app` |
| To'xtatish | `docker compose down` |
| Kodni yangilash | yangi fayllarni ko'chiring → `docker compose up -d --build` |
| Baza backup | `docker compose exec db pg_dump -U postgres -Fc omborpro > backup_$(date +%F).dump` |

---

## ❓ Muammolar
- **Sayt ochilmadi** → `docker compose logs app`; `.env` to'g'rimi?
- **Baza ulanmadi** → DATABASE_URL parol = DB_PASSWORD mi?
- **Bot ishlamadi** → admin panelda bot tokeni bor; serverda internet bor.

Qadamda qotib qolsangiz — log matnini menga yuboring, birga hal qilamiz.
