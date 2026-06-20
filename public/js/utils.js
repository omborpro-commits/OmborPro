/**
 * Utils — Yordamchi funksiyalar
 */
const Utils = {
  formatSum(n) {
    if (!n && n !== 0) return '—';
    return this.formatNumber(Number(n)) + " so'm";
  },
  formatNumber(n) {
    if (!n && n !== 0) return '—';
    return Number(n).toLocaleString('uz-UZ').replace(/,/g, '.');
  },
  formatCompact(n) {
    if (!n && n !== 0) return '0';
    n = Number(n);
    if (Math.abs(n) >= 1e9) return (n/1e9).toFixed(1)+' mlrd';
    if (Math.abs(n) >= 1e6) return (n/1e6).toFixed(1)+' mln';
    if (Math.abs(n) >= 1e3) return (n/1e3).toFixed(1)+' ming';
    return n.toString();
  },
  formatInputNumber(val) {
    if (!val) return '';
    const num = val.replace(/\D/g, '');
    return num.replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  },

  // Pul inputlari uchun: 5000000 → "5 000 000"
  numFmt(n) {
    if (n === '' || n == null) return '';
    const digits = String(n).replace(/\D/g, '');
    return digits ? digits.replace(/\B(?=(\d{3})+(?!\d))/g, ' ') : '';
  },
  // Formatlangan qiymatdan son olish: "5 000 000" → 5000000
  numParse(s) {
    if (s == null || s === '') return 0;
    return Number(String(s).replace(/\s/g, '')) || 0;
  },
  formatDate(d) {
    if (!d) return '';
    if (typeof d === 'string') {
      const parsed = this.parseDate(d);
      if (parsed) d = parsed;
      else return d;
    }
    const day = String(d.getDate()).padStart(2, '0');
    const month = String(d.getMonth() + 1).padStart(2, '0');
    const year = d.getFullYear();
    return `${day}.${month}.${year}`;
  },
  today() {
    return this.formatDate(new Date());
  },
  parseDate(dateStr) {
    if (!dateStr) return null;
    let parts;
    if (dateStr.includes('.')) parts = dateStr.split('.');
    else if (dateStr.includes('/')) parts = dateStr.split('/');
    else if (dateStr.includes('-')) { const p = dateStr.split('-'); return new Date(+p[0], +p[1]-1, +p[2]); }
    else return null;
    if (parts && parts.length === 3) return new Date(+parts[2], +parts[1]-1, +parts[0]);
    return null;
  },
  showMsg(el, text, type) {
    if (typeof el === 'string') el = document.getElementById(el);
    if (!el) return;
    el.textContent = text;
    el.className = 'success-msg show ' + type;
    if (typeof App !== 'undefined') setTimeout(() => App.translateAllText(), 50);
    setTimeout(() => { el.className = 'success-msg'; }, 5000);
  },
  computeQoldiq(jurnal, obyektFilter) {
    const q = {};
    jurnal.forEach(r => {
      const n = (r.mahsulot || '').trim();
      if (!n) return;
      const rowObyekt = (r.obyekt || 'Barchasi').trim();
      if (obyektFilter && obyektFilter !== 'Barchasi' && rowObyekt !== obyektFilter) return;
      if (!q[n]) q[n] = { kirim:0, chiqim:0, qoldiq:0, kirimSumma:0, chiqimSumma:0 };
      const m = Number(r.miqdor) || 0;
      const s = Number(r.summa) || 0;
      if (r.tur === 'Kirim') { q[n].kirim += m; q[n].kirimSumma += s; q[n].qoldiq += m; }
      else { q[n].chiqim += m; q[n].chiqimSumma += s; q[n].qoldiq -= m; }
    });
    return q;
  },
  escapeHtml(text) {
    const div = document.createElement('div');
    div.textContent = text;
    return div.innerHTML;
  },

  // Obyekt nomi yonidagi belgi — rasm bo'lsa kichik avatar, bo'lmasa 🏢 emoji
  obyektIco(name) {
    const img = (window.App && App.data && App.data.obyektImageMap) ? App.data.obyektImageMap[name] : null;
    return img
      ? `<img class="obyekt-inline-img" src="${img}" alt="">`
      : '🏢';
  },

  showDropdown(dd) {
    dd.style.top = '100%';
    dd.style.bottom = 'auto';
    dd.style.marginTop = '5px';
    dd.style.marginBottom = '0';
    dd.style.display = 'block';
    const rect = dd.getBoundingClientRect();
    if (rect.bottom > window.innerHeight - 8) {
      dd.style.top = 'auto';
      dd.style.bottom = '100%';
      dd.style.marginTop = '0';
      dd.style.marginBottom = '5px';
    }
  },

  fileToBase64(file) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = e => resolve(e.target.result);
      reader.onerror = () => reject(new Error('Faylni o\'qishda xato'));
      reader.readAsDataURL(file);
    });
  },

  // [data-num] inputlarni formatlash
  _numFmtInput(el) {
    const pos = el.selectionStart;
    const before = el.value.slice(0, pos).replace(/\s/g, '').length;
    const digits = el.value.replace(/\D/g, '');
    const formatted = digits ? digits.replace(/\B(?=(\d{3})+(?!\d))/g, ' ') : '';
    if (el.value === formatted) return;
    el.value = formatted;
    // Kursorni to'g'ri joyga qaytarish
    let cnt = 0, newPos = 0;
    for (let i = 0; i < formatted.length; i++) {
      if (formatted[i] !== ' ') cnt++;
      newPos = i + 1;
      if (cnt >= before) break;
    }
    try { el.setSelectionRange(newPos, newPos); } catch(e) {}
  },

  formatMoney(n) {
    if (!n && n !== 0) return '0';
    return Number(n).toLocaleString('uz-UZ').replace(/,/g, '.') + " so'm";
  },

  todayStr() {
    const d = new Date();
    return d.toISOString().slice(0, 10);
  },

  // Mahsulot uchun rasm tugmasi HTML
  renderImageBtn(images) {
    if (!images || !images.length) return '';
    const first = images[0];
    return `<a href="${first}" target="_blank" rel="noopener" title="📷 ${images.length} ta rasm" style="text-decoration:none;font-size:14px;margin-left:4px">📷</a>`;
  }
};

// [data-num] inputlari uchun global formatlash (document tayyor bo'lgach ishlaydi)
document.addEventListener('input', function(e) {
  if (e.target.dataset && e.target.dataset.num) Utils._numFmtInput(e.target);
}, true);
// Paste da ham ishlaydi
document.addEventListener('paste', function(e) {
  const el = e.target;
  if (!el.dataset.num) return;
  e.preventDefault();
  const text = (e.clipboardData || window.clipboardData).getData('text');
  const digits = text.replace(/\D/g, '');
  el.value = digits ? digits.replace(/\B(?=(\d{3})+(?!\d))/g, ' ') : '';
  el.dispatchEvent(new Event('input'));
}, true);
