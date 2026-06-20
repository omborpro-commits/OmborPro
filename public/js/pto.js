const PTO = {
  _tab: 'smeta',
  _obyektlar: [],

  // Smeta state
  _smetaObyekt: '',
  _smetaData: null,
  _smetaExpanded: {}, // key → true/false

  // Other tabs state
  _ishTurlari: [],
  _limits: [],
  _tahlil: null,
  _rasxotPending: [],
  _assignments: [],
  _asgObyekt: '',
  _asgBlok: '',
  _asgQavat: '',
  _asgBlocks: [],
  _brigades: [],
  _asgWorkMap: {},

  // ─── INIT ──────────────────────────────────────────────────
  async init() {
    const root = document.getElementById('pto-root');
    if (root) root.innerHTML = '<div style="padding:30px;text-align:center;color:var(--text-muted)">⏳ Yuklanmoqda...</div>';
    this._obyektlar = (App.data?.obyektlar || []).map(o => typeof o === 'string' ? o : o.nom || o.name || o);
    this._renderShell();
  },

  _renderShell() {
    const root = document.getElementById('pto-root');
    if (!root) return;
    const u = App.currentUser || {};
    const isAdmin = ['admin','owner'].includes(u.role);
    const canView    = isAdmin || App.canDoAction('pto_view');
    const canApprove = isAdmin || App.canDoAction('pto_approve');
    if (!canView && !canApprove) {
      root.innerHTML = '<div class="card" style="padding:24px;color:var(--text-secondary)">🔒 Ruxsat yo\'q</div>';
      return;
    }
    const tabs = [
      ['smeta',        '🏗️ Smeta'],
      ['smeta-import', '📥 Smeta yig\'ish'],
      ['boglash',      '🔗 Bog\'lash'],
      ['tahlil',       '📊 Tahlil'],
      ['m29',          '📋 M-29'],
      ['normalar',     '📐 Ish turlari'],
      ['limitlar',     '🚦 Limitlar'],
      ['taqsimlash',   '👷 Taqsimlash'],
    ];
    if (canApprove) tabs.push(['tasdiqlash', '✅ Tasdiqlash']);

    root.innerHTML = `
      <div style="padding:20px 0 0">
        <div style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:20px;border-bottom:1px solid var(--border);padding-bottom:12px;align-items:center">
          ${tabs.map(([t,l]) => `<button class="btn btn-sm" id="pto-tab-${t}" onclick="PTO.switchTab('${t}')">${l}</button>`).join('')}
        </div>
        <div id="pto-panel"></div>
      </div>
    `;
    this.switchTab(this._tab);
  },

  async switchTab(tab) {
    this._tab = tab;
    document.querySelectorAll('[id^="pto-tab-"]').forEach(b => b.style.background = '');
    const activeBtn = document.getElementById('pto-tab-' + tab);
    if (activeBtn) activeBtn.style.background = 'var(--accent)';

    const panel = document.getElementById('pto-panel');
    if (panel) panel.innerHTML = '<div style="padding:20px;color:var(--text-muted)">⏳ Yuklanmoqda...</div>';

    await this._loadTab(tab);
    this._renderTab();
  },

  async _loadTab(tab) {
    try {
      if (tab === 'smeta') {
        const it = await API.get('/api/pto/ish-turlari');
        this._ishTurlari = it?.data || [];
      } else if (tab === 'normalar') {
        const r = await API.get('/api/pto/ish-turlari');
        this._ishTurlari = r?.data || [];
      } else if (tab === 'limitlar') {
        const r = await API.get('/api/pto/limits');
        this._limits = r?.data || [];
        const it = await API.get('/api/pto/ish-turlari');
        this._ishTurlari = it?.data || [];
      } else if (tab === 'tasdiqlash') {
        const r = await API.get('/api/rasxot?status=pto_kutilmoqda');
        this._rasxotPending = r?.data || [];
      } else if (tab === 'taqsimlash') {
        // ish turlari (bosqichlar uchun) + brigadalar + biriktirishlar
        const it = await API.get('/api/pto/ish-turlari');
        this._ishTurlari = it?.data || [];
        const br = await API.get('/api/rasxot/brigades');
        this._brigades = br?.data || [];
        if (this._asgObyekt) {
          const r = await API.get('/api/pto/assignments?obyekt=' + encodeURIComponent(this._asgObyekt));
          this._assignments = r?.data || [];
        } else {
          this._assignments = [];
        }
      }
    } catch(e) { console.error('[PTO] loadTab err:', tab, e); }
  },

  _renderTab() {
    const panel = document.getElementById('pto-panel');
    if (!panel) return;
    const map = {
      smeta:        () => this._htmlSmeta(),
      'smeta-import': () => this._htmlSmetaImport(),
      boglash:      () => this._htmlBoglash(),
      tahlil:     () => this._htmlTahlil(),
      m29:        () => this._htmlM29(),
      normalar:   () => this._htmlNormalar(),
      limitlar:   () => this._htmlLimitlar(),
      taqsimlash: () => this._htmlTaqsimlash(),
      tasdiqlash: () => this._htmlTasdiqlash(),
    };
    panel.innerHTML = (map[this._tab] || (() => ''))();
  },

  // ═══════════════════════════════════════════════════════════
  //  SMETA DARAXTI — Obyekt → Blok → Qavat → Materiallar
  // ═══════════════════════════════════════════════════════════

  _htmlSmeta() {
    const obyektOpts = this._obyektlar.map(o => `<option value="${o}" ${o===this._smetaObyekt?'selected':''}>${o}</option>`).join('');
    return `
      ${this._importBar('smeta')}
      <div style="display:flex;gap:10px;align-items:flex-end;flex-wrap:wrap;margin-bottom:20px">
        <div>
          <div class="f-label">Obyekt tanlang</div>
          <select class="f-select" id="smeta-obyekt-sel" style="width:220px" onchange="PTO._onSmetaObyektChange(this.value)">
            <option value="">— Obyekt —</option>
            ${obyektOpts}
          </select>
        </div>
      </div>
      <div id="smeta-tree-root">
        ${this._smetaData ? this._renderSmetaTree() : '<div style="color:var(--text-muted)">Yuqoridan obyekt tanlang</div>'}
      </div>
    `;
  },

  async _onSmetaObyektChange(ob) {
    this._smetaObyekt = ob;
    if (!ob) { const el = document.getElementById('smeta-tree-root'); if (el) el.innerHTML = ''; return; }
    await this._loadSmetaTree(ob);
    const el = document.getElementById('smeta-tree-root');
    if (el) el.innerHTML = this._renderSmetaTree();
  },

  async _loadSmetaTree(ob) {
    const r = await API.get('/api/pto/smeta-tree?obyekt=' + encodeURIComponent(ob));
    if (r?.ok) this._smetaData = r.data;
    else this._smetaData = { blocks: [], smetaItems: [], chiqimRows: [] };
  },

  // ── Aggregatsiya: etaj satrlari → blok/abyekt jami ──
  _aggregateByMahsulot(smetaItems) {
    // { mahsulot → { mahsulot, olv, miqdor } }
    const map = {};
    for (const i of smetaItems) {
      const m = i.mahsulot;
      if (!map[m]) map[m] = { mahsulot: m, olv: i.olv || '', miqdor: 0 };
      map[m].miqdor += parseFloat(i.miqdor || 0);
    }
    return Object.values(map);
  },

  // Chiqim yig'ish: scope bo'yicha (blok va/yoki qavat filter)
  _faktSum(chiqimRows, mahsulot, blok, qavat) {
    return (chiqimRows || []).reduce((s, r) => {
      if (r.mahsulot !== mahsulot) return s;
      if (blok  != null && (r.blok  || '') !== blok)  return s;
      if (qavat != null && (r.qavat || '') !== qavat) return s;
      return s + parseFloat(r.fakt || 0);
    }, 0);
  },

  _renderSmetaTree() {
    if (!this._smetaData) return '';
    const { blocks = [], smetaItems = [], chiqimRows = [] } = this._smetaData;
    const ob = this._smetaObyekt;

    // Obyekt yig'indisi — BARCHA satrlar (import blok-darajasi ham kiradi)
    const obAgg = this._aggregateByMahsulot(smetaItems);
    const expanded = this._smetaExpanded['ob-root'] !== false;

    return `<div class="smeta-tree" style="font-size:13px">
      <div class="smeta-node smeta-level-0" style="margin-bottom:16px">
        <div class="smeta-header" style="display:flex;align-items:center;gap:10px;padding:12px 16px;background:var(--bg-card);border:1px solid var(--border);border-radius:var(--radius);cursor:pointer" onclick="PTO._toggleNode('ob-root')">
          <span style="font-size:18px">📁</span>
          <span style="font-weight:700;font-size:15px;flex:1">${this._escHtml(ob)}</span>
          <span style="font-size:12px;color:var(--text-muted)">${blocks.length} blok · ${obAgg.length} material</span>
          <span id="chev-ob-root" style="font-size:10px">${expanded ? '▼' : '▶'}</span>
        </div>
        <div id="node-ob-root" style="display:${expanded?'block':'none'};padding:0 0 0 20px;border-left:2px solid var(--border);margin-left:12px">
          ${this._renderMaxsulotlarNode('mat-ob', obAgg, chiqimRows, null, null)}
          ${blocks.map(blok => this._renderBlokNode(ob, blok, smetaItems, chiqimRows)).join('') ||
            '<div style="padding:6px 12px;color:var(--text-muted);font-size:12px">Bloklar sozlanmagan (Sozlamalar → obyekt bloklari)</div>'}
        </div>
      </div>
    </div>`;
  },

  // "📦 Maxsulotlar" alohida ochiluvchi tugun (default yopiq — 2-bosqich ochiladi)
  _renderMaxsulotlarNode(key, aggList, chiqimRows, blok, qavat) {
    const ek = this._esc(key);
    const expanded = this._smetaExpanded[key] === true;
    return `
      <div class="smeta-node" style="margin:6px 0">
        <div class="smeta-header" style="display:flex;align-items:center;gap:8px;padding:8px 12px;background:var(--bg-input);border:1px solid var(--border);border-radius:var(--radius-sm);cursor:pointer" onclick="PTO._toggleNode('${ek}')">
          <span>📦</span>
          <span style="font-weight:600;flex:1">Maxsulotlar</span>
          <span style="font-size:11px;color:var(--text-muted)">${aggList.length} xil</span>
          <span id="chev-${ek}" style="font-size:10px">${expanded ? '▼' : '▶'}</span>
        </div>
        <div id="node-${ek}" style="display:${expanded?'block':'none'};padding:0 0 0 12px">
          ${aggList.map(agg => this._renderAggRow(agg, chiqimRows, blok, qavat)).join('') ||
            '<div style="padding:6px 12px;color:var(--text-muted);font-size:12px">Material yo\'q</div>'}
        </div>
      </div>`;
  },

  _renderBlokNode(ob, blok, smetaItems, chiqimRows) {
    const bNom = typeof blok === 'string' ? blok : blok.name;
    const etajlar = (typeof blok === 'object' ? blok.etajlar : []) || [];
    const nodeKey = 'blok-' + bNom;
    const ek = this._esc(nodeKey);
    const expanded = this._smetaExpanded[nodeKey] === true; // default yopiq

    const blokItems = smetaItems.filter(i => i.blok === bNom);
    const blokAgg = this._aggregateByMahsulot(blokItems);

    return `
      <div class="smeta-node smeta-level-1" style="margin:8px 0">
        <div class="smeta-header" style="display:flex;align-items:center;gap:8px;padding:10px 14px;background:var(--bg-secondary);border:1px solid var(--border);border-radius:var(--radius-sm);cursor:pointer" onclick="PTO._toggleNode('${ek}')">
          <span>🏗️</span>
          <span style="font-weight:600;flex:1">${this._escHtml(bNom)}</span>
          <span style="font-size:11px;color:var(--text-muted)">${etajlar.length} qavat · ${blokAgg.length} material</span>
          <span id="chev-${ek}" style="font-size:10px">${expanded ? '▼' : '▶'}</span>
        </div>
        <div id="node-${ek}" style="display:${expanded?'block':'none'};padding:0 0 0 16px;border-left:2px solid var(--accent-dim,rgba(99,102,241,.25));margin-left:10px">
          ${this._renderMaxsulotlarNode('mat-' + bNom, blokAgg, chiqimRows, bNom, null)}
          ${etajlar.map(qavat => this._renderQavatNode(ob, bNom, qavat, smetaItems, chiqimRows)).join('')}
        </div>
      </div>
    `;
  },

  _renderQavatNode(ob, bNom, qavat, etajSatrlari, chiqimRows) {
    const nodeKey  = 'qavat-' + bNom + '-' + qavat;
    const ekey     = this._esc(nodeKey);
    const qavatItems = etajSatrlari.filter(i => i.blok === bNom && i.qavat === qavat);
    const expanded = this._smetaExpanded[nodeKey] !== false;

    // Ish turi bo'yicha guruhlash (null/bo'sh → "— Boshqa —")
    const groups = {};
    for (const it of qavatItems) {
      const k = (it.ish_turi && it.ish_turi.trim()) ? it.ish_turi : '— Boshqa —';
      (groups[k] = groups[k] || []).push(it);
    }
    const groupKeys = Object.keys(groups).sort();

    return `
      <div class="smeta-node smeta-level-2" style="margin:8px 0">
        <div class="smeta-header" style="display:flex;align-items:center;gap:8px;padding:8px 12px;background:var(--bg-input);border:1px solid var(--border);border-radius:var(--radius-sm);cursor:pointer" onclick="PTO._toggleNode('${ekey}')">
          <span>🏢</span>
          <span style="font-weight:500;flex:1">${qavat}</span>
          <span style="font-size:11px;color:var(--text-muted)">${qavatItems.length} material · ${groupKeys.length} ish turi</span>
          <span id="chev-${ekey}" style="font-size:10px">${expanded ? '▼' : '▶'}</span>
        </div>
        <div id="node-${ekey}" style="display:${expanded?'block':'none'};padding:0 0 0 14px;border-left:2px solid var(--green,#22c55e);margin-left:8px">
          <div style="display:flex;gap:6px;flex-wrap:wrap;margin:8px 0 4px">
            <button class="btn btn-sm btn-outline" onclick="PTO._showFromNorma('${ekey}')">➕ Ish turi (normadan)</button>
            <button class="btn btn-sm btn-outline" onclick="PTO._showAddForm('${this._esc('addq-'+bNom+'-'+qavat)}')">➕ Material (qo'lda)</button>
            <button class="btn btn-sm btn-outline" onclick="PTO._showCopyForm('${ekey}')">📋 Boshqa joydan ko'chirish</button>
          </div>
          ${this._renderFromNormaForm(ekey, ob, bNom, qavat)}
          ${this._renderCopyForm(ekey, ob, bNom, qavat)}
          ${this._renderAddForm('addq-'+bNom+'-'+qavat, ob, bNom, qavat, '')}
          ${groupKeys.map(gk => this._renderIshTuriGroup(ob, bNom, qavat, gk, groups[gk], chiqimRows)).join('') ||
            '<div style="padding:6px 12px;color:var(--text-muted);font-size:12px">Hali ish turi/material yo\'q</div>'}
        </div>
      </div>
    `;
  },

  // Bitta ish turi guruhi: materiallar + shu ish turiga material qo'shish
  _renderIshTuriGroup(ob, bNom, qavat, ishTuri, items, chiqimRows) {
    const realIsh = ishTuri === '— Boshqa —' ? '' : ishTuri;
    const formKey = 'add-' + bNom + '-' + qavat + '-' + ishTuri;
    const fid = this._esc(formKey);
    return `
      <div style="margin:8px 0;border-left:3px solid var(--accent);padding-left:10px">
        <div style="display:flex;align-items:center;gap:8px;padding:4px 0">
          <span>🔧</span>
          <span style="font-weight:600;flex:1;color:var(--accent-light)">${ishTuri}</span>
          <span style="font-size:11px;color:var(--text-muted)">${items.length} material</span>
        </div>
        ${items.map(item => this._renderQavatItem(item, chiqimRows, bNom, qavat)).join('')}
        ${this._renderAddForm(formKey, ob, bNom, qavat, realIsh)}
        <button class="smeta-add-btn" onclick="PTO._showAddForm('${fid}')" style="margin:4px 0 2px;display:flex;align-items:center;gap:6px;padding:5px 12px;background:none;border:1px dashed var(--border);border-radius:var(--radius-sm);cursor:pointer;color:var(--accent);font-size:12px">
          + Material — ${realIsh||'Boshqa'}
        </button>
      </div>
    `;
  },

  // Normadan ish turi qo'shish formasi (norma × hajm)
  _renderFromNormaForm(ekey, ob, bNom, qavat) {
    const itOpts = (this._ishTurlari||[]).filter(it=>it.active!==false)
      .map(it=>`<option value="${it.id}">${it.nom} (${(it.normalar||[]).length} material)</option>`).join('');
    return `
      <div id="fn-form-${ekey}" data-ob="${ob}" data-blok="${bNom}" data-qavat="${qavat}"
           style="display:none;padding:10px 12px;background:var(--bg-secondary);border:1px solid var(--accent);border-radius:var(--radius-sm);margin:4px 0">
        <div style="font-size:12px;font-weight:600;margin-bottom:6px">Ish turini biriktirish — materiallar norma×hajm bo'yicha avtomatik yaratiladi</div>
        <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:flex-end">
          <div style="flex:2;min-width:180px">
            <div class="f-label" style="font-size:11px">Ish turi</div>
            <select class="f-select" id="fn-ish-${ekey}" style="font-size:12px"><option value="">— Tanlang —</option>${itOpts}</select>
          </div>
          <div style="width:110px">
            <div class="f-label" style="font-size:11px">Hajm (m²/m³...)</div>
            <input class="f-input" id="fn-hajm-${ekey}" type="number" placeholder="0" style="font-size:12px;padding:6px 8px">
          </div>
          <button class="btn btn-primary btn-sm" onclick="PTO._doFromNorma('${ekey}')">💾 Yaratish</button>
          <button class="btn btn-outline btn-sm" onclick="document.getElementById('fn-form-${ekey}').style.display='none'">✕</button>
        </div>
      </div>
    `;
  },

  // Boshqa blok/qavatdan ko'chirish formasi
  _renderCopyForm(ekey, ob, bNom, qavat) {
    const blocks = (this._smetaData?.blocks)||[];
    const blokOpts = blocks.map(b=>{const n=typeof b==='string'?b:b.name; return `<option value="${n}">${n}</option>`;}).join('');
    return `
      <div id="cp-form-${ekey}" data-ob="${ob}" data-toblok="${bNom}" data-toqavat="${qavat}"
           style="display:none;padding:10px 12px;background:var(--bg-secondary);border:1px solid var(--border);border-radius:var(--radius-sm);margin:4px 0">
        <div style="font-size:12px;font-weight:600;margin-bottom:6px">Manba (qayerdan ko'chirish) → ${bNom} / ${qavat} ga</div>
        <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:flex-end">
          <div style="width:130px"><div class="f-label" style="font-size:11px">Manba blok</div>
            <select class="f-select" id="cp-blok-${ekey}" style="font-size:12px"><option value="">— Blok —</option>${blokOpts}</select></div>
          <div style="width:110px"><div class="f-label" style="font-size:11px">Manba qavat</div>
            <input class="f-input" id="cp-qavat-${ekey}" placeholder="1-qavat" style="font-size:12px;padding:6px 8px"></div>
          <div style="width:150px"><div class="f-label" style="font-size:11px">Ish turi (ixtiyoriy)</div>
            <input class="f-input" id="cp-ish-${ekey}" placeholder="hammasi" style="font-size:12px;padding:6px 8px"></div>
          <button class="btn btn-primary btn-sm" onclick="PTO._doCopy('${ekey}')">📋 Ko'chirish</button>
          <button class="btn btn-outline btn-sm" onclick="document.getElementById('cp-form-${ekey}').style.display='none'">✕</button>
        </div>
      </div>
    `;
  },

  _showFromNorma(ekey) { const el=document.getElementById('fn-form-'+ekey); if(el) el.style.display = el.style.display==='none'?'block':'none'; },
  _showCopyForm(ekey) { const el=document.getElementById('cp-form-'+ekey); if(el) el.style.display = el.style.display==='none'?'block':'none'; },

  async _doFromNorma(ekey) {
    const f = document.getElementById('fn-form-'+ekey); if(!f) return;
    const ish_turi_id = document.getElementById('fn-ish-'+ekey)?.value || '';
    const hajm = parseFloat(document.getElementById('fn-hajm-'+ekey)?.value) || 0;
    if (!ish_turi_id || !hajm) { alert('Ish turi va hajmni kiriting!'); return; }
    const res = await API.post('/api/pto/smeta/from-norma', { obyekt:f.dataset.ob, blok:f.dataset.blok, qavat:f.dataset.qavat, ish_turi_id, hajm });
    if (res?.ok) { alert(`✅ ${res.data.ish_turi}: ${res.data.created} ta material qo'shildi`); this._reloadSmetaTree(); }
    else alert(res?.error || 'Xato!');
  },

  async _doCopy(ekey) {
    const f = document.getElementById('cp-form-'+ekey); if(!f) return;
    const fromBlok = document.getElementById('cp-blok-'+ekey)?.value || '';
    const fromQavat = document.getElementById('cp-qavat-'+ekey)?.value.trim() || '';
    const ishTuri = document.getElementById('cp-ish-'+ekey)?.value.trim() || '';
    if (!fromBlok || !fromQavat) { alert('Manba blok va qavatni tanlang!'); return; }
    const res = await API.post('/api/pto/smeta/copy', {
      obyekt:f.dataset.ob, fromBlok, fromQavat, toBlok:f.dataset.toblok, toQavat:f.dataset.toqavat, ishTuri: ishTuri||undefined
    });
    if (res?.ok) { alert(`✅ ${res.data.copied} ta qator ko'chirildi`); this._reloadSmetaTree(); }
    else alert(res?.error || 'Xato!');
  },

  // Yig'indi qator (blok va abyekt darajasi — faqat o'qish)
  _renderAggRow(agg, chiqimRows, blok, qavat) {
    const bud  = agg.miqdor;
    const fakt = this._faktSum(chiqimRows, agg.mahsulot, blok, qavat);
    const rem  = bud - fakt;
    const pct  = bud > 0 ? Math.min(100, Math.round(fakt / bud * 100)) : 0;
    const remColor = rem < 0 ? 'var(--red)' : rem < bud * 0.15 ? 'var(--yellow,#f59e0b)' : 'var(--green)';
    return `
      <div style="display:flex;align-items:center;gap:10px;padding:7px 12px;background:var(--bg-secondary);border:1px solid var(--border);border-radius:var(--radius-sm);margin:3px 0;flex-wrap:wrap;opacity:.85">
        <span style="color:var(--text-muted)">📊</span>
        <div style="flex:2;min-width:100px">
          <span style="font-weight:600">${agg.mahsulot}</span>
          <span style="font-size:11px;color:var(--text-muted);margin-left:4px">${agg.olv||''}</span>
        </div>
        <div style="text-align:right;min-width:80px;font-size:12px">
          <div style="color:var(--text-muted)">Jami budjet</div>
          <div style="font-weight:700">${bud.toLocaleString('uz')}</div>
        </div>
        <div style="text-align:right;min-width:80px;font-size:12px">
          <div style="color:var(--text-muted)">Fakt sarf</div>
          <div>${fakt.toLocaleString('uz')}</div>
        </div>
        <div style="text-align:right;min-width:80px;font-size:12px">
          <div style="color:var(--text-muted)">Qolgan</div>
          <div style="font-weight:700;color:${remColor}">${rem.toLocaleString('uz')}</div>
        </div>
        <div style="min-width:70px">
          <div style="height:4px;background:var(--border);border-radius:2px;overflow:hidden">
            <div style="height:100%;width:${pct}%;background:${pct>90?'var(--red)':'var(--accent)'};border-radius:2px"></div>
          </div>
          <div style="font-size:10px;color:var(--text-muted);text-align:right">${pct}%</div>
        </div>
      </div>
    `;
  },

  // Etaj darajasidagi haqiqiy smetar satri (tahrirlash/o'chirish)
  _renderQavatItem(item, chiqimRows, bNom, qavat) {
    const bud  = parseFloat(item.miqdor || 0);
    const fakt = this._faktSum(chiqimRows, item.mahsulot, bNom, qavat);
    const rem  = bud - fakt;
    const pct  = bud > 0 ? Math.min(100, Math.round(fakt / bud * 100)) : 0;
    const remColor = rem < 0 ? 'var(--red)' : rem < bud * 0.15 ? 'var(--yellow,#f59e0b)' : 'var(--green)';
    return `
      <div class="smeta-item" id="smeta-item-${item.id}" style="display:flex;align-items:center;gap:10px;padding:7px 12px;background:var(--bg-card);border:1px solid var(--border);border-radius:var(--radius-sm);margin:3px 0;flex-wrap:wrap">
        <span>📦</span>
        <div style="flex:2;min-width:100px">
          <div style="font-weight:600">${item.mahsulot}</div>
          <div style="font-size:11px;color:var(--text-muted)">${item.olv||''}</div>
        </div>
        <div style="text-align:right;min-width:80px;font-size:12px">
          <div style="color:var(--text-muted)">Budjet</div>
          <div style="font-weight:700">${bud.toLocaleString('uz')}</div>
        </div>
        <div style="text-align:right;min-width:80px;font-size:12px">
          <div style="color:var(--text-muted)">Fakt</div>
          <div>${fakt.toLocaleString('uz')}</div>
        </div>
        <div style="text-align:right;min-width:80px;font-size:12px">
          <div style="color:var(--text-muted)">Qolgan</div>
          <div style="font-weight:700;color:${remColor}">${rem.toLocaleString('uz')} ${item.olv||''}</div>
        </div>
        <div style="min-width:70px">
          <div style="height:4px;background:var(--border);border-radius:2px;overflow:hidden">
            <div style="height:100%;width:${pct}%;background:${pct>90?'var(--red)':'var(--accent)'};border-radius:2px"></div>
          </div>
          <div style="font-size:10px;color:var(--text-muted);text-align:right">${pct}%</div>
        </div>
        <div style="display:flex;gap:4px;flex-shrink:0">
          <button class="btn btn-sm btn-outline" onclick="PTO._editSmetaItem('${item.id}',${bud},'${item.olv||''}')">✏️</button>
          <button class="btn btn-sm btn-outline" style="color:var(--red)" onclick="PTO._deleteSmetaItem('${item.id}')">🗑️</button>
        </div>
      </div>
    `;
  },

  _renderAddForm(formId, ob, blok, qavat, ishTuri) {
    const fid = this._esc(formId);
    const E = s => this._escHtml(s);
    return `
      <div id="smeta-form-${fid}"
           data-ob="${E(ob)}" data-blok="${E(blok||'')}" data-qavat="${E(qavat||'')}" data-ish="${E(ishTuri||'')}"
           style="display:none;padding:10px 12px;background:var(--bg-secondary);border:1px solid var(--border);border-radius:var(--radius-sm);margin:4px 0">
        <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:flex-end">
          <div style="flex:2;min-width:200px">
            <div class="f-label" style="font-size:11px">Mahsulot</div>
            <div style="display:flex;gap:4px">
              <input class="f-input" id="sif-mahsulot-${fid}" placeholder="Mahsulot nomi..." style="font-size:12px;padding:6px 8px;flex:1">
              <button class="btn btn-sm btn-outline" onclick="PTO._pickSmetaMahsulot('${fid}')" style="font-size:12px" title="Qidirish / yangi">🔍</button>
            </div>
          </div>
          <div style="width:90px">
            <div class="f-label" style="font-size:11px">Miqdor</div>
            <input class="f-input" id="sif-miqdor-${fid}" type="number" placeholder="0" style="font-size:12px;padding:6px 8px">
          </div>
          <div style="width:70px">
            <div class="f-label" style="font-size:11px">OLV</div>
            <input class="f-input" id="sif-olv-${fid}" placeholder="dona" style="font-size:12px;padding:6px 8px">
          </div>
          <div style="width:170px">
            <div class="f-label" style="font-size:11px">Ish turi</div>
            <div style="display:flex;gap:4px">
              <input class="f-input" id="sif-ish-${fid}" value="${E(ishTuri||'')}" placeholder="Ish turi..." style="font-size:12px;padding:6px 8px;flex:1">
              <button class="btn btn-sm btn-outline" onclick="PTO._pickSmetaIsh('${fid}')" style="font-size:12px" title="Qidirish">🔍</button>
            </div>
          </div>
          <button class="btn btn-primary btn-sm" onclick="PTO._saveSmetaForm('${fid}')">💾 Saqlash</button>
          <button class="btn btn-outline btn-sm" onclick="document.getElementById('smeta-form-${fid}').style.display='none'">✕</button>
        </div>
      </div>
    `;
  },

  _showAddForm(formId) {
    const el = document.getElementById('smeta-form-' + formId);
    if (!el) return;
    el.style.display = el.style.display === 'none' ? 'block' : 'none';
  },

  _smetaAutoOlv(sel, formId) {
    const opt = sel.selectedOptions[0];
    const olv = opt?.dataset?.olv || '';
    const olvEl = document.getElementById('sif-olv-' + formId);
    if (olvEl && olv) olvEl.value = olv;
  },

  async _saveSmetaForm(formId) {
    const formEl  = document.getElementById('smeta-form-' + formId);
    if (!formEl) return;
    const ob    = formEl.dataset.ob    || '';
    const blok  = formEl.dataset.blok  || null;
    const qavat = formEl.dataset.qavat || null;
    const ishTuri = (document.getElementById('sif-ish-' + formId)?.value || formEl.dataset.ish || '').trim();
    const mahsulot = document.getElementById('sif-mahsulot-' + formId)?.value || '';
    const miqdor   = parseFloat(document.getElementById('sif-miqdor-' + formId)?.value) || 0;
    const olv      = document.getElementById('sif-olv-' + formId)?.value || '';
    if (!mahsulot || !miqdor) { alert('Mahsulot va miqdorni to\'ldiring!'); return; }
    const body = { obyekt: ob, blok: blok||null, qavat: qavat||null, mahsulot, olv, miqdor, ish_turi: ishTuri||null };
    const res = await API.post('/api/pto/smeta', body);
    if (res?.ok) {
      await this._loadSmetaTree(this._smetaObyekt);
      const el = document.getElementById('smeta-tree-root');
      if (el) el.innerHTML = this._renderSmetaTree();
    } else alert(res?.error || 'Xato!');
  },

  _editSmetaItem(id, curMiqdor, curOlv) {
    const el = document.getElementById('smeta-item-' + id);
    if (!el) return;
    el.innerHTML = `
      <span style="font-size:16px">📦</span>
      <div style="display:flex;gap:8px;align-items:center;flex:1;flex-wrap:wrap">
        <div style="font-weight:500;min-width:100px">Tahrirlash</div>
        <input class="f-input" id="edit-miq-${id}" type="number" value="${curMiqdor}" style="width:100px;font-size:12px;padding:6px">
        <input class="f-input" id="edit-olv-${id}" value="${curOlv}" placeholder="OLV" style="width:70px;font-size:12px;padding:6px">
        <button class="btn btn-primary btn-sm" onclick="PTO._saveSmetaEdit('${id}')">💾</button>
        <button class="btn btn-outline btn-sm" onclick="PTO._reloadSmetaTree()">✕</button>
      </div>
    `;
  },

  async _saveSmetaEdit(id) {
    const miqdor = parseFloat(document.getElementById('edit-miq-' + id)?.value) || 0;
    const olv    = document.getElementById('edit-olv-' + id)?.value || '';
    const res = await API.put('/api/pto/smeta/' + id, { miqdor, olv });
    if (res?.ok) this._reloadSmetaTree();
    else alert(res?.error || 'Xato!');
  },

  async _deleteSmetaItem(id) {
    if (!confirm('Bu material budjetini o\'chirasizmi?')) return;
    const res = await API.del('/api/pto/smeta/' + id);
    if (res?.ok) this._reloadSmetaTree();
    else alert(res?.error || 'Xato!');
  },

  async _reloadSmetaTree() {
    if (!this._smetaObyekt) return;
    await this._loadSmetaTree(this._smetaObyekt);
    const el = document.getElementById('smeta-tree-root');
    if (el) el.innerHTML = this._renderSmetaTree();
  },

  _toggleNode(key) {
    const nodeEl = document.getElementById('node-' + key);
    if (!nodeEl) return;
    const open = nodeEl.style.display === 'none'; // hozir yopiq bo'lsa → ochamiz
    this._smetaExpanded[key] = open;
    nodeEl.style.display = open ? 'block' : 'none';
    const chevEl = document.getElementById('chev-' + key);
    if (chevEl) chevEl.textContent = open ? '▼' : '▶';
  },

  _esc(s) { return String(s||'').replace(/[^a-zA-Z0-9_\-]/g, '_'); },
  _escHtml(s) { return String(s==null?'':s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;').replace(/'/g,'&#39;'); },

  // ── Qidiruvli tanlash oynasi (katta ro'yxatlar uchun) ──
  // items: [{label, value, sub}], cb(item), opts:{allowNew}
  _openPicker(title, items, cb, opts) {
    opts = opts || {};
    this._pickItems = items || [];
    this._pickCb = cb;
    this._pickAllowNew = !!opts.allowNew;
    this._pickQuery = '';
    let ov = document.getElementById('pto-picker-ov');
    if (ov) ov.remove();
    ov = document.createElement('div');
    ov.id = 'pto-picker-ov';
    ov.style.cssText = 'position:fixed;inset:0;background:rgba(0,0,0,.55);z-index:99999;display:flex;align-items:center;justify-content:center;padding:20px';
    ov.onclick = e => { if (e.target === ov) PTO._pickerClose(); };
    ov.innerHTML = `
      <div style="background:var(--bg-card,#1e1e2e);border:1px solid var(--border);border-radius:12px;width:580px;max-width:100%;max-height:75vh;display:flex;flex-direction:column;overflow:hidden;box-shadow:0 10px 40px rgba(0,0,0,.4)">
        <div style="display:flex;align-items:center;gap:8px;padding:12px 16px;border-bottom:1px solid var(--border)">
          <b style="flex:1">${this._escHtml(title||'Tanlash')}</b>
          <button class="btn btn-sm btn-outline" onclick="PTO._pickerClose()">✕</button>
        </div>
        <div style="padding:10px 16px;border-bottom:1px solid var(--border)">
          <input id="pto-picker-q" class="f-input" placeholder="🔍 Qidirish..." oninput="PTO._pickerSearch(this.value)" style="width:100%">
        </div>
        <div id="pto-picker-list" style="overflow:auto;padding:6px"></div>
      </div>`;
    document.body.appendChild(ov);
    this._pickerRenderList();
    setTimeout(() => document.getElementById('pto-picker-q')?.focus(), 30);
  },
  _pickerRenderList() {
    const q = (this._pickQuery || '').toLowerCase().trim();
    const filt = this._pickItems.filter(it => !q || (it.label||'').toLowerCase().includes(q) || (it.sub||'').toLowerCase().includes(q));
    this._pickFiltered = filt.slice(0, 300);
    const el = document.getElementById('pto-picker-list');
    if (!el) return;
    let html = this._pickFiltered.map((it, i) => `
      <div onclick="PTO._pickerPick(${i})" style="padding:8px 10px;border-radius:6px;cursor:pointer;border-bottom:1px solid var(--border)" onmouseover="this.style.background='var(--bg-secondary)'" onmouseout="this.style.background=''">
        <div style="font-size:13px">${this._escHtml(it.label)}</div>
        ${it.sub ? `<div style="font-size:11px;color:var(--text-muted)">${this._escHtml(it.sub)}</div>` : ''}
      </div>`).join('');
    if (this._pickAllowNew && q) {
      html = `<div onclick="PTO._pickerAddNew()" style="padding:8px 10px;border-radius:6px;cursor:pointer;color:var(--accent);border-bottom:1px solid var(--border)">➕ Yangi: "${this._escHtml(this._pickQuery)}"</div>` + html;
    }
    el.innerHTML = html || '<div style="padding:12px;color:var(--text-muted)">Topilmadi</div>';
  },
  _pickerSearch(v) { this._pickQuery = v; this._pickerRenderList(); },
  _pickerPick(i) { const it = this._pickFiltered[i]; this._pickerClose(); if (this._pickCb) this._pickCb(it); },
  _pickerAddNew() { const v = this._pickQuery; this._pickerClose(); if (this._pickCb) this._pickCb({ label: v, value: v, isNew: true }); },
  _pickerClose() { const ov = document.getElementById('pto-picker-ov'); if (ov) ov.remove(); },

  // Bosqich (ota ish turi) tanlash
  _pickBosqich() {
    const items = [{ label: '— Mustaqil bosqich —', value: '' }].concat(
      (this._ishTurlari || []).filter(x => !x.parent_id).map(p => ({ label: (p.nom || '').slice(0, 100), value: p.id, sub: [p.razdel, p.kod].filter(Boolean).join(' · ') }))
    );
    this._openPicker('Bosqich (ota ish turi) tanlang', items, (it) => {
      const h = document.getElementById('pto-it-parent'); if (h) h.value = it.value || '';
      const b = document.getElementById('pto-it-parent-btn'); if (b) b.textContent = it.label;
    });
  },
  // Norma material tanlash (yangi material ham qo'shsa bo'ladi)
  _pickNorm(btn) {
    const row = btn.closest('div');
    const input = row.querySelector('.pto-norm-prod');
    const items = (App.data?.katalog || []).map(k => ({ label: k.nom, value: k.nom, sub: k.olv || '' }));
    this._openPicker('Mahsulot tanlang yoki yangi qo\'shing', items, (it) => {
      if (!input) return;
      input.value = it.value;
      const olv = row.querySelector('.pto-norm-olv');
      const k = (App.data?.katalog || []).find(x => x.nom === it.value);
      if (olv && !olv.value && k && k.olv) olv.value = k.olv;
    }, { allowNew: true });
  },
  // Smeta formasi: mahsulot tanlash (qidiruv + yangi qo'shish)
  _pickSmetaMahsulot(fid) {
    const items = (App.data?.katalog || []).map(k => ({ label: k.nom, value: k.nom, sub: k.olv || '' }));
    this._openPicker('Mahsulot tanlang yoki yangi qo\'shing', items, (it) => {
      const m = document.getElementById('sif-mahsulot-' + fid); if (m) m.value = it.value;
      const olv = document.getElementById('sif-olv-' + fid);
      const k = (App.data?.katalog || []).find(x => x.nom === it.value);
      if (olv && !olv.value && k && k.olv) olv.value = k.olv;
    }, { allowNew: true });
  },
  // Smeta formasi: ish turi tanlash (qidiruv + yangi)
  _pickSmetaIsh(fid) {
    const items = (this._ishTurlari || []).map(it => ({ label: (it.nom || '').slice(0, 100), value: it.nom, sub: [it.razdel, it.kod].filter(Boolean).join(' · ') }));
    this._openPicker('Ish turi tanlang', items, (it) => {
      const e = document.getElementById('sif-ish-' + fid); if (e) e.value = it.value;
    }, { allowNew: true });
  },

  // ═══════════════════════════════════════════════════════════
  //  SMETA YIG'ISH (LRV/F5 import — toifalab smeta'ga)
  // ═══════════════════════════════════════════════════════════
  _htmlSmetaImport() {
    const obOpts = this._obyektlar.map(o => `<option value="${o}" ${o===this._lrvObyekt?'selected':''}>${o}</option>`).join('');
    return `
      <div class="card" style="padding:20px;margin-bottom:16px">
        <div style="font-weight:700;margin-bottom:6px">📥 Real smeta import (LRV / Forma 5 .xls)</div>
        <div style="font-size:12px;color:var(--text-muted);margin-bottom:14px">
          Excel faylni tanlang — ishlar, materiallar, mexanizm va mehnat avtomatik toifalanadi.
          Tasdiqlasangiz: ish turlari (normalar) + smeta (materiallar) ga yoziladi.
        </div>
        <div style="display:flex;gap:10px;flex-wrap:wrap;align-items:flex-end">
          <div><div class="f-label">Obyekt *</div>
            <select class="f-select" id="lrv-obyekt" style="width:200px"><option value="">— Tanlang —</option>${obOpts}</select></div>
          <div><div class="f-label">Blok *</div>
            <input class="f-input" id="lrv-blok" value="${this._lrvBlok||''}" placeholder="A" style="width:90px"></div>
          <div><div class="f-label">Razdel</div>
            <input class="f-input" id="lrv-razdel" value="${this._lrvRazdel||''}" placeholder="КР / АР / Отопление" style="width:170px"></div>
          <input type="file" id="lrv-file" accept=".xls,.xlsx" style="display:none" onchange="PTO._lrvOnFile(this.files[0])">
          <button class="btn btn-primary" onclick="document.getElementById('lrv-file').click()">📂 Fayl tanlash</button>
        </div>
      </div>
      <div id="lrv-review">${this._lrvParsed ? this._renderLrvReview() : '<div style="color:var(--text-muted);padding:8px">Fayl tanlang — natija shu yerda chiqadi</div>'}</div>
    `;
  },

  _lrvOnFile(file) {
    if (!file) return;
    if (typeof XLSX === 'undefined') { alert('XLSX kutubxonasi yuklanmagan'); return; }
    // forma fieldlarini eslab qolamiz
    this._lrvObyekt = document.getElementById('lrv-obyekt')?.value || '';
    this._lrvBlok   = document.getElementById('lrv-blok')?.value.trim() || '';
    this._lrvRazdel = document.getElementById('lrv-razdel')?.value.trim() || '';
    const reader = new FileReader();
    reader.onload = e => {
      try {
        const wb = XLSX.read(e.target.result, { type: 'array' });
        // F5 afzal (narxli), bo'lmasa LRV, bo'lmasa 1-sheet
        const sn = wb.SheetNames.find(n => n.toUpperCase()==='F5')
                || wb.SheetNames.find(n => n.toUpperCase()==='LRV') || wb.SheetNames[0];
        const ws = wb.Sheets[sn];
        const rows = XLSX.utils.sheet_to_json(ws, { header: 1, defval: '', blankrows: false });
        this._lrvParsed = this._classifyLrv(rows);
        this._lrvParsed.sheet = sn;
        this._lrvFilter = 'all'; this._lrvSearch = '';
        // razdel bo'sh bo'lsa sheet sarlavhasidan taxmin
        if (!this._lrvRazdel) {
          const hdr = (rows.slice(0,6).map(r => (r[2]||r[0]||'')).join(' ')).toUpperCase();
          const guess = ['КОНСТРУКТ','АРХИТЕКТ','ОТОПЛЕНИ','ВЕНТИЛЯ','ВОДОПРОВОД','ЭОМ','IPTV','ПОЖАРОТУШ','ВИДЕОНАБ','КАНАЛИЗ','СКС'].find(k=>hdr.includes(k));
          if (guess) { this._lrvRazdel = guess; const el=document.getElementById('lrv-razdel'); if(el) el.value=guess; }
        }
        const el = document.getElementById('lrv-review');
        if (el) el.innerHTML = this._renderLrvReview();
      } catch (err) { alert('Faylni o\'qishda xato: ' + err.message); }
    };
    reader.readAsArrayBuffer(file);
  },

  // F5/LRV qatorlarini toifalash → {works, materials, counts}
  _classifyLrv(rows) {
    const T = v => String(v==null?'':v).trim();
    const num = v => { const n = parseFloat(String(v).replace(/\s/g,'').replace(',','.')); return isNaN(n)?0:n; };
    const isResRow = r => {
      const no=T(r[0]), kod=T(r[1]), nom=T(r[2]).toUpperCase();
      return no.includes('.') || /^\d{2,}$/.test(kod) || nom.includes('ЗАТРАТЫ ТРУДА');
    };
    const works = [], materials = [];
    let curEtap = '', curWork = null;
    let cMat=0, cMex=0, cTrud=0;
    for (let i = 0; i < rows.length; i++) {
      const r = rows[i] || [];
      const no=T(r[0]), kod=T(r[1]), nom=T(r[2]), olv=T(r[3]), naEd=T(r[4]), poPr=T(r[5]), narx=T(r[6]);
      if (!nom || i < 7) continue;
      const up = nom.toUpperCase();
      // ETAP sarlavha: kod yo'q va miqdor yo'q
      if (!kod && !naEd && !poPr) { curEtap = nom; curWork = null; continue; }
      const isInt = no && !no.includes('.');
      const letterCode = /^[ЕEСCТT]/.test(kod);
      // RESURS (ish ichida)
      if (isResRow(r) && curWork) {
        const tur = up.includes('ЗАТРАТЫ ТРУДА') ? 'mehnat' : (/МАШ/.test(olv.toUpperCase()) ? 'mexanizm' : 'material');
        if (tur==='material') cMat++; else if (tur==='mexanizm') cMex++; else cTrud++;
        curWork.resources.push({ tur, kod, nom, olv, na_ed: num(naEd), po_proektu: num(poPr), narx: num(narx) });
        continue;
      }
      // ISH yoki direct MATERIAL
      if (isInt && letterCode) {
        const next = rows.slice(i+1).find(x => T(x[2]));
        const nextRes = next && isResRow(next);
        if (nextRes) {
          curWork = { kod, nom, olv, qty: num(poPr)||num(naEd), etap: curEtap, resources: [] };
          works.push(curWork);
        } else {
          materials.push({ kod, nom, olv, qty: num(poPr)||num(naEd), narx: num(narx), etap: curEtap });
          cMat++; curWork = null;
        }
        continue;
      }
      // begona resurs (ishsiz) → material
      if (isResRow(r)) {
        materials.push({ kod, nom, olv, qty: num(poPr)||num(naEd), narx: num(narx), etap: curEtap });
        cMat++;
      }
    }
    return { works, materials, counts: { ish: works.length, material: cMat, mexanizm: cMex, mehnat: cTrud } };
  },

  _renderLrvReview() {
    const p = this._lrvParsed; if (!p) return '';
    const c = p.counts;
    const flt = this._lrvFilter || 'all';
    const search = (this._lrvSearch || '').toLowerCase();
    const btn = (k, label) => `<button class="btn btn-sm ${flt===k?'btn-primary':'btn-outline'}" onclick="PTO._lrvSetFilter('${k}')">${label}</button>`;

    // ko'rsatiladigan resurslarni yig'amiz (ish bo'yicha)
    const matchTur = t => flt==='all' || flt===t;
    const works = p.works.map(w => {
      const res = (w.resources||[]).filter(r => matchTur(r.tur) && (!search || r.nom.toLowerCase().includes(search) || (r.kod||'').toLowerCase().includes(search)));
      const showWork = (flt==='all'||flt==='ish') && (!search || w.nom.toLowerCase().includes(search) || (w.kod||'').toLowerCase().includes(search));
      if (!res.length && !showWork) return '';
      const resHtml = res.map(r => {
        const ic = r.tur==='material'?'📦':r.tur==='mexanizm'?'🚜':'👷';
        return `<div style="display:flex;gap:8px;font-size:12px;padding:3px 8px;border-bottom:1px solid var(--border)">
          <span>${ic}</span><span style="min-width:90px;color:var(--text-muted)">${r.kod||''}</span>
          <span style="flex:1">${r.nom}</span>
          <span style="min-width:50px">${r.olv}</span>
          <span style="min-width:70px;text-align:right">norma ${r.na_ed}</span>
          <span style="min-width:80px;text-align:right;font-weight:600">${r.po_proektu||''}</span>
          <span style="min-width:90px;text-align:right;color:var(--text-muted)">${r.narx?r.narx.toLocaleString('uz'):''}</span>
        </div>`;
      }).join('');
      return `
        <div style="margin:8px 0;border:1px solid var(--border);border-radius:var(--radius-sm);overflow:hidden">
          <div style="display:flex;gap:8px;align-items:center;padding:8px 10px;background:var(--bg-secondary)">
            <span>🔧</span><span style="font-size:11px;color:var(--text-muted);min-width:90px">${w.kod||''}</span>
            <span style="font-weight:600;flex:1">${w.nom}</span>
            <span style="font-size:11px;color:var(--text-muted)">${w.olv} · ${w.qty}</span>
            ${w.etap?`<span style="font-size:10px;background:var(--bg-input);padding:1px 6px;border-radius:4px">${w.etap}</span>`:''}
          </div>
          ${resHtml}
        </div>`;
    }).join('');

    const directMat = (flt==='all'||flt==='material') ? p.materials.filter(m => !search || m.nom.toLowerCase().includes(search) || (m.kod||'').toLowerCase().includes(search)).map(m =>
      `<div style="display:flex;gap:8px;font-size:12px;padding:3px 8px;border-bottom:1px solid var(--border)">
        <span>📦</span><span style="min-width:90px;color:var(--text-muted)">${m.kod||''}</span>
        <span style="flex:1">${m.nom}</span><span style="min-width:50px">${m.olv}</span>
        <span style="min-width:80px;text-align:right;font-weight:600">${m.qty}</span>
        <span style="min-width:90px;text-align:right;color:var(--text-muted)">${m.narx?m.narx.toLocaleString('uz'):''}</span>
      </div>`).join('') : '';

    return `
      <div class="card" style="padding:16px">
        <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin-bottom:12px">
          <b>${p.sheet} sheet:</b>
          <span style="font-size:12px;color:var(--text-muted)">🔧 ${c.ish} ish · 📦 ${c.material} material · 🚜 ${c.mexanizm} mexanizm · 👷 ${c.mehnat} mehnat</span>
          <div style="flex:1"></div>
          <button class="btn btn-primary" onclick="PTO._doImportLrv()">💾 Smeta'ga import</button>
        </div>
        <div style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:10px;align-items:center">
          ${btn('all','Hammasi')} ${btn('material','📦 Material')} ${btn('mexanizm','🚜 Mexanizm')} ${btn('mehnat','👷 Mehnat')} ${btn('ish','🔧 Ishlar')}
          <input class="f-input" placeholder="🔍 qidirish (nom/kod)" value="${this._lrvSearch||''}" oninput="PTO._lrvSearchInput(this.value)" style="width:200px;font-size:12px;margin-left:auto">
        </div>
        ${works || ''}
        ${directMat ? `<div style="margin-top:10px"><div style="font-weight:600;font-size:13px;margin-bottom:4px">📦 Mustaqil materiallar (ishsiz)</div>${directMat}</div>` : ''}
      </div>
    `;
  },

  _lrvSetFilter(k) { this._lrvFilter = k; const el=document.getElementById('lrv-review'); if(el) el.innerHTML=this._renderLrvReview(); },
  _lrvSearchInput(v) {
    this._lrvSearch = v;
    clearTimeout(this._lrvSearchT);
    this._lrvSearchT = setTimeout(() => { const el=document.getElementById('lrv-review'); if(el) el.innerHTML=this._renderLrvReview(); const inp=document.querySelector('#lrv-review input'); if(inp){inp.focus();inp.setSelectionRange(v.length,v.length);} }, 250);
  },

  async _doImportLrv() {
    const p = this._lrvParsed; if (!p) return;
    const obyekt = document.getElementById('lrv-obyekt')?.value || this._lrvObyekt || '';
    const blok   = document.getElementById('lrv-blok')?.value.trim() || this._lrvBlok || '';
    const razdel = document.getElementById('lrv-razdel')?.value.trim() || this._lrvRazdel || '';
    if (!obyekt || !blok) { alert('Obyekt va blokni to\'ldiring!'); return; }
    if (!confirm(`Import: ${p.counts.ish} ish, ${p.counts.material} material.\nObyekt: ${obyekt} / Blok: ${blok} / Razdel: ${razdel||'—'}\n\nDavom etamizmi? (shu blok+razdel eski smetasi qayta yoziladi)`)) return;
    const res = await API.post('/api/pto/import-lrv', { obyekt, blok, razdel, works: p.works, materials: p.materials });
    if (res?.ok) {
      alert(`✅ Import tugadi\nIsh turlari: ${res.data.ish}\nSmeta qatorlari: ${res.data.smeta}`);
    } else alert(res?.error || 'Import xatosi');
  },

  // ═══════════════════════════════════════════════════════════
  //  BOG'LASH — smeta nomi ↔ ombor katalog nomi
  // ═══════════════════════════════════════════════════════════
  _htmlBoglash() {
    const obOpts = this._obyektlar.map(o => `<option value="${o}" ${o===this._mapObyekt?'selected':''}>${o}</option>`).join('');
    return `
      <div class="card" style="padding:16px;margin-bottom:14px">
        <div style="font-weight:700;margin-bottom:4px">🔗 Smeta ↔ Ombor materiallarini bog'lash</div>
        <div style="font-size:12px;color:var(--text-muted);margin-bottom:12px">Smeta nomini ombor mahsulotiga bog'lang. Bog'langach M-29/tahlil ombor nomi bo'yicha solishtiradi.</div>
        <div style="display:flex;gap:10px;align-items:flex-end;flex-wrap:wrap">
          <div><div class="f-label">Obyekt</div>
            <select class="f-select" id="map-obyekt" style="width:220px" onchange="PTO._onMapObyekt(this.value)"><option value="">— Tanlang —</option>${obOpts}</select></div>
          <button class="btn btn-primary" onclick="PTO._autoMap()">⚡ Avto-bog'lash</button>
        </div>
      </div>
      <div id="map-body">${this._mapObyekt ? this._renderMapBody() : '<div style="color:var(--text-muted)">Obyekt tanlang</div>'}</div>
    `;
  },

  async _onMapObyekt(ob) {
    this._mapObyekt = ob;
    const body = document.getElementById('map-body');
    if (!ob) { if (body) body.innerHTML = ''; return; }
    if (body) body.innerHTML = '<div style="padding:16px;color:var(--text-muted)">⏳ Yuklanmoqda...</div>';
    await this._loadMap(ob);
    if (body) body.innerHTML = this._renderMapBody();
  },

  async _loadMap(ob) {
    const r = await API.get('/api/pto/material-map/list?obyekt=' + encodeURIComponent(ob));
    this._mapList = r?.data || [];
    this._mapKatalog = r?.katalog || [];
  },

  _renderMapBody() {
    const all = this._mapList || [];
    const q = (this._mapSearch || '').toLowerCase().trim();
    const filtered = q ? all.filter(r => (r.mahsulot||'').toLowerCase().includes(q) || (r.kod||'').toLowerCase().includes(q) || (r.katalog_nom||'').toLowerCase().includes(q)) : all;
    const mappedCount = all.filter(r => r.map_id).length;
    const PER = 50;
    const totalPages = Math.max(1, Math.ceil(filtered.length / PER));
    let page = this._mapPage || 1; if (page > totalPages) page = totalPages; if (page < 1) page = 1; this._mapPage = page;
    this._mapView = filtered.slice((page - 1) * PER, page * PER);

    const rows = this._mapView.map((r, i) => {
      const val = r.katalog_nom || r.suggest || '';
      const isMapped = !!r.map_id;
      return `
      <tr style="${isMapped ? 'background:rgba(34,197,94,0.06)' : ''}">
        <td>${isMapped ? '✅' : (r.suggest ? '🟡' : '⬜')} <b>${this._escHtml(r.mahsulot)}</b>${r.kod ? `<br><span style="font-size:11px;color:var(--text-muted)">${this._escHtml(r.kod)}</span>` : ''}</td>
        <td style="font-size:11px;color:var(--text-muted)">${r.olv||''}</td>
        <td style="text-align:right">${Number(r.jami||0).toLocaleString('uz')}</td>
        <td>
          <div style="display:flex;gap:4px">
            <input class="f-input" id="map-kat-${i}" value="${this._escHtml(val)}" placeholder="sklad mahsuloti" style="font-size:12px;padding:6px;min-width:130px${isMapped?';border-color:var(--green)':r.suggest?';border-color:var(--yellow,#f59e0b)':''}">
            <button class="btn btn-sm btn-outline" onclick="PTO._mapPick(${i})" style="font-size:12px">🔍</button>
          </div>
        </td>
        <td><input class="f-input" id="map-koeff-${i}" type="number" value="${r.koeff||1}" style="width:64px;font-size:12px;padding:6px"></td>
        <td style="white-space:nowrap">
          <button class="btn btn-sm btn-primary" onclick="PTO._doMap(${i})" title="Bog'lash/Yangilash">🔗</button>
          ${isMapped ? `<button class="btn btn-sm btn-outline" style="color:var(--red)" onclick="PTO._delMap('${r.map_id}')" title="Uzish">✖</button>` : ''}
        </td>
      </tr>`;
    }).join('');

    let pager = '';
    if (totalPages > 1) {
      const pbtn = (p, lbl, dis) => `<button class="btn btn-sm ${p===page?'btn-primary':'btn-outline'}" ${dis?'disabled':''} onclick="PTO._mapSetPage(${p})" style="min-width:32px">${lbl||p}</button>`;
      const from = Math.max(1, page-3), to = Math.min(totalPages, from+6);
      pager += pbtn(Math.max(1,page-1),'‹',page<=1);
      for (let p=from;p<=to;p++) pager += pbtn(p);
      pager += pbtn(Math.min(totalPages,page+1),'›',page>=totalPages);
      pager += `<span style="font-size:12px;color:var(--text-muted);margin-left:8px">${page}/${totalPages}</span>`;
    }

    return `
      <div style="display:flex;gap:10px;align-items:center;flex-wrap:wrap;margin-bottom:10px">
        <input class="f-input" id="map-search" placeholder="🔍 Qidirish (PTO nomi / kod / sklad)" value="${this._escHtml(this._mapSearch||'')}" oninput="PTO._mapSearchInput(this.value)" style="flex:1;min-width:240px">
        <span style="font-size:12px;color:var(--text-muted)">Jami ${all.length} · ✅ ${mappedCount} bog'langan · ⬜ ${all.length-mappedCount} qolgan</span>
      </div>
      <div class="card" style="padding:0;overflow:hidden">
        <div style="padding:10px 16px;font-weight:600;border-bottom:1px solid var(--border);font-size:13px">PTO katalogi (smeta) → Sklad katalogi</div>
        <div style="overflow-x:auto"><table class="data-table" style="width:100%">
          <thead><tr><th>PTO material nomi / kod</th><th>OLV</th><th>Jami</th><th>Sklad mahsuloti</th><th>Koeff</th><th></th></tr></thead>
          <tbody>${rows || '<tr><td colspan="6" style="text-align:center;color:var(--text-muted);padding:18px">Topilmadi</td></tr>'}</tbody>
        </table></div>
      </div>
      ${pager ? `<div style="display:flex;gap:4px;justify-content:center;margin-top:12px;flex-wrap:wrap">${pager}</div>` : ''}
    `;
  },

  _mapRerender() { const b = document.getElementById('map-body'); if (b) b.innerHTML = this._renderMapBody(); },
  _mapSetPage(p) { this._mapPage = p; this._mapRerender(); },
  _mapSearchInput(v) {
    this._mapSearch = v; this._mapPage = 1;
    clearTimeout(this._mapSearchT);
    this._mapSearchT = setTimeout(() => { this._mapRerender(); const inp = document.getElementById('map-search'); if (inp) { inp.focus(); inp.setSelectionRange(v.length, v.length); } }, 250);
  },

  _mapPick(i) {
    const items = (this._mapKatalog || []).map(k => ({ label: k.nom, value: k.nom, sub: k.olv || '' }));
    this._openPicker('Sklad mahsuloti tanlang yoki yangi', items, (it) => {
      const el = document.getElementById('map-kat-' + i); if (el) el.value = it.value;
    }, { allowNew: true });
  },

  async _doMap(i) {
    const r = (this._mapView || [])[i]; if (!r) return;
    const katalog_nom = document.getElementById('map-kat-' + i)?.value.trim() || '';
    const koeff = parseFloat(document.getElementById('map-koeff-' + i)?.value) || 1;
    if (!katalog_nom) { alert('Sklad mahsulotini kiriting!'); return; }
    const exists = (this._mapKatalog || []).some(k => k.nom === katalog_nom);
    const res = await API.post('/api/pto/material-map', { smeta_nom: r.mahsulot, smeta_kod: r.kod, katalog_nom, koeff, olv: r.olv, createKatalog: !exists });
    if (res?.ok) { await this._loadMap(this._mapObyekt); this._mapRerender(); }
    else alert(res?.error || 'Xato!');
  },

  async _autoMap() {
    if (!this._mapObyekt) { alert('Obyekt tanlang!'); return; }
    const res = await API.post('/api/pto/material-map/auto', { obyekt: this._mapObyekt });
    if (res?.ok) { alert(`⚡ ${res.data.mapped} ta avtomatik bog'landi`); await this._loadMap(this._mapObyekt); this._mapRerender(); }
    else alert(res?.error || 'Xato!');
  },

  async _delMap(id) {
    if (!confirm('Bog\'lanishni uzasizmi?')) return;
    const res = await API.del('/api/pto/material-map/' + id);
    if (res?.ok) { await this._loadMap(this._mapObyekt); this._mapRerender(); }
    else alert(res?.error || 'Xato!');
  },

  // ═══════════════════════════════════════════════════════════
  //  TAHLIL
  // ═══════════════════════════════════════════════════════════
  _htmlTahlil() {
    const obyektOpts = this._obyektlar.map(o => `<option value="${o}">${o}</option>`).join('');
    return `
      <div class="card" style="padding:20px;margin-bottom:16px">
        <div style="display:flex;gap:10px;flex-wrap:wrap;align-items:flex-end">
          <div>
            <div class="f-label">Obyekt <span style="color:var(--red)">*</span></div>
            <select class="f-select" id="pt-obyekt" style="width:200px"><option value="">— Tanlang —</option>${obyektOpts}</select>
          </div>
          <div>
            <div class="f-label">Blok</div>
            <input class="f-input" id="pt-blok" placeholder="A1..." style="width:110px">
          </div>
          <div>
            <div class="f-label">Qavat</div>
            <input class="f-input" id="pt-qavat" placeholder="1-qavat" style="width:110px">
          </div>
          <div>
            <div class="f-label">Dan</div>
            <input class="f-input" id="pt-from" type="date" value="${this._firstDayOfMonth()}" style="width:140px">
          </div>
          <div>
            <div class="f-label">Gacha</div>
            <input class="f-input" id="pt-to" type="date" value="${this._todayIso()}" style="width:140px">
          </div>
          <button class="btn btn-primary" onclick="PTO._loadTahlilFilter()">🔍 Ko'rish</button>
        </div>
      </div>
      <div id="pt-result"><div style="color:var(--text-muted);padding:16px">Obyekt tanlang</div></div>
    `;
  },

  async _loadTahlilFilter() {
    const ob = document.getElementById('pt-obyekt')?.value || '';
    if (!ob) { alert('Obyektni tanlang!'); return; }
    const p = new URLSearchParams({ obyekt: ob });
    const blok = document.getElementById('pt-blok')?.value || '';
    const qavat = document.getElementById('pt-qavat')?.value || '';
    const from = document.getElementById('pt-from')?.value || '';
    const to = document.getElementById('pt-to')?.value || '';
    if (blok)  p.set('blok', blok);
    if (qavat) p.set('qavat', qavat);
    if (from)  p.set('from', from);
    if (to)    p.set('to', to);
    const el = document.getElementById('pt-result');
    if (el) el.innerHTML = '<div style="padding:16px;color:var(--text-muted)">⏳...</div>';
    const res = await API.get('/api/pto/tahlil?' + p.toString());
    if (el) el.innerHTML = res?.ok ? this._renderTahlilData(res.data, ob) : '<div style="color:var(--red);padding:16px">Xatolik</div>';
  },

  _renderTahlilData(data, ob) {
    if (!data) return '<div style="color:var(--red)">Xatolik</div>';
    const { chiqimlar = [], bloklar = {} } = data;
    if (!chiqimlar.length) return '<div style="color:var(--text-muted);padding:16px">Chiqimlar topilmadi</div>';

    const cards = Object.entries(bloklar).map(([bNom, b]) => {
      const qavatList = Object.entries(b.qavatlar || {}).map(([q,v]) => `<div style="font-size:11px;color:var(--text-muted)">🏢 ${q}: ${v.summa.toLocaleString('uz')} so'm</div>`).join('');
      const ishList = Object.entries(b.ish_turlari || {}).sort((a,b2)=>b2[1].summa-a[1].summa).slice(0,3)
        .map(([k,v]) => `<div style="font-size:11px;color:var(--text-secondary)">• ${k}: ${v.summa.toLocaleString('uz')}</div>`).join('');
      return `
        <div style="background:var(--bg-card);border:1px solid var(--border);border-radius:var(--radius);padding:12px;min-width:200px">
          <div style="font-weight:700;margin-bottom:6px">🏗️ ${bNom}</div>
          <div style="color:var(--accent-light);margin-bottom:6px;font-weight:600">${b.summa.toLocaleString('uz')} so'm</div>
          ${qavatList}${ishList}
        </div>
      `;
    }).join('');

    const rows = chiqimlar.map(r => `
      <tr>
        <td>${r.sana||'—'}</td>
        <td><b>${r.mahsulot||'—'}</b></td>
        <td>${r.miqdor||0}</td>
        <td>${r.tomon||'—'}</td>
        <td><span style="background:var(--bg-secondary);padding:2px 6px;border-radius:4px;font-size:11px">${r.blok||'—'}</span></td>
        <td><span style="background:var(--bg-secondary);padding:2px 6px;border-radius:4px;font-size:11px">${r.qavat||'—'}</span></td>
        <td style="color:var(--accent-light)">${r.ish_turi||'—'}</td>
        <td style="color:var(--red);font-size:11px">${r.limit_sabab||''}</td>
      </tr>
    `).join('');
    return `
      ${cards ? `<div style="display:flex;gap:12px;flex-wrap:wrap;margin-bottom:16px">${cards}</div>` : ''}
      <div class="card" style="padding:0;overflow:hidden">
        <div style="padding:12px 16px;font-weight:600;border-bottom:1px solid var(--border)">${ob} — ${chiqimlar.length} ta yozuv</div>
        <div style="overflow-x:auto">
          <table class="data-table" style="width:100%">
            <thead><tr><th>Sana</th><th>Mahsulot</th><th>Miqdor</th><th>Kim oldi</th><th>Blok</th><th>Qavat</th><th>Ish turi</th><th>Limit sababi</th></tr></thead>
            <tbody>${rows}</tbody>
          </table>
        </div>
      </div>
    `;
  },

  // ═══════════════════════════════════════════════════════════
  //  M-29
  // ═══════════════════════════════════════════════════════════
  _htmlM29() {
    const obyektOpts = this._obyektlar.map(o => `<option value="${o}">${o}</option>`).join('');
    return `
      <div class="card" style="padding:20px;margin-bottom:16px">
        <div style="display:flex;gap:10px;flex-wrap:wrap;align-items:flex-end">
          <div>
            <div class="f-label">Obyekt <span style="color:var(--red)">*</span></div>
            <select class="f-select" id="m29-obyekt" style="width:200px"><option value="">— Tanlang —</option>${obyektOpts}</select>
          </div>
          <div>
            <div class="f-label">Oy</div>
            <input class="f-input" id="m29-oy" type="month" value="${this._currentMonth()}" style="width:160px">
          </div>
          <div>
            <div class="f-label">Blok</div>
            <input class="f-input" id="m29-blok" placeholder="A1..." style="width:120px">
          </div>
          <button class="btn btn-primary" onclick="PTO._loadM29()">📋 Hisobotni ko'rsatish</button>
        </div>
      </div>
      <div id="m29-result"></div>
    `;
  },

  async _loadM29() {
    const ob   = document.getElementById('m29-obyekt')?.value || '';
    const oy   = document.getElementById('m29-oy')?.value || this._currentMonth();
    const blok = document.getElementById('m29-blok')?.value || '';
    if (!ob) { alert('Obyektni tanlang!'); return; }
    const el = document.getElementById('m29-result');
    if (el) el.innerHTML = '<div style="padding:16px;color:var(--text-muted)">⏳ Yuklanmoqda...</div>';
    const p = new URLSearchParams({ obyekt: ob, oy });
    if (blok) p.set('blok', blok);
    const res = await API.get('/api/pto/m29?' + p.toString());
    if (!el) return;
    if (!res?.ok) { el.innerHTML = '<div style="color:var(--red);padding:16px">Xatolik</div>'; return; }
    el.innerHTML = this._renderM29Data(res.data, ob, oy, blok);
  },

  _renderM29Data(data, ob, oy, blok) {
    const rows = data.rows || [];
    const hajmByIshTuri = data.hajmByIshTuri || {};
    const limitOshgan = data.limitOshgan || [];
    const ishTuriOpts = this._ishTurlari.map(it =>
      `<option value="${it.id}|${this._esc(it.nom)}|${it.birlik}">${it.nom} (${it.birlik})</option>`
    ).join('');

    const mainRows = rows.map(r => {
      const pererasxod = r.farq > 0;
      const pct = r.kerak > 0 ? Math.round(r.fakt / r.kerak * 100) : (r.fakt > 0 ? 999 : 0);
      return `
        <tr style="${pererasxod ? 'background:rgba(239,68,68,0.07)' : ''}">
          <td><b>${r.mahsulot||'—'}</b></td>
          <td style="color:var(--text-muted)">${r.birlik||''}</td>
          <td>${r.kerak > 0 ? r.kerak.toFixed(2) : '—'}</td>
          <td>${r.fakt.toFixed(2)}</td>
          <td style="color:${pererasxod?'var(--red)':'var(--green)'}">${pererasxod?'⚠️ +':''} ${Math.abs(r.farq).toFixed(2)}</td>
          <td style="font-weight:600;color:${pct>110?'var(--red)':pct>90?'var(--yellow,#f59e0b)':'var(--green)'}">${pct===999?'∞':pct+'%'}</td>
        </tr>
      `;
    }).join('');

    const hajmHtml = Object.entries(hajmByIshTuri).map(([nom, h]) =>
      `<div style="display:flex;justify-content:space-between;font-size:13px;padding:4px 0;border-bottom:1px solid var(--border)">
        <span>${nom}</span><b>${h}</b>
      </div>`
    ).join('') || '<div style="color:var(--text-muted);font-size:12px">Hajmlar kiritilmagan</div>';

    return `
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:16px;margin-bottom:16px">
        <div class="card" style="padding:16px">
          <div style="font-weight:600;margin-bottom:10px">📏 Ish hajmlari (${oy})</div>
          ${hajmHtml}
          <div style="margin-top:12px;padding-top:12px;border-top:1px solid var(--border)">
            <div class="f-label" style="font-size:11px">Yangi hajm qo'shish:</div>
            <div style="display:flex;gap:6px;margin-top:6px;flex-wrap:wrap">
              <select class="f-select" id="m29-ishi" style="flex:2;font-size:12px">
                <option value="">— Ish turi —</option>${ishTuriOpts}
              </select>
              <input class="f-input" id="m29-hajm-val" type="number" placeholder="Hajm" style="width:80px;font-size:12px;padding:6px">
              <button class="btn btn-primary btn-sm" onclick="PTO._addHajm('${ob}','${oy}','${blok||''}')">+</button>
            </div>
          </div>
        </div>
        <div class="card" style="padding:16px">
          <div style="font-weight:600;margin-bottom:10px">ℹ️ Hisobot</div>
          <div style="font-size:13px;line-height:1.9;color:var(--text-secondary)">
            <div>📍 <b>${ob}</b>${blok?' / 🏗️ <b>'+blok+'</b>':''}</div>
            <div>📅 <b>${oy}</b></div>
            <div style="color:var(--red)">⚠️ Pererasxod: <b>${rows.filter(r=>r.farq>0).length}</b></div>
            <div style="color:var(--red)">🚦 Limit oshgan: <b>${limitOshgan.length}</b></div>
          </div>
        </div>
      </div>
      <div class="card" style="padding:0;overflow:hidden;margin-bottom:16px">
        <div style="padding:12px 16px;font-weight:600;border-bottom:1px solid var(--border)">M-29 — Norma vs Fakt</div>
        ${rows.length ? `
          <div style="overflow-x:auto">
            <table class="data-table" style="width:100%">
              <thead><tr><th>Mahsulot</th><th>Birlik</th><th>Kerak edi</th><th>Fakt</th><th>Farq</th><th>%</th></tr></thead>
              <tbody>${mainRows}</tbody>
            </table>
          </div>
        ` : '<div style="padding:16px;color:var(--text-muted)">Hajmlar kiritilmagan</div>'}
      </div>
      ${limitOshgan.length ? `
        <div class="card" style="padding:0;overflow:hidden;border:1px solid rgba(239,68,68,.3)">
          <div style="padding:12px 16px;font-weight:600;border-bottom:1px solid var(--border);color:var(--red)">⚠️ Limit oshgan chiqimlar</div>
          <div style="overflow-x:auto">
            <table class="data-table" style="width:100%">
              <thead><tr><th>Sana</th><th>Mahsulot</th><th>Miqdor</th><th>Kim</th><th>Blok</th><th>Qavat</th><th>Sabab</th></tr></thead>
              <tbody>${limitOshgan.map(r=>`<tr><td>${r.sana||'—'}</td><td>${r.mahsulot}</td><td>${r.miqdor}</td><td>${r.tomon||'—'}</td><td>${r.blok||'—'}</td><td>${r.qavat||'—'}</td><td style="color:var(--red);font-size:11px">${r.limit_sabab||''}</td></tr>`).join('')}</tbody>
            </table>
          </div>
        </div>
      ` : ''}
    `;
  },

  async _addHajm(ob, oy, blok) {
    const sel = document.getElementById('m29-ishi');
    const [id, nom] = (sel?.value||'').split('|');
    const hajm = parseFloat(document.getElementById('m29-hajm-val')?.value)||0;
    if (!id || !hajm) { alert('Ish turi va hajmni kiriting!'); return; }
    const res = await API.post('/api/pto/hajmlar', { obyekt:ob, oy, blok:blok||null, ish_turi_id:id, ish_turi_nom:nom, hajm });
    if (res?.ok) { if (document.getElementById('m29-hajm-val')) document.getElementById('m29-hajm-val').value=''; PTO._loadM29(); }
    else alert(res?.error||'Xato!');
  },

  // ═══════════════════════════════════════════════════════════
  //  NORMALAR (Ish turlari)
  // ═══════════════════════════════════════════════════════════
  _htmlNormalar() {
    const all = this._ishTurlari || [];
    const q = (this._ishSearch || '').toLowerCase().trim();
    const filtered = q
      ? all.filter(it => (it.nom||'').toLowerCase().includes(q) || (it.kod||'').toLowerCase().includes(q) || (it.razdel||'').toLowerCase().includes(q))
      : all;
    const PER = 50;
    const totalPages = Math.max(1, Math.ceil(filtered.length / PER));
    let page = this._ishPage || 1;
    if (page > totalPages) page = totalPages;
    if (page < 1) page = 1;
    this._ishPage = page;
    const slice = filtered.slice((page - 1) * PER, page * PER);

    const normCell = (it) => {
      const arr = it.normalar || [];
      if (!arr.length) return '—';
      const head = arr.slice(0, 3).map(n => `${n.mahsulot}: ${n.miqdor}${n.olv ? ' ' + n.olv : ''}`).join('<br>');
      return head + (arr.length > 3 ? `<br><span style="color:var(--text-muted);font-size:11px">+${arr.length - 3} ta...</span>` : '');
    };
    const rowHtml = (it) => `
      <tr>
        <td><b>${it.nom}</b>${it.kod ? `<br><span style="font-size:11px;color:var(--text-muted)">${it.kod}</span>` : ''}</td>
        <td><span style="font-size:11px;color:var(--accent-light)">${it.razdel || '—'}</span></td>
        <td>${it.birlik || 'm2'}</td>
        <td style="font-size:12px">${normCell(it)}</td>
        <td style="color:${it.active !== false ? 'var(--green)' : 'var(--text-muted)'}">${it.active !== false ? '✅' : '⛔'}</td>
        <td>
          <div style="display:flex;gap:6px">
            <button class="btn btn-sm btn-outline" onclick="PTO._editIshTuri('${it.id}')">✏️</button>
            <button class="btn btn-sm btn-outline" style="color:var(--red)" onclick="PTO._deleteIshTuri('${it.id}')">🗑️</button>
          </div>
        </td>
      </tr>`;
    const rows = slice.map(rowHtml).join('');

    // sahifalash tugmalari (oyna 7 ta)
    let pageBtns = '';
    const win = 7, from = Math.max(1, page - 3), to = Math.min(totalPages, from + win - 1);
    const pbtn = (p, lbl, dis) => `<button class="btn btn-sm ${p===page?'btn-primary':'btn-outline'}" ${dis?'disabled':''} onclick="PTO._ishSetPage(${p})" style="min-width:34px">${lbl||p}</button>`;
    if (totalPages > 1) {
      pageBtns += pbtn(Math.max(1, page-1), '‹', page<=1);
      if (from > 1) pageBtns += pbtn(1) + (from > 2 ? '<span style="color:var(--text-muted)">…</span>' : '');
      for (let p = from; p <= to; p++) pageBtns += pbtn(p);
      if (to < totalPages) pageBtns += (to < totalPages-1 ? '<span style="color:var(--text-muted)">…</span>' : '') + pbtn(totalPages);
      pageBtns += pbtn(Math.min(totalPages, page+1), '›', page>=totalPages);
    }

    return `
      ${this._importBar('ish-turlari')}
      <div style="display:flex;gap:10px;align-items:center;margin-bottom:12px;flex-wrap:wrap">
        <input class="f-input" id="pto-ish-search" placeholder="🔍 Qidirish (nom / kod / razdel)" value="${this._ishSearch || ''}" oninput="PTO._ishSearchInput(this.value)" style="flex:1;min-width:220px">
        <span style="font-size:12px;color:var(--text-muted)">${filtered.length} ta${q?' (filtrlangan)':''}</span>
        <button class="btn btn-primary" onclick="PTO._openIshTuriForm()">+ Ish turi qo'shish</button>
      </div>
      <div class="card" style="padding:0;overflow:hidden">
        <table class="data-table" style="width:100%">
          <thead><tr><th>Nom / kod</th><th>Razdel</th><th>Birlik</th><th>Normalar</th><th>Holat</th><th></th></tr></thead>
          <tbody>${rows || '<tr><td colspan="6" style="text-align:center;color:var(--text-muted);padding:20px">Topilmadi</td></tr>'}</tbody>
        </table>
      </div>
      ${totalPages > 1 ? `<div style="display:flex;gap:4px;justify-content:center;align-items:center;margin-top:14px;flex-wrap:wrap">${pageBtns}<span style="font-size:12px;color:var(--text-muted);margin-left:8px">${page} / ${totalPages}</span></div>` : ''}
      <div id="pto-it-form" style="display:none;margin-top:20px"></div>
    `;
  },

  _ishSetPage(p) {
    this._ishPage = p;
    const panel = document.getElementById('pto-panel');
    if (panel) panel.innerHTML = this._htmlNormalar();
  },

  _ishSearchInput(v) {
    this._ishSearch = v;
    this._ishPage = 1;
    clearTimeout(this._ishSearchT);
    this._ishSearchT = setTimeout(() => {
      const panel = document.getElementById('pto-panel');
      if (panel) panel.innerHTML = this._htmlNormalar();
      const inp = document.getElementById('pto-ish-search');
      if (inp) { inp.focus(); inp.setSelectionRange(v.length, v.length); }
    }, 250);
  },

  _openIshTuriForm(id) {
    const it = id ? this._ishTurlari.find(x=>x.id===id) : null;
    const E = s => this._escHtml(s);
    const katalog = (App.data?.katalog||[]).map(k=>`<option value="${E(k.nom)}">${E(k.nom)}</option>`).join('');
    const normalar = it?.normalar || [{}];
    const nRows = normalar.map((n,i)=>`
      <div style="display:flex;gap:8px;align-items:center;margin-bottom:6px">
        <input class="f-input pto-norm-prod" value="${E(n.mahsulot||'')}" placeholder="— Mahsulot —" style="flex:2;font-size:12px;padding:6px">
        <button class="btn btn-sm btn-outline" onclick="PTO._pickNorm(this)" style="font-size:12px">🔍</button>
        <input class="f-input pto-norm-miqdor" type="number" value="${n.miqdor||''}" placeholder="Miqdor" style="flex:1;font-size:12px;padding:6px">
        <input class="f-input pto-norm-olv" value="${E(n.olv||'')}" placeholder="OLV" style="width:60px;font-size:12px;padding:6px">
        <button class="btn btn-sm" style="color:var(--red)" onclick="this.parentElement.remove()">✕</button>
      </div>
    `).join('');
    const curParent = it?.parent_id ? this._ishTurlari.find(x=>x.id===it.parent_id) : null;
    const parentLabel = curParent ? (curParent.nom||'').slice(0,100) : '— Mustaqil bosqich —';
    const fe = document.getElementById('pto-it-form');
    fe.style.display='';
    fe.innerHTML=`
      <div class="card" style="padding:20px;max-width:760px">
        <datalist id="pto-kat-dl">${katalog}</datalist>
        <div style="font-weight:700;margin-bottom:14px">${it?'Tahrirlash':'Yangi ish turi'}</div>
        <input type="hidden" id="pto-it-id" value="${E(it?.id||'')}">
        <div class="f-label">Nom *</div>
        <input class="f-input" id="pto-it-nom" value="${E(it?.nom||'')}" placeholder="Fundament / Beton quyish...">
        <div class="f-label" style="margin-top:8px">Bosqich (ota) <span style="font-size:10px;color:var(--text-muted)">— bo'sh = bu o'zi bosqich (Fundament...)</span></div>
        <input type="hidden" id="pto-it-parent" value="${E(it?.parent_id||'')}">
        <button type="button" class="f-input" id="pto-it-parent-btn" onclick="PTO._pickBosqich()" style="text-align:left;cursor:pointer;width:100%">${E(parentLabel)}</button>
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:12px">
          <div><div class="f-label">Birlik</div><input class="f-input" id="pto-it-birlik" value="${E(it?.birlik||'m2')}"></div>
          <div><div class="f-label">Izoh</div><input class="f-input" id="pto-it-izoh" value="${E(it?.izoh||'')}"></div>
        </div>
        <div class="f-label" style="margin-top:10px">Normalar (1 birlikka):</div>
        <div id="pto-norm-rows">${nRows}</div>
        <button class="btn btn-sm btn-outline" style="margin-top:6px" onclick="PTO._addNormaRow()">+ Material</button>
        <div style="display:flex;gap:10px;margin-top:14px">
          <button class="btn btn-primary" onclick="PTO._saveIshTuri()">💾 Saqlash</button>
          <button class="btn btn-outline" onclick="document.getElementById('pto-it-form').style.display='none'">Bekor</button>
        </div>
        <div id="pto-it-msg" class="success-msg"></div>
      </div>
    `;
    fe.scrollIntoView({behavior:'smooth',block:'start'});
  },

  _editIshTuri(id) { this._openIshTuriForm(id); },

  _addNormaRow() {
    const cont = document.getElementById('pto-norm-rows');
    if (!cont) return;
    const d = document.createElement('div');
    d.style.cssText = 'display:flex;gap:8px;align-items:center;margin-bottom:6px';
    d.innerHTML = `
      <input class="f-input pto-norm-prod" placeholder="— Mahsulot —" style="flex:2;font-size:12px;padding:6px">
      <button class="btn btn-sm btn-outline" onclick="PTO._pickNorm(this)" style="font-size:12px">🔍</button>
      <input class="f-input pto-norm-miqdor" type="number" placeholder="Miqdor" style="flex:1;font-size:12px;padding:6px">
      <input class="f-input pto-norm-olv" placeholder="OLV" style="width:60px;font-size:12px;padding:6px">
      <button class="btn btn-sm" style="color:var(--red)" onclick="this.parentElement.remove()">✕</button>
    `;
    cont.appendChild(d);
  },

  async _saveIshTuri() {
    const id = document.getElementById('pto-it-id')?.value||'';
    const nom = document.getElementById('pto-it-nom')?.value.trim()||'';
    const birlik = document.getElementById('pto-it-birlik')?.value.trim()||'m2';
    const izoh = document.getElementById('pto-it-izoh')?.value.trim()||'';
    const parent_id = document.getElementById('pto-it-parent')?.value||'';
    if (!nom) { Utils.showMsg('pto-it-msg','Nom majburiy!','err'); return; }
    const normalar = [];
    document.querySelectorAll('#pto-norm-rows > div').forEach(row => {
      const m = row.querySelector('.pto-norm-prod')?.value.trim()||'';
      const q = parseFloat(row.querySelector('.pto-norm-miqdor')?.value)||0;
      const o = row.querySelector('.pto-norm-olv')?.value.trim()||'';
      if (m && q>0) normalar.push({mahsulot:m,miqdor:q,olv:o});
    });
    const body = {nom,birlik,izoh,normalar,parent_id};
    const res = id ? await API.put('/api/pto/ish-turlari/'+id, body) : await API.post('/api/pto/ish-turlari', body);
    if (res?.ok) {
      Utils.showMsg('pto-it-msg','Saqlandi ✅','ok');
      await this._loadTab('normalar');
      setTimeout(()=>this._renderTab(), 800);
    } else Utils.showMsg('pto-it-msg', res?.error||'Xato!','err');
  },

  async _deleteIshTuri(id) {
    if (!confirm('O\'chirasizmi?')) return;
    const res = await API.del('/api/pto/ish-turlari/'+id);
    if (res?.ok) { await this._loadTab('normalar'); this._renderTab(); }
    else alert(res?.error||'Xato!');
  },

  // ═══════════════════════════════════════════════════════════
  //  LIMITLAR
  // ═══════════════════════════════════════════════════════════
  _htmlLimitlar() {
    const rows = this._limits.map(lim => {
      const pct = lim.ishlatilgan!=null && lim.limit_miqdor>0 ? Math.min(100,Math.round(lim.ishlatilgan/lim.limit_miqdor*100)) : 0;
      const oshdi = pct >= 100;
      return `
        <tr style="${oshdi?'background:rgba(239,68,68,0.07)':''}">
          <td>${lim.obyekt}</td><td style="color:var(--accent-light)">${lim.bosqich||'—'}</td><td>${lim.blok||'—'}${lim.qavat?' / '+lim.qavat:''}</td><td>${lim.mahsulot}</td>
          <td>${lim.limit_miqdor}</td>
          <td>
            <div style="display:flex;align-items:center;gap:6px">
              <div style="flex:1;height:6px;background:var(--bg-input);border-radius:3px;overflow:hidden">
                <div style="height:100%;width:${pct}%;background:${oshdi?'var(--red)':'var(--accent)'};border-radius:3px"></div>
              </div>
              <span style="font-size:11px;color:${oshdi?'var(--red)':'var(--text-muted)'}">${lim.ishlatilgan??'?'}/${lim.limit_miqdor}</span>
            </div>
          </td>
          <td style="font-size:11px;color:var(--text-muted)">${lim.sana_dan||'—'} → ${lim.sana_gacha||'—'}</td>
          <td>
            <div style="display:flex;gap:4px">
              <button class="btn btn-sm btn-outline" onclick="PTO._editLimit('${lim.id}')">✏️</button>
              <button class="btn btn-sm btn-outline" style="color:var(--red)" onclick="PTO._deleteLimit('${lim.id}')">🗑️</button>
            </div>
          </td>
        </tr>
      `;
    }).join('');
    return `
      ${this._importBar('limits')}
      <div style="display:flex;justify-content:flex-end;margin-bottom:12px">
        <button class="btn btn-primary" onclick="PTO._openLimitForm()">+ Limit qo'shish</button>
      </div>
      <div class="card" style="padding:0;overflow:hidden">
        <table class="data-table" style="width:100%">
          <thead><tr><th>Obyekt</th><th>Bosqich</th><th>Blok/Qavat</th><th>Mahsulot</th><th>Limit</th><th>Progress</th><th>Davr</th><th></th></tr></thead>
          <tbody>${rows||'<tr><td colspan="8" style="text-align:center;color:var(--text-muted);padding:20px">Limitlar yo\'q</td></tr>'}</tbody>
        </table>
      </div>
      <div id="pto-lim-form" style="display:none;margin-top:20px"></div>
    `;
  },

  _openLimitForm(id) {
    const lim = id ? this._limits.find(x=>x.id===id) : null;
    const obOpts = this._obyektlar.map(o=>`<option value="${o}" ${lim?.obyekt===o?'selected':''}>${o}</option>`).join('');
    const katOpts = (App.data?.katalog||[]).map(k=>`<option value="${k.nom}" ${lim?.mahsulot===k.nom?'selected':''}>${k.nom}</option>`).join('');
    const fe = document.getElementById('pto-lim-form');
    fe.style.display='';
    fe.innerHTML=`
      <div class="card" style="padding:20px">
        <div style="font-weight:700;margin-bottom:14px">${lim?'Limitni tahrirlash':'Yangi limit'}</div>
        <input type="hidden" id="pto-lim-id" value="${lim?.id||''}">
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:12px">
          <div><div class="f-label">Obyekt *</div><select class="f-select" id="pto-lim-obyekt"><option value="">—</option>${obOpts}</select></div>
          <div><div class="f-label">Bosqich <span style="font-size:10px;color:var(--text-muted)">(ixtiyoriy)</span></div><select class="f-select" id="pto-lim-bosqich"><option value="">— Hamma ish —</option>${this._bosqichlar().map(b=>`<option value="${this._escAttr(b.nom)}" ${lim?.bosqich===b.nom?'selected':''}>${b.nom}</option>`).join('')}</select></div>
          <div><div class="f-label">Blok</div><input class="f-input" id="pto-lim-blok" value="${lim?.blok||''}" placeholder="A1..."></div>
          <div><div class="f-label">Qavat <span style="font-size:10px;color:var(--text-muted)">(ixtiyoriy)</span></div><input class="f-input" id="pto-lim-qavat" value="${lim?.qavat||''}" placeholder="1-qavat"></div>
          <div><div class="f-label">Mahsulot *</div><select class="f-select" id="pto-lim-mahsulot"><option value="">—</option>${katOpts}</select></div>
          <div><div class="f-label">Limit miqdori *</div><input class="f-input" id="pto-lim-miqdor" type="number" value="${lim?.limit_miqdor||''}"></div>
          <div><div class="f-label">Boshlanish</div><input class="f-input" id="pto-lim-dan" type="date" value="${lim?.sana_dan||''}"></div>
          <div><div class="f-label">Tugash</div><input class="f-input" id="pto-lim-gacha" type="date" value="${lim?.sana_gacha||''}"></div>
        </div>
        <div style="display:flex;gap:10px;margin-top:14px">
          <button class="btn btn-primary" onclick="PTO._saveLimit()">💾 Saqlash</button>
          <button class="btn btn-outline" onclick="document.getElementById('pto-lim-form').style.display='none'">Bekor</button>
        </div>
        <div id="pto-lim-msg" class="success-msg"></div>
      </div>
    `;
    fe.scrollIntoView({behavior:'smooth',block:'start'});
  },

  _editLimit(id) { this._openLimitForm(id); },

  async _saveLimit() {
    const id = document.getElementById('pto-lim-id')?.value||'';
    const ob = document.getElementById('pto-lim-obyekt')?.value||'';
    const blok = document.getElementById('pto-lim-blok')?.value.trim()||'';
    const qavat = document.getElementById('pto-lim-qavat')?.value.trim()||'';
    const bosqich = document.getElementById('pto-lim-bosqich')?.value||'';
    const mahsulot = document.getElementById('pto-lim-mahsulot')?.value||'';
    const lim_miq = parseFloat(document.getElementById('pto-lim-miqdor')?.value)||0;
    const dan = document.getElementById('pto-lim-dan')?.value||'';
    const gacha = document.getElementById('pto-lim-gacha')?.value||'';
    if (!ob||!mahsulot||!lim_miq) { Utils.showMsg('pto-lim-msg','Obyekt, mahsulot va miqdor majburiy!','err'); return; }
    const body = {obyekt:ob,blok,qavat,bosqich,mahsulot,limit_miqdor:lim_miq,sana_dan:dan,sana_gacha:gacha};
    const res = id ? await API.put('/api/pto/limits/'+id,body) : await API.post('/api/pto/limits',body);
    if (res?.ok) { Utils.showMsg('pto-lim-msg','Saqlandi ✅','ok'); await this._loadTab('limitlar'); setTimeout(()=>this._renderTab(),800); }
    else Utils.showMsg('pto-lim-msg', res?.error||'Xato!','err');
  },

  async _deleteLimit(id) {
    if (!confirm('O\'chirasizmi?')) return;
    const res = await API.del('/api/pto/limits/'+id);
    if (res?.ok) { await this._loadTab('limitlar'); this._renderTab(); }
    else alert(res?.error||'Xato!');
  },

  // ═══════════════════════════════════════════════════════════
  //  TAQSIMLASH — brigada → bosqich + joy (наряд)
  // ═══════════════════════════════════════════════════════════
  _bosqichlar() {
    // Yuqori darajadagi ish turlari = bosqichlar (parent_id yo'q)
    return (this._ishTurlari || []).filter(it => !it.parent_id && it.active !== false);
  },

  _htmlTaqsimlash() {
    const obOpts = this._obyektlar.map(o => `<option value="${o}" ${o===this._asgObyekt?'selected':''}>${o}</option>`).join('');
    const blokOpts = (this._asgBlocks||[]).map(b => {
      const nom = typeof b === 'string' ? b : b.name;
      return `<option value="${nom}" ${nom===this._asgBlok?'selected':''}>${nom}</option>`;
    }).join('');
    const selBlok = (this._asgBlocks||[]).find(b => (typeof b==='string'?b:b.name) === this._asgBlok);
    const etajlar = (selBlok && typeof selBlok==='object' ? selBlok.etajlar : []) || [];
    const qavatOpts = etajlar.map(q => `<option value="${q}" ${q===this._asgQavat?'selected':''}>${q}</option>`).join('');
    return `
      <div class="card" style="padding:20px;margin-bottom:16px">
        <div style="display:flex;gap:10px;align-items:flex-end;flex-wrap:wrap">
          <div>
            <div class="f-label">Obyekt <span style="color:var(--red)">*</span></div>
            <select class="f-select" id="asg-obyekt" style="width:200px" onchange="PTO._onAsgObyektChange(this.value)">
              <option value="">— Tanlang —</option>${obOpts}
            </select>
          </div>
          <div>
            <div class="f-label">Blok</div>
            <select class="f-select" id="asg-blok" style="width:150px" ${this._asgObyekt?'':'disabled'} onchange="PTO._onAsgBlokChange2(this.value)">
              <option value="">— Butun obyekt —</option>${blokOpts}
            </select>
          </div>
          <div>
            <div class="f-label">Qavat</div>
            <select class="f-select" id="asg-qavat" style="width:150px" ${etajlar.length?'':'disabled'} onchange="PTO._onAsgQavatChange(this.value)">
              <option value="">— Blok darajasi —</option>${qavatOpts}
            </select>
          </div>
        </div>
        <div style="margin-top:8px;font-size:12px;color:var(--text-muted)">Har ish turi yoniga brigadani tanlang — avtomatik saqlanadi.</div>
      </div>
      <div id="asg-matrix">${this._asgObyekt ? this._renderAsgMatrix() : '<div style="color:var(--text-muted);padding:16px">Obyekt tanlang</div>'}</div>
    `;
  },

  async _onAsgObyektChange(ob) {
    this._asgObyekt = ob;
    this._asgBlok = '';
    this._asgQavat = '';
    this._asgBlocks = [];
    this._assignments = [];
    if (ob) {
      const r = await API.get('/api/pto/smeta-tree?obyekt=' + encodeURIComponent(ob));
      this._asgBlocks = (r?.ok && r.data?.blocks) || [];
      const a = await API.get('/api/pto/assignments?obyekt=' + encodeURIComponent(ob));
      this._assignments = a?.data || [];
    }
    this._renderTab();
  },

  _onAsgBlokChange2(bNom) {
    this._asgBlok = bNom;
    this._asgQavat = '';
    this._renderTab();
  },

  _onAsgQavatChange(q) {
    this._asgQavat = q;
    const el = document.getElementById('asg-matrix');
    if (el) el.innerHTML = this._renderAsgMatrix();
  },

  // Joriy (obyekt, blok, qavat) uchun ish turi → brigada matritsasi
  _renderAsgMatrix() {
    const all = (this._ishTurlari || []).filter(it => it.active !== false);
    if (!all.length)
      return '<div class="card" style="padding:20px;text-align:center;color:var(--text-muted)">Avval "📐 Ish turlari" bo\'limida ish turlari qo\'shing/import qiling</div>';
    const blocks = this._asgBlocks || [];
    if (blocks.length && !this._asgBlok)
      return '<div class="card" style="padding:20px;text-align:center;color:var(--text-muted)">🏗️ Blokni tanlang</div>';

    this._asgWorkMap = {};
    const tops = all.filter(it => !it.parent_id);
    const childrenOf = pid => all.filter(it => it.parent_id === pid);
    const brigOpts = sel => `<option value="">— Tayinlanmagan —</option>` +
      (this._brigades||[]).map(b => `<option value="${b.id}" ${b.id===sel?'selected':''}>${b.name}</option>`).join('');
    const rowH = (it, isChild) => {
      const asg = this._findAsg(it.nom);
      const e = this._esc(it.nom);
      this._asgWorkMap[e] = it.nom;
      return `
        <tr>
          <td style="${isChild?'padding-left:24px':''}">${isChild?'↳ ':'🗂️ '}<b>${it.nom}</b></td>
          <td><select class="f-select" id="asg-br-${e}" style="min-width:180px" onchange="PTO._assignWork('${e}')">${brigOpts(asg?.brigada_id)}</select></td>
          <td id="asg-st-${e}" style="font-size:11px;color:${asg?'var(--green)':'var(--text-muted)'}">${asg?'✅ biriktirilgan':''}</td>
        </tr>`;
    };
    const rows = tops.map(t => rowH(t, false) + childrenOf(t.id).map(c => rowH(c, true)).join('')).join('');
    const joy = `${this._asgObyekt}${this._asgBlok?' / '+this._asgBlok:''}${this._asgQavat?' / '+this._asgQavat:''}`;
    return `
      <div class="card" style="padding:0;overflow:hidden">
        <div style="padding:12px 16px;font-weight:600;border-bottom:1px solid var(--border)">📍 ${joy}</div>
        <table class="data-table" style="width:100%">
          <thead><tr><th>Ish turi</th><th>Brigada</th><th></th></tr></thead>
          <tbody>${rows}</tbody>
        </table>
      </div>
    `;
  },

  _findAsg(workNom) {
    const blok = this._asgBlok || '', qavat = this._asgQavat || '';
    return (this._assignments || []).find(a =>
      a.bosqich === workNom && (a.blok||'') === blok && (a.qavat||'') === qavat);
  },

  async _assignWork(eKey) {
    const workNom = this._asgWorkMap?.[eKey];
    if (!workNom) return;
    const brigada_id = document.getElementById('asg-br-' + eKey)?.value || '';
    const st = document.getElementById('asg-st-' + eKey);
    const existing = this._findAsg(workNom);
    if (!brigada_id) {
      if (existing) {
        await API.del('/api/pto/assignments/' + existing.id);
        this._assignments = this._assignments.filter(a => a.id !== existing.id);
      }
      if (st) { st.textContent = ''; st.style.color = 'var(--text-muted)'; }
      return;
    }
    const brg = (this._brigades||[]).find(b => b.id === brigada_id);
    if (existing) {
      const res = await API.put('/api/pto/assignments/' + existing.id, { brigada_id, brigada_name: brg?.name });
      if (res?.ok) { existing.brigada_id = brigada_id; existing.brigada_name = brg?.name; }
    } else {
      const res = await API.post('/api/pto/assignments', {
        obyekt: this._asgObyekt, blok: this._asgBlok, qavat: this._asgQavat,
        bosqich: workNom, brigada_id, brigada_name: brg?.name
      });
      if (res?.ok && res.data) this._assignments.push(res.data);
    }
    if (st) { st.textContent = '✅ biriktirilgan'; st.style.color = 'var(--green)'; }
  },

  _escAttr(s) { return String(s||'').replace(/"/g,'&quot;'); },

  // ═══════════════════════════════════════════════════════════
  //  TASDIQLASH
  // ═══════════════════════════════════════════════════════════
  _htmlTasdiqlash() {
    if (!this._rasxotPending.length)
      return '<div class="card" style="padding:24px;text-align:center;color:var(--text-muted)">✅ PTO tasdig\'ini kutayotgan rasxotlar yo\'q</div>';
    return `
      <div style="font-weight:600;margin-bottom:14px">PTO kutayotgan rasxotlar — ${this._rasxotPending.length} ta</div>
      ${this._rasxotPending.map(r=>`
        <div class="card" style="padding:16px;margin-bottom:10px">
          <div style="display:flex;justify-content:space-between;align-items:flex-start;flex-wrap:wrap;gap:10px">
            <div>
              <div style="font-weight:700">Rasxot #${(r.id||'').slice(-6)}</div>
              <div style="font-size:12px;color:var(--text-muted)">${r.obyekt||'—'} | ${r.tomon||'—'} | ${r.sana||r.created_at?.slice(0,10)||'—'}</div>
              ${r.blok?`<div style="font-size:12px">🏗️ ${r.blok}${r.qavat?' / 🏢 '+r.qavat:''}</div>`:''}
              ${r.ish_turi?`<div style="font-size:12px;color:var(--accent-light)">🔧 ${r.ish_turi}</div>`:''}
              <div style="margin-top:6px">${(r.items||[]).map(it=>`<div style="font-size:12px;color:var(--text-secondary)">• ${it.mahsulot}: ${it.miqdor}</div>`).join('')}</div>
            </div>
            <div style="display:flex;flex-direction:column;gap:6px">
              <button class="btn btn-primary btn-sm" onclick="PTO._ptoapprove('${r.id}')">✅ Tasdiqlash</button>
              <button class="btn btn-sm btn-outline" style="color:var(--red)" onclick="PTO._ptoreject('${r.id}')">❌ Rad etish</button>
            </div>
          </div>
        </div>
      `).join('')}
    `;
  },

  async _ptoapprove(id) {
    const res = await API.post(`/api/rasxot/${id}/pto-approve`, {});
    if (res?.ok) { await this._loadTab('tasdiqlash'); this._renderTab(); }
    else alert(res?.error||'Xato!');
  },

  async _ptoreject(id) {
    const sabab = prompt('Rad etish sababi:');
    if (!sabab) return;
    const res = await API.post(`/api/rasxot/${id}/pto-reject`, {sabab});
    if (res?.ok) { await this._loadTab('tasdiqlash'); this._renderTab(); }
    else alert(res?.error||'Xato!');
  },

  // ═══════════════════════════════════════════════════════════
  //  EXCEL IMPORT — har bo'lim alohida (ish turlari / smeta / limitlar)
  // ═══════════════════════════════════════════════════════════
  _importDefs() {
    return {
      'ish-turlari': {
        endpoint: '/api/pto/import-ish-turlari', file: 'ish-turlari-shablon.xlsx',
        headers: ['bosqich','nom','birlik','mahsulot','norma','olv'],
        example: [
          { bosqich:'Fundament', nom:'',            birlik:'',   mahsulot:'',         norma:'', olv:'' },
          { bosqich:'Fundament', nom:'Beton quyish',birlik:'m3', mahsulot:'beton',    norma:1,  olv:'m3' },
          { bosqich:'Fundament', nom:'Armatura',    birlik:'t',  mahsulot:'armatura', norma:0.08,olv:'t' },
        ],
        msg: r => `Bosqich: ${r.bosqich} | Ish turi: ${r.ish_turi}`, reload: 'normalar',
      },
      'smeta': {
        endpoint: '/api/pto/import-smeta-rows', file: 'smeta-shablon.xlsx',
        headers: ['obyekt','blok','qavat','mahsulot','olv','miqdor'],
        example: [
          { obyekt:'Abyekt 1', blok:'A', qavat:'1-qavat', mahsulot:'beton',    olv:'m3', miqdor:40 },
          { obyekt:'Abyekt 1', blok:'A', qavat:'1-qavat', mahsulot:'armatura', olv:'t',  miqdor:3 },
        ],
        msg: r => `Smeta qatorlari: ${r.smeta}`, reload: 'smeta',
      },
      'limits': {
        endpoint: '/api/pto/import-limits', file: 'limitlar-shablon.xlsx',
        headers: ['obyekt','bosqich','blok','qavat','mahsulot','limit','sana_dan','sana_gacha'],
        example: [
          { obyekt:'Abyekt 1', bosqich:'Fundament',    blok:'A', qavat:'',        mahsulot:'armatura', limit:5,  sana_dan:'', sana_gacha:'' },
          { obyekt:'Abyekt 1', bosqich:'Monolit rama', blok:'A', qavat:'1-qavat', mahsulot:'beton',    limit:40, sana_dan:'', sana_gacha:'' },
        ],
        msg: r => `Limit: ${r.limit}`, reload: 'limitlar',
      },
    };
  },

  _importExcel(type, file) {
    if (!file) return;
    const def = this._importDefs()[type];
    if (!def) return;
    if (typeof XLSX === 'undefined') { alert('XLSX kutubxonasi yuklanmagan'); return; }
    const reader = new FileReader();
    reader.onload = async e => {
      try {
        const wb = XLSX.read(e.target.result, { type: 'array' });
        const ws = wb.Sheets[wb.SheetNames[0]];
        const rows = XLSX.utils.sheet_to_json(ws, { defval: '' });
        if (!rows.length) { alert('Fayl bo\'sh yoki ustun sarlavhalari topilmadi'); return; }
        if (!confirm(`${rows.length} qator topildi. Import qilinsinmi?`)) return;
        const res = await API.post(def.endpoint, { rows });
        if (res?.ok) {
          alert(`✅ Import tugadi\n${def.msg(res.data || {})}`);
          await this._loadTab(def.reload); this._renderTab();
        } else alert(res?.error || 'Import xatosi');
      } catch (err) { alert('Faylni o\'qishda xato: ' + err.message); }
    };
    reader.readAsArrayBuffer(file);
  },

  _downloadTemplate(type) {
    const def = this._importDefs()[type];
    if (!def || typeof XLSX === 'undefined') return;
    const ws = XLSX.utils.json_to_sheet(def.example, { header: def.headers });
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'data');
    XLSX.writeFile(wb, def.file);
  },

  // Tab ichida ko'rsatiladigan import paneli (faqat pto_create)
  _importBar(type) {
    const u = App.currentUser || {};
    if (!(['admin','owner'].includes(u.role) || App.canDoAction('pto_create'))) return '';
    const fid = 'pto-imp-' + type;
    return `
      <div style="display:flex;gap:8px;align-items:center;margin-bottom:12px;flex-wrap:wrap">
        <input type="file" id="${fid}" accept=".xlsx,.xls,.csv" style="display:none" onchange="PTO._importExcel('${type}', this.files[0])">
        <button class="btn btn-sm btn-outline" onclick="PTO._downloadTemplate('${type}')">📄 Shablon</button>
        <button class="btn btn-sm btn-outline" onclick="document.getElementById('${fid}').click()">📥 Excel import</button>
      </div>
    `;
  },

  // ── HELPERS ──────────────────────────────────────────────
  _todayIso() {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
  },
  _firstDayOfMonth() {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-01`;
  },
  _currentMonth() {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}`;
  }
};
