/**
 * OmborPro v3.0 — Node.js Server
 * Ko'p tarmoqli backend, Express asosida
 */
require('dotenv').config();
const express = require('express');
const cors = require('cors');
const compression = require('compression');
const helmet = require('helmet');
const morgan = require('morgan');
const path = require('path');
const os = require('os');
const config = require('./config');
const log = require('./utils/logger')('server');
const store = require('./store');
const botMgr = require('./bot');

process.on('uncaughtException', (err) => {
  log.error('uncaughtException', { error: err.message, stack: err.stack });
});
process.on('unhandledRejection', (reason) => {
  log.error('unhandledRejection', { reason: String(reason) });
});

function getLocalIP() {
  const nets = os.networkInterfaces();
  for (const name of Object.keys(nets)) {
    for (const net of nets[name]) {
      if (net.family === 'IPv4' && !net.internal) {
        return net.address;
      }
    }
  }
  return 'localhost';
}

const localIP = getLocalIP();

const app = express();

// API javoblarini cache qilmaslik (admin amallari darhol ko'rinsin)
app.set('etag', false);

// Server IP va PORT ni global o'zgartiruvchiga saqlash
app.set('localIP', localIP);
app.set('port', config.PORT);

// ── Middleware ──
app.use(cors());
app.use(compression());
app.use(helmet({
  contentSecurityPolicy: false,
  crossOriginEmbedderPolicy: false,
  // Quyidagilar faqat HTTPS da ishlaydi — HTTP/LAN IP da brauzer konsolida ogohlantirish chiqaradi.
  // O'chiramiz (server HTTP orqali ham ishlatilgani uchun):
  crossOriginOpenerPolicy: false,
  originAgentCluster: false
}));
app.use(morgan('short'));
app.use(express.json({ limit: '25mb' }));
app.use(express.urlencoded({ extended: true }));

// API uchun cache off
app.use('/api', (req, res, next) => {
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('Pragma', 'no-cache');
  res.setHeader('Expires', '0');
  next();
});

// ── Static frontend ──
// index: false — express.static '/' uchun index.html avtomatik bermaydi
app.use(express.static(path.join(__dirname, 'public'), { index: false }));

// ── Mahalliy rasm storage (nakladnoy/zayavka rasmlari) ──
app.use('/storage', express.static(path.join(__dirname, 'storage'), {
  index: false,
  maxAge: '7d',
  setHeaders: (res) => { res.setHeader('Cache-Control', 'public, max-age=604800'); }
}));

// ── Debug: barcha API so'rovlarni ko'rish ──
app.use('/api', (req, res, next) => {
  console.log(`[${req.method}] ${req.originalUrl}`);
  next();
});

// ── Language middleware (all routes) ──
app.use(require('./middleware/lang'));

// ── QR kod generatsiyasi (server tomonda, tashqi servissiz) ──
// GET /api/qr?text=...&size=160  → PNG rasm. Tashqi api.qrserver.com o'rniga.
let _QRCode = null;
try { _QRCode = require('qrcode'); } catch (e) { /* qrcode lib yo'q */ }
app.get('/api/qr', async (req, res) => {
  try {
    const text = String(req.query.text || '');
    if (!text || text.length > 512) return res.status(400).send('text kerak (max 512)');
    if (!_QRCode) return res.status(503).send('QR lib mavjud emas');
    const size = Math.min(600, Math.max(80, parseInt(req.query.size, 10) || 160));
    const buf = await _QRCode.toBuffer(text, { width: size, margin: 1, errorCorrectionLevel: 'M' });
    res.setHeader('Content-Type', 'image/png');
    res.setHeader('Cache-Control', 'public, max-age=86400');
    res.send(buf);
  } catch (e) {
    res.status(500).send('QR xato');
  }
});

// ── Translations API (for frontend) ──
app.get('/api/translations/:lang', (req, res) => {
  const lang = req.params.lang;
  if (!['uz','ru','en'].includes(lang)) return res.status(400).json({ error: 'Unsupported language' });
  const path = require('path');
  const fs = require('fs');
  const dir = path.join(__dirname, 'locales', lang);
  const result = {};
  try {
    const files = fs.readdirSync(dir).filter(f => f.endsWith('.json'));
    files.forEach(f => {
      const ns = f.replace('.json', '');
      result[ns] = JSON.parse(fs.readFileSync(path.join(dir, f)));
    });
    res.json({ ok: true, data: result });
  } catch (e) {
    res.status(500).json({ ok: false, error: e.message });
  }
});

// ── API Routes ──
app.use('/api/auth', require('./routes/auth'));
app.use('/api/bootstrap', require('./routes/bootstrap'));
app.use('/api/journal', require('./routes/journal'));
app.use('/api/products', require('./routes/products'));
app.use('/api/users', require('./routes/users'));
app.use('/api/reports', require('./routes/reports'));
app.use('/api/settings', require('./routes/settings'));
app.use('/api/warehouse', require('./routes/warehouse'));
app.use('/api/telegram', require('./routes/telegram'));
app.use('/api/zayavka', require('./routes/zayavka'));
app.use('/api/worker', require('./routes/worker'));
app.use('/api/postavshik', require('./routes/postavshik'));
app.use('/api/bank', require('./routes/bank'));
app.use('/api/rasxot', require('./routes/rasxot'));
app.use('/api/sotuv', require('./routes/sotuv'));
app.use('/api/upload', require('./routes/upload'));
app.use('/api/skladchi', require('./routes/skladchi'));
app.use('/api/prorab', require('./routes/prorab'));
app.use('/api/abyom', require('./routes/abyom'));
app.use('/api/kassir', require('./routes/kassir'));
app.use('/api/boshliq', require('./routes/boshliq'));
app.use('/api/ishchilar', require('./routes/ishchilar'));
app.use('/api/orders', require('./routes/orders'));
app.use('/api/storage', require('./routes/storage'));
app.use('/api/pto', require('./routes/pto'));
app.use('/api/zadanya', require('./routes/zadanya'));
app.use('/api/tolov', require('./routes/tolov'));

// ── Snabjenec public page (token URL) ──
app.get('/snabjenec/:token', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'snabjenec.html'));
});

// ── Postavshik public page (nakladnoy token URL) ──
app.get('/postavshik/:token', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'postavshik.html'));
});

// ── Nakladnoy print/view page (snabjenec QR-li sahifani ochadi) ──
app.get('/nakladnoy/:token', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'nakladnoy.html'));
});

// ── Skladchi public page (token URL) ──
app.get('/skladchi/:token', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'skladchi.html'));
});

// ── Prorab public page (token URL) ──
app.get('/prorab/:token', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'prorab.html'));
});

// ── Abyomchi public page (brigada token URL) ──
app.get('/abyom/:token', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'abyom.html'));
});

// ── Kassir public page (token URL — faqat kassa) ──
app.get('/kassir/:token', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'kassir.html'));
});

// ── Boshliq (direktor) page — login+parol bilan kiriladi (URL token shart emas) ──
app.get('/boshliq', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'boshliq.html'));
});
// Eski token-URL ham ishlashda davom etadi (orqaga moslik)
app.get('/boshliq/:token', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'boshliq.html'));
});

// Health check (kengaytirilgan — DB ulanishi va bot soni)
app.get('/api/health', async (req, res) => {
  const out = { ok: true, app: 'OmborPro', version: '3.8.0', time: new Date().toISOString() };
  try {
    out.db = { ok: true, now: await store.pingDb() };
  } catch (e) {
    out.ok = false;
    out.db = { ok: false, error: e.message };
  }
  out.bots = { active: botMgr.activeBots.size };
  res.status(out.ok ? 200 : 503).json(out);
});

// ── Nakladnoy rasmlari ZIP sifatida yuklab olish ──
// POST /api/nakladnoy-zip  { rows: [{ url, filename }] }
// url: /storage/... (lokal) yoki https://... (tashqi)
(function () {
  const { authMiddleware: _zipAuth } = require('./middleware/auth');
  const _storageUtils = require('./utils/storage');
  const { buildZip } = require('./utils/zip');
  const fsp = require('fs').promises;

  const _privateIP = [
    /^localhost$/i, /^127\./, /^10\./, /^172\.(1[6-9]|2[0-9]|3[01])\./, /^192\.168\./,
    /^0\./, /^::1$/, /^fc00:/i, /^fe80:/i,
  ];

  function fetchExternal(rawUrl) {
    return new Promise((resolve, reject) => {
      let hops = 0;
      function go(u) {
        if (++hops > 5) return reject(new Error('Juda ko\'p redirect'));
        const mod = u.startsWith('https:') ? require('https') : require('http');
        const req = mod.get(u, { timeout: 15000 }, (rsp) => {
          if ([301, 302, 307, 308].includes(rsp.statusCode) && rsp.headers.location) {
            rsp.resume();
            try { return go(new URL(rsp.headers.location, u).href); } catch { return reject(new Error('Noto\'g\'ri redirect')); }
          }
          const chunks = [];
          rsp.on('data', c => chunks.push(c));
          rsp.on('end', () => resolve(Buffer.concat(chunks)));
          rsp.on('error', reject);
        });
        req.on('error', reject);
        req.on('timeout', () => { req.destroy(); reject(new Error('Vaqt tugadi')); });
      }
      go(rawUrl);
    });
  }

  app.post('/api/nakladnoy-zip', _zipAuth, async (req, res) => {
    const { rows } = req.body || {};
    if (!Array.isArray(rows) || !rows.length)
      return res.status(400).json({ ok: false, error: 'rows massivi kerak' });
    if (rows.length > 500)
      return res.status(400).json({ ok: false, error: 'Maksimum 500 ta rasm' });

    const files = [];
    for (const { url, filename } of rows) {
      if (!url || !filename) continue;
      try {
        let data;
        if (url.startsWith('/storage/')) {
          const abs = _storageUtils.urlToAbs(url);
          if (!abs) continue;
          data = await fsp.readFile(abs);
        } else if (/^https?:\/\//.test(url)) {
          const parsed = new URL(url);
          if (_privateIP.some(r => r.test(parsed.hostname))) continue;
          data = await fetchExternal(url);
        } else if (url.startsWith('data:')) {
          // Legacy: eski yozuvlarda base64 to'g'ridan-to'g'ri saqlangan
          const m = url.match(/^data:[^;]+;base64,(.+)$/s);
          if (!m) continue;
          data = Buffer.from(m[1], 'base64');
        } else {
          continue;
        }
        files.push({ name: filename, data });
      } catch (_e) {
        // yuklab bo'lmasa o'tkazib yuborish
      }
    }

    if (!files.length)
      return res.status(404).json({ ok: false, error: 'Hech qanday rasm topilmadi' });

    try {
      const zip = buildZip(files);
      res.setHeader('Content-Type', 'application/zip');
      res.setHeader('Content-Disposition', 'attachment; filename="nakladnoylar.zip"');
      res.setHeader('Content-Length', zip.length);
      res.end(zip);
    } catch (e) {
      if (!res.headersSent) res.status(500).json({ ok: false, error: 'ZIP xato: ' + e.message });
    }
  });
})();

// Global API error handler — har qanday tutilmagan xatoni log qiladi
app.use('/api', (err, req, res, next) => {
  log.error('Unhandled API error', { url: req.originalUrl, method: req.method, error: err.message, stack: err.stack });
  res.status(500).json({ ok: false, error: err.message || 'Server xatosi' });
});

// ── Landing — bosh sahifa (/) va /landing ham ──
app.get('/', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'landing.html'));
});
app.get('/landing', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'landing.html'));
});

// ── Login sahifasi ──
app.get('/login', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

// ── Telefon ilovasi — BITTA umumiy kirish (barcha rollar uchun) ──
app.get('/kirish', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'kirish.html'));
});

// ── Ilova (SPA) — /app orqali ──
app.get('/app', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});
app.get('/app/*', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

// SPA fallback — noma'lum URL larni landing ga yo'naltirish
app.get('*', (req, res) => {
  res.redirect('/landing');
});

// ── Start ──
const PORT = config.PORT;
const HTTPS_PORT = process.env.HTTPS_PORT || 3443;
const fs = require('fs');
const certDir = path.join(__dirname, 'certs');
const keyPath = path.join(certDir, 'key.pem');
const certPath = path.join(certDir, 'cert.pem');
const hasCerts = fs.existsSync(keyPath) && fs.existsSync(certPath);

let botsInited = false;
function initBotsOnce() {
  if (botsInited) return;
  botsInited = true;
  // Telegram botlarni init qilish (DB tayyor bo'lishi uchun bir oz kutamiz)
  setTimeout(() => {
    botMgr.initAllBots().catch(e => log.error('initAllBots crashed', { error: e.message }));
  }, 3000);
}

// HTTP — har doim (admin panel, Render va h.k. uchun)
app.listen(PORT, () => {
  log.info('OmborPro v3.8 Server ishga tushdi (HTTP)', { port: PORT, localIP });
  console.log(`\n  ✅ OmborPro v3.8 Server ishga tushdi`);
  console.log(`  📍 HTTP:  http://localhost:${PORT}   (admin panel, kamerasiz)`);
  console.log(`  📱 HTTP:  http://${localIP}:${PORT}`);
  initBotsOnce();
});

// HTTPS — sertifikat bo'lsa, alohida portda (kamera/QR/nusxalash uchun)
if (hasCerts) {
  try {
    const https = require('https');
    const creds = { key: fs.readFileSync(keyPath), cert: fs.readFileSync(certPath) };
    https.createServer(creds, app).listen(HTTPS_PORT, () => {
      log.info('HTTPS ham yoqildi', { port: HTTPS_PORT });
      console.log(`  🔒 HTTPS: https://${localIP}:${HTTPS_PORT}   (kamera/QR shu yerda ishlaydi)`);
      console.log(`  🕐 ${new Date().toLocaleString('uz-UZ')}\n`);
      initBotsOnce();
    });
  } catch (e) {
    log.error('HTTPS ishga tushmadi (HTTP davom etmoqda)', { error: e.message });
  }
} else {
  console.log(`  ⚠️  HTTPS yo'q — kamera/QR uchun certs/ papkasiga sertifikat qo'ying`);
  console.log(`  🕐 ${new Date().toLocaleString('uz-UZ')}\n`);
}
