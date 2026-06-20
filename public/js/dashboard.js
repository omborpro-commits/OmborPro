/**
 * Dashboard — Obyekt konteynerlari + Yuk jarayoni (cargo pipeline)
 * Ma'lumot manbalari:
 *   - Obyekt konteynerlari: App.data.jurnal (mijoz tomonda hisoblanadi)
 *   - Yuk jarayoni: /api/zayavka (so'raldi → yo'lda → qabul qilindi)
 */
const Dashboard = {
  _cargoLoaded: false,

  render() {
    this.renderObyektlar();
    this.loadCargo();
    this.loadFirmaBalances();
    this.loadTolovReja();
  },

  // ---- Obyekt konteynerlari --------------------------------------------
  _obyektList() {
    let list = App.data.obyektlar || [];
    if (typeof list === 'string') list = list.split(',').map(s => s.trim());
    if (!Array.isArray(list)) list = [];
    return Array.from(new Set(list.filter(o => o && o !== 'Barchasi')));
  },

  // Bitta obyekt bo'yicha yig'indi
  _obyektSummary(name) {
    const jurnal = (App.data.jurnal || []).filter(r => (r.obyekt || '').trim() === name);
    const q = Utils.computeQoldiq(jurnal, name);
    let kirimSumma = 0, chiqimSumma = 0, products = 0, qoldiqValue = 0;
    Object.values(q).forEach(v => {
      kirimSumma += v.kirimSumma || 0;
      chiqimSumma += v.chiqimSumma || 0;
      if (v.qoldiq > 0) products++;
      qoldiqValue += (v.kirimSumma || 0) - (v.chiqimSumma || 0);
    });
    return { name, kirimSumma, chiqimSumma, products, qoldiqValue, count: jurnal.length };
  },

  renderObyektlar() {
    const grid = document.getElementById('dash-obyekt-grid');
    if (!grid) return;
    const names = this._obyektList();
    if (!names.length) {
      grid.innerHTML = '<div class="empty-state" style="grid-column:1/-1"><div class="empty-state-icon">🏢</div><div class="empty-state-text">Obyektlar yo\'q. Sozlamalardan qo\'shing.</div></div>';
      return;
    }
    const sums = names.map(n => this._obyektSummary(n)).sort((a, b) => b.qoldiqValue - a.qoldiqValue);
    grid.innerHTML = sums.map(s => `
      <button class="obyekt-card" onclick="Dashboard.openObyekt('${this._attr(s.name)}')">
        <div class="obyekt-card-top">
          ${this._obyektIcon(s.name)}
          <div class="obyekt-badge">${s.products} mahsulot</div>
        </div>
        <div class="obyekt-name" title="${Utils.escapeHtml(s.name)}">${Utils.escapeHtml(s.name)}</div>
        <div class="obyekt-value">${Utils.formatCompact(s.qoldiqValue)} <span>so'm</span></div>
        <div class="obyekt-mini">
          <span class="up">↑ ${Utils.formatCompact(s.kirimSumma)}</span>
          <span class="down">↓ ${Utils.formatCompact(s.chiqimSumma)}</span>
        </div>
      </button>
    `).join('');
  },

  openObyekt(name) {
    const overlay = document.getElementById('obyekt-detail-overlay');
    const body = document.getElementById('obyekt-detail-body');
    const title = document.getElementById('obyekt-detail-title');
    if (!overlay || !body) return;

    const jurnal = (App.data.jurnal || []).filter(r => (r.obyekt || '').trim() === name);
    const q = Utils.computeQoldiq(jurnal, name);
    const rows = Object.entries(q)
      .map(([n, v]) => ({ n, qoldiq: v.qoldiq, value: (v.kirimSumma || 0) - (v.chiqimSumma || 0) }))
      .filter(r => r.qoldiq !== 0)
      .sort((a, b) => b.value - a.value);
    const recent = [...jurnal].reverse().slice(0, 8);
    const s = this._obyektSummary(name);

    if (title) title.textContent = name;
    // Modal sarlavha ikonkasi — rasm bo'lsa rasm, bo'lmasa 🏢
    const ico = document.getElementById('obyekt-detail-ico');
    const img = (App.data.obyektImageMap || {})[name];
    if (ico) ico.innerHTML = img ? `<img src="${img}" alt="">` : '🏢';

    body.innerHTML = `
      <div class="obyekt-detail-stats">
        <div><div class="lbl">Qoldiq qiymati</div><div class="val" style="color:var(--green)">${Utils.formatSum(s.qoldiqValue)}</div></div>
        <div><div class="lbl">Mahsulotlar</div><div class="val">${s.products}</div></div>
        <div><div class="lbl">Jami amallar</div><div class="val">${s.count}</div></div>
      </div>
      <div class="obyekt-detail-cols">
        <div>
          <div class="od-subtitle">📦 Mahsulot qoldiqlari</div>
          <div class="table-wrap" style="max-height:340px;overflow:auto">
            <table><thead><tr><th>Mahsulot</th><th style="text-align:right">Qoldiq</th><th style="text-align:right">Summa</th></tr></thead>
            <tbody>${rows.length ? rows.map(r => `
              <tr ondblclick="Dashboard.gotoJurnalByProduct('${this._attr(r.n)}')" style="cursor:pointer" title="Jurnalda ko'rsatish — 2 marta bosing"><td>${Utils.escapeHtml(r.n)}</td><td class="mono" style="text-align:right">${Utils.formatNumber(r.qoldiq)}</td><td class="mono" style="text-align:right">${Utils.formatCompact(r.value)}</td></tr>
            `).join('') : '<tr><td colspan="3" class="empty-state"><div class="empty-state-text">Qoldiq yo\'q</div></td></tr>'}</tbody></table>
          </div>
        </div>
        <div>
          <div class="od-subtitle">🕑 Oxirgi harakatlar</div>
          <div class="timeline" style="max-height:340px;overflow:auto">
            ${recent.length ? recent.map(r => `
              <div class="timeline-item" ondblclick="Dashboard.gotoJurnal('${r.id || ''}')" style="cursor:pointer" title="Jurnalda ko'rsatish — 2 marta bosing">
                <div class="timeline-dot ${r.tur === 'Kirim' ? 'kirim-dot' : 'chiqim-dot'}"></div>
                <div class="timeline-content"><strong>${r.tur === 'Kirim' ? '📥' : '📤'} ${Utils.escapeHtml(r.mahsulot || '—')}</strong> — ${Utils.formatNumber(r.miqdor)}</div>
                <div class="timeline-time">${Utils.escapeHtml(r.sana || '—')} • ${Utils.formatSum(r.summa)}</div>
              </div>`).join('') : '<div class="empty-state"><div class="empty-state-text">Harakat yo\'q</div></div>'}
          </div>
        </div>
      </div>`;
    overlay.style.display = 'flex';
  },

  closeObyekt() {
    const overlay = document.getElementById('obyekt-detail-overlay');
    if (overlay) overlay.style.display = 'none';
  },

  // ---- Yuk jarayoni (cargo pipeline) -----------------------------------
  // Ikki manba: zayavka (so'rovlar) + nakladnoy (snabjenec yuk xatlari)
  async loadCargo() {
    const board = document.getElementById('dash-cargo-board');
    if (!board) return;

    // 1) Zayavka — alohida fetch
    let zay = [];
    try {
      const res = await API.getZayavka();
      if (res && res.ok !== false) zay = res.data || [];
    } catch (e) { /* ruxsat yo'q — zayavkasiz davom etamiz */ }

    // 2) Nakladnoy — bootstrap orqali allaqachon yuklangan
    const nkl = App.data.nakladnoylar || [];

    // Normalizatsiya
    const zItems = zay.map(r => ({
      name: r.mahsulot || '—',
      qty: Utils.formatNumber(r.miqdor) + ' ' + (r.olv || ''),
      obyekt: r.obyekt || '—',
      meta: r.assigned_to ? ('👷 ' + r.assigned_to) : (r.tomon ? ('↪ ' + r.tomon) : ''),
      date: r.sana || '',
      src: '📝',
      stage: (r.status === 'keldi' || r.accepted_at) ? 'done'
           : (r.status === 'pending' && r.assigned_to) ? 'move'
           : (r.status === 'pending') ? 'wait' : null
    }));
    const nItems = nkl.map(n => ({
      name: n.firma_nomi || 'Nakladnoy',
      qty: n.total_summa ? (Utils.formatCompact(n.total_summa) + " so'm") : '',
      obyekt: n.obyekt || '—',
      meta: n.self_delivery ? "🚛 O'zi yetkazadi" : (n.schot_nomi ? ('🏦 ' + n.schot_nomi) : ''),
      date: this._fmtDate(n.created_at),
      src: '🚚',
      stage: n.status === 'accepted' ? 'done'
           : (n.status === 'pending' || n.status === 'confirmed') ? 'move' : null
    }));

    const all = [...zItems, ...nItems].filter(x => x.stage);
    const wait = all.filter(x => x.stage === 'wait');
    const move = all.filter(x => x.stage === 'move');
    const done = all.filter(x => x.stage === 'done').slice(0, 25);

    board.innerHTML =
      this._cargoCol('📋', 'So\'raldi', 'Tartiblanmoqda', wait, 'wait') +
      this._cargoCol('🚚', 'Yo\'lda', 'Yuk kelayapti', move, 'move') +
      this._cargoCol('✅', 'Qabul qilindi', 'Yuk keldi', done, 'done');
  },

  _cargoCol(icon, title, sub, items, kind) {
    const list = items.slice(0, 15).map(r => `
      <div class="cargo-item ${kind}">
        <div class="cargo-item-head">
          <span class="cargo-item-name">${r.src} ${Utils.escapeHtml(r.name)}</span>
          ${r.qty ? `<span class="cargo-item-qty">${Utils.escapeHtml(r.qty)}</span>` : ''}
        </div>
        <div class="cargo-item-meta">
          <span>${Utils.obyektIco(r.obyekt)} ${Utils.escapeHtml(r.obyekt)}</span>
          ${r.meta ? `<span>${Utils.escapeHtml(r.meta)}</span>` : ''}
        </div>
        ${r.date ? `<div class="cargo-item-date">${Utils.escapeHtml(r.date)}</div>` : ''}
      </div>`).join('');
    return `
      <div class="cargo-col ${kind}">
        <div class="cargo-col-head">
          <div class="cargo-col-title">${icon} ${title}<span class="cargo-col-sub">${sub}</span></div>
          <div class="cargo-col-count">${items.length}</div>
        </div>
        <div class="cargo-col-body">${list || '<div class="cargo-empty">Bo\'sh</div>'}</div>
      </div>`;
  },

  _fmtDate(d) {
    if (!d) return '';
    try {
      const dt = new Date(d);
      if (isNaN(dt)) return String(d).slice(0, 10);
      return String(dt.getDate()).padStart(2, '0') + '.' +
             String(dt.getMonth() + 1).padStart(2, '0') + '.' + dt.getFullYear();
    } catch (e) { return ''; }
  },

  // ---- Jurnalga sakrash (2 marta bosilganda) ---------------------------
  // Aniq yozuv id bo'yicha — Reports.gotoJurnal'ni qayta ishlatadi (jurnalga o'tib qatorni yondiradi)
  gotoJurnal(id) {
    this.closeObyekt();
    if (!id) return;
    if (typeof Reports !== 'undefined' && Reports.gotoJurnal) Reports.gotoJurnal(id);
  },

  // Mahsulot nomi bo'yicha — o'sha mahsulotning ENG OXIRGI yozuvini topib yondiradi
  gotoJurnalByProduct(name) {
    this.closeObyekt();
    const list = (App.data.jurnal || []).filter(r => (r.mahsulot || '').trim() === String(name).trim());
    if (!list.length) { alert("Bu mahsulot jurnalda topilmadi."); return; }
    const tof = r => r.created_at ? new Date(r.created_at).getTime() : (Utils.parseDate(r.sana)?.getTime() || 0);
    const last = list.reduce((a, b) => (tof(b) >= tof(a) ? b : a));
    if (typeof Reports !== 'undefined' && Reports.gotoJurnal) Reports.gotoJurnal(last.id);
  },

  // ---- Obyekt rasmlari -------------------------------------------------
  _obyektIcon(name) {
    const img = (App.data.obyektImageMap || {})[name];
    return img
      ? `<div class="obyekt-icon photo"><img src="${img}" alt=""></div>`
      : `<div class="obyekt-icon">🏢</div>`;
  },

  _attr(s) { return String(s || '').replace(/'/g, "\\'").replace(/"/g, '&quot;'); },

  async loadFirmaBalances() {
    const body = document.getElementById('dash-firma-body');
    const totalEl = document.getElementById('dash-firma-total');
    if (!body) return;
    let res;
    try { res = await API.getFirmaBalances(); } catch (e) { return; }
    if (!res || res.ok === false) { body.innerHTML = '<div class="empty-state"><div class="empty-state-text">Ruxsat yo\'q yoki ma\'lumot yo\'q</div></div>'; return; }
    this._firmaBalances = res.data || [];
    if (totalEl) totalEl.textContent = Utils.formatSum(res.jamiQarz || 0) + " so'm jami qarz";
    this._renderFirmaList('');
  },

  _renderFirmaList(search) {
    const body = document.getElementById('dash-firma-body');
    if (!body) return;
    const q = (search || '').toLowerCase().trim();
    // faqat biz qarzdor (balance>0) — kattadan kichikka (allaqachon sort qilingan)
    let rows = (this._firmaBalances || []).filter(b => b.balance > 0.5);
    if (q) rows = rows.filter(b => (b.name || '').toLowerCase().includes(q));
    const head = `
      <div style="margin-bottom:10px">
        <input class="f-input" id="dash-firma-search" placeholder="🔍 Firma qidirish..."
               oninput="Dashboard._renderFirmaList(this.value)" value="${Utils.escapeHtml(search || '')}">
      </div>`;
    const table = rows.length ? `
      <div class="table-wrap" style="max-height:420px;overflow:auto">
        <table><thead><tr>
          <th>Firma</th>
          <th style="text-align:right">Kirim</th>
          <th style="text-align:right">Chiqim</th>
          <th style="text-align:right">Qarz</th>
        </tr></thead><tbody>
        ${rows.map(b => `
          <tr ondblclick="Dashboard.gotoFirmaReport('${this._attr(b.name)}')" style="cursor:pointer"
              title="Hisobotda ko'rish — 2 marta bosing">
            <td>${Utils.escapeHtml(b.name)}</td>
            <td class="mono" style="text-align:right;color:var(--green)">${Utils.formatCompact(b.kirim)}</td>
            <td class="mono" style="text-align:right;color:var(--red)">${Utils.formatCompact((b.tolov||0)+(b.vozvrat||0))}</td>
            <td class="mono" style="text-align:right;font-weight:700;color:var(--orange)">${Utils.formatCompact(b.balance)}</td>
          </tr>`).join('')}
        </tbody></table>
      </div>` : '<div class="empty-state"><div class="empty-state-text">Qarz yo\'q</div></div>';
    body.innerHTML = head + table;
    // input fokusini saqlash (qayta render bo'lganda)
    const inp = document.getElementById('dash-firma-search');
    if (inp && q) { inp.focus(); inp.setSelectionRange(inp.value.length, inp.value.length); }
  },

  // Jami yoki firma qatori 2 marta bosilganda → Hisobotlar tabiga o'tib firma bo'yicha filtrlash
  gotoFirmaReport(name) {
    const navBtn = document.getElementById('nav-hisobot');
    App.switchTab('hisobot', navBtn);
    setTimeout(() => {
      const f = document.getElementById('report-firma');
      if (f) f.value = name || '';
      if (window.Reports && Reports.generate) Reports.generate();
    }, 50);
  },

  // ---- To'lov rejasi widget ---------------------------------------------
  async loadTolovReja() {
    const body    = document.getElementById('dash-tolov-body');
    const totalEl = document.getElementById('dash-tolov-total');
    const yearEl  = document.getElementById('dash-tolov-year');
    if (!body) return;

    const year = new Date().getFullYear();
    if (yearEl) yearEl.textContent = `(${year}-yil)`;

    let res;
    try { res = await API.get(`/api/tolov/yillik?year=${year}`); } catch (e) { return; }
    if (!res?.ok || !res.data) {
      body.innerHTML = '<div class="empty-state"><div class="empty-state-text">Ma\'lumot yo\'q yoki ruxsat yo\'q</div></div>';
      return;
    }

    this._injectTolovStyles();

    const data = res.data || [];
    const map  = {};
    data.forEach(r => { map[r.oy] = r; });

    const totalReja   = data.reduce((s, r) => s + (Number(r.reja)  || 0), 0);
    const totalFakt   = data.reduce((s, r) => s + (Number(r.fakt)  || 0), 0);
    const totalQoldiq = totalReja - totalFakt;

    if (totalEl) totalEl.textContent = totalQoldiq > 0
      ? `Qoldiq qarz: ${Utils.formatSum(totalQoldiq)}`
      : totalReja > 0 ? '✅ Barcha to\'lovlar amalga oshirilgan' : '';

    const mNames = ['Yanvar','Fevral','Mart','Aprel','May','Iyun','Iyul','Avgust','Sentyabr','Oktyabr','Noyabr','Dekabr'];
    const months = ['01','02','03','04','05','06','07','08','09','10','11','12'];

    body.innerHTML = `
      <div class="dtlv-summary">
        <div class="dtlv-stat" onclick="Dashboard.gotoTolov()">
          <div class="dtlv-stat-label">📈 Jami reja</div>
          <div class="dtlv-stat-val" style="color:#60a5fa">${Utils.formatSum(totalReja)}</div>
        </div>
        <div class="dtlv-stat" onclick="Dashboard.gotoTolov()">
          <div class="dtlv-stat-label">✅ To'langan</div>
          <div class="dtlv-stat-val" style="color:#34d399">${Utils.formatSum(totalFakt)}</div>
        </div>
        <div class="dtlv-stat dtlv-stat-qarz" onclick="Dashboard.gotoTolov()">
          <div class="dtlv-stat-label">⚠️ Qoldiq qarz</div>
          <div class="dtlv-stat-val" style="color:${totalQoldiq > 0 ? '#fbbf24' : '#34d399'}">${Utils.formatSum(totalQoldiq)}</div>
        </div>
      </div>

      <div class="dtlv-months">
        ${months.map((m, i) => {
          const key    = `${year}-${m}`;
          const d      = map[key] || {};
          const reja   = Number(d.reja)  || 0;
          const fakt   = Number(d.fakt)  || 0;
          const cnt    = Number(d.cnt)   || 0;
          const qoldiq = reja - fakt;
          const isPast = key < new Date().toISOString().slice(0, 7);
          const isCur  = key === new Date().toISOString().slice(0, 7);
          const pct    = reja > 0 ? Math.min(100, Math.round(fakt / reja * 100)) : 0;
          return `
            <div class="dtlv-month ${reja > 0 ? 'has-data' : ''} ${isCur ? 'current-month' : ''}"
                 onclick="Dashboard.gotoTolov('${key}')" title="${mNames[i]} ${year} — To'lov rejasida ochish">
              <div class="dtlv-month-name">${mNames[i].slice(0, 3)}</div>
              ${reja > 0 ? `
                <div class="dtlv-month-reja">${Utils.formatCompact(reja)}</div>
                <div class="dtlv-month-bar">
                  <div class="dtlv-month-fill" style="width:${pct}%;background:${qoldiq > 0 && isPast ? '#f87171' : '#34d399'}"></div>
                </div>
                <div class="dtlv-month-sub ${qoldiq > 0 ? (isPast ? 'clr-red' : 'clr-warn') : 'clr-green'}">
                  ${qoldiq > 0 ? `❌ -${Utils.formatCompact(qoldiq)}` : '✅ To\'liq'}
                </div>
              ` : '<div class="dtlv-month-empty">—</div>'}
            </div>`;
        }).join('')}
      </div>`;
  },

  _injectTolovStyles() {
    if (document.getElementById('dash-tolov-css')) return;
    const s = document.createElement('style');
    s.id = 'dash-tolov-css';
    s.textContent = `
      .dtlv-summary {
        display: grid;
        grid-template-columns: repeat(3, 1fr);
        gap: 12px;
        margin-bottom: 16px;
      }
      .dtlv-stat {
        background: rgba(255,255,255,0.04);
        border: 1px solid rgba(255,255,255,0.08);
        border-radius: 10px;
        padding: 12px 16px;
        cursor: pointer;
        transition: background .15s;
      }
      .dtlv-stat:hover { background: rgba(255,255,255,0.08); }
      .dtlv-stat-qarz { background: rgba(251,191,36,0.06); border-color: rgba(251,191,36,0.18); }
      .dtlv-stat-label { font-size: 11px; color: var(--text-muted); margin-bottom: 4px; }
      .dtlv-stat-val   { font-size: 16px; font-weight: 700; }

      .dtlv-months {
        display: grid;
        grid-template-columns: repeat(12, 1fr);
        gap: 6px;
      }
      @media(max-width:900px) { .dtlv-months { grid-template-columns: repeat(6, 1fr); } }
      @media(max-width:500px) { .dtlv-months { grid-template-columns: repeat(4, 1fr); } }

      .dtlv-month {
        background: rgba(255,255,255,0.03);
        border: 1px solid rgba(255,255,255,0.06);
        border-radius: 8px;
        padding: 8px 6px;
        text-align: center;
        cursor: pointer;
        transition: all .15s;
        min-height: 72px;
        display: flex;
        flex-direction: column;
        align-items: center;
        gap: 3px;
      }
      .dtlv-month:hover { background: rgba(255,255,255,0.08); border-color: var(--accent); }
      .dtlv-month.has-data { background: rgba(59,130,246,0.06); border-color: rgba(59,130,246,0.18); }
      .dtlv-month.current-month { border-color: var(--accent); box-shadow: 0 0 0 1px var(--accent); }
      .dtlv-month-name  { font-size: 11px; font-weight: 700; color: var(--text-secondary); }
      .dtlv-month-reja  { font-size: 11px; font-weight: 600; color: var(--text-main); }
      .dtlv-month-empty { font-size: 13px; color: var(--text-muted); margin-top: 8px; }
      .dtlv-month-bar   { width: 100%; height: 4px; background: rgba(255,255,255,0.08); border-radius: 2px; overflow: hidden; }
      .dtlv-month-fill  { height: 100%; border-radius: 2px; transition: width .3s; }
      .dtlv-month-sub   { font-size: 9px; font-weight: 600; }
      .clr-green { color: #34d399; }
      .clr-warn  { color: #fbbf24; }
      .clr-red   { color: #f87171; }
    `;
    document.head.appendChild(s);
  },

  // To'lov rejasi tabiga o'tish; oy berilsa o'sha oyni kalendarda ochadi
  gotoTolov(oy) {
    if (oy && window.TolovBoard) {
      TolovBoard._viewMode    = 'calendar';
      TolovBoard._calView     = 'oylik';
      TolovBoard._selectedOy  = oy;
    }
    const navBtn = document.getElementById('nav-tolov');
    App.switchTab('tolov', navBtn);
  }
};
window.Dashboard = Dashboard;
