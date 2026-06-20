/**
 * Mailer — nodemailer orqali email yuborish
 * SMTP sozlamalari .env dan olinadi
 */
const nodemailer = require('nodemailer');
const log = require('./logger')('mailer');

function createTransport() {
  return nodemailer.createTransport({
    host: process.env.SMTP_HOST,
    port: parseInt(process.env.SMTP_PORT) || 587,
    secure: process.env.SMTP_SECURE === 'true',
    auth: {
      user: process.env.SMTP_USER,
      pass: process.env.SMTP_PASS,
    },
  });
}

/**
 * Yangi foydalanuvchiga login va parol yuborish
 * @param {string} to - qabul qiluvchi email
 * @param {{ login: string, password: string, tarif: string, appUrl: string }} data
 */
async function sendCredentials(to, { login, password, tarif, appUrl }) {
  if (!process.env.SMTP_HOST || !process.env.SMTP_USER) {
    log.warn('SMTP sozlanmagan — email yuborilmadi', { to });
    return { ok: false, error: 'SMTP sozlanmagan' };
  }
  const transport = createTransport();
  const tarifLabel = tarif === 'pro' ? 'Pro' : tarif === 'proplus' ? 'Pro+' : tarif;
  const subject = `OmborPro — Hisobingiz tayyor (${tarifLabel})`;
  const html = `
<!DOCTYPE html>
<html lang="uz">
<head>
  <meta charset="UTF-8">
  <style>
    body { font-family: Inter, Arial, sans-serif; background: #060910; color: #f8fafc; margin: 0; padding: 0; }
    .wrap { max-width: 560px; margin: 40px auto; background: #0d1520; border: 1px solid rgba(148,163,184,0.12); border-radius: 16px; padding: 40px 48px; }
    .brand { font-size: 22px; font-weight: 700; color: #f8fafc; letter-spacing: -0.5px; margin-bottom: 8px; }
    .tier  { display: inline-block; background: rgba(99,102,241,0.18); color: #818cf8; font-size: 11px; font-weight: 600; padding: 3px 10px; border-radius: 999px; border: 1px solid rgba(99,102,241,0.3); margin-bottom: 32px; }
    h2 { font-size: 18px; font-weight: 600; color: #f8fafc; margin: 0 0 12px; }
    p  { font-size: 14px; color: #b0bec5; line-height: 1.7; margin: 0 0 20px; }
    .cred-box { background: rgba(99,102,241,0.08); border: 1px solid rgba(99,102,241,0.2); border-radius: 12px; padding: 20px 24px; margin: 24px 0; }
    .cred-row { display: flex; justify-content: space-between; align-items: center; padding: 6px 0; border-bottom: 1px solid rgba(148,163,184,0.08); }
    .cred-row:last-child { border-bottom: none; }
    .cred-label { font-size: 12px; color: #64748b; font-weight: 500; }
    .cred-value { font-size: 14px; color: #f8fafc; font-weight: 600; font-family: monospace; }
    .btn { display: inline-block; background: #6366f1; color: #fff; font-size: 14px; font-weight: 600; padding: 12px 28px; border-radius: 10px; text-decoration: none; margin-top: 8px; }
    .footer { margin-top: 40px; padding-top: 20px; border-top: 1px solid rgba(148,163,184,0.08); font-size: 12px; color: #64748b; }
  </style>
</head>
<body>
  <div class="wrap">
    <div class="brand">OmborPro</div>
    <span class="tier">${tarifLabel}</span>
    <h2>Hisobingiz faollashtirildi</h2>
    <p>Assalomu alaykum! OmborPro — ombor boshqaruv tizimiga xush kelibsiz. Quyida tizimga kirish ma'lumotlaringiz:</p>
    <div class="cred-box">
      <div class="cred-row">
        <span class="cred-label">Login</span>
        <span class="cred-value">${login}</span>
      </div>
      <div class="cred-row">
        <span class="cred-label">Parol</span>
        <span class="cred-value">${password}</span>
      </div>
      <div class="cred-row">
        <span class="cred-label">Tarif</span>
        <span class="cred-value">${tarifLabel}</span>
      </div>
    </div>
    <p>Parolni birinchi kirishdan keyin o'zgartirishingizni tavsiya qilamiz.</p>
    <a class="btn" href="${appUrl}">Tizimga kirish</a>
    <div class="footer">
      Savollar bo'lsa, Telegram orqali bog'laning.<br>
      OmborPro — Ishonchli. Aniq. Professional.
    </div>
  </div>
</body>
</html>`;

  try {
    const info = await transport.sendMail({
      from: `"OmborPro" <${process.env.SMTP_USER}>`,
      to,
      subject,
      html,
    });
    log.info('Email yuborildi', { to, messageId: info.messageId });
    return { ok: true, messageId: info.messageId };
  } catch (e) {
    log.error('Email yuborishda xato', { to, error: e.message });
    return { ok: false, error: e.message };
  }
}

/**
 * Yangi buyurtma kelganligi haqida admin Telegram ga bildirishnoma matni
 * (bu funksiya Telegram bot orqali yuboriladi, mailer emas)
 */
function orderNotifyText(order) {
  const tarifMap = { free: 'Free', pro: 'Pro', proplus: 'Pro+' };
  return `📦 *Yangi buyurtma!*\n\n` +
    `👤 *Ism:* ${order.name}\n` +
    `📧 *Email:* ${order.email}\n` +
    `📱 *Telefon:* ${order.phone || '—'}\n` +
    `🏢 *Kompaniya:* ${order.company || '—'}\n` +
    `📋 *Tarif:* ${tarifMap[order.tarif] || order.tarif}\n` +
    `🆔 *ID:* \`${order.id}\`\n\n` +
    `Admin panelda "Buyurtmalar" bo'limida ko'rish mumkin.`;
}

module.exports = { sendCredentials, orderNotifyText };
