const { v4: uuidv4 } = require('uuid');

function uid(prefix = '') {
  return prefix + '_' + uuidv4().slice(0, 8).toUpperCase();
}

function clean(val) {
  return String(val || '').replace(/\s+/g, ' ').trim();
}

function dateUz(d) {
  d = d || new Date();
  return d.toLocaleDateString('uz-UZ');
}

function strField(v) {
  if (v === null || v === undefined) return '';
  if (Array.isArray(v)) return String(v[0] || '');
  if (typeof v === 'string' && /^\[.*\]$/.test(v.trim())) {
    try {
      const parsed = JSON.parse(v);
      if (Array.isArray(parsed)) return String(parsed[0] || '');
    } catch (e) {}
  }
  return String(v);
}

module.exports = { uid, clean, dateUz, strField };
