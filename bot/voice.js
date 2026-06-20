/**
 * voice.js — ovozli buyruq moduli
 *
 * Oqim: Telegram voice (OGG) → Python STT (Google Speech API, uz-UZ)
 *       → matn → AI (gpt-4o-mini, OpenAI-compatible) intent tasniflash
 *       → bot tegishli funksiyani bajaradi
 *
 * .env:
 *   AI_API_KEY    — OpenAI-compatible API kalit (intent uchun; bo'lmasa keyword fallback)
 *   AI_BASE_URL   — standart: https://api.bluesminds.com/v1
 *   AI_MODEL      — standart: gpt-4o-mini
 *   PYTHON_BIN    — standart: python (speech_recognition + av + numpy kerak)
 */
const path = require('path');
const { execFile } = require('child_process');
const log = require('../utils/logger')('bot:voice');

const STT_SCRIPT = path.join(__dirname, 'ovoz2text.py');

// Bot bajara oladigan funksiyalar (intentlar)
const INTENTS = ['kunlik_hisobot', 'moliya_hisobot', 'qoldiq_hisobot', 'dashboard', 'yordam', 'nomalum'];

function isEnabled() {
  return true;
}

// OGG fayl → o'zbekcha matn (Python + Google Speech API)
function transcribe(filePath) {
  const python = process.env.PYTHON_BIN || 'python';
  return new Promise((resolve, reject) => {
    execFile(python, [STT_SCRIPT, filePath], { timeout: 60000, encoding: 'utf8', windowsHide: true },
      (err, stdout, stderr) => {
        if (err) {
          if (err.code === 4) return resolve(''); // nutq tushunilmadi
          log.error('STT xatosi', { code: err.code, stderr: String(stderr || '').slice(0, 200) });
          return reject(new Error(String(stderr || '').trim() || err.message));
        }
        resolve(String(stdout || '').trim());
      });
  });
}

// AI ishlamay qolsa — oddiy kalit so'z bo'yicha aniqlash
function keywordIntent(text) {
  const t = String(text || '').toLowerCase();
  if (/kunlik|bugun/.test(t) && /hisobot/.test(t)) return 'kunlik_hisobot';
  if (/moliya|qarz|debitor|kreditor/.test(t)) return 'moliya_hisobot';
  if (/qoldiq|ostatka|sklad/.test(t)) return 'qoldiq_hisobot';
  if (/dashboard|статистика|statistika|ko'rsatkich/.test(t)) return 'dashboard';
  if (/yordam|help|buyruq/.test(t)) return 'yordam';
  if (/hisobot/.test(t)) return 'kunlik_hisobot';
  return 'nomalum';
}

const SYSTEM_PROMPT =
`Sen OmborPro ombor tizimi botining buyruq tasniflagichisan.
Foydalanuvchi o'zbekcha (ba'zan ruscha aralash) gapiradi. Uning gapi qaysi funksiyani so'rayotganini aniqla.

Funksiyalar:
- kunlik_hisobot — bugungi/kunlik kirim-chiqim hisoboti ("kunlik hisobot qilib ber", "bugun nima bo'ldi")
- moliya_hisobot — moliya, qarzlar, debitor/kreditor ("moliya hisoboti", "qarzlarni ko'rsat")
- qoldiq_hisobot — ombordagi qoldiqlar ("qoldiqlarni ko'rsat", "skladda nima bor")
- dashboard — umumiy statistika/ko'rsatkichlar ("statistikani ko'rsat", "umumiy holat")
- yordam — bot nimalar qila olishini so'rash ("nima qila olasan", "yordam")
- nomalum — yuqoridagilarning hech biriga mos kelmasa

Javob sifatida FAQAT bitta so'z qaytar: funksiya nomi. Boshqa hech narsa yozma.`;

// Matn → intent (AI orqali, xato bo'lsa keyword fallback)
// cfg — botning shaxsiy sozlamalari (admin paneldan): { apiKey, baseUrl, model }
// cfg bo'lmasa .env dagi qiymatlar ishlatiladi
async function parseIntent(text, cfg = {}) {
  const key = cfg.apiKey || process.env.AI_API_KEY;
  if (!key) return keywordIntent(text);

  const baseUrl = (cfg.baseUrl || process.env.AI_BASE_URL || 'https://api.bluesminds.com/v1').replace(/\/+$/, '');
  const model = cfg.model || process.env.AI_MODEL || 'gpt-4o-mini';
  try {
    const resp = await fetch(`${baseUrl}/chat/completions`, {
      method: 'POST',
      headers: { 'Authorization': `Bearer ${key}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model,
        temperature: 0,
        max_tokens: 10,
        messages: [
          { role: 'system', content: SYSTEM_PROMPT },
          { role: 'user', content: String(text || '') }
        ]
      }),
      signal: AbortSignal.timeout(20000)
    });
    if (!resp.ok) {
      log.warn('AI intent HTTP xatosi', { status: resp.status });
      return keywordIntent(text);
    }
    const data = await resp.json();
    const raw = String(data?.choices?.[0]?.message?.content || '').toLowerCase();
    const found = INTENTS.find(i => raw.includes(i));
    if (found) return found;
    log.warn('AI intent tanib bo\'lmadi', { raw: raw.slice(0, 80) });
    return keywordIntent(text);
  } catch (e) {
    log.warn('AI intent xatosi, keyword fallback', { error: e.message });
    return keywordIntent(text);
  }
}

module.exports = { isEnabled, transcribe, parseIntent, keywordIntent, INTENTS };
