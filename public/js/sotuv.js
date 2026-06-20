/**
 * Sotuv — Sotuvchi mijozga mahsulot sotadi
 * Hub / Yangi sotuv / Tarix ko'rinishlari
 */
const Sotuv = {
  data: [],
  currentView: 'hub',
  _ocConfig: {},

  async init() {
    const c = document.getElementById('sotuv-container');
    if (c) c.innerHTML = '<div style="padding:30px;text-align:center;color:var(--text-muted)">⏳ Yuklanmoqda...</div>';
    try { await this.load(); } catch (e) { console.error('[Sotuv] load err:', e); }
    this.render();
  },

  async load() {
    const res = await API.get('/api/sotuv');
    if (res?.ok) this.data = res.data || [];
  },

  render() {
    const c = document.getElementById('sotuv-container');
    if (!c) return;
    const total = this.data.reduce((s, r) => s + Number(r.jami_summa || 0), 0);
    const today = this.data.filter(r => r.sana === Utils.todayStr()).length;

    c.innerHTML = `
      <div id="stv-view-hub">
        <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(260px,1fr));gap:20px;max-width:1100px;margin:30px auto">
          <div class="card zyv-hub-card" onclick="Sotuv.showNew()" style="cursor:pointer;padding:28px;text-align:center">
            <div style="font-size:52px;margin-bottom:10px">🛒</div>
            <div style="font-size:20px;font-weight:700;margin-bottom:6px">Yangi Sotuv</div>
            <div style="color:var(--text-secondary);font-size:13px">Mahsulot sotish, markup va NDS bilan</div>
            <button class="btn btn-primary" style="margin-top:16px;width:100%">➕ SOTISH</button>
          </div>
          <div class="card zyv-hub-card" onclick="Sotuv.showTarix()" style="cursor:pointer;padding:28px;text-align:center">
            <div style="font-size:52px;margin-bottom:10px">📋</div>
            <div style="font-size:20px;font-weight:700;margin-bottom:6px">Sotuv Tarixi</div>
            <div style="color:var(--text-secondary);font-size:13px">Barcha sotuvlar, filter va eksport</div>
            <div style="margin-top:12px;display:flex;justify-content:center;gap:10px;flex-wrap:wrap">
              <span style="background:#10b98122;color:#10b981;padding:4px 12px;border-radius:8px;font-size:12px">Bugun: ${today} ta</span>
              <span style="background:#6366f122;color:#6366f1;padding:4px 12px;border-radius:8px;font-size:12px">Jami: ${Utils.formatMoney(total)}</span>
            </div>
          </div>
        </div>
      </div>
      <div id="stv-view-new" style="display:none"></div>
      <div id="stv-view-tarix" style="display:none"></div>
    `;
  },

  _hideAll() {
    ['hub','new','tarix'].forEach(v => {
      const el = document.getElementById('stv-view-' + v);
      if (el) el.style.display = 'none';
    });
  },

  async showNew() {
    this._hideAll();
    const view = document.getElementById('stv-view-new');
    if (!view) return;
    view.style.display = '';

    // Obyekt va default stavkalarni olish
    const obyektlar = (App.data.obyektlar || []).filter(o => o !== 'Barchasi');
    const obyektOpts = obyektlar.map(o => `<option value="${this._esc(o)}">${this._esc(o)}</option>`).join('');

    view.innerHTML = `
      <div style="display:flex;align-items:center;gap:12px;margin-bottom:16px">
        <button class="btn btn-outline btn-sm" onclick="Sotuv.render()">← Orqaga</button>
        <h2 style="margin:0;font-size:18px">🛒 Yangi Sotuv</h2>
      </div>
      <div class="form-card" style="max-width:700px">
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:16px;margin-bottom:16px;padding-bottom:16px;border-bottom:1px solid var(--border)">
          <div>
            <div class="f-label">Mahsulot</div>
            <input class="f-input" id="stv-mahsulot" placeholder="Mahsulot nomi..." autocomplete="off" list="products-list" style="margin-bottom:0" onchange="Sotuv.onMahsulotChange()">
          </div>
          <div style="display:grid;grid-template-columns:2fr 1fr;gap:8px">
            <div><div class="f-label">Miqdor</div><input class="f-input" id="stv-miqdor" type="text" inputmode="decimal" placeholder="0" style="margin-bottom:0" oninput="App.onNumberInput(this);Sotuv.calcResult()"></div>
            <div><div class="f-label">O'lv</div><input class="f-input" id="stv-olv" readonly style="margin-bottom:0;background:rgba(31,41,55,0.4)"></div>
          </div>
        </div>
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:16px;margin-bottom:16px">
          <div>
            <div class="f-label">Mijoz</div>
            <input class="f-input" id="stv-mijoz" placeholder="Mijoz nomi..." style="margin-bottom:0">
          </div>
          <div>
            <div class="f-label">Obyekt</div>
            <select class="f-select" id="stv-obyekt" onchange="Sotuv.loadDefaults()" style="margin-bottom:0">${obyektOpts}</select>
          </div>
        </div>
        <div style="background:var(--bg-card);border:1px solid var(--border);border-radius:8px;padding:14px;margin-bottom:16px">
          <div style="font-weight:600;font-size:13px;margin-bottom:12px">💰 Narx hisoblash</div>
          <div style="display:grid;grid-template-columns:1fr 1fr 1fr;gap:10px;margin-bottom:12px">
            <div>
              <div class="f-label" style="font-size:11px">Markup %</div>
              <input class="f-input" id="stv-markup" type="text" inputmode="decimal" value="0" style="margin-bottom:0" oninput="App.onNumberInput(this);Sotuv.calcResult()">
            </div>
            <div>
              <div class="f-label" style="font-size:11px">Usluga %</div>
              <input class="f-input" id="stv-usluga" type="text" inputmode="decimal" value="0" style="margin-bottom:0" oninput="App.onNumberInput(this);Sotuv.calcResult()">
            </div>
            <div>
              <div class="f-label" style="font-size:11px">NDS %</div>
              <input class="f-input" id="stv-nds" type="text" inputmode="decimal" value="0" style="margin-bottom:0" oninput="App.onNumberInput(this);Sotuv.calcResult()">
            </div>
          </div>
          <div id="stv-calc-result" style="font-size:12px;color:var(--text-secondary)">Mahsulot va miqdorni kiriting...</div>
        </div>
        <div>
          <div class="f-label">Izoh</div>
          <input class="f-input" id="stv-izoh" placeholder="Ixtiyoriy..." style="margin-bottom:16px">
        </div>
        <button class="btn btn-primary btn-full" onclick="Sotuv.submit()">🛒 SOTISHNI YAKUNLASH</button>
        <div id="stv-msg" style="margin-top:12px;display:none;font-size:13px"></div>
      </div>
    `;

    // Default stavkalarni yuklash
    await this.loadDefaults();
  },

  onMahsulotChange() {
    const val = document.getElementById('stv-mahsulot')?.value || '';
    const k = (App.data.katalog || []).find(p => p.nom === val);
    if (k && document.getElementById('stv-olv')) {
      document.getElementById('stv-olv').value = k.olv || '';
    }
    this.calcResult();
  },

  async loadDefaults() {
    const obyekt = document.getElementById('stv-obyekt')?.value || '';
    if (!obyekt) return;
    try {
      const res = await API.get('/api/settings/obyekt-config/' + encodeURIComponent(obyekt));
      const cfg = res?.data || {};
      if (document.getElementById('stv-markup')) document.getElementById('stv-markup').value = cfg.default_markup || 0;
      if (document.getElementById('stv-usluga')) document.getElementById('stv-usluga').value = cfg.default_usluga || 0;
      if (document.getElementById('stv-nds')) document.getElementById('stv-nds').value = cfg.default_nds || 0;
      this.calcResult();
    } catch (e) { /* ignore */ }
  },

  calcResult() {
    const el = document.getElementById('stv-calc-result');
    if (!el) return;
    const mahsulot = document.getElementById('stv-mahsulot')?.value?.trim() || '';
    const miqdor = parseFloat(document.getElementById('stv-miqdor')?.value) || 0;
    const markup = parseFloat(document.getElementById('stv-markup')?.value) || 0;
    const usluga = parseFloat(document.getElementById('stv-usluga')?.value) || 0;
    const nds = parseFloat(document.getElementById('stv-nds')?.value) || 0;

    if (!mahsulot || miqdor <= 0) {
      el.textContent = 'Mahsulot va miqdorni kiriting...';
      return;
    }

    // Qoldiqdan narxni aniqlash (FIFO taxminiy)
    const jurnal = App.data.jurnal || [];
    const obyekt = document.getElementById('stv-obyekt')?.value || '';
    const qObj = Utils.computeQoldiq(jurnal.filter(j => !obyekt || obyekt === 'Barchasi' || j.obyekt === obyekt));
    const kirimNarx = qObj[mahsulot]?.narx || 0;

    const sotuvNarx = Math.round(kirimNarx * (1 + markup / 100) * (1 + usluga / 100));
    const jami = Math.round(sotuvNarx * miqdor * (1 + nds / 100));

    el.innerHTML = `Kirim narxi: <b>${Utils.formatMoney(kirimNarx)}</b> → Sotuv narxi: <b style="color:var(--green)">${Utils.formatMoney(sotuvNarx)}</b> × ${miqdor} = <b style="color:var(--accent)">${Utils.formatMoney(jami)}</b>${nds > 0 ? ` (NDS ${nds}% ichida)` : ''}`;
  },

  async submit() {
    const mahsulot = document.getElementById('stv-mahsulot')?.value?.trim() || '';
    const miqdor = parseFloat(document.getElementById('stv-miqdor')?.value) || 0;
    const olv = document.getElementById('stv-olv')?.value?.trim() || '';
    const mijoz = document.getElementById('stv-mijoz')?.value?.trim() || '';
    const obyekt = document.getElementById('stv-obyekt')?.value || '';
    const markup = parseFloat(document.getElementById('stv-markup')?.value) || 0;
    const usluga = parseFloat(document.getElementById('stv-usluga')?.value) || 0;
    const nds = parseFloat(document.getElementById('stv-nds')?.value) || 0;
    const izoh = document.getElementById('stv-izoh')?.value?.trim() || '';

    if (!mahsulot) { this._msg('Mahsulot nomini kiriting!', 'err'); return; }
    if (miqdor <= 0) { this._msg('Miqdor 0 dan katta bo\'lishi kerak!', 'err'); return; }
    if (!obyekt) { this._msg('Obyektni tanlang!', 'err'); return; }

    try {
      const res = await API.post('/api/sotuv', {
        mahsulot, miqdor, olv, mijoz, obyekt,
        markup_percent: markup, usluga_percent: usluga, nds_percent: nds, izoh
      });
      if (!res.ok) { this._msg(res.error || 'Xato!', 'err'); return; }
      this._msg(`✅ Sotuv yaratildi! Jami: ${Utils.formatMoney(res.data?.jami_summa)}`, 'ok');
      await this.load();
      setTimeout(() => this.render(), 2000);
    } catch (e) { this._msg('Server xato: ' + e.message, 'err'); }
  },

  _msg(text, type) {
    const el = document.getElementById('stv-msg');
    if (!el) return;
    el.textContent = text;
    el.style.color = type === 'err' ? 'var(--red)' : 'var(--green)';
    el.style.display = 'block';
    if (type === 'ok') setTimeout(() => el.style.display = 'none', 4000);
  },

  showTarix() {
    this._hideAll();
    const view = document.getElementById('stv-view-tarix');
    if (!view) return;
    view.style.display = '';

    const rows = this.data;
    view.innerHTML = `
      <div style="display:flex;align-items:center;gap:12px;margin-bottom:16px">
        <button class="btn btn-outline btn-sm" onclick="Sotuv.render()">← Orqaga</button>
        <h2 style="margin:0;font-size:18px">📋 Sotuv Tarixi</h2>
        <button class="btn btn-outline btn-sm" style="margin-left:auto" onclick="Sotuv.load().then(()=>Sotuv.showTarix())">🔄</button>
      </div>
      ${!rows.length ? '<div class="card"><div class="empty-state"><div class="empty-state-icon">🛒</div><div class="empty-state-text">Sotuvlar yo\'q</div></div></div>' : `
      <div class="card" style="overflow-x:auto">
        <table class="table">
          <thead><tr>
            <th>Sana</th><th>Mahsulot</th><th>Miqdor</th>
            <th>Sotuv narx</th><th>Jami</th><th>Mijoz</th><th>Obyekt</th>
            <th>Markup%</th><th>NDS%</th><th></th>
          </tr></thead>
          <tbody>
            ${rows.map(r => `
              <tr>
                <td class="mono">${r.sana || '—'}</td>
                <td><b>${this._esc(r.mahsulot)}</b> <span style="color:var(--text-muted);font-size:11px">${this._esc(r.olv||'')}</span></td>
                <td class="mono">${r.miqdor}</td>
                <td class="mono">${Utils.formatMoney(r.sotuv_narx)}</td>
                <td class="mono" style="color:var(--green);font-weight:600">${Utils.formatMoney(r.jami_summa)}</td>
                <td>${this._esc(r.mijoz||'—')}</td>
                <td>${this._esc(r.obyekt||'—')}</td>
                <td class="mono">${r.markup_percent || 0}%</td>
                <td class="mono">${r.nds_percent || 0}%</td>
                <td><button class="btn btn-sm btn-outline" style="color:var(--red);border-color:var(--red)" onclick="Sotuv.deleteSotuv('${r.id}')">🗑</button></td>
              </tr>
            `).join('')}
          </tbody>
        </table>
      </div>`}
    `;
  },

  async deleteSotuv(id) {
    if (!confirm('Sotuvni o\'chirmoqchimisiz? Jurnal yozuvi ham o\'chiriladi.')) return;
    try {
      const res = await API.delete('/api/sotuv/' + id);
      if (!res.ok) { alert('Xato: ' + (res.error || 'Ulanish xatosi')); return; }
      await this.load();
      this.showTarix();
    } catch (e) { alert('Xato: ' + e.message); }
  },

  _esc(str) {
    return String(str || '').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
  }
};
