/**
 * Rasxot — Skladchi rasxot yaratadi, Prorab tasdiqlaydi
 * Hub / New / List views
 */
const Rasxot = {
  data: [],
  brigades: [],
  rowId: 0,
  currentView: 'hub',
  _editBrigadeId: null,
  _currentBlocks: [],

  async init() {
    console.log('[Rasxot] init');
    const c = document.getElementById('rasxot-container');
    if (c)     c.innerHTML = '<div style="padding:30px;text-align:center;color:var(--text-muted)">⏳ ' + __('Yuklanmoqda...') + '</div>';
    try { await this.load(); } catch (e) { console.error('[Rasxot] init load err:', e); }
    try { this.render(); } catch (e) {
      console.error('[Rasxot] render err:', e);
      if (c) c.innerHTML = `<div class="card" style="padding:20px;color:var(--red)">Rasxot xato: ${(e && e.message) || e}</div>`;
    }
  },

  async load() {
    try {
      const rRes = await API.get('/api/rasxot');
      console.log('[Rasxot] load rasxot', { ok: rRes?.ok, count: rRes?.data?.length });
      if (rRes && rRes.ok) this.data = rRes.data || [];
    } catch (e) { console.error('[Rasxot] load rasxot err:', e); }
    try {
      const bRes = await API.get('/api/rasxot/brigades');
      console.log('[Rasxot] load brigades', { ok: bRes?.ok, count: bRes?.data?.length });
      if (bRes && bRes.ok) this.brigades = bRes.data || [];
    } catch (e) { console.error('[Rasxot] load brigades err:', e); }
  },

  render() {
    const c = document.getElementById('rasxot-container');
    if (!c) { console.warn('[Rasxot] container not found'); return; }
    console.log('[Rasxot] render', { user: App.currentUser?.login, role: App.currentUser?.role, brigades: this.brigades.length, data: this.data.length });

    const user = App.currentUser || {};
    const isAdmin = ['admin','owner'].includes(user.role);
    const canCreate = isAdmin || App.canDoAction('rasxot_create');
    const canApprove = isAdmin || App.canDoAction('rasxot_approve');
    const canProrab = canApprove || user.role === 'prorab';
    const canKassa = isAdmin; // kassa = owner/admin

    const pending = this.data.filter(r => r.status === 'pending');
    const approved = this.data.filter(r => r.status === 'approved');
    const rejected = this.data.filter(r => r.status === 'rejected');

    c.innerHTML = `
      <div id="rxr-view-hub">
        <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(280px,1fr));gap:20px;max-width:1200px;margin:30px auto">
          ${canCreate ? `
          <div class="card zyv-hub-card" onclick="Rasxot.showNew()" style="cursor:pointer;padding:28px;text-align:center;transition:all 0.2s">
            <div style="font-size:56px;margin-bottom:10px">📤</div>
            <div style="font-size:20px;font-weight:700;margin-bottom:8px">${__('Yangi Rasxot')}</div>
            <div style="color:var(--text-secondary);font-size:13px">${__("Brigadaga material berish so'rovi")}</div>
            <button class="btn btn-primary" style="margin-top:16px;width:100%">➕ ${__('YARATISH')}</button>
          </div>` : ''}
          ${canApprove ? `
          <div class="card zyv-hub-card" onclick="Rasxot.showList('pending')" style="cursor:pointer;padding:28px;text-align:center;transition:all 0.2s;border:2px solid var(--orange)">
            <div style="font-size:56px;margin-bottom:10px">⏳</div>
            <div style="font-size:20px;font-weight:700;margin-bottom:8px">${__('Tasdiqlash kutilmoqda')}</div>
            <div style="color:var(--text-secondary);font-size:13px">${__('Prorab tekshirishi kerak')}</div>
            <div style="margin-top:14px">
              <span style="background:#f59e0b22;color:#f59e0b;padding:6px 16px;border-radius:8px;font-size:16px;font-weight:700">${pending.length} ${__('ta')}</span>
            </div>
          </div>` : ''}
          <div class="card zyv-hub-card" onclick="Rasxot.showList('all')" style="cursor:pointer;padding:28px;text-align:center;transition:all 0.2s">
            <div style="font-size:56px;margin-bottom:10px">📋</div>
            <div style="font-size:20px;font-weight:700;margin-bottom:8px">${__('Barcha rasxotlar')}</div>
            <div style="color:var(--text-secondary);font-size:13px">${__('Tarix va holat')}</div>
            <div style="margin-top:14px;display:flex;justify-content:center;gap:6px;flex-wrap:wrap">
              <span style="background:#f59e0b22;color:#f59e0b;padding:4px 10px;border-radius:8px;font-size:12px;font-weight:600">⏳ ${pending.length}</span>
              <span style="background:#10b98122;color:#10b981;padding:4px 10px;border-radius:8px;font-size:12px;font-weight:600">✅ ${approved.length}</span>
              <span style="background:#ef444422;color:#ef4444;padding:4px 10px;border-radius:8px;font-size:12px;font-weight:600">❌ ${rejected.length}</span>
            </div>
          </div>
          <div class="card zyv-hub-card" onclick="Rasxot.showIshchilar()" style="cursor:pointer;padding:28px;text-align:center;transition:all 0.2s">
            <div style="font-size:56px;margin-bottom:10px">👤</div>
            <div style="font-size:20px;font-weight:700;margin-bottom:8px">${__('Ishchilar')}</div>
            <div style="color:var(--text-secondary);font-size:13px">${__('Xodimlar va abyomchilar')}</div>
            <button class="btn btn-outline" style="margin-top:16px;width:100%">👤 ${__('BOSHQARISH')}</button>
          </div>
          <div class="card zyv-hub-card" onclick="Rasxot.showHisobot()" style="cursor:pointer;padding:28px;text-align:center;transition:all 0.2s">
            <div style="font-size:56px;margin-bottom:10px">📊</div>
            <div style="font-size:20px;font-weight:700;margin-bottom:8px">${__('Brigadalar hisoboti')}</div>
            <div style="color:var(--text-secondary);font-size:13px">${__('Kim qancha material oldi')}</div>
            <button class="btn btn-outline" style="margin-top:16px;width:100%;border-color:var(--accent)">📊 ${__("KO'RISH")}</button>
          </div>
          <div class="card zyv-hub-card" onclick="Rasxot.showBloklar()" style="cursor:pointer;padding:28px;text-align:center;transition:all 0.2s">
            <div style="font-size:56px;margin-bottom:10px">🏢</div>
            <div style="font-size:20px;font-weight:700;margin-bottom:8px">${__('Bloklar')}</div>
            <div style="color:var(--text-secondary);font-size:13px">${__('Bino qavatlari bo\'yicha hisobot')}</div>
            <button class="btn btn-outline" style="margin-top:16px;width:100%;border-color:#8b5cf6">🏢 ${__("KO'RISH")}</button>
          </div>
          <div class="card zyv-hub-card" onclick="Rasxot.showIshHaqi()" style="cursor:pointer;padding:28px;text-align:center;transition:all 0.2s">
            <div style="font-size:56px;margin-bottom:10px">💵</div>
            <div style="font-size:20px;font-weight:700;margin-bottom:8px">${__('Ish haqi / Avans')}</div>
            <div style="color:var(--text-secondary);font-size:13px">${__('Ishchilarga to\'lovlar')}</div>
            <button class="btn btn-outline" style="margin-top:16px;width:100%;border-color:#10b981">💵 ${__("KO'RISH")}</button>
          </div>
          ${canProrab ? `
          <div class="card zyv-hub-card" onclick="Rasxot.showAbyomList()" style="cursor:pointer;padding:28px;text-align:center;transition:all 0.2s;border:2px solid #f59e0b">
            <div style="font-size:56px;margin-bottom:10px">📋</div>
            <div style="font-size:20px;font-weight:700;margin-bottom:8px">${__('Abyom tasdiqlash')}</div>
            <div style="color:var(--text-secondary);font-size:13px">${__('Brigadorlar dalolatnomasi')}</div>
            <button class="btn btn-outline" style="margin-top:16px;width:100%;border-color:#f59e0b">📋 ${__("KO'RISH")}</button>
          </div>` : ''}
          ${canKassa ? `
          <div class="card zyv-hub-card" onclick="Rasxot.showKassa()" style="cursor:pointer;padding:28px;text-align:center;transition:all 0.2s;border:2px solid #059669">
            <div style="font-size:56px;margin-bottom:10px">💰</div>
            <div style="font-size:20px;font-weight:700;margin-bottom:8px">${__('Kassa')}</div>
            <div style="color:var(--text-secondary);font-size:13px">${__('Abyom to\'lovlari (QR)')}</div>
            <button class="btn btn-outline" style="margin-top:16px;width:100%;border-color:#059669">💰 ${__("KO'RISH")}</button>
          </div>` : ''}
        </div>
      </div>
      <div id="rxr-view-new" style="display:none"></div>
      <div id="rxr-view-list" style="display:none"></div>
      <div id="rxr-view-brigades" style="display:none"></div>
      <div id="rxr-view-hisobot" style="display:none"></div>
      <div id="rxr-view-bloklar" style="display:none"></div>
      <div id="rxr-view-ishhaqi" style="display:none"></div>
      <div id="rxr-view-abyom" style="display:none"></div>
      <div id="rxr-view-kassa" style="display:none"></div>
      <div id="rxr-view-ishchilar" style="display:none"></div>
    `;
    if (typeof App !== 'undefined') setTimeout(() => App.translateAllText(), 0);
  },

  // ── NEW RASXOT ──
  showNew() {
    this._hideAll(); document.getElementById('rxr-view-new').style.display = '';
    this.rowId = 0;
    const obyektlar = (App.data.obyektlar || []).filter(o => o !== 'Barchasi');
    const brigOpts = this.brigades.map(b => `<option value="${this.esc(b.id)}" data-name="${this.esc(b.name)}">${this.esc(b.name)}</option>`).join('');
    const obyektOpts = obyektlar.map(o => `<option value="${this.esc(o)}">${this.esc(o)}</option>`).join('');

    document.getElementById('rxr-view-new').innerHTML = `
      <div style="display:flex;align-items:center;gap:12px;margin-bottom:16px">
        <button class="btn btn-outline btn-sm" onclick="Rasxot.render()">← Orqaga</button>
        <h2 style="margin:0;font-size:18px">📤 Yangi Rasxot yaratish</h2>
      </div>
      <div class="form-card" style="max-width:800px">
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:16px;margin-bottom:16px;padding-bottom:16px;border-bottom:1px solid var(--border)">
          <div>
            <div class="f-label">Brigada / Ishchi</div>
            <select class="f-select" id="rxr-brigada" style="margin-bottom:0">
              <option value="">— Tanlang —</option>
              ${brigOpts}
            </select>
            <input class="f-input" id="rxr-brigada-name" placeholder="Yoki yangi nom..." style="margin-top:8px;font-size:12px">
          </div>
          <div>
            <div class="f-label">Obyekt</div>
            <select class="f-select" id="rxr-obyekt" onchange="Rasxot.onObyektChange()" style="margin-bottom:0">${obyektOpts}</select>
          </div>
        </div>
        <div id="rxr-quruvchi-fields" style="display:none;margin-bottom:16px;padding-bottom:16px;border-bottom:1px solid var(--border)">
          <div class="f-label" style="margin-bottom:8px">📍 Qurilish joyi (ixtiyoriy)</div>
          <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px">
            <div>
              <div class="f-label" style="font-size:11px">Blok</div>
              <select class="f-select" id="rxr-blok" onchange="Rasxot.onBlokChange()" style="margin-bottom:0">
                <option value="">— Tanlang —</option>
              </select>
            </div>
            <div>
              <div class="f-label" style="font-size:11px">Qavat</div>
              <select class="f-select" id="rxr-qavat" style="margin-bottom:0">
                <option value="">— Tanlang —</option>
              </select>
            </div>
          </div>
        </div>
        <div class="f-label" style="margin-bottom:12px">Mahsulotlar</div>
        <div id="rxr-rows"></div>
        <button class="btn btn-outline btn-sm mb-16" onclick="Rasxot.addRow()">+ Mahsulot qo'shish</button>
        <div class="f-label">Izoh</div>
        <input class="f-input" id="rxr-izoh" placeholder="Ixtiyoriy...">
        <button class="btn btn-primary btn-full" onclick="Rasxot.submitNew()">📤 RASXOT YUBORISH</button>
        <div class="success-msg" id="rxr-msg"></div>
      </div>
    `;
    this.addRow();
    this.onObyektChange();
    if (typeof App !== 'undefined') setTimeout(() => App.translateAllText(), 0);
  },

  addRow() {
    const c = document.getElementById('rxr-rows'); if (!c) return;
    const rid = 'rr-' + (++this.rowId);
    const div = document.createElement('div');
    div.className = 'dynamic-row'; div.id = rid;
    div.style.cssText = 'display:grid;grid-template-columns:2fr 80px 100px auto;gap:8px;margin-bottom:8px;align-items:end';
    div.innerHTML = `
      <div style="position:relative">
        <div class="f-label">Mahsulot</div>
        <input class="f-input prod-name" placeholder="Qidirish..." autocomplete="off" list="products-list" style="margin-bottom:0">
      </div>
      <div><div class="f-label">O'lchov</div><input class="f-input prod-unit" readonly style="margin-bottom:0;background:rgba(31,41,55,0.4)"></div>
      <div><div class="f-label">Miqdor</div><input class="f-input prod-qty" type="text" inputmode="decimal" placeholder="0" style="margin-bottom:0" oninput="App.onNumberInput(this)"></div>
      <div><div class="f-label">&nbsp;</div><button class="btn btn-red btn-sm" onclick="document.getElementById('${rid}').remove()" style="padding:10px 12px">✕</button></div>
    `;
    // Mahsulot tanlanganda o'lchov va qoldiqni ko'rsatish
    const nameInput = div.querySelector('.prod-name');
    nameInput.addEventListener('change', () => {
      const k = (App.data.katalog || []).find(p => p.nom === nameInput.value);
      if (k) div.querySelector('.prod-unit').value = k.olv || '';
    });
    c.appendChild(div);
  },

  updateQoldiq() { /* placeholder */ },

  async onObyektChange() {
    const obyekt = document.getElementById('rxr-obyekt')?.value || '';
    const fields = document.getElementById('rxr-quruvchi-fields');
    if (!fields) return;
    try {
      const res = await API.get('/api/settings/obyekt-config/' + encodeURIComponent(obyekt));
      const cfg = res?.data || {};
      const isQuruvchi = cfg.obyekt_type === 'quruvchi' || !cfg.obyekt_type;
      fields.style.display = isQuruvchi ? '' : 'none';
      if (isQuruvchi) {
        this._currentBlocks = (cfg.settings && cfg.settings.blocks) ? cfg.settings.blocks : [];
        this._renderBlokSelect();
      }
    } catch (e) {
      fields.style.display = '';
      this._currentBlocks = [];
      this._renderBlokSelect();
    }
  },

  _renderBlokSelect() {
    const blokSel = document.getElementById('rxr-blok');
    if (!blokSel) return;
    blokSel.innerHTML = '<option value="">— Tanlang —</option>' +
      (this._currentBlocks || []).map(b => `<option value="${this.esc(b.name)}">${this.esc(b.name)}</option>`).join('');
    this.onBlokChange();
  },

  onBlokChange() {
    const blokVal = document.getElementById('rxr-blok')?.value || '';
    const qavatSel = document.getElementById('rxr-qavat');
    if (!qavatSel) return;
    const blok = (this._currentBlocks || []).find(b => b.name === blokVal);
    const etajlar = (blok && blok.etajlar) ? blok.etajlar : [];
    qavatSel.innerHTML = '<option value="">— Tanlang —</option>' +
      etajlar.map(e => `<option value="${this.esc(e)}">${this.esc(e)}</option>`).join('');
  },

  async submitNew() {
    const brigadaSelect = document.getElementById('rxr-brigada');
    let brigadaId = brigadaSelect?.value || '';
    const brigadaNameInput = document.getElementById('rxr-brigada-name')?.value.trim() || '';
    let brigadaName = brigadaNameInput;
    if (brigadaId && !brigadaName) {
      const opt = brigadaSelect.selectedOptions[0];
      brigadaName = opt?.dataset?.name || opt?.textContent || '';
    }
    if (!brigadaName && !brigadaId) { this.showMsg('Brigadani tanlang yoki nom kiriting!', 'err'); return; }

    // Yangi nom kiritilgan bo'lsa — avtomatik brigada yaratish
    if (brigadaNameInput && !brigadaId) {
      const existing = this.brigades.find(b => b.name.trim().toLowerCase() === brigadaNameInput.toLowerCase());
      if (existing) {
        brigadaId = existing.id;
        brigadaName = existing.name;
      } else {
        try {
          const obyektVal = document.getElementById('rxr-obyekt')?.value || '';
          const newBrg = await API.post('/api/rasxot/brigades', { name: brigadaNameInput, obyekt: obyektVal });
          if (newBrg.ok && newBrg.data) {
            brigadaId = newBrg.data.id;
            brigadaName = newBrg.data.name;
            this.brigades.push(newBrg.data);
          }
        } catch (e) { /* nom bilan davom etamiz */ }
      }
    }

    const obyekt = document.getElementById('rxr-obyekt')?.value || '';
    if (!obyekt) { this.showMsg('Obyektni tanlang!', 'err'); return; }

    const rows = Array.from(document.querySelectorAll('#rxr-rows .dynamic-row'));
    const items = [];
    for (const r of rows) {
      const nom = r.querySelector('.prod-name').value.trim();
      const qty = Number(r.querySelector('.prod-qty').value) || 0;
      const olv = r.querySelector('.prod-unit').value.trim();
      if (!nom) continue;
      if (qty <= 0) { this.showMsg(`"${nom}" miqdorini kiriting!`, 'err'); return; }
      items.push({ mahsulot: nom, miqdor: qty, olv });
    }
    if (!items.length) { this.showMsg('Kamida 1 mahsulot qo\'shing!', 'err'); return; }

    const izoh = document.getElementById('rxr-izoh')?.value.trim() || '';
    const blok = document.getElementById('rxr-blok')?.value || '';
    const qavat = document.getElementById('rxr-qavat')?.value || '';

    try {
      const res = await API.post('/api/rasxot', {
        brigada_id: brigadaId || undefined,
        brigada_name: brigadaName,
        obyekt, items, izoh,
        blok: blok || undefined,
        qavat: qavat || undefined
      });
      if (!res.ok) { this.showMsg(res.error || 'Xato!', 'err'); return; }
      const msg = res.autoApproved ? '✅ Rasxot yaratildi va avtomatik tasdiqlandi!' : '✅ Rasxot yaratildi! Prorab tasdiqlashini kuting.';
      this.showMsg(msg, 'ok');
      await this.load();
      setTimeout(() => this.render(), 1500);
    } catch (e) { this.showMsg('Server xato: ' + e.message, 'err'); }
  },

  showMsg(text, type) {
    const el = document.getElementById('rxr-msg');
    if (!el) return;
    el.textContent = text;
    el.style.color = type === 'err' ? 'var(--red)' : 'var(--green)';
    el.style.display = 'block';
    if (type === 'ok') setTimeout(() => { el.style.display = 'none'; }, 4000);
  },

  // ── LIST VIEW ──
  showList(filter) {
    this._hideAll(); document.getElementById('rxr-view-list').style.display = '';
    this._listFilter = filter || 'all';
    this.renderList();
  },

  renderList() {
    const c = document.getElementById('rxr-view-list'); if (!c) return;
    const filter = this._listFilter || 'all';
    let rows = this.data.slice();
    if (filter !== 'all') rows = rows.filter(r => r.status === filter);

    const user = App.currentUser || {};
    const isAdmin = ['admin','owner'].includes(user.role);
    const canApprove = isAdmin || App.canDoAction('rasxot_approve');

    const title = filter === 'pending' ? '⏳ Tasdiqlash kutilmoqda' : '📋 Barcha rasxotlar';

    c.innerHTML = `
      <div style="display:flex;align-items:center;gap:12px;margin-bottom:16px">
        <button class="btn btn-outline btn-sm" onclick="Rasxot.render()">← Orqaga</button>
        <h2 style="margin:0;font-size:18px">${title}</h2>
        <div style="margin-left:auto;display:flex;gap:8px">
          <select class="f-select" id="rxr-list-filter" onchange="Rasxot._listFilter=this.value;Rasxot.renderList()" style="margin-bottom:0;min-width:140px">
            <option value="all" ${filter==='all'?'selected':''}>Barchasi</option>
            <option value="pending" ${filter==='pending'?'selected':''}>⏳ Pending</option>
            <option value="approved" ${filter==='approved'?'selected':''}>✅ Approved</option>
            <option value="rejected" ${filter==='rejected'?'selected':''}>❌ Rejected</option>
          </select>
          <button class="btn btn-outline btn-sm" onclick="Rasxot.load().then(()=>Rasxot.renderList())">🔄</button>
        </div>
      </div>
      ${!rows.length ? '<div class="card"><div class="empty-state"><div class="empty-state-icon">📤</div><div class="empty-state-text">Rasxotlar yo\'q</div></div></div>' : ''}
      <div style="display:flex;flex-direction:column;gap:12px">
        ${rows.map(r => this.renderCard(r, canApprove)).join('')}
      </div>
    `;
    if (typeof App !== 'undefined') setTimeout(() => App.translateAllText(), 0);
  },

  renderCard(r, canApprove) {
    const items = (Array.isArray(r.items) ? r.items : JSON.parse(r.items || '[]'));
    const locationStr = [r.blok, r.qavat].filter(Boolean).join(' / ');
    const statusBadge = r.status === 'approved'
      ? '<span style="background:#10b98122;color:#10b981;padding:4px 12px;border-radius:8px;font-size:12px;font-weight:600">✅ Tasdiqlangan</span>'
      : r.status === 'rejected'
      ? '<span style="background:#ef444422;color:#ef4444;padding:4px 12px;border-radius:8px;font-size:12px;font-weight:600">❌ Rad etilgan</span>'
      : '<span style="background:#f59e0b22;color:#f59e0b;padding:4px 12px;border-radius:8px;font-size:12px;font-weight:600">⏳ Kutilmoqda</span>';

    const itemsHtml = items.map((it, i) =>
      `<div style="display:flex;justify-content:space-between;padding:6px 0;${i>0?'border-top:1px solid var(--border)':''}">
        <span><b>${this.esc(it.mahsulot)}</b> <span style="color:var(--text-muted)">${this.esc(it.olv||'')}</span></span>
        <span class="mono" style="font-weight:600">${it.miqdor}</span>
      </div>`
    ).join('');

    const actions = r.status === 'pending' && canApprove ? `
      <div style="display:flex;gap:8px;margin-top:12px;padding-top:12px;border-top:1px solid var(--border)">
        <button class="btn btn-green btn-sm" onclick="Rasxot.approve('${r.id}')" style="flex:1">✅ Tasdiqlash</button>
        <button class="btn btn-red btn-sm" onclick="Rasxot.reject('${r.id}')" style="flex:1">❌ Rad etish</button>
      </div>` : '';

    const rejectInfo = r.reject_reason ? `<div style="margin-top:8px;padding:8px;background:rgba(239,68,68,0.08);border-radius:8px;font-size:12px;color:var(--red)">Sabab: ${this.esc(r.reject_reason)}</div>` : '';

    return `
      <div class="card" style="padding:16px">
        <div style="display:flex;justify-content:space-between;align-items:flex-start;margin-bottom:12px">
          <div>
            <div style="font-size:16px;font-weight:700">👷 ${this.esc(r.brigada_name || '—')}</div>
            <div style="font-size:12px;color:var(--text-muted)">${this.esc(r.obyekt||'')} • ${this.esc(r.id)} • ${new Date(r.created_at).toLocaleDateString('uz-UZ')}</div>
            ${locationStr ? `<div style="font-size:11px;color:var(--accent);margin-top:3px"><span style="background:var(--bg-secondary);padding:2px 8px;border-radius:6px;font-weight:600">📁 ${locationStr}</span></div>` : ''}
            ${r.skladchi_login ? `<div style="font-size:11px;color:var(--text-secondary)">Skladchi: ${this.esc(r.skladchi_login)}</div>` : ''}
            ${r.prorab_login ? `<div style="font-size:11px;color:var(--accent-light)">Prorab: ${this.esc(r.prorab_login)}</div>` : ''}
          </div>
          ${statusBadge}
        </div>
        <div style="background:var(--bg-secondary);border-radius:8px;padding:10px 12px">${itemsHtml}</div>
        ${r.izoh ? `<div style="margin-top:8px;font-size:12px;color:var(--text-secondary)">💬 ${this.esc(r.izoh)}</div>` : ''}
        ${rejectInfo}
        ${actions}
      </div>
    `;
  },

  async approve(id) {
    const rxr = this.data.find(r => r.id === id);
    let ishTurlari = [];
    try {
      const it = await API.get('/api/pto/ish-turlari');
      ishTurlari = (it?.ok && Array.isArray(it.data)) ? it.data.filter(x => x.active) : [];
    } catch(_) {}

    const existing = rxr?.ish_turi || '';
    await new Promise((resolve) => {
      const opts = ishTurlari.map(it => `<option value="${this.esc(it.nom)}" ${it.nom===existing?'selected':''}>${this.esc(it.nom)}</option>`).join('');
      const modal = document.createElement('div');
      modal.style.cssText = 'position:fixed;inset:0;background:rgba(0,0,0,0.6);z-index:10010;display:flex;align-items:center;justify-content:center;padding:20px';
      modal.innerHTML = `
        <div style="background:var(--bg-card);border:1px solid var(--border);border-radius:14px;max-width:420px;width:100%;padding:24px">
          <h3 style="margin:0 0 16px;font-size:17px;font-weight:700">✅ Rasxotni tasdiqlash</h3>
          <div style="font-size:13px;color:var(--text-muted);margin-bottom:14px">Tasdiqlangach jurnal'ga Chiqim yoziladi.</div>
          ${ishTurlari.length ? `
            <div style="margin-bottom:16px">
              <div class="f-label" style="margin-bottom:6px">Ish turi (maqsad)</div>
              <select class="f-select" id="rxr-approve-ish-turi" style="margin:0">
                <option value="">— Tanlang (ixtiyoriy) —</option>${opts}
              </select>
            </div>` : ''}
          <div style="display:flex;gap:10px;margin-top:4px">
            <button class="btn btn-green" style="flex:1" id="rxr-approve-ok-btn">✅ Tasdiqlash</button>
            <button class="btn btn-outline" style="flex:1" id="rxr-approve-cancel-btn">Bekor</button>
          </div>
        </div>`;
      document.body.appendChild(modal);
      document.getElementById('rxr-approve-ok-btn').onclick = async () => {
        const ish_turi = document.getElementById('rxr-approve-ish-turi')?.value || '';
        modal.remove();
        try {
          const res = await API.post('/api/rasxot/' + id + '/approve', { ish_turi: ish_turi || undefined });
          if (!res.ok) { alert(res.error || 'Xato!'); resolve(); return; }
          if (res.waitingPto) { alert('⏳ Tasdiqlandi, PTO tasdiqini kutmoqda.'); }
          else { alert(__('✅ Tasdiqlandi! Jurnal\'ga yozildi.')); }
          await this.load(); this.renderList();
          if (App.loadData) App.loadData();
        } catch (e) { alert('Xato: ' + e.message); }
        resolve();
      };
      document.getElementById('rxr-approve-cancel-btn').onclick = () => { modal.remove(); resolve(); };
    });
  },

  async reject(id) {
    const reason = prompt(__('Rad etish sababini kiriting:'));
    if (reason === null) return;
    try {
      const res = await API.post('/api/rasxot/' + id + '/reject', { reason });
      if (!res.ok) { alert(res.error || 'Xato!'); return; }
      alert(__('❌ Rasxot rad etildi.'));
      await this.load();
      this.renderList();
    } catch (e) { alert('Xato: ' + e.message); }
  },

  // ── BRIGADES ──
  showBrigades() {
    this._hideAll(); document.getElementById('rxr-view-brigades').style.display = '';
    this.renderBrigades();
  },

  renderBrigades() {
    const c = document.getElementById('rxr-view-brigades'); if (!c) return;
    c.innerHTML = `
      <div style="display:flex;align-items:center;gap:12px;margin-bottom:16px">
        <button class="btn btn-outline btn-sm" onclick="Rasxot.render()">← Orqaga</button>
        <h2 style="margin:0;font-size:18px">👷 Brigadalar</h2>
        <button class="btn btn-primary btn-sm" style="margin-left:auto" onclick="Rasxot.showAddBrigade()">+ Yangi brigada</button>
      </div>
      <div id="rxr-add-brigade" style="display:none" class="card mb-16">
        <div style="padding:14px 16px 0;font-size:13px;font-weight:600;color:var(--text-secondary)" id="rxr-brg-form-title">➕ Yangi brigada</div>
        <div style="display:grid;grid-template-columns:1fr 1fr 1fr;gap:12px;padding:12px 16px">
          <div><div class="f-label">Nomi</div><input class="f-input" id="rxr-brg-name" placeholder="Brigada nomi" style="margin-bottom:0"></div>
          <div><div class="f-label">Telefon</div><input class="f-input" id="rxr-brg-phone" placeholder="+998..." style="margin-bottom:0"></div>
          <div><div class="f-label">Izoh</div><input class="f-input" id="rxr-brg-izoh" placeholder="Ixtiyoriy" style="margin-bottom:0"></div>
        </div>
        <div style="display:flex;gap:8px;padding:0 16px 14px">
          <button class="btn btn-primary btn-sm" onclick="Rasxot.saveBrigade()">💾 Saqlash</button>
          <button class="btn btn-outline btn-sm" onclick="Rasxot.cancelBrigadeForm()">Bekor</button>
        </div>
      </div>
      <div class="card">
        <div class="table-wrap">
          <table><thead><tr><th>#</th><th>Nomi</th><th>Telefon</th><th>Izoh</th><th>Amal</th></tr></thead>
          <tbody>
            ${!this.brigades.length ? '<tr><td colspan="5" class="empty-state"><div class="empty-state-text">Brigadalar yo\'q</div></td></tr>' : ''}
            ${this.brigades.map((b, i) => `
              <tr>
                <td>${i+1}</td>
                <td><b>${this.esc(b.name)}</b></td>
                <td>${this.esc(b.phone||'—')}</td>
                <td style="font-size:12px;color:var(--text-secondary)">${this.esc(b.izoh||'—')}</td>
                <td style="display:flex;gap:6px">
                  <button class="btn btn-sm btn-outline" style="color:#8b5cf6;border-color:#8b5cf6" title="Abyom havolasi" onclick="Rasxot.showBrigadeLink('${b.id}')">🔗</button>
                  <button class="btn btn-sm btn-outline" onclick="Rasxot.editBrigade('${b.id}')">✏️</button>
                  <button class="btn btn-sm btn-outline" style="color:var(--red);border-color:var(--red)" onclick="Rasxot.deleteBrigade('${b.id}','${this.esc(b.name)}')">🗑</button>
                </td>
              </tr>
            `).join('')}
          </tbody></table>
        </div>
      </div>
    `;
    if (typeof App !== 'undefined') setTimeout(() => App.translateAllText(), 0);
  },

  showAddBrigade() {
    this._editBrigadeId = null;
    const el = document.getElementById('rxr-add-brigade');
    if (!el) return;
    el.style.display = 'block';
    ['rxr-brg-name', 'rxr-brg-phone', 'rxr-brg-izoh'].forEach(id => {
      const f = document.getElementById(id);
      if (f) f.value = '';
    });
    const btn = el.querySelector('button.btn-primary');
    if (btn) btn.textContent = '💾 Saqlash';
    const titleEl = document.getElementById('rxr-brg-form-title');
    if (titleEl) titleEl.textContent = '➕ Yangi brigada';
    el.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  },

  cancelBrigadeForm() {
    this._editBrigadeId = null;
    const el = document.getElementById('rxr-add-brigade');
    if (el) el.style.display = 'none';
  },

  editBrigade(id) {
    const b = this.brigades.find(x => x.id === id);
    if (!b) return;
    this._editBrigadeId = id;
    const el = document.getElementById('rxr-add-brigade');
    if (!el) return;
    el.style.display = 'block';
    const nameEl = document.getElementById('rxr-brg-name');
    const phoneEl = document.getElementById('rxr-brg-phone');
    const izohEl = document.getElementById('rxr-brg-izoh');
    if (nameEl) nameEl.value = b.name || '';
    if (phoneEl) phoneEl.value = b.phone || '';
    if (izohEl) izohEl.value = b.izoh || '';
    const btn = el.querySelector('button.btn-primary');
    if (btn) btn.textContent = '✏️ Yangilash';
    const titleEl = document.getElementById('rxr-brg-form-title');
    if (titleEl) titleEl.textContent = `✏️ Tahrirlash: ${b.name}`;
    el.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  },

  async saveBrigade() {
    const name = document.getElementById('rxr-brg-name')?.value.trim();
    if (!name) { alert('Nom kerak!'); return; }
    const phone = document.getElementById('rxr-brg-phone')?.value.trim() || '';
    const izoh = document.getElementById('rxr-brg-izoh')?.value.trim() || '';
    const editId = this._editBrigadeId;
    try {
      let res;
      if (editId) {
        res = await API.put('/api/rasxot/brigades/' + editId, { name, phone, izoh });
      } else {
        res = await API.post('/api/rasxot/brigades', { name, phone, izoh });
      }
      if (!res.ok) { alert(res.error || 'Xato!'); return; }
      this._editBrigadeId = null;
      const formEl = document.getElementById('rxr-add-brigade');
      if (formEl) formEl.style.display = 'none';
      await this.load();
      this.renderBrigades();
    } catch (e) { alert('Xato: ' + e.message); }
  },

  async showBrigadeLink(id) {
    const b = this.brigades.find(x => x.id === id);
    let token = b && b.token;
    if (!token) {
      try {
        const res = await API.post('/api/rasxot/brigades/' + id + '/token', {});
        if (res.ok) { token = res.token; if (b) b.token = token; }
      } catch(e) {}
    }
    if (!token) { alert('Havola yaratib bo\'lmadi'); return; }
    const url = location.origin + '/abyom/' + token;
    try { await navigator.clipboard.writeText(url); } catch(e) {}
    prompt('📋 Abyomchi havolasi (nusxa olindi — brigadorga yuboring):', url);
  },

  async deleteBrigade(id, name) {
    if (!confirm(`"${name}" brigadasini o'chirmoqchimisiz?`)) return;
    try {
      const res = await API.del('/api/rasxot/brigades/' + id);
      if (!res.ok) { alert(res.error || 'Xato!'); return; }
      await this.load();
      this.renderBrigades();
    } catch (e) { alert('Xato: ' + e.message); }
  },

  // ── HISOBOT ──
  async showHisobot() {
    this._hideAll();
    document.getElementById('rxr-view-hisobot').style.display = '';
    // Eng yangi rasxot + jurnal + to'lovlarni yuklaymiz
    try {
      const [rRes, jRes] = await Promise.all([
        API.get('/api/rasxot'),
        API.get('/api/journal')
      ]);
      if (rRes?.ok && rRes.data) this.data = rRes.data;
      if (jRes?.ok && jRes.data) App.data.jurnal = jRes.data;
    } catch(e) {}
    await this._loadPayments();
    this.renderHisobot();
  },

  renderHisobot() {
    const c = document.getElementById('rxr-view-hisobot');
    if (!c) return;

    const obyektlar = ['', ...(App.data.obyektlar || []).filter(o => o !== 'Barchasi')];
    const chiqim    = this._chiqimRows(true);
    const brigList  = [...new Set(chiqim.map(r => r.brigada).filter(Boolean))].sort();
    const bloklar   = [...new Set(chiqim.map(r => r.blok).filter(Boolean))].sort();
    const qavatlar  = [...new Set(chiqim.map(r => r.qavat).filter(Boolean))].sort();

    const fObyekt  = document.getElementById('his-f-obyekt')?.value  || '';
    const fBrigada = document.getElementById('his-f-brigada')?.value || '';
    const fDan     = document.getElementById('his-f-dan')?.value     || '';
    const fGacha   = document.getElementById('his-f-gacha')?.value   || '';
    const fBlok    = document.getElementById('his-f-blok')?.value    || '';
    const fQavat   = document.getElementById('his-f-qavat')?.value   || '';

    c.innerHTML = `
      <div style="display:flex;align-items:center;gap:8px;margin-bottom:16px;flex-wrap:wrap">
        <button class="btn btn-outline btn-sm" onclick="Rasxot.render()">← Orqaga</button>
        <h2 style="margin:0;font-size:18px">📊 Brigadalar hisoboti</h2>
        <div style="margin-left:auto;display:flex;gap:6px">
          <button class="btn btn-outline btn-sm" onclick="Rasxot.load().then(()=>Rasxot.renderHisobot())">🔄 Yangilash</button>
          <button class="btn btn-outline btn-sm" style="color:#10b981;border-color:#10b981" onclick="Rasxot.exportHisobotXlsx()">📊 Excel</button>
          <button class="btn btn-outline btn-sm" onclick="Rasxot.printHisobot()">🖨️ Chop</button>
        </div>
      </div>
      <div class="card mb-16" style="padding:14px 16px">
        <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:10px">
          <div>
            <div class="f-label">📍 Obyekt</div>
            <select class="f-select" id="his-f-obyekt" onchange="Rasxot._applyHisobotFilter()" style="margin-bottom:0">
              ${obyektlar.map(o => `<option value="${this.esc(o)}" ${o===fObyekt?'selected':''}>${o||'— Barchasi —'}</option>`).join('')}
            </select>
          </div>
          <div>
            <div class="f-label">👷 Brigada</div>
            <select class="f-select" id="his-f-brigada" onchange="Rasxot._applyHisobotFilter()" style="margin-bottom:0">
              <option value="">— Barchasi —</option>
              ${brigList.map(b => `<option value="${this.esc(b)}" ${b===fBrigada?'selected':''}>${this.esc(b)}</option>`).join('')}
            </select>
          </div>
          <div>
            <div class="f-label">📁 Blok</div>
            <select class="f-select" id="his-f-blok" onchange="Rasxot._applyHisobotFilter()" style="margin-bottom:0">
              <option value="">— Barchasi —</option>
              ${bloklar.map(b => `<option value="${this.esc(b)}" ${b===fBlok?'selected':''}>${this.esc(b)}</option>`).join('')}
            </select>
          </div>
          <div>
            <div class="f-label">📄 Qavat</div>
            <select class="f-select" id="his-f-qavat" onchange="Rasxot._applyHisobotFilter()" style="margin-bottom:0">
              <option value="">— Barchasi —</option>
              ${qavatlar.map(q => `<option value="${this.esc(q)}" ${q===fQavat?'selected':''}>${this.esc(q)}</option>`).join('')}
            </select>
          </div>
          <div>
            <div class="f-label">📅 Sana: dan</div>
            <input class="f-input" type="date" id="his-f-dan" value="${fDan}" onchange="Rasxot._applyHisobotFilter()" style="margin-bottom:0">
          </div>
          <div>
            <div class="f-label">📅 Sana: gacha</div>
            <input class="f-input" type="date" id="his-f-gacha" value="${fGacha}" onchange="Rasxot._applyHisobotFilter()" style="margin-bottom:0">
          </div>
        </div>
      </div>
      <div id="his-result"></div>
    `;
    this._applyHisobotFilter();
    if (typeof App !== 'undefined') setTimeout(() => App.translateAllText(), 0);
  },

  _applyHisobotFilter() {
    const fObyekt  = document.getElementById('his-f-obyekt')?.value  || '';
    const fBrigada = document.getElementById('his-f-brigada')?.value || '';
    const fDan     = document.getElementById('his-f-dan')?.value     || '';
    const fGacha   = document.getElementById('his-f-gacha')?.value   || '';
    const fBlok    = document.getElementById('his-f-blok')?.value    || '';
    const fQavat   = document.getElementById('his-f-qavat')?.value   || '';
    const out      = document.getElementById('his-result');
    if (!out) return;

    // Manba: jurnal Chiqim (rasxot) yozuvlari — yagona haqiqat
    let rows = this._chiqimRows(true);
    if (fObyekt)   rows = rows.filter(r => r.obyekt === fObyekt);
    if (fBrigada)  rows = rows.filter(r => r.brigada === fBrigada);
    if (fBlok)     rows = rows.filter(r => r.blok === fBlok);
    if (fQavat)    rows = rows.filter(r => r.qavat === fQavat);
    if (fDan)      rows = rows.filter(r => r.sana && r.sana >= fDan);
    if (fGacha)    rows = rows.filter(r => r.sana && r.sana <= fGacha);

    if (!rows.length) {
      out.innerHTML = `<div class="card"><div class="empty-state"><div class="empty-state-icon">📊</div><div class="empty-state-text">Ushbu filter bo'yicha ma'lumot yo'q</div></div></div>`;
      return;
    }

    // Brigada bo'yicha agregatsiya — har bir blok/qavat alohida guruh
    const brigMap = {};
    for (const r of rows) {
      const key = r.brigada || '(Noma\'lum)';
      if (!brigMap[key]) brigMap[key] = { name: key, obyektlar: new Set(), rasxotIds: new Set(), oxirgi: '', lokGroups: {} };
      const b = brigMap[key];
      if (r.rid) b.rasxotIds.add(r.rid);
      if (r.obyekt) b.obyektlar.add(r.obyekt);
      if (!b.oxirgi || r.sana > b.oxirgi) b.oxirgi = r.sana;

      const lokKey = [r.blok, r.qavat].filter(Boolean).join(' / ') || '—';
      if (!b.lokGroups[lokKey]) b.lokGroups[lokKey] = { label: lokKey, hasLok: !!(r.blok || r.qavat), mahsulotlar: {}, rasxotIds: new Set() };
      const lg = b.lokGroups[lokKey];
      if (r.rid) lg.rasxotIds.add(r.rid);
      const nom = r.mahsulot || ''; if (!nom) continue;
      if (!lg.mahsulotlar[nom]) lg.mahsulotlar[nom] = { miqdor: 0, olv: r.olv || '', summa: 0 };
      lg.mahsulotlar[nom].miqdor += r.miqdor;
      lg.mahsulotlar[nom].summa  += r.summa;
    }
    // count larni hisoblaymiz
    for (const b of Object.values(brigMap)) {
      b.rasxotlar = b.rasxotIds.size || 0;
      for (const lg of Object.values(b.lokGroups)) lg.count = lg.rasxotIds.size || 0;
    }

    const brigList = Object.values(brigMap).sort((a, b) => b.rasxotlar - a.rasxotlar);

    // Brigada bo'yicha berilgan ish haqi / avans
    const payMap = {}; // name -> { oylik, avans }
    for (const p of (this._payments || [])) {
      const nm = p.brigada_name || '';
      if (!nm) continue;
      if (!payMap[nm]) payMap[nm] = { oylik: 0, avans: 0 };
      if (p.tur === 'oylik') payMap[nm].oylik += Number(p.summa) || 0;
      else payMap[nm].avans += Number(p.summa) || 0;
    }

    out.innerHTML = `
      <div style="display:flex;flex-direction:column;gap:12px">
        ${brigList.map((b, bi) => {
          const obyektStr = [...b.obyektlar].join(', ');
          const pay = payMap[b.name] || { oylik: 0, avans: 0 };
          const payJami = pay.oylik + pay.avans;
          // Guruhlarni: avval blok/qavat borlar, keyin yo'qlar
          const lokGroups = Object.values(b.lokGroups)
            .sort((a, z) => (z.hasLok ? 1 : 0) - (a.hasLok ? 1 : 0) || a.label.localeCompare(z.label));

          const detailHtml = lokGroups.map(grp => {
            const mahList = Object.entries(grp.mahsulotlar).sort((a,c) => c[1].miqdor - a[1].miqdor);
            return `
              <div style="margin-bottom:14px">
                <div style="display:inline-flex;align-items:center;gap:6px;margin-bottom:8px;padding:4px 10px;border-radius:6px;font-size:12px;font-weight:700;${grp.hasLok ? 'background:var(--bg-secondary);color:var(--accent);border:1px solid var(--border)' : 'color:var(--text-muted)'}">
                  ${grp.hasLok ? '📁' : '📦'} ${this.esc(grp.label)}
                  <span style="font-weight:400;font-size:11px;color:var(--text-muted)">${grp.count} rasxot</span>
                </div>
                <div class="table-wrap">
                  <table>
                    <thead><tr><th>#</th><th>Mahsulot</th><th>O'lchov</th><th>Jami miqdor</th><th>Jami summa</th></tr></thead>
                    <tbody>
                      ${mahList.map(([nom, v], i) => `
                        <tr>
                          <td style="color:var(--text-muted)">${i+1}</td>
                          <td><b>${this.esc(nom)}</b></td>
                          <td style="color:var(--text-muted)">${this.esc(v.olv)}</td>
                          <td class="mono" style="font-weight:700;color:var(--accent)">${v.miqdor}</td>
                          <td class="mono" style="font-weight:600;color:var(--green)">${v.summa ? (Number(v.summa).toLocaleString() + ' so\'m') : '—'}</td>
                        </tr>
                      `).join('')}
                    </tbody>
                  </table>
                </div>
              </div>`;
          }).join('');

          return `
          <div class="card" style="padding:0;overflow:hidden">
            <div style="display:flex;align-items:center;justify-content:space-between;padding:14px 16px;cursor:pointer;background:var(--bg-secondary)" onclick="Rasxot._toggleHisRow(${bi})">
              <div>
                <div style="font-size:15px;font-weight:700">👷 ${this.esc(b.name)}</div>
                <div style="font-size:11px;color:var(--text-muted);margin-top:2px">
                  📍 ${this.esc(obyektStr||'—')} &nbsp;·&nbsp; 🗓 ${this.esc(b.oxirgi||'—')}
                </div>
              </div>
              <div style="display:flex;align-items:center;gap:10px">
                ${payJami ? `<span style="background:#10b98122;color:#10b981;padding:4px 12px;border-radius:8px;font-size:13px;font-weight:700" title="Berilgan ish haqi + avans">💵 ${Math.round(payJami).toLocaleString('uz-UZ')}</span>` : ''}
                <span style="background:var(--accent-light-bg,#3b82f622);color:var(--accent);padding:4px 12px;border-radius:8px;font-size:13px;font-weight:700">${b.rasxotlar} rasxot</span>
                <span id="his-arrow-${bi}" style="font-size:12px;color:var(--text-muted);transition:transform .2s">▼</span>
              </div>
            </div>
            <div id="his-row-${bi}" style="display:none;padding:14px 16px;border-top:1px solid var(--border)">
              ${payJami ? `
                <div style="display:flex;gap:10px;flex-wrap:wrap;margin-bottom:14px">
                  <div style="flex:1;min-width:140px;background:#6366f111;border:1px solid #6366f133;border-radius:8px;padding:10px 12px">
                    <div style="font-size:11px;color:var(--text-muted)">💼 Berilgan oylik</div>
                    <div style="font-size:16px;font-weight:700;color:#6366f1">${Math.round(pay.oylik).toLocaleString('uz-UZ')} so'm</div>
                  </div>
                  <div style="flex:1;min-width:140px;background:#f59e0b11;border:1px solid #f59e0b33;border-radius:8px;padding:10px 12px">
                    <div style="font-size:11px;color:var(--text-muted)">💸 Berilgan avans</div>
                    <div style="font-size:16px;font-weight:700;color:#f59e0b">${Math.round(pay.avans).toLocaleString('uz-UZ')} so'm</div>
                  </div>
                </div>` : ''}
              ${detailHtml}
            </div>
          </div>`;
        }).join('')}
      </div>
    `;
  },

  // Jurnal Chiqim yozuvlarini normallashtirilgan qatorlarga aylantirish (yagona manba)
  // onlyRasxot=true bo'lsa faqat rasxotdan kelgan chiqimlar (izoh "Rasxot..." yoki blok/qavat bor)
  _chiqimRows(onlyRasxot) {
    const J = App.data.jurnal || [];
    const kat = App.data.katalog || [];
    const olvOf = (nom) => { const k = kat.find(x => x.nom === nom); return k ? (k.olv || '') : ''; };
    // Kirim o'rtacha narxi (chiqim narxi 0 bo'lsa zaxira)
    const kAgg = {};
    for (const j of J) {
      if (j.tur !== 'Kirim') continue;
      const key = (j.mahsulot || '') + '||' + (j.obyekt || '');
      if (!kAgg[key]) kAgg[key] = { miqdor: 0, summa: 0 };
      kAgg[key].miqdor += Number(j.miqdor) || 0;
      kAgg[key].summa += Number(j.summa) || (Number(j.miqdor) * Number(j.narx)) || 0;
    }
    const avgK = (m, o) => { const k = kAgg[(m || '') + '||' + (o || '')]; return (k && k.miqdor > 0) ? k.summa / k.miqdor : 0; };

    const out = [];
    for (const j of J) {
      if (j.tur !== 'Chiqim') continue;
      const ridM = (j.izoh || '').match(/^Rasxot (\S+)/);
      const isRasxot = !!ridM || !!j.blok || !!j.qavat;
      if (onlyRasxot && !isRasxot) continue;
      // blok/qavat: ustundan, bo'lmasa izohdan
      let blok = j.blok || '', qavat = j.qavat || '';
      if (!blok && !qavat) {
        const m = (j.izoh || '').match(/Rasxot \S+ \| (.+)$/);
        if (m) { const p = m[1].split('/'); blok = (p[0] || '').trim(); qavat = (p[1] || '').trim(); }
      }
      let summa = Number(j.summa) > 0 ? Number(j.summa) : (Number(j.miqdor) * Number(j.narx));
      if (!summa) summa = (Number(j.miqdor) || 0) * avgK(j.mahsulot, j.obyekt);
      const sana = j.created_at ? String(j.created_at).slice(0, 10) : '';
      out.push({
        id: j.id,
        rid: ridM ? ridM[1] : (sana + '|' + (j.tomon || '') + '|' + blok + '|' + qavat),
        sana, created_at: j.created_at,
        brigada: j.tomon || '', obyekt: j.obyekt || '',
        blok, qavat,
        mahsulot: j.mahsulot || '', olv: olvOf(j.mahsulot),
        miqdor: Number(j.miqdor) || 0, narx: Number(j.narx) || 0, summa: summa || 0
      });
    }
    return out;
  },

  // Jurnal dan rasxot ID bo'yicha summa map ni quramiz
  _buildJurnalSummaMap(jurnal) {
    const J = jurnal || App.data.jurnal || [];

    // Kirim o'rtacha narxini mahsulot+obyekt bo'yicha hisoblaymiz (chiqim narxi 0 bo'lsa zaxira sifatida)
    const kirimAgg = {}; // "mahsulot||obyekt" -> { miqdor, summa }
    for (const j of J) {
      if (j.tur !== 'Kirim') continue;
      const key = (j.mahsulot || '') + '||' + (j.obyekt || '');
      if (!kirimAgg[key]) kirimAgg[key] = { miqdor: 0, summa: 0 };
      kirimAgg[key].miqdor += Number(j.miqdor) || 0;
      kirimAgg[key].summa += Number(j.summa) || (Number(j.miqdor) * Number(j.narx)) || 0;
    }
    const avgKirimNarx = (mahsulot, obyekt) => {
      const k = kirimAgg[(mahsulot || '') + '||' + (obyekt || '')];
      return (k && k.miqdor > 0) ? (k.summa / k.miqdor) : 0;
    };

    const map = {}; // { rasxotId: { mahsulotNom: totalSumma } }
    for (const j of J) {
      if (j.tur !== 'Chiqim') continue;
      const m = (j.izoh || '').match(/^Rasxot (\S+)/);
      if (!m) continue;
      const rid = m[1];
      if (!map[rid]) map[rid] = {};
      const nom = j.mahsulot || ''; if (!nom) continue;
      // 1) summa bor bo'lsa undan; 2) miqdor*narx; 3) kirim o'rtacha narxidan
      let summa = Number(j.summa) > 0 ? Number(j.summa) : (Number(j.miqdor) * Number(j.narx));
      if (!summa) summa = (Number(j.miqdor) || 0) * avgKirimNarx(nom, j.obyekt);
      map[rid][nom] = (map[rid][nom] || 0) + summa;
    }
    return map;
  },

  // Filtrlangan jurnal Chiqim qatorlari (export va print uchun)
  _getFilteredHisRows() {
    const fObyekt  = document.getElementById('his-f-obyekt')?.value  || '';
    const fBrigada = document.getElementById('his-f-brigada')?.value || '';
    const fDan     = document.getElementById('his-f-dan')?.value     || '';
    const fGacha   = document.getElementById('his-f-gacha')?.value   || '';
    const fBlok    = document.getElementById('his-f-blok')?.value    || '';
    const fQavat   = document.getElementById('his-f-qavat')?.value   || '';
    let rows = this._chiqimRows(true);
    if (fObyekt)   rows = rows.filter(r => r.obyekt === fObyekt);
    if (fBrigada)  rows = rows.filter(r => r.brigada === fBrigada);
    if (fBlok)     rows = rows.filter(r => r.blok === fBlok);
    if (fQavat)    rows = rows.filter(r => r.qavat === fQavat);
    if (fDan)      rows = rows.filter(r => r.sana && r.sana >= fDan);
    if (fGacha)    rows = rows.filter(r => r.sana && r.sana <= fGacha);
    return rows;
  },

  exportHisobotXlsx() {
    const rows = this._getFilteredHisRows();
    if (!rows.length) { alert('Eksport qilish uchun ma\'lumot yo\'q!'); return; }
    if (typeof XLSX === 'undefined') { alert('Excel kutubxonasi yuklanmadi. Sahifani yangilang.'); return; }

    const xlsRows = rows.map(r => ({
      'Brigada':       r.brigada || '—',
      'Obyekt':        r.obyekt  || '—',
      'Blok':          r.blok    || '—',
      'Qavat':         r.qavat   || '—',
      'Sana':          r.sana ? r.sana.split('-').reverse().join('.') : '',
      'Mahsulot':      r.mahsulot || '—',
      "O'lchov":       r.olv      || '—',
      'Miqdor':        r.miqdor,
      'Narx':          Math.round(r.narx),
      "Summa (so'm)":  Math.round(r.summa)
    }));

    const ws = XLSX.utils.json_to_sheet(xlsRows);
    ws['!cols'] = [
      {wch:20},{wch:14},{wch:8},{wch:12},{wch:12},
      {wch:30},{wch:8},{wch:10},{wch:14},{wch:14}
    ];
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Hisobot');
    XLSX.writeFile(wb, 'brigadalar_hisobot_' + new Date().toISOString().slice(0,10) + '.xlsx');
  },

  printHisobot() {
    const rows = this._getFilteredHisRows();
    if (!rows.length) { alert('Chop etish uchun ma\'lumot yo\'q!'); return; }

    // Brigada → lokatsiya → mahsulotlar daraxtini quramiz (jurnal Chiqimdan)
    const brigMap = {};
    for (const r of rows) {
      const key = r.brigada || '(Noma\'lum)';
      if (!brigMap[key]) brigMap[key] = { name: key, obyektlar: new Set(), rasxotIds: new Set(), oxirgi: '', lokGroups: {} };
      const b = brigMap[key];
      if (r.rid) b.rasxotIds.add(r.rid);
      if (r.obyekt) b.obyektlar.add(r.obyekt);
      if (!b.oxirgi || r.sana > b.oxirgi) b.oxirgi = r.sana;
      const lokKey = [r.blok, r.qavat].filter(Boolean).join(' / ') || '—';
      if (!b.lokGroups[lokKey]) b.lokGroups[lokKey] = { label: lokKey, hasLok: !!(r.blok || r.qavat), mahsulotlar: {}, rasxotIds: new Set() };
      const lg = b.lokGroups[lokKey];
      if (r.rid) lg.rasxotIds.add(r.rid);
      const nom = r.mahsulot || ''; if (!nom) continue;
      if (!lg.mahsulotlar[nom]) lg.mahsulotlar[nom] = { miqdor: 0, olv: r.olv || '', summa: 0 };
      lg.mahsulotlar[nom].miqdor += r.miqdor;
      lg.mahsulotlar[nom].summa += r.summa;
    }
    for (const b of Object.values(brigMap)) {
      b.rasxotlar = b.rasxotIds.size || 0;
      for (const lg of Object.values(b.lokGroups)) lg.count = lg.rasxotIds.size || 0;
    }

    const brigList = Object.values(brigMap).sort((a,b) => b.rasxotlar - a.rasxotlar);
    const esc = (s) => String(s==null?'':s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));

    const bodyHtml = brigList.map(b => {
      const lokGroups = Object.values(b.lokGroups).sort((a,z) => (z.hasLok?1:0)-(a.hasLok?1:0)||a.label.localeCompare(z.label));
      const locsHtml = lokGroups.map(grp => {
        const mahList = Object.entries(grp.mahsulotlar).sort((a,c)=>c[1].miqdor-a[1].miqdor);
        const tableRows = mahList.map(([nom,v],i) => {
          const summaStr = v.summa ? Number(v.summa).toLocaleString() + ' so\'m' : '—';
          return `<tr>
            <td>${i+1}</td>
            <td>${esc(nom)}</td>
            <td>${esc(v.olv)}</td>
            <td style="text-align:right;font-weight:600">${v.miqdor}</td>
            <td style="text-align:right;color:#059669;font-weight:600">${summaStr}</td>
          </tr>`;
        }).join('');
        return `
          <div class="loc-label">${grp.hasLok ? '📁 ' : '📦 '}${esc(grp.label)} <span class="count">${grp.count} rasxot</span></div>
          <table>
            <thead><tr><th>#</th><th>Mahsulot</th><th>O\'lchov</th><th>Miqdor</th><th>Summa</th></tr></thead>
            <tbody>${tableRows}</tbody>
          </table>`;
      }).join('');
      return `
        <div class="brigada-block">
          <div class="brigada-header">
            👷 ${esc(b.name)}
            <span class="sub">📍 ${esc([...b.obyektlar].join(', '))} &nbsp;·&nbsp; ${b.rasxotlar} rasxot &nbsp;·&nbsp; 🗓 ${esc(b.oxirgi)}</span>
          </div>
          ${locsHtml}
        </div>`;
    }).join('');

    const fObyekt = document.getElementById('his-f-obyekt')?.value || '';
    const fBlok   = document.getElementById('his-f-blok')?.value   || '';
    const fQavat  = document.getElementById('his-f-qavat')?.value  || '';
    const filterInfo = [
      fObyekt && ('Obyekt: ' + fObyekt),
      fBlok   && ('Blok: '   + fBlok),
      fQavat  && ('Qavat: '  + fQavat)
    ].filter(Boolean).join(' | ');

    const html = `<!DOCTYPE html><html><head>
      <meta charset="UTF-8">
      <title>Brigadalar hisoboti</title>
      <style>
        *{box-sizing:border-box;margin:0;padding:0}
        body{font-family:Arial,sans-serif;font-size:12px;color:#111;padding:20px}
        h1{font-size:18px;margin-bottom:4px}
        .meta{font-size:11px;color:#555;margin-bottom:16px}
        .brigada-block{margin-bottom:24px;page-break-inside:avoid}
        .brigada-header{font-size:14px;font-weight:700;background:#f3f4f6;padding:8px 10px;border-radius:6px;margin-bottom:8px}
        .brigada-header .sub{font-size:11px;font-weight:400;color:#555;margin-left:10px}
        .loc-label{font-size:12px;font-weight:700;color:#2563eb;margin:10px 0 4px;padding:3px 8px;background:#eff6ff;border-radius:4px;display:inline-block}
        .loc-label .count{font-weight:400;color:#6b7280;font-size:10px;margin-left:6px}
        table{width:100%;border-collapse:collapse;margin-bottom:6px}
        th,td{border:1px solid #d1d5db;padding:5px 8px;text-align:left}
        th{background:#f9fafb;font-size:11px;color:#6b7280}
        @media print{body{padding:10px}.no-print{display:none}button{display:none}}
      </style>
    </head><body>
      <h1>📊 Brigadalar hisoboti</h1>
      <div class="meta">
        Sana: ${new Date().toLocaleDateString('uz-UZ')}
        ${filterInfo ? ' &nbsp;|&nbsp; ' + filterInfo : ''}
        &nbsp;|&nbsp; Jami: ${rows.length} ta rasxot
        &nbsp;&nbsp;
        <button onclick="window.print()" style="padding:4px 12px;font-size:11px;cursor:pointer;border:1px solid #ccc;border-radius:4px;background:#f9fafb" class="no-print">🖨️ Chop etish</button>
      </div>
      ${bodyHtml}
    </body></html>`;

    const w = window.open('', '_blank', 'width=900,height=700');
    if (!w) { alert('Yangi oyna bloklanadi. Brauzerni ruxsat bering.'); return; }
    w.document.write(html);
    w.document.close();
    setTimeout(() => w.print(), 500);
  },

  _toggleHisRow(i) {
    const row = document.getElementById('his-row-' + i);
    const arrow = document.getElementById('his-arrow-' + i);
    if (!row) return;
    const open = row.style.display === 'none';
    row.style.display = open ? '' : 'none';
    if (arrow) arrow.style.transform = open ? 'rotate(180deg)' : '';
  },

  // ── BLOKLAR VIZUALIZATSIYASI ──
  showBloklar() {
    this._hideAll();
    document.getElementById('rxr-view-bloklar').style.display = '';
    this.renderBloklar();
  },

  async renderBloklar() {
    const c = document.getElementById('rxr-view-bloklar');
    if (!c) return;
    const obyektlar = (App.data.obyektlar || []).filter(o => o !== 'Barchasi');
    const savedObyekt = this._bloklarObyekt || (obyektlar[0] || '');
    const obyektOpts = obyektlar.map(o => `<option value="${this.esc(o)}" ${o===savedObyekt?'selected':''}>${this.esc(o)}</option>`).join('');

    c.innerHTML = `
      <div style="display:flex;align-items:center;gap:12px;margin-bottom:16px;flex-wrap:wrap">
        <button class="btn btn-outline btn-sm" onclick="Rasxot.render()">← Orqaga</button>
        <h2 style="margin:0;font-size:18px">🏢 Bloklar hisoboti</h2>
        <div style="margin-left:auto;display:flex;gap:8px;align-items:center">
          <select class="f-select" id="blk-f-obyekt" style="margin-bottom:0;min-width:160px" onchange="Rasxot._onBloklarObyektChange()">
            ${obyektOpts}
          </select>
          <button class="btn btn-outline btn-sm" onclick="Rasxot.load().then(()=>Rasxot.renderBloklar())">🔄</button>
        </div>
      </div>
      <div id="blk-content"><div style="padding:30px;text-align:center;color:var(--text-muted)">⏳ Yuklanmoqda...</div></div>
    `;
    this._bloklarObyekt = savedObyekt;
    await this._renderBloklarContent(savedObyekt);
    if (typeof App !== 'undefined') setTimeout(() => App.translateAllText(), 0);
  },

  async _onBloklarObyektChange() {
    const val = document.getElementById('blk-f-obyekt')?.value || '';
    this._bloklarObyekt = val;
    await this._renderBloklarContent(val);
  },

  async _renderBloklarContent(obyekt) {
    const c = document.getElementById('blk-content');
    if (!c || !obyekt) return;
    c.innerHTML = '<div style="padding:20px;text-align:center;color:var(--text-muted)">⏳ Yuklanmoqda...</div>';

    // Paralel: obyekt config + fresh jurnal + rasxot + to'lovlar
    let blocks = [];
    try {
      const [cfgRes, jRes, rRes, pRes] = await Promise.all([
        API.get('/api/settings/obyekt-config/' + encodeURIComponent(obyekt)),
        API.get('/api/journal'),
        API.get('/api/rasxot'),
        API.get('/api/rasxot/payments')
      ]);
      blocks = (cfgRes?.data?.settings?.blocks) || [];
      if (jRes?.ok && jRes.data) App.data.jurnal = jRes.data;
      if (rRes?.ok && rRes.data) this.data = rRes.data;
      if (pRes?.ok && pRes.data) this._payments = pRes.data;
    } catch(e) {}

    if (!blocks.length) {
      c.innerHTML = `<div class="card" style="padding:24px;text-align:center;color:var(--text-muted)">
        <div style="font-size:40px;margin-bottom:8px">🏗️</div>
        <div>Ushbu obyektda bloklar sozlanmagan.</div>
        <div style="font-size:12px;margin-top:4px">Sozlamalar → Obyekt → Bloklar bo'limidan qo'shing.</div>
      </div>`;
      return;
    }

    const stats = this._buildBlokStats(obyekt);
    const payStats = this._buildBlokPayments(obyekt);

    const qFormatted = (s) => {
      if (s >= 1000000) return (s/1000000).toFixed(s >= 10000000 ? 0 : 1) + ' mln';
      if (s >= 1000) return Math.round(s/1000) + ' ming';
      return Math.round(s) + '';
    };

    c.innerHTML = `<div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(280px,1fr));gap:20px;align-items:start">` +
      blocks.map((blok) => {
      const blokStats = stats[blok.name] || {};
      const blokPay = payStats[blok.name] || {};
      const etajlar = blok.etajlar || [];
      const fasad = etajlar.includes('Fasad');
      const qavatlar = etajlar.filter(e => e !== 'Fasad').reverse(); // tepada oxirgi qavat, pastda 1-qavat
      const blokSumma = Object.values(blokStats).reduce((s, q) => s + (q.summa || 0), 0);
      const blokPaySumma = Object.values(blokPay).reduce((s, q) => s + (q.oylik || 0) + (q.avans || 0), 0);

      // Bitta qavat (etaj) chizig'i
      const floorBar = (q) => {
        const qs = blokStats[q] || { ustalar: 0, mahsulotTuri: 0, summa: 0 };
        const pay = blokPay[q] || { oylik: 0, avans: 0 };
        const payTotal = pay.oylik + pay.avans;
        const hasData = qs.ustalar > 0 || qs.mahsulotTuri > 0;
        const narxsiz = hasData && (!qs.summa || qs.summa <= 0);
        const anyData = hasData || payTotal > 0;
        const bg = anyData ? (narxsiz && !payTotal ? '#f59e0b14' : '#8b5cf614') : 'transparent';
        return `
          <div onclick="Rasxot.showQavatDetail('${this.esc(obyekt)}','${this.esc(blok.name)}','${this.esc(q)}')"
            style="padding:7px 10px;cursor:pointer;border-bottom:1px solid var(--border);background:${bg};transition:background 0.15s"
            onmouseover="this.style.background='#8b5cf622'" onmouseout="this.style.background='${bg}'">
            <div style="display:flex;align-items:center;gap:8px">
              <span style="font-size:11px;font-weight:700;color:var(--text-secondary);min-width:64px">${this.esc(q)}</span>
              ${hasData ? `
                <span style="font-size:11px;color:#6366f1" title="Usta/brigada">👷 ${qs.ustalar}</span>
                <span style="font-size:11px;color:#059669" title="Mahsulot turi">📦 ${qs.mahsulotTuri}</span>
                <span style="margin-left:auto;font-size:12px;font-weight:700;color:${narxsiz?'#f59e0b':'#8b5cf6'}">${narxsiz ? '⚠️ narxsiz' : qFormatted(qs.summa) + " so'm"}</span>
              ` : (payTotal > 0 ? '' : `<span style="margin-left:auto;font-size:11px;color:var(--text-muted)">bo'sh</span>`)}
            </div>
            ${payTotal > 0 ? `
              <div style="display:flex;gap:10px;margin-top:4px;padding-left:64px;font-size:10px">
                ${pay.oylik ? `<span style="color:#6366f1">💼 oylik: ${qFormatted(pay.oylik)}</span>` : ''}
                ${pay.avans ? `<span style="color:#f59e0b">💸 avans: ${qFormatted(pay.avans)}</span>` : ''}
              </div>` : ''}
          </div>`;
      };

      // Bino: tom + qavatlar + poydevor
      const buildingHtml = `
        <div style="border:2px solid var(--border);border-bottom:none;border-radius:8px 8px 0 0;overflow:hidden;background:var(--bg-primary)">
          <div style="height:14px;background:repeating-linear-gradient(90deg,#8b5cf6,#8b5cf6 8px,#a78bfa 8px,#a78bfa 16px)"></div>
          ${qavatlar.length ? qavatlar.map(q => floorBar(q)).join('') : '<div style="padding:12px;text-align:center;color:var(--text-muted);font-size:12px">Qavatlar yo\'q</div>'}
        </div>
        <div style="height:8px;background:var(--border);border-radius:0 0 4px 4px"></div>`;

      // Fasad — o'ng tarafdagi uzun ustun
      const fasadSt = fasad ? (blokStats['Fasad'] || { ustalar: 0, mahsulotTuri: 0, summa: 0 }) : null;
      const fasadPay = fasad ? (blokPay['Fasad'] || { oylik: 0, avans: 0 }) : null;
      const fasadPayTotal = fasadPay ? (fasadPay.oylik + fasadPay.avans) : 0;
      const fasadHasData = fasadSt && (fasadSt.ustalar > 0 || fasadSt.mahsulotTuri > 0);
      const fasadNarxsiz = fasadHasData && (!fasadSt.summa || fasadSt.summa <= 0);
      const fasadAny = fasadHasData || fasadPayTotal > 0;
      const fasadBg = fasadAny ? (fasadNarxsiz && !fasadPayTotal ? '#f59e0b14' : '#8b5cf614') : 'var(--bg-secondary)';
      const fasadHtml = fasad ? `
        <div onclick="Rasxot.showQavatDetail('${this.esc(obyekt)}','${this.esc(blok.name)}','Fasad')"
          style="flex-shrink:0;width:46px;border:2px solid var(--border);border-radius:8px;cursor:pointer;background:${fasadBg};display:flex;flex-direction:column;align-items:center;justify-content:center;gap:8px;padding:10px 4px;transition:background 0.15s"
          onmouseover="this.style.background='#8b5cf622'" onmouseout="this.style.background='${fasadBg}'">
          <span style="writing-mode:vertical-rl;text-orientation:upright;font-size:11px;font-weight:700;color:#8b5cf6;letter-spacing:2px">FASAD</span>
          ${fasadHasData ? `<span style="font-size:9px;font-weight:700;color:${fasadNarxsiz?'#f59e0b':'#8b5cf6'};writing-mode:vertical-rl">${fasadNarxsiz ? '⚠️' : qFormatted(fasadSt.summa)}</span>` : ''}
          ${fasadPayTotal ? `<span style="font-size:9px;font-weight:700;color:#10b981;writing-mode:vertical-rl">💵 ${qFormatted(fasadPayTotal)}</span>` : ''}
        </div>` : '';

      return `
        <div class="card" style="overflow:hidden;padding:0">
          <div style="padding:12px 14px;background:linear-gradient(135deg,#8b5cf622,transparent);border-bottom:1px solid var(--border)">
            <div style="display:flex;align-items:center;gap:8px">
              <span style="font-size:22px">🏢</span>
              <div style="flex:1;min-width:0">
                <div style="font-size:16px;font-weight:700">${this.esc(blok.name)}</div>
                <div style="font-size:11px;color:var(--text-secondary)">${qavatlar.length} ta qavat${fasad?' + Fasad':''}</div>
              </div>
            </div>
            <div style="margin-top:8px;padding-top:8px;border-top:1px solid var(--border);display:flex;align-items:baseline;justify-content:space-between">
              <span style="font-size:11px;color:var(--text-secondary)">📦 Material</span>
              <span style="font-size:17px;font-weight:700;color:#8b5cf6">${blokSumma.toLocaleString('uz-UZ')} so'm</span>
            </div>
            ${blokPaySumma > 0 ? `
            <div style="margin-top:4px;display:flex;align-items:baseline;justify-content:space-between">
              <span style="font-size:11px;color:var(--text-secondary)">💵 Ish haqi / avans</span>
              <span style="font-size:15px;font-weight:700;color:#10b981">${blokPaySumma.toLocaleString('uz-UZ')} so'm</span>
            </div>` : ''}
          </div>
          <div style="padding:14px;display:flex;gap:10px;align-items:stretch">
            <div style="flex:1;min-width:0">${buildingHtml}</div>
            ${fasadHtml}
          </div>
        </div>`;
    }).join('') + `</div>`;
  },

  _buildBlokStats(obyekt) {
    // { blokName: { qavatName: { ustalar, mahsulotTuri, summa } } }  — jurnal Chiqimdan
    const result = {};
    const rows = this._chiqimRows(true).filter(r => r.obyekt === obyekt && r.blok);
    for (const r of rows) {
      const blok = r.blok;
      const qavat = r.qavat || '—';
      if (!result[blok]) result[blok] = {};
      if (!result[blok][qavat]) result[blok][qavat] = { ustalarSet: new Set(), mahsulotSet: new Set(), summa: 0 };
      const q = result[blok][qavat];
      if (r.brigada) q.ustalarSet.add(r.brigada);
      if (r.mahsulot) q.mahsulotSet.add(r.mahsulot);
      q.summa += r.summa;
    }
    const clean = {};
    for (const blok of Object.keys(result)) {
      clean[blok] = {};
      for (const qavat of Object.keys(result[blok])) {
        const q = result[blok][qavat];
        clean[blok][qavat] = { ustalar: q.ustalarSet.size, mahsulotTuri: q.mahsulotSet.size, summa: q.summa };
      }
    }
    return clean;
  },

  _buildBlokPayments(obyekt) {
    // { blokName: { qavatName: { oylik, avans } } }
    const result = {};
    for (const p of (this._payments || [])) {
      if (p.obyekt !== obyekt || !p.blok) continue;
      const blok = p.blok, qavat = p.qavat || '—';
      if (!result[blok]) result[blok] = {};
      if (!result[blok][qavat]) result[blok][qavat] = { oylik: 0, avans: 0 };
      const amt = Number(p.summa) || 0;
      if (p.tur === 'oylik') result[blok][qavat].oylik += amt;
      else result[blok][qavat].avans += amt;
    }
    return result;
  },

  showQavatDetail(obyekt, blok, qavat) {
    const rows = this._chiqimRows(true).filter(r =>
      r.obyekt === obyekt && r.blok === blok && (r.qavat || '—') === qavat
    );
    const payRows = (this._payments || []).filter(p =>
      p.obyekt === obyekt && p.blok === blok && (p.qavat || '—') === qavat
    );

    // Oddiy modal
    let modalEl = document.getElementById('rxr-qavat-modal');
    if (!modalEl) {
      modalEl = document.createElement('div');
      modalEl.id = 'rxr-qavat-modal';
      modalEl.style.cssText = 'position:fixed;inset:0;background:#00000088;z-index:9999;display:flex;align-items:center;justify-content:center;padding:16px';
      modalEl.onclick = (e) => { if (e.target === modalEl) modalEl.remove(); };
      document.body.appendChild(modalEl);
    }

    const esc = (s) => this.esc(s);
    const tableRows = rows.map(r => {
      const dt = r.sana ? r.sana.split('-').reverse().join('.') : '—';
      return `<tr>
        <td style="padding:6px 12px">${esc(dt)}</td>
        <td style="padding:6px 12px">${esc(r.brigada||'—')}</td>
        <td style="padding:6px 12px">${esc(r.mahsulot||'—')}</td>
        <td style="padding:6px 12px;text-align:right">${r.miqdor} ${esc(r.olv||'')}</td>
        <td style="padding:6px 12px;text-align:right;color:#f59e0b;font-weight:600">${Math.round(r.summa).toLocaleString('uz-UZ')}</td>
      </tr>`;
    });

    const totalSumma = rows.reduce((s, r) => s + r.summa, 0);
    const payTotal = payRows.reduce((s, p) => s + (Number(p.summa) || 0), 0);

    const payTableRows = payRows.map(p => {
      const dt = p.created_at ? new Date(p.created_at).toLocaleDateString('uz-UZ') : (p.sana || '—');
      const turLabel = p.tur === 'oylik' ? '💼 Oylik' : '💸 Avans';
      const color = p.tur === 'oylik' ? '#6366f1' : '#f59e0b';
      return `<tr>
        <td style="padding:6px 12px">${esc(dt)}</td>
        <td style="padding:6px 12px">${esc(p.brigada_name||'—')}</td>
        <td style="padding:6px 12px;color:${color};font-weight:600">${turLabel}</td>
        <td style="padding:6px 12px;text-align:right;font-weight:600;color:${color}">${Math.round(Number(p.summa)||0).toLocaleString('uz-UZ')}</td>
      </tr>`;
    });

    modalEl.innerHTML = `
      <div style="background:var(--bg-primary);border-radius:12px;max-width:680px;width:100%;max-height:80vh;overflow:hidden;display:flex;flex-direction:column;box-shadow:0 25px 50px #0006">
        <div style="padding:16px 20px;border-bottom:1px solid var(--border);display:flex;align-items:center;gap:10px">
          <div style="flex:1">
            <div style="font-size:16px;font-weight:700">🏢 ${esc(blok)} — ${esc(qavat)}</div>
            <div style="font-size:12px;color:var(--text-secondary)">📍 ${esc(obyekt)}</div>
          </div>
          <div style="text-align:right">
            <div style="font-size:16px;font-weight:700;color:#8b5cf6">📦 ${Math.round(totalSumma).toLocaleString('uz-UZ')}</div>
            ${payTotal ? `<div style="font-size:13px;font-weight:700;color:#10b981">💵 ${Math.round(payTotal).toLocaleString('uz-UZ')}</div>` : ''}
          </div>
          <button onclick="document.getElementById('rxr-qavat-modal').remove()" style="background:none;border:none;font-size:20px;cursor:pointer;color:var(--text-secondary);padding:4px">✕</button>
        </div>
        <div style="overflow-y:auto;flex:1;padding:0">
          ${tableRows.length ? `
            <div style="padding:8px 12px 4px;font-size:11px;font-weight:700;color:var(--text-secondary)">📦 MATERIALLAR</div>
            <table style="width:100%;border-collapse:collapse">
              <thead style="background:var(--bg-secondary)">
                <tr style="font-size:11px;color:var(--text-secondary)">
                  <th style="padding:8px 12px;text-align:left">Sana</th>
                  <th style="padding:8px 12px;text-align:left">Brigada</th>
                  <th style="padding:8px 12px;text-align:left">Mahsulot</th>
                  <th style="padding:8px 12px;text-align:right">Miqdor</th>
                  <th style="padding:8px 12px;text-align:right">Summa</th>
                </tr>
              </thead>
              <tbody style="font-size:12px">
                ${tableRows.join('')}
              </tbody>
            </table>` : ''}
          ${payTableRows.length ? `
            <div style="padding:14px 12px 4px;font-size:11px;font-weight:700;color:var(--text-secondary)">💵 ISH HAQI / AVANS</div>
            <table style="width:100%;border-collapse:collapse">
              <thead style="background:var(--bg-secondary)">
                <tr style="font-size:11px;color:var(--text-secondary)">
                  <th style="padding:8px 12px;text-align:left">Sana</th>
                  <th style="padding:8px 12px;text-align:left">Brigada</th>
                  <th style="padding:8px 12px;text-align:left">Tur</th>
                  <th style="padding:8px 12px;text-align:right">Summa</th>
                </tr>
              </thead>
              <tbody style="font-size:12px">
                ${payTableRows.join('')}
              </tbody>
            </table>` : ''}
          ${(!tableRows.length && !payTableRows.length) ? `<div style="padding:30px;text-align:center;color:var(--text-muted)">Ma'lumot yo'q</div>` : ''}
        </div>
      </div>`;
  },

  // ── ISH HAQI / AVANS ──
  _payments: [],
  _payPhotoB64: '',
  _payTab: 'forma',
  _payBloks: [],
  _editPaymentId: null,
  _editPayData: null,

  async showIshHaqi() {
    this._hideAll();
    document.getElementById('rxr-view-ishhaqi').style.display = '';
    this._payPhotoB64 = '';
    this._payTab = 'forma';
    this._payBloks = [];
    this._editPaymentId = null;
    this._editPayData = null;
    await Promise.all([this._loadWorkers(), this._loadWorkerPayments()]);
    this._renderIshHaqi();
  },

  async _startEditPayment(id) {
    const p = (this._workerPayments || []).find(x => x.id === id);
    if (!p) return;
    this._editPaymentId = id;
    this._editPayData = { ...p };
    this._payPhotoB64 = '';
    // Obyekt bloklarini oldindan yuklaymiz
    this._payBloks = [];
    if (p.obyekt) {
      try {
        const res = await API.get('/api/settings/obyekt-config/' + encodeURIComponent(p.obyekt));
        this._payBloks = (res?.data?.settings?.blocks) || [];
      } catch(e) {}
    }
    this._payTab = 'forma';
    this._renderIshHaqi();
  },

  _cancelEditPayment() {
    this._editPaymentId = null;
    this._editPayData = null;
    this._payPhotoB64 = '';
    this._payBloks = [];
    this._renderPayTabContent('forma');
  },

  async _loadPayments() {
    try {
      const res = await API.get('/api/rasxot/payments');
      this._payments = res?.ok ? (res.data || []) : [];
    } catch(e) { this._payments = []; }
  },

  _renderIshHaqi() {
    const c = document.getElementById('rxr-view-ishhaqi');
    if (!c) return;
    const tab = this._payTab || 'forma';
    const tabBtn = (id, label, active) =>
      `<button onclick="Rasxot._switchPayTab('${id}')" style="padding:8px 18px;border:none;cursor:pointer;font-size:13px;font-weight:${active?700:400};border-bottom:${active?'2px solid #10b981':'2px solid transparent'};background:transparent;color:${active?'#10b981':'var(--text-secondary)'}">${label}</button>`;

    c.innerHTML = `
      <div style="display:flex;align-items:center;gap:12px;margin-bottom:0;flex-wrap:wrap">
        <button class="btn btn-outline btn-sm" onclick="Rasxot.render()">← Orqaga</button>
        <h2 style="margin:0;font-size:18px">💵 Ish haqi / Avans</h2>
      </div>
      <div style="display:flex;border-bottom:1px solid var(--border);margin-bottom:18px;margin-top:12px">
        ${tabBtn('forma','➕ Yangi to\'lov', tab==='forma')}
        ${tabBtn('hisobot','📊 Hisobot', tab==='hisobot')}
        ${tabBtn('tarix','📋 Tarix', tab==='tarix')}
      </div>
      <div id="pay-tab-content"></div>`;

    this._renderPayTabContent(tab);
    if (typeof App !== 'undefined') setTimeout(() => App.translateAllText(), 0);
  },

  _switchPayTab(tab) {
    this._payTab = tab;
    // Tab tugmachalarni yangilash
    const c = document.getElementById('rxr-view-ishhaqi');
    if (!c) return;
    c.querySelectorAll('[onclick^="Rasxot._switchPayTab"]').forEach(btn => {
      const btnTab = btn.getAttribute('onclick').match(/'(\w+)'/)?.[1];
      const active = btnTab === tab;
      btn.style.fontWeight = active ? '700' : '400';
      btn.style.borderBottom = active ? '2px solid #10b981' : '2px solid transparent';
      btn.style.color = active ? '#10b981' : 'var(--text-secondary)';
    });
    this._renderPayTabContent(tab);
  },

  _renderPayTabContent(tab) {
    const c = document.getElementById('pay-tab-content');
    if (!c) return;
    if (tab === 'forma') c.innerHTML = this._buildPayFormaHtml();
    else if (tab === 'hisobot') c.innerHTML = this._buildPayHisobotHtml();
    else c.innerHTML = this._buildPayTarixHtml();
    if (typeof App !== 'undefined') setTimeout(() => App.translateAllText(), 0);
  },

  _buildPayFormaHtml() {
    const ed = this._editPayData || null;
    const obyektlar = (App.data.obyektlar || []).filter(o => o !== 'Barchasi');
    const obyektOpts = obyektlar.map(o => `<option value="${this.esc(o)}" ${ed && ed.obyekt===o?'selected':''}>${this.esc(o)}</option>`).join('');
    const wrkOpts = (this._workers||[]).map(w => `<option value="${this.esc(w.id)}" data-name="${this.esc(w.name)}" ${ed && ed.ishchi_id===w.id?'selected':''}>${this.esc(w.name)}${w.oylik?' · '+Math.round(Number(w.oylik)).toLocaleString('uz-UZ')+' so\'m':''}</option>`).join('');
    const blokList = (this._payBloks && this._payBloks.length) ? this._payBloks : [];
    const blokOpts = blokList.map(b => `<option value="${this.esc(b.name)}" ${ed && ed.blok===b.name?'selected':''}>${this.esc(b.name)}</option>`).join('');
    const today = new Date().toISOString().slice(0, 10);
    const currentMonth = new Date().toISOString().slice(0, 7);
    const turVal = ed ? ed.tur : 'avans';
    return `
      <div class="card" style="padding:18px;max-width:500px">
        ${ed ? `<div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:12px;padding-bottom:10px;border-bottom:1px solid var(--border)">
          <span style="font-size:14px;font-weight:700;color:#f59e0b">✏️ To'lovni tahrirlash</span>
          <button class="btn btn-outline btn-sm" onclick="Rasxot._cancelEditPayment()">Bekor</button>
        </div>` : ''}
        <div class="f-label">Ishchi *</div>
        <select class="f-select" id="pay-ishchi" onchange="Rasxot._onIshchiSelect()">
          <option value="">— Ishchi tanlang —</option>${wrkOpts}
        </select>
        <div id="pay-ishchi-info" style="display:none;padding:8px 12px;border-radius:8px;font-size:13px;margin-bottom:10px"></div>
        <div class="f-label">Obyekt (ixtiyoriy)</div>
        <select class="f-select" id="pay-obyekt" onchange="Rasxot._onPayObyektChange()">
          <option value="">— Tanlang —</option>${obyektOpts}
        </select>
        <div id="pay-blok-wrap" style="${blokOpts ? '' : 'display:none'}">
          <div class="f-label">Blok (ixtiyoriy)</div>
          <select class="f-select" id="pay-blok" onchange="Rasxot._onPayBlokChange()">
            <option value="">— Blok —</option>${blokOpts}
          </select>
        </div>
        <div id="pay-qavat-wrap" style="${ed && ed.blok ? '' : 'display:none'}">
          <div class="f-label">Qavat (ixtiyoriy)</div>
          <select class="f-select" id="pay-qavat">
            ${this._payQavatOptsHtml(ed ? ed.blok : '', ed ? ed.qavat : '')}
          </select>
        </div>
        <div class="f-label">Tur *</div>
        <div style="display:flex;gap:12px;margin-bottom:10px;flex-wrap:wrap">
          <label style="display:flex;align-items:center;gap:5px;cursor:pointer;font-size:13px">
            <input type="radio" name="pay-tur" value="avans" ${turVal==='avans'?'checked':''}> 💸 Avans
          </label>
          <label style="display:flex;align-items:center;gap:5px;cursor:pointer;font-size:13px">
            <input type="radio" name="pay-tur" value="oylik" ${turVal==='oylik'?'checked':''}> 💼 Oylik
          </label>
          <label style="display:flex;align-items:center;gap:5px;cursor:pointer;font-size:13px">
            <input type="radio" name="pay-tur" value="bonus" ${turVal==='bonus'?'checked':''}> 🎁 Bonus (CPI)
          </label>
        </div>
        <div class="f-label">Qaysi oy uchun</div>
        <input class="f-input" id="pay-month" type="month" value="${ed && ed.month_year ? this.esc(ed.month_year) : currentMonth}">
        <div class="f-label">Summa (so'm) *</div>
        <input class="f-input" id="pay-summa" type="text" inputmode="decimal" placeholder="0" value="${ed ? (Number(ed.summa)||0) : ''}" oninput="App.onNumberInput(this)">
        <div class="f-label">Sana</div>
        <input class="f-input" id="pay-sana" type="date" value="${ed && ed.sana ? this.esc(ed.sana) : today}">
        <div class="f-label">Abyom qog'ozi rasmi (ixtiyoriy)</div>
        <label style="display:flex;align-items:center;gap:8px;cursor:pointer;padding:8px 10px;background:var(--bg-secondary);border:1px dashed var(--border);border-radius:8px;margin-bottom:6px">
          <span style="font-size:18px">📷</span>
          <span id="pay-photo-txt" style="font-size:12px;color:var(--text-secondary)">${ed && ed.image_url ? 'Rasm mavjud — yangisini tanlash...' : 'Rasm tanlash...'}</span>
          <input type="file" accept="image/*" capture="environment" style="display:none" onchange="Rasxot._onPayPhoto(this)">
        </label>
        <img id="pay-photo-preview" src="${ed && ed.image_url ? this.esc(ed.image_url) : ''}" style="${ed && ed.image_url ? '' : 'display:none;'}max-width:100%;max-height:140px;border-radius:8px;object-fit:cover;margin-bottom:6px">
        <div class="f-label">Izoh</div>
        <input class="f-input" id="pay-izoh" placeholder="Ixtiyoriy..." value="${ed && ed.izoh ? this.esc(ed.izoh) : ''}">
        <button class="btn btn-primary btn-full" style="background:#10b981;border-color:#10b981;margin-top:4px" onclick="Rasxot._submitPayment()">${ed ? '✏️ YANGILASH' : '💾 SAQLASH'}</button>
        <div id="pay-msg" style="display:none"></div>
      </div>`;
  },

  _buildPayHisobotHtml() {
    const workers = this._workers || [];
    const payments = this._workerPayments || [];
    const fmt = n => Math.round(n).toLocaleString('uz-UZ');
    // Per worker cumulative balance
    const wMap = {};
    // Pro-rata oy hisobi: ishga kirgan oy ishlangan kundan, joriy oy bugungача;
    // oradagi to'liq oylar = 1.0. (o'rta oyda kirgan ishchi to'liq oy hisoblanmaydi)
    const monthsWorked = (startDate) => {
      const start = new Date(startDate || Date.now());
      const now = new Date();
      if (isNaN(start.getTime())) return 1;
      let total = 0;
      let cur = new Date(start.getFullYear(), start.getMonth(), 1);
      const endMonth = new Date(now.getFullYear(), now.getMonth(), 1);
      while (cur <= endMonth) {
        const y = cur.getFullYear(), m = cur.getMonth();
        const daysInMonth = new Date(y, m + 1, 0).getDate();
        let fromDay = 1, toDay = daysInMonth;
        if (y === start.getFullYear() && m === start.getMonth()) fromDay = start.getDate();
        if (y === now.getFullYear() && m === now.getMonth()) toDay = now.getDate();
        total += Math.max(0, (toDay - fromDay + 1)) / daysInMonth;
        cur.setMonth(cur.getMonth() + 1);
      }
      return total;
    };
    for (const w of workers) {
      const months = monthsWorked(w.created_at);
      wMap[w.id] = { name: w.name, oylik: Number(w.oylik)||0, totalOwed: months*(Number(w.oylik)||0), paid: 0, bonus: 0 };
    }
    for (const p of payments) {
      if (!wMap[p.ishchi_id]) wMap[p.ishchi_id] = { name: p.ishchi_name||'—', oylik: 0, totalOwed: 0, paid: 0, bonus: 0 };
      if (p.tur === 'bonus') wMap[p.ishchi_id].bonus += Number(p.summa)||0;
      else wMap[p.ishchi_id].paid += Number(p.summa)||0;
    }
    const rows = Object.values(wMap).sort((a,b)=>a.name.localeCompare(b.name));
    if (!rows.length) return `<div class="card" style="padding:30px;text-align:center;color:var(--text-muted)">Ishchilar yo'q</div>`;
    const totalPaid = rows.reduce((s,r)=>s+r.paid,0);
    const totalBonus = rows.reduce((s,r)=>s+r.bonus,0);
    const totalOwed = rows.reduce((s,r)=>s+r.totalOwed,0);
    return `
      <div class="card" style="overflow:hidden;max-width:800px">
        <table style="width:100%;border-collapse:collapse;font-size:13px">
          <thead><tr style="font-size:11px;color:var(--text-secondary);background:var(--bg-secondary)">
            <th style="padding:8px 14px;text-align:left">Ishchi</th>
            <th style="padding:8px 14px;text-align:right">Stavka/oy</th>
            <th style="padding:8px 14px;text-align:right">To'lanishi kerak</th>
            <th style="padding:8px 14px;text-align:right;color:#10b981">To'landi</th>
            <th style="padding:8px 14px;text-align:right;color:#f59e0b">Bonus</th>
            <th style="padding:8px 14px;text-align:right">Qoldi</th>
          </tr></thead>
          <tbody>
            ${rows.map(w => {
              const qoldi = w.totalOwed - w.paid;
              const qoldiColor = qoldi < 0 ? '#10b981' : qoldi > 0 ? '#ef4444' : 'var(--text-secondary)';
              const qoldiStr = qoldi === 0 ? '0' : (qoldi < 0 ? '−' : '') + fmt(Math.abs(qoldi));
              return `<tr style="border-top:1px solid var(--border)">
                <td style="padding:9px 14px;font-weight:600">${this.esc(w.name)}</td>
                <td style="padding:9px 14px;text-align:right">${w.oylik ? fmt(w.oylik) : '—'}</td>
                <td style="padding:9px 14px;text-align:right;color:var(--text-secondary)">${fmt(w.totalOwed)}</td>
                <td style="padding:9px 14px;text-align:right;color:#10b981;font-weight:600">${fmt(w.paid)}</td>
                <td style="padding:9px 14px;text-align:right;color:#f59e0b">${w.bonus ? fmt(w.bonus) : '—'}</td>
                <td style="padding:9px 14px;text-align:right;font-weight:700;color:${qoldiColor}">${qoldiStr}</td>
              </tr>`;
            }).join('')}
          </tbody>
          <tfoot><tr style="border-top:2px solid var(--border);background:var(--bg-secondary);font-weight:700;font-size:12px">
            <td style="padding:9px 14px" colspan="2">JAMI</td>
            <td style="padding:9px 14px;text-align:right">${fmt(totalOwed)}</td>
            <td style="padding:9px 14px;text-align:right;color:#10b981">${fmt(totalPaid)}</td>
            <td style="padding:9px 14px;text-align:right;color:#f59e0b">${fmt(totalBonus)}</td>
            <td style="padding:9px 14px;text-align:right">${fmt(totalOwed-totalPaid)}</td>
          </tr></tfoot>
        </table>
        <div style="padding:8px 14px;font-size:11px;color:var(--text-muted)">Qoldi = To'lanishi kerak − To'landi. To'lanishi kerak — ishlangan kunlarga mutanosib (pro-rata). ✅ = ko'p to'langan (keyingi oyga ayriladi). Bonus hisobga kirmaydi.</div>
      </div>`;
  },

  _buildPayTarixHtml() {
    const payments = this._workerPayments || [];
    if (!payments.length) return `<div class="card" style="padding:30px;text-align:center;color:var(--text-muted)">To'lovlar yo'q</div>`;
    const icons = { oylik:'💼', avans:'💸', bonus:'🎁' };
    const colors = { oylik:'#6366f1', avans:'#f59e0b', bonus:'#10b981' };
    return `
      <div class="card" style="overflow:hidden;max-width:800px">
        <div style="overflow-y:auto;max-height:calc(100vh - 260px)">
          ${payments.map(p => {
            const dt = p.created_at ? new Date(p.created_at).toLocaleDateString('uz-UZ') : p.sana || '—';
            const icon = icons[p.tur]||'💰'; const color = colors[p.tur]||'#6b7280';
            const sub = [p.month_year, p.obyekt, p.blok, p.qavat].filter(Boolean).join(' · ');
            return `<div style="padding:10px 16px;border-bottom:1px solid var(--border);display:flex;align-items:center;gap:10px">
              <span style="font-size:22px">${icon}</span>
              <div style="flex:1;min-width:0">
                <div style="font-size:13px;font-weight:600">${this.esc(p.ishchi_name||'—')}</div>
                <div style="font-size:11px;color:var(--text-secondary)">${this.esc(dt)}${sub ? ' · ' + this.esc(sub) : ''}</div>
                ${p.izoh ? `<div style="font-size:11px;color:var(--text-secondary);margin-top:1px">${this.esc(p.izoh)}</div>` : ''}
              </div>
              <div style="text-align:right;flex-shrink:0">
                <div style="font-size:15px;font-weight:700;color:${color}">${Math.round(Number(p.summa)||0).toLocaleString('uz-UZ')}</div>
                <div style="font-size:10px;color:var(--text-secondary)">${p.tur}</div>
                ${p.image_url ? `<button class="btn btn-sm btn-outline" style="font-size:10px;padding:2px 6px;margin-top:3px" onclick="window.open('${this.esc(p.image_url)}','_blank')">📷</button>` : ''}
              </div>
              <div style="display:flex;flex-direction:column;gap:4px;flex-shrink:0">
                <button onclick="Rasxot._startEditPayment('${p.id}')" style="background:none;border:none;font-size:15px;cursor:pointer;color:var(--text-muted);padding:2px 6px">✏️</button>
                <button onclick="Rasxot._deletePayment('${p.id}')" style="background:none;border:none;font-size:15px;cursor:pointer;color:var(--text-muted);padding:2px 6px">✕</button>
              </div>
            </div>`;
          }).join('')}
        </div>
      </div>`;
  },

  _payQavatOptsHtml(blokName, selected) {
    const blk = (this._payBloks || []).find(b => b.name === blokName);
    const etajlar = blk ? (blk.etajlar || []) : [];
    return ['<option value="">— Qavat —</option>'].concat(
      etajlar.map(e => `<option value="${this.esc(e)}" ${e === selected ? 'selected' : ''}>${this.esc(e)}</option>`)
    ).join('');
  },

  _onPayBlokChange() {
    const blok = document.getElementById('pay-blok')?.value || '';
    const qsel = document.getElementById('pay-qavat');
    const qwrap = document.getElementById('pay-qavat-wrap');
    if (qsel) qsel.innerHTML = this._payQavatOptsHtml(blok, '');
    if (qwrap) qwrap.style.display = blok ? '' : 'none';
  },

  async _onPayObyektChange() {
    const obyekt = document.getElementById('pay-obyekt')?.value || '';
    const wrap = document.getElementById('pay-blok-wrap');
    const sel = document.getElementById('pay-blok');
    const qwrap = document.getElementById('pay-qavat-wrap');
    if (qwrap) qwrap.style.display = 'none';
    if (!obyekt || !wrap || !sel) { this._payBloks = []; if (wrap) wrap.style.display = 'none'; return; }
    try {
      const res = await API.get('/api/settings/obyekt-config/' + encodeURIComponent(obyekt));
      const blocks = (res?.data?.settings?.blocks) || [];
      this._payBloks = blocks;
      if (blocks.length) {
        sel.innerHTML = '<option value="">— Blok —</option>' +
          blocks.map(b => `<option value="${this.esc(b.name)}">${this.esc(b.name)}</option>`).join('');
        wrap.style.display = '';
      } else {
        wrap.style.display = 'none';
      }
    } catch(e) { this._payBloks = []; if (wrap) wrap.style.display = 'none'; }
  },

  _onPayPhoto(input) {
    const file = input.files?.[0];
    if (!file) return;
    const txt = document.getElementById('pay-photo-txt');
    const prev = document.getElementById('pay-photo-preview');
    if (txt) txt.textContent = file.name;
    const reader = new FileReader();
    reader.onload = (e) => {
      this._payPhotoB64 = e.target.result;
      if (prev) { prev.src = e.target.result; prev.style.display = 'block'; }
    };
    reader.readAsDataURL(file);
  },

  async _submitPayment() {
    const ishchiEl = document.getElementById('pay-ishchi');
    const ishchi_id = ishchiEl?.value || '';
    const ishchi_name = ishchiEl?.options[ishchiEl?.selectedIndex]?.dataset?.name || '';
    const obyekt = document.getElementById('pay-obyekt')?.value || '';
    const blok = document.getElementById('pay-blok')?.value || '';
    const qavat = document.getElementById('pay-qavat')?.value || '';
    const tur = document.querySelector('input[name="pay-tur"]:checked')?.value || 'avans';
    const month_year = document.getElementById('pay-month')?.value || '';
    const summaRaw = document.getElementById('pay-summa')?.value?.replace(/\s/g, '').replace(/,/g, '.') || '';
    const summa = parseFloat(summaRaw) || 0;
    const sana = document.getElementById('pay-sana')?.value || '';
    const izoh = document.getElementById('pay-izoh')?.value?.trim() || '';
    const msg = document.getElementById('pay-msg');

    const showMsg = (text, ok) => {
      if (!msg) return;
      msg.style.cssText = `display:block;padding:10px 14px;border-radius:8px;margin-top:8px;font-size:13px;background:${ok?'#10b98122':'#ef444422'};color:${ok?'#10b981':'#ef4444'}`;
      msg.textContent = text;
      if (ok) setTimeout(() => { if (msg) msg.style.display = 'none'; }, 3000);
    };

    if (!ishchi_id) return showMsg('Ishchi tanlang!', false);
    if (!summa || summa <= 0) return showMsg('Summa kiriting!', false);

    try {
      const body = { ishchi_id, ishchi_name, obyekt, blok: blok || null, qavat: qavat || null, tur, summa, sana, month_year, izoh };
      if (this._payPhotoB64) body.image_base64 = this._payPhotoB64;
      let res;
      if (this._editPaymentId) {
        res = await API.put('/api/ishchilar/payments/' + this._editPaymentId, body);
      } else {
        res = await API.post('/api/ishchilar/payments', body);
      }
      if (!res.ok) return showMsg(res.error || 'Xato!', false);
      const wasEdit = !!this._editPaymentId;
      showMsg(wasEdit ? '✅ Yangilandi!' : '✅ Saqlandi!', true);
      this._payPhotoB64 = '';
      this._editPaymentId = null;
      this._editPayData = null;
      await this._loadWorkerPayments();
      if (document.getElementById('pay-tab-content')) {
        if (wasEdit) this._switchPayTab('tarix');
        else this._renderPayTabContent('forma');
      }
    } catch(e) { showMsg('Xato: ' + e.message, false); }
  },

  async _deletePayment(id) {
    if (!confirm("To'lovni o'chirmoqchimisiz?")) return;
    try {
      const res = await API.del('/api/ishchilar/payments/' + id);
      if (!res.ok) { alert(res.error || 'Xato!'); return; }
      await this._loadWorkerPayments();
      this._renderPayTabContent(this._payTab || 'tarix');
    } catch(e) { alert('Xato: ' + e.message); }
  },

  _calcWorkerBalance(wid) {
    const w = this._workers.find(x => x.id === wid);
    if (!w) return null;
    const start = new Date(w.created_at || Date.now());
    const now = new Date();
    const months = Math.max(1, (now.getFullYear()-start.getFullYear())*12 + now.getMonth()-start.getMonth()+1);
    const totalOwed = months * (Number(w.oylik)||0);
    let paid = 0;
    for (const p of this._workerPayments||[]) {
      if (p.ishchi_id === wid && p.tur !== 'bonus') paid += Number(p.summa)||0;
    }
    return { oylik: Number(w.oylik)||0, totalOwed, paid, qoldi: totalOwed - paid };
  },

  _onIshchiSelect() {
    const sel = document.getElementById('pay-ishchi');
    const infoEl = document.getElementById('pay-ishchi-info');
    if (!sel || !infoEl) return;
    const wid = sel.value;
    if (!wid) { infoEl.style.display = 'none'; return; }
    const bal = this._calcWorkerBalance(wid);
    if (!bal) { infoEl.style.display = 'none'; return; }
    const fmt = n => Math.round(Math.abs(n)).toLocaleString('uz-UZ');
    const q = bal.qoldi;
    infoEl.style.display = '';
    infoEl.style.background = q < 0 ? '#10b98122' : q > 0 ? '#ef444422' : '#f3f4f6';
    infoEl.style.color = q < 0 ? '#059669' : q > 0 ? '#ef4444' : 'var(--text-secondary)';
    const qStr = q === 0 ? '0' : (q < 0 ? '−' : '') + fmt(q) + ' so\'m';
    infoEl.innerHTML = `Stavka: <b>${fmt(bal.oylik)} so'm/oy</b> &nbsp;·&nbsp; Joriy qoldi: <b>${qStr}</b>${q < 0 ? ' ← ko\'p to\'langan, keyingi oydan ayriladi' : ''}`;
  },

  // ── ISHCHILAR MENYU ──
  _workers: [],
  _workerPayments: [],
  _wrkTab: 'ishchilar',

  async showIshchilar() {
    this._hideAll();
    document.getElementById('rxr-view-ishchilar').style.display = '';
    await this._loadWorkers();
    this._wrkTab = this._wrkTab || 'ishchilar';
    this._renderIshchilar();
  },

  async _loadWorkers() {
    try {
      const res = await API.get('/api/ishchilar');
      this._workers = res?.ok ? (res.data || []) : [];
    } catch(e) { this._workers = []; }
  },

  async _loadWorkerPayments() {
    try {
      const res = await API.get('/api/ishchilar/payments');
      this._workerPayments = res?.ok ? (res.data || []) : [];
    } catch(e) { this._workerPayments = []; }
  },

  _renderIshchilar() {
    const c = document.getElementById('rxr-view-ishchilar'); if (!c) return;
    const tab = this._wrkTab;
    const tabBtn = (id, lbl, active) =>
      `<button onclick="Rasxot._switchWrkTab('${id}')" style="padding:9px 20px;border:none;cursor:pointer;font-size:13px;font-weight:${active?700:400};border-bottom:${active?'2px solid var(--accent)':'2px solid transparent'};background:transparent;color:${active?'var(--accent)':'var(--text-secondary)'}">${lbl}</button>`;
    c.innerHTML = `
      <div style="display:flex;align-items:center;gap:12px;margin-bottom:0;flex-wrap:wrap">
        <button class="btn btn-outline btn-sm" onclick="Rasxot.render()">← Orqaga</button>
        <h2 style="margin:0;font-size:18px">👤 Xodimlar</h2>
      </div>
      <div style="display:flex;border-bottom:1px solid var(--border);margin-bottom:18px;margin-top:12px">
        ${tabBtn('ishchilar','👤 Ishchilar', tab==='ishchilar')}
        ${tabBtn('abyomchilar','👷 Abyomchilar', tab==='abyomchilar')}
      </div>
      <div id="wrk-tab-content"></div>`;
    this._renderWrkTabContent(tab);
    if (typeof App !== 'undefined') setTimeout(() => App.translateAllText(), 0);
  },

  _switchWrkTab(tab) {
    this._wrkTab = tab;
    const c = document.getElementById('rxr-view-ishchilar'); if (!c) return;
    c.querySelectorAll('[onclick^="Rasxot._switchWrkTab"]').forEach(btn => {
      const bt = btn.getAttribute('onclick').match(/'(\w+)'/)?.[1];
      const active = bt === tab;
      btn.style.fontWeight = active ? '700' : '400';
      btn.style.borderBottom = active ? '2px solid var(--accent)' : '2px solid transparent';
      btn.style.color = active ? 'var(--accent)' : 'var(--text-secondary)';
    });
    this._renderWrkTabContent(tab);
  },

  _renderWrkTabContent(tab) {
    const c = document.getElementById('wrk-tab-content'); if (!c) return;
    c.innerHTML = tab === 'ishchilar' ? this._buildIshchilarTabHtml() : this._buildAbyomchilarTabHtml();
    if (typeof App !== 'undefined') setTimeout(() => App.translateAllText(), 0);
  },

  _buildIshchilarTabHtml() {
    const obyektlar = (App.data.obyektlar || []).filter(o => o !== 'Barchasi');
    const obyektOpts = obyektlar.map(o => `<option value="${this.esc(o)}">${this.esc(o)}</option>`).join('');
    return `
      <div style="display:flex;align-items:center;gap:8px;margin-bottom:14px;flex-wrap:wrap">
        <h3 style="margin:0;font-size:16px">👤 Ishchilar ro'yxati</h3>
        <button class="btn btn-primary btn-sm" style="margin-left:auto" onclick="Rasxot._showWrkForm()">+ Yangi ishchi</button>
      </div>
      <div id="wrk-form-wrap" style="display:none" class="card mb-16">
        <div style="padding:16px">
          <div class="f-label">Ism familiya *</div>
          <input class="f-input" id="wrk-name" placeholder="Ism familiya...">
          <div class="f-label">Telefon</div>
          <input class="f-input" id="wrk-phone" placeholder="+998...">
          <div class="f-label">Obyekt</div>
          <select class="f-select" id="wrk-obyekt">
            <option value="">— Tanlang —</option>${obyektOpts}
          </select>
          <div class="f-label">Oylik stavka (so'm)</div>
          <input class="f-input" id="wrk-oylik" type="text" inputmode="numeric" data-num="1" placeholder="0">
          <input type="hidden" id="wrk-edit-id">
          <div style="display:flex;gap:8px;margin-top:8px">
            <button class="btn btn-primary" style="flex:1;background:#10b981;border-color:#10b981" onclick="Rasxot._saveWorker()">💾 Saqlash</button>
            <button class="btn btn-outline" onclick="Rasxot._hideWrkForm()">Bekor</button>
          </div>
          <div id="wrk-msg" style="display:none;margin-top:6px"></div>
        </div>
      </div>
      <div class="card" style="overflow:hidden">
        <table style="width:100%;border-collapse:collapse;font-size:13px">
          <thead><tr style="background:var(--bg-secondary);font-size:11px;color:var(--text-secondary)">
            <th style="padding:8px 14px;text-align:left">#</th>
            <th style="padding:8px 14px;text-align:left">Ism</th>
            <th style="padding:8px 14px;text-align:left">Telefon</th>
            <th style="padding:8px 14px;text-align:left">Obyekt</th>
            <th style="padding:8px 14px;text-align:right">Oylik</th>
            <th style="padding:8px 14px;text-align:center">Amal</th>
          </tr></thead>
          <tbody>
            ${!this._workers.length ? '<tr><td colspan="6" style="text-align:center;padding:20px;color:var(--text-muted)">Ishchilar yo\'q</td></tr>' : ''}
            ${this._workers.map((w, i) => `
              <tr style="border-top:1px solid var(--border)">
                <td style="padding:9px 14px;color:var(--text-muted)">${i+1}</td>
                <td style="padding:9px 14px;font-weight:600">${this.esc(w.name)}</td>
                <td style="padding:9px 14px;color:var(--text-secondary)">${this.esc(w.phone||'—')}</td>
                <td style="padding:9px 14px;color:var(--text-secondary)">${this.esc(w.obyekt||'—')}</td>
                <td style="padding:9px 14px;text-align:right;font-weight:600;color:#6366f1">${w.oylik ? Math.round(Number(w.oylik)).toLocaleString('uz-UZ')+' so\'m' : '—'}</td>
                <td style="padding:9px 14px;text-align:center">
                  <div style="display:flex;gap:6px;justify-content:center">
                    <button class="btn btn-sm btn-outline" onclick="Rasxot._editWorker('${w.id}')">✏️</button>
                    <button class="btn btn-sm btn-outline" style="color:var(--red);border-color:var(--red)" onclick="Rasxot._deleteWorker('${w.id}','${this.esc(w.name)}')">🗑</button>
                  </div>
                </td>
              </tr>`).join('')}
          </tbody>
        </table>
      </div>`;
  },

  _buildAbyomchilarTabHtml() {
    return `
      <div style="display:flex;align-items:center;gap:8px;margin-bottom:14px;flex-wrap:wrap">
        <h3 style="margin:0;font-size:16px">👷 Abyomchilar (Brigadalar)</h3>
        <button class="btn btn-primary btn-sm" style="margin-left:auto" onclick="Rasxot.showBrigades()">➕ Boshqarish</button>
      </div>
      <div class="card" style="overflow:hidden">
        <table style="width:100%;border-collapse:collapse;font-size:13px">
          <thead><tr style="background:var(--bg-secondary);font-size:11px;color:var(--text-secondary)">
            <th style="padding:8px 14px;text-align:left">#</th><th style="padding:8px 14px;text-align:left">Nomi</th>
            <th style="padding:8px 14px;text-align:left">Telefon</th><th style="padding:8px 14px;text-align:center">Havola</th>
          </tr></thead>
          <tbody>
            ${!this.brigades.length ? '<tr><td colspan="4" style="text-align:center;padding:20px;color:var(--text-muted)">Brigadalar yo\'q</td></tr>' : ''}
            ${this.brigades.map((b, i) => `
              <tr style="border-top:1px solid var(--border)">
                <td style="padding:9px 14px;color:var(--text-muted)">${i+1}</td>
                <td style="padding:9px 14px;font-weight:600">${this.esc(b.name)}</td>
                <td style="padding:9px 14px;color:var(--text-secondary)">${this.esc(b.phone||'—')}</td>
                <td style="padding:9px 14px;text-align:center">
                  <button class="btn btn-sm btn-outline" style="color:#8b5cf6;border-color:#8b5cf6" onclick="Rasxot.showBrigadeLink('${b.id}')">🔗 Havola</button>
                </td>
              </tr>`).join('')}
          </tbody>
        </table>
      </div>
      <div style="margin-top:10px;font-size:12px;color:var(--text-muted)">To'liq boshqarish (qo'shish/tahrirlash/o'chirish) uchun "Boshqarish" tugmasini bosing.</div>`;
  },

  _showWrkForm(w) {
    const wrap = document.getElementById('wrk-form-wrap'); if (!wrap) return;
    if (w) {
      document.getElementById('wrk-name').value = w.name || '';
      document.getElementById('wrk-phone').value = w.phone || '';
      document.getElementById('wrk-obyekt').value = w.obyekt || '';
      document.getElementById('wrk-oylik').value = w.oylik ? Utils.numFmt(Math.round(Number(w.oylik))) : '';
      document.getElementById('wrk-edit-id').value = w.id;
    } else {
      ['wrk-name','wrk-phone','wrk-oylik'].forEach(id => { const el=document.getElementById(id); if(el) el.value=''; });
      document.getElementById('wrk-obyekt').value = '';
      document.getElementById('wrk-edit-id').value = '';
    }
    wrap.style.display = '';
    wrap.scrollIntoView({ behavior:'smooth', block:'nearest' });
  },

  _hideWrkForm() {
    const wrap = document.getElementById('wrk-form-wrap'); if (wrap) wrap.style.display = 'none';
  },

  _editWorker(id) {
    const w = this._workers.find(x => x.id === id);
    if (w) this._showWrkForm(w);
  },

  async _saveWorker() {
    const name = document.getElementById('wrk-name')?.value?.trim() || '';
    const phone = document.getElementById('wrk-phone')?.value?.trim() || '';
    const obyekt = document.getElementById('wrk-obyekt')?.value || '';
    const oylikRaw = document.getElementById('wrk-oylik')?.value?.replace(/\s/g,'').replace(/,/g,'.') || '0';
    const oylik = parseFloat(oylikRaw) || 0;
    const editId = document.getElementById('wrk-edit-id')?.value || '';
    const msgEl = document.getElementById('wrk-msg');
    const showMsg = (t, ok) => { if (!msgEl) return; msgEl.style.cssText = `display:block;padding:8px 12px;border-radius:7px;font-size:13px;background:${ok?'#10b98122':'#ef444422'};color:${ok?'#10b981':'#ef4444'}`; msgEl.textContent = t; };
    if (!name) return showMsg('Ism kiriting!', false);
    try {
      if (editId) {
        await API.put('/api/ishchilar/'+editId, { name, phone, obyekt, oylik });
      } else {
        await API.post('/api/ishchilar', { name, phone, obyekt, oylik });
      }
      this._hideWrkForm();
      await this._loadWorkers();
      this._renderWrkTabContent('ishchilar');
    } catch(e) { showMsg('Xato: '+e.message, false); }
  },

  async _deleteWorker(id, name) {
    if (!confirm(`"${name}" ishchini o'chirmoqchimisiz?`)) return;
    try {
      await API.del('/api/ishchilar/'+id);
      await this._loadWorkers();
      this._renderWrkTabContent('ishchilar');
    } catch(e) { alert('Xato: '+e.message); }
  },

  // ── ABYOM (prorab tasdiqlash) ──
  _abyoms: [],
  _abyomFilter: 'pending',

  _avStatus(s) {
    return ({
      pending:   { t:'⏳ Kutilmoqda', c:'#f59e0b', bg:'#f59e0b22' },
      jarayonda: { t:'💰 To\'lovda', c:'#6366f1', bg:'#6366f122' },
      yopildi:   { t:'✅ Yopildi', c:'#10b981', bg:'#10b98122' },
      rejected:  { t:'❌ Rad etilgan', c:'#ef4444', bg:'#ef444422' }
    })[s] || { t:s, c:'#6b7280', bg:'#6b728022' };
  },
  _avLines(a) {
    return (Array.isArray(a.lines)?a.lines:[]).map(l => [l.blok,l.qavat].filter(Boolean).join('/')).join(', ') || '—';
  },
  _money(n) { return Math.round(Number(n)||0).toLocaleString('uz-UZ'); },

  async showAbyomList() {
    this._hideAll();
    document.getElementById('rxr-view-abyom').style.display = '';
    await this._loadAbyoms();
    this._renderAbyomList();
  },

  async _loadAbyoms() {
    try { const res = await API.get('/api/abyom/list'); this._abyoms = res?.ok ? (res.data||[]) : []; }
    catch(e) { this._abyoms = []; }
  },

  _renderAbyomList() {
    const c = document.getElementById('rxr-view-abyom');
    if (!c) return;
    const f = this._abyomFilter;
    const counts = { pending:0, jarayonda:0, yopildi:0, rejected:0 };
    this._abyoms.forEach(a => { counts[a.status] = (counts[a.status]||0)+1; });
    let rows = this._abyoms;
    if (f !== 'all') rows = rows.filter(a => a.status === f);

    const tab = (id, label) => `<button class="btn btn-sm ${f===id?'btn-primary':'btn-outline'}" onclick="Rasxot._abyomFilter='${id}';Rasxot._renderAbyomList()">${label}</button>`;

    c.innerHTML = `
      <div style="display:flex;align-items:center;gap:12px;margin-bottom:16px;flex-wrap:wrap">
        <button class="btn btn-outline btn-sm" onclick="Rasxot.render()">← Orqaga</button>
        <h2 style="margin:0;font-size:18px">📋 Abyom tasdiqlash</h2>
        <button class="btn btn-outline btn-sm" style="margin-left:auto" onclick="Rasxot.showAbyomList()">🔄</button>
      </div>
      <div style="display:flex;gap:6px;margin-bottom:14px;flex-wrap:wrap">
        ${tab('pending','⏳ Kutilmoqda ('+counts.pending+')')}
        ${tab('jarayonda','💰 To‘lovda ('+counts.jarayonda+')')}
        ${tab('yopildi','✅ Yopildi ('+counts.yopildi+')')}
        ${tab('all','Hammasi')}
      </div>
      <div style="display:flex;flex-direction:column;gap:12px">
        ${!rows.length ? '<div class="card" style="padding:24px;text-align:center;color:var(--text-muted)">Abyom yo\'q</div>' :
          rows.map(a => this._abyomCardHtml(a, true)).join('')}
      </div>`;
    if (typeof App !== 'undefined') setTimeout(() => App.translateAllText(), 0);
  },

  _abyomCardHtml(a, withActions) {
    const si = this._avStatus(a.status);
    const dt = a.created_at ? new Date(a.created_at).toLocaleDateString('uz-UZ') : '';
    const paid = Number(a.paid_summa)||0, jami = Number(a.jami_summa)||0;
    return `
      <div class="card" style="padding:14px">
        <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:6px">
          <div style="font-size:15px;font-weight:700">👷 ${this.esc(a.brigada_name||'—')}</div>
          <span style="background:${si.bg};color:${si.c};padding:3px 10px;border-radius:8px;font-size:12px;font-weight:700">${si.t}</span>
        </div>
        <div style="font-size:12px;color:var(--text-secondary)">📍 ${this.esc(a.obyekt||'—')} · 🏗 ${this.esc(this._avLines(a))} · 🗓 ${dt}</div>
        ${a.izoh?`<div style="font-size:13px;margin-top:6px">📝 ${this.esc(a.izoh)}</div>`:''}
        ${a.image_url?`<a href="${this.esc(a.image_url)}" target="_blank" style="font-size:12px;color:var(--accent)">📷 Rasm</a>`:''}
        <div style="display:flex;justify-content:space-between;margin-top:8px;padding-top:8px;border-top:1px solid var(--border)">
          <span style="font-size:13px;color:var(--text-secondary)">Jami summa</span>
          <span style="font-size:16px;font-weight:700;color:#8b5cf6">${this._money(jami)} so'm</span>
        </div>
        ${paid>0?`<div style="display:flex;justify-content:space-between;font-size:12px;margin-top:2px"><span style="color:var(--text-secondary)">To'landi / Qoldi</span><span><b style="color:#10b981">${this._money(paid)}</b> / <b style="color:#ef4444">${this._money(jami-paid)}</b></span></div>`:''}
        ${a.reject_reason?`<div style="color:#b91c1c;font-size:12px;margin-top:4px">Sabab: ${this.esc(a.reject_reason)}</div>`:''}
        <div style="display:flex;gap:8px;margin-top:10px;flex-wrap:wrap">
          <button class="btn btn-outline btn-sm" style="flex:1" onclick="Rasxot._showAbyomDoc('${a.id}')">📄 Dalolatnoma</button>
          ${withActions && a.status==='pending' ? `
            <button class="btn btn-primary btn-sm" style="flex:1;background:#10b981;border-color:#10b981" onclick="Rasxot.approveAbyom('${a.id}')">✅ Tasdiqlash</button>
            <button class="btn btn-outline btn-sm" style="color:#ef4444;border-color:#ef4444" onclick="Rasxot.rejectAbyom('${a.id}')">❌ Rad etish</button>
          ` : ''}
        </div>
      </div>`;
  },

  async approveAbyom(id) {
    if (!confirm('Abyomni tasdiqlaysizmi? Tasdiqlangach kassada to\'lov mumkin bo\'ladi.')) return;
    try {
      const res = await API.post('/api/abyom/' + id + '/approve', {});
      if (!res.ok) { alert(res.error || 'Xato!'); return; }
      await this._loadAbyoms(); this._renderAbyomList();
    } catch(e) { alert('Xato: ' + e.message); }
  },

  async rejectAbyom(id) {
    const reason = prompt('Rad etish sababi:');
    if (reason === null) return;
    try {
      const res = await API.post('/api/abyom/' + id + '/reject', { reason });
      if (!res.ok) { alert(res.error || 'Xato!'); return; }
      await this._loadAbyoms(); this._renderAbyomList();
    } catch(e) { alert('Xato: ' + e.message); }
  },

  // ── ABYOM DALOLATNOMA ──
  async _showAbyomDoc(id) {
    id = String(id);
    const a = (this._abyoms || []).find(x => String(x.id) === id);
    if (!a) { alert('Abyom topilmadi'); return; }

    // Eski modalni olib tashlash
    const old = document.getElementById('rxr-abyom-doc-modal');
    if (old) old.remove();

    // Modal yaratish
    const modal = document.createElement('div');
    modal.id = 'rxr-abyom-doc-modal';
    modal.style.cssText = 'position:fixed;inset:0;background:#fff;z-index:1000;overflow-y:auto;display:flex;flex-direction:column';
    modal.innerHTML = `
      <div style="position:sticky;top:0;background:#fff;border-bottom:1px solid var(--border);padding:12px 16px;display:flex;gap:8px;align-items:center;z-index:10">
        <div style="flex:1;font-size:15px;font-weight:700">📄 Dalolatnoma</div>
        <button class="btn btn-outline btn-sm" id="rxr-doc-pdf-btn">⬇ PDF</button>
        <button class="btn btn-outline btn-sm" id="rxr-doc-share-btn" style="color:#6366f1;border-color:#6366f1">📤 Ulashish</button>
        <button class="btn btn-outline btn-sm" id="rxr-doc-print-btn">🖨 Chop</button>
        <button class="btn btn-sm" style="background:#ef4444;color:#fff" onclick="document.getElementById('rxr-abyom-doc-modal').remove()">✕ Yopish</button>
      </div>
      <div id="rxr-doc-body" style="padding:16px;max-width:700px;margin:0 auto;width:100%">
        <div style="text-align:center;padding:30px;color:var(--text-muted)">⏳ Yuklanmoqda...</div>
      </div>`;
    document.body.appendChild(modal);

    // Materiallarni yuklash
    let mats = [];
    try {
      const res = await API.get('/api/abyom/' + id + '/materials-admin');
      mats = res.ok ? (res.data || []) : [];
    } catch(e) {}

    // Dalolatnoma HTMLini qurilish
    const ST = { pending:'⏳ Kutilmoqda', jarayonda:"💰 To'lovda", yopildi:'✅ Yopildi', rejected:'❌ Rad etildi' };
    const jami = Number(a.jami_summa)||0, paid = Number(a.paid_summa)||0, qoldi = jami-paid;
    const lines = (Array.isArray(a.lines)?a.lines:[]).map(l=>[l.blok,l.qavat].filter(Boolean).join('/')).join(', ')||'—';
    const fmtD = s => { try { return new Date(s).toLocaleDateString('uz-UZ'); } catch { return String(s||'').slice(0,10); } };
    const money = n => Math.round(Number(n)||0).toLocaleString('uz-UZ');
    const matTotal = mats.reduce((s,m)=>s+(Number(m.summa)||0),0);

    document.getElementById('rxr-doc-body').innerHTML = `
      <div style="text-align:center;margin-bottom:16px;border-bottom:2px solid var(--border);padding-bottom:14px">
        <div style="font-size:11px;color:var(--text-muted)">№ ${this.esc(String(a.id).slice(-8))} &nbsp;·&nbsp; ${fmtD(a.created_at)}</div>
        <h2 style="font-size:16px;font-weight:800;text-transform:uppercase;margin-top:4px">ISH BAJARILGANLIK DALOLATNOMASI</h2>
      </div>
      <table style="width:100%;border-collapse:collapse;font-size:14px;margin-bottom:14px">
        <tr><td style="padding:7px 4px;color:var(--text-muted);width:38%">Brigada</td><td style="padding:7px 4px;font-weight:700">${this.esc(a.brigada_name||'—')}</td></tr>
        <tr style="background:var(--bg-secondary)"><td style="padding:7px 4px;color:var(--text-muted)">Obyekt</td><td style="padding:7px 4px">${this.esc(a.obyekt||'—')}</td></tr>
        <tr><td style="padding:7px 4px;color:var(--text-muted)">Holat</td><td style="padding:7px 4px"><b>${ST[a.status]||a.status}</b></td></tr>
        <tr style="background:var(--bg-secondary)"><td style="padding:7px 4px;color:var(--text-muted)">Joylar</td><td style="padding:7px 4px">${this.esc(lines)}</td></tr>
        ${a.izoh ? `<tr><td style="padding:7px 4px;color:var(--text-muted)">Qilingan ishlar</td><td style="padding:7px 4px">${this.esc(a.izoh)}</td></tr>` : ''}
        ${a.reject_reason ? `<tr><td style="padding:7px 4px;color:#b91c1c">Rad sababi</td><td style="padding:7px 4px;color:#b91c1c">${this.esc(a.reject_reason)}</td></tr>` : ''}
      </table>
      ${mats.length ? `<div style="margin-bottom:14px">
        <div style="font-size:12px;font-weight:700;color:var(--text-muted);margin-bottom:8px;text-transform:uppercase">📦 Materiallar</div>
        <table style="width:100%;border-collapse:collapse;font-size:13px">
          <tr style="background:var(--bg-secondary)"><th style="border:1px solid var(--border);padding:6px">#</th><th style="border:1px solid var(--border);padding:6px;text-align:left">Mahsulot</th><th style="border:1px solid var(--border);padding:6px">O'lchov</th><th style="border:1px solid var(--border);padding:6px;text-align:right">Miqdor</th><th style="border:1px solid var(--border);padding:6px;text-align:right">Summa</th></tr>
          ${mats.map((m,i)=>`<tr><td style="border:1px solid var(--border);padding:6px;text-align:center">${i+1}</td><td style="border:1px solid var(--border);padding:6px">${this.esc(m.mahsulot)}</td><td style="border:1px solid var(--border);padding:6px;text-align:center">${this.esc(m.olv||'')}</td><td style="border:1px solid var(--border);padding:6px;text-align:right">${m.miqdor}</td><td style="border:1px solid var(--border);padding:6px;text-align:right">${money(m.summa)}</td></tr>`).join('')}
          <tr style="font-weight:700;background:var(--bg-secondary)"><td colspan="4" style="border:1px solid var(--border);padding:6px;text-align:right">Jami:</td><td style="border:1px solid var(--border);padding:6px;text-align:right">${money(matTotal)} so'm</td></tr>
        </table></div>` : '<div style="color:var(--text-muted);font-size:13px;margin-bottom:14px">Materiallar topilmadi</div>'}
      <div style="border-top:2px solid var(--border);padding-top:12px">
        <div style="display:flex;justify-content:space-between;padding:7px 0;font-size:14px"><span style="color:var(--text-muted)">Jami summa</span><b style="font-size:16px">${money(jami)} so'm</b></div>
        ${paid>0?`<div style="display:flex;justify-content:space-between;padding:7px 0;font-size:14px"><span style="color:var(--text-muted)">To'landi</span><span style="color:#10b981;font-weight:700">${money(paid)} so'm</span></div>
        <div style="display:flex;justify-content:space-between;padding:7px 0;font-size:14px"><b>Qoldi</b><b style="color:#ef4444;font-size:16px">${money(qoldi)} so'm</b></div>`:''}
      </div>
      ${a.image_url ? `<div style="margin-top:12px"><div style="font-size:12px;font-weight:700;color:var(--text-muted);margin-bottom:6px;text-transform:uppercase">📷 Rasm</div><img src="${this.esc(a.image_url)}" style="max-width:100%;border-radius:9px" onerror="this.style.display='none'"></div>` : ''}
      ${a.qr_token ? `<div style="text-align:center;margin-top:16px;padding-top:12px;border-top:1px dashed var(--border)"><img src="/api/qr?size=160&text=${encodeURIComponent(a.qr_token)}" style="width:140px;height:140px" onerror="this.style.display='none'"><div style="font-size:11px;color:var(--text-muted);margin-top:4px">QR kod</div></div>` : ''}
    `;

    // Tugmalar
    document.getElementById('rxr-doc-pdf-btn').onclick = () => this._abyomDocPdf(a, mats, false);
    document.getElementById('rxr-doc-share-btn').onclick = () => this._abyomDocPdf(a, mats, true);
    document.getElementById('rxr-doc-print-btn').onclick = () => window.print();
  },

  async _shareOrSave(filename, doc) {
    const bytes = doc.output('arraybuffer');
    const blob = new Blob([bytes], { type: 'application/pdf' });
    const file = new File([blob], filename, { type: 'application/pdf' });
    if (navigator.share && navigator.canShare?.({ files: [file] })) {
      try { await navigator.share({ files: [file], title: filename }); return; }
      catch(e) { if (e.name === 'AbortError') return; }
    }
    doc.save(filename);
  },

  async _abyomDocPdf(a, mats, doShare = false) {
    if (typeof window.jspdf === 'undefined') { alert('jsPDF yuklanmadi'); return; }
    const { jsPDF } = window.jspdf;
    const doc = new jsPDF({ unit: 'mm', format: 'a4' });
    const W = doc.internal.pageSize.getWidth();
    const lpad = 15, rpad = W - 15, lh = 7;
    const ST = { pending:"Kutilmoqda", jarayonda:"To'lovda", yopildi:"Yopildi", rejected:"Rad" };
    const fmtD = s => { try { return new Date(s).toLocaleDateString('uz-UZ'); } catch { return String(s||'').slice(0,10); } };
    const money = n => Math.round(Number(n)||0).toLocaleString('uz-UZ');
    const jami = Number(a.jami_summa)||0, paid = Number(a.paid_summa)||0, qoldi = jami-paid;
    const lines = (Array.isArray(a.lines)?a.lines:[]).map(l=>[l.blok,l.qavat].filter(Boolean).join('/')).join(', ')||'—';
    let y = 18;

    doc.setFontSize(13); doc.setFont(undefined,'bold');
    doc.text('ISH BAJARILGANLIK DALOLATNOMASI', W/2, y, { align:'center' });
    y += 5; doc.setFontSize(9); doc.setFont(undefined,'normal');
    doc.text('№ ' + String(a.id).slice(-8) + '   ·   ' + fmtD(a.created_at), W/2, y, { align:'center' });
    y += 6; doc.setDrawColor(200); doc.line(lpad, y, rpad, y); y += 5;

    const info = [['Brigada:', a.brigada_name||'—'], ['Obyekt:', a.obyekt||'—'], ['Joylar:', lines], ['Holat:', ST[a.status]||a.status]];
    if (a.izoh) info.push(['Qilingan ishlar:', a.izoh]);
    if (a.reject_reason) info.push(['Rad sababi:', a.reject_reason]);
    doc.setFontSize(10);
    for (const [lbl,val] of info) {
      doc.setFont(undefined,'bold'); doc.text(lbl, lpad, y);
      doc.setFont(undefined,'normal');
      const wr = doc.splitTextToSize(String(val), rpad-lpad-38);
      doc.text(wr, lpad+38, y); y += Math.max(lh, wr.length*lh);
    }
    y += 3;
    if (mats.length) {
      doc.setFont(undefined,'bold'); doc.setFontSize(10); doc.text('MATERIALLAR:', lpad, y); y += 5;
      const cw = [8,82,22,18,30];
      const heads = ['#','Mahsulot',"O'lchov",'Miqdor','Summa'];
      doc.setFillColor(240,240,240); doc.rect(lpad, y-4, rpad-lpad, 6, 'F');
      doc.setFontSize(8); doc.setFont(undefined,'bold');
      let cx = lpad; for (let i=0;i<heads.length;i++) { doc.text(heads[i], cx+1, y); cx+=cw[i]; }
      y+=2; doc.setDrawColor(180); doc.line(lpad,y,rpad,y); y+=3;
      doc.setFont(undefined,'normal'); let matTotal=0;
      for (let i=0;i<mats.length;i++) {
        const m=mats[i]; const sum=Number(m.summa)||0; matTotal+=sum;
        const row=[String(i+1), m.mahsulot||'', m.olv||'', String(Number(m.miqdor)||0), money(sum)];
        cx=lpad; for (let j=0;j<row.length;j++) { const t=doc.splitTextToSize(row[j],cw[j]-2); doc.text(t,cx+1,y); cx+=cw[j]; }
        y+=lh; if(y>272){doc.addPage();y=18;}
      }
      doc.line(lpad,y,rpad,y); y+=4;
      doc.setFont(undefined,'bold'); doc.setFontSize(10);
      doc.text('Jami materiallar:', lpad, y); doc.text(money(mats.reduce((s,m)=>s+(Number(m.summa)||0),0))+" so'm", rpad, y, {align:'right'}); y+=8;
    }
    doc.setDrawColor(180); doc.line(lpad,y,rpad,y); y+=5;
    doc.setFont(undefined,'bold'); doc.setFontSize(11); doc.text('HISOB-KITOB:', lpad, y); y+=6;
    doc.setFontSize(10);
    for (const [l,v] of [['Jami summa:',money(jami)+" so'm"],["To'landi:",money(paid)+" so'm"],['Qoldi:',money(qoldi)+" so'm"]]) {
      doc.setFont(undefined,'bold'); doc.text(l,lpad,y);
      doc.setFont(undefined,'normal'); doc.text(v,rpad,y,{align:'right'}); y+=lh;
    }
    if (a.image_url) {
      try {
        if(y>230){doc.addPage();y=18;}
        y+=4; doc.setFont(undefined,'bold'); doc.setFontSize(10); doc.text('RASM:', lpad, y); y+=4;
        const r=await fetch(a.image_url); const blob=await r.blob();
        const b64=await new Promise((res,rej)=>{const rd=new FileReader();rd.onload=e=>res(e.target.result);rd.onerror=rej;rd.readAsDataURL(blob);});
        const props=doc.getImageProperties(b64);
        const imgW=Math.min(rpad-lpad,110); const imgH=imgW/(props.width/props.height);
        if(y+imgH>280){doc.addPage();y=18;}
        doc.addImage(b64,props.fileType||'JPEG',lpad,y,imgW,imgH);
      } catch(e){}
    }
    const filename = 'Dalolatnoma_' + String(a.id).slice(-8) + '_' + new Date().toISOString().slice(0,10) + '.pdf';
    if (doShare) { await this._shareOrSave(filename, doc); } else { doc.save(filename); }
  },

  // ── KASSA ──
  showKassa() {
    this._hideAll();
    document.getElementById('rxr-view-kassa').style.display = '';
    this._renderKassa();
  },

  async _renderKassa() {
    const c = document.getElementById('rxr-view-kassa');
    if (!c) return;
    // jarayondagi (tasdiqlangan, to'lov kutayotgan) abyomlar
    await this._loadAbyoms();
    const active = this._abyoms.filter(a => a.status === 'jarayonda');
    c.innerHTML = `
      <div style="display:flex;align-items:center;gap:12px;margin-bottom:16px;flex-wrap:wrap">
        <button class="btn btn-outline btn-sm" onclick="Rasxot.render()">← Orqaga</button>
        <h2 style="margin:0;font-size:18px">💰 Kassa</h2>
      </div>
      <div class="card" style="padding:16px;margin-bottom:16px">
        <div class="f-label">📷 QR kod / kod kiriting</div>
        <div style="display:flex;gap:8px">
          <input class="f-input" id="kassa-code" placeholder="Abyom QR kodi..." style="margin-bottom:0;flex:1">
          <button class="btn btn-primary" onclick="Rasxot._kassaLookup()">Ochish</button>
        </div>
        <div id="kassa-result" style="margin-top:12px"></div>
      </div>
      <div style="font-size:13px;font-weight:700;color:var(--text-secondary);margin-bottom:10px">💰 To'lov kutayotgan abyomlar (${active.length})</div>
      <div style="display:flex;flex-direction:column;gap:12px">
        ${!active.length ? '<div class="card" style="padding:20px;text-align:center;color:var(--text-muted)">Yo\'q</div>' :
          active.map(a => `<div onclick="Rasxot._openKassaPay('${a.id}')" style="cursor:pointer">${this._abyomCardHtml(a, false)}</div>`).join('')}
      </div>`;
    if (typeof App !== 'undefined') setTimeout(() => App.translateAllText(), 0);
  },

  async _kassaLookup() {
    const code = (document.getElementById('kassa-code')?.value || '').trim();
    const box = document.getElementById('kassa-result');
    if (!code) return;
    box.innerHTML = '<div style="color:var(--text-muted)">⏳</div>';
    try {
      const res = await API.get('/api/abyom/by-qr/' + encodeURIComponent(code));
      if (!res.ok) { box.innerHTML = '<div style="color:#ef4444">'+(res.error||'Topilmadi')+'</div>'; return; }
      box.innerHTML = this._kassaPayFormHtml(res.data);
    } catch(e) { box.innerHTML = '<div style="color:#ef4444">'+e.message+'</div>'; }
  },

  _openKassaPay(id) {
    const a = this._abyoms.find(x => x.id === id);
    if (!a) return;
    const box = document.getElementById('kassa-result');
    if (box) { box.innerHTML = this._kassaPayFormHtml(a); box.scrollIntoView({behavior:'smooth',block:'nearest'}); }
    const codeEl = document.getElementById('kassa-code'); if (codeEl) codeEl.value = a.qr_token || '';
  },

  _kassaPayFormHtml(a) {
    const jami = Number(a.jami_summa)||0, paid = Number(a.paid_summa)||0, qoldi = jami - paid;
    if (a.status === 'pending') return `<div style="color:#f59e0b">⏳ Bu abyom hali prorab tomonidan tasdiqlanmagan.</div>`;
    if (a.status === 'rejected') return `<div style="color:#ef4444">❌ Bu abyom rad etilgan.</div>`;
    if (a.status === 'yopildi') return `<div style="color:#10b981">✅ Bu abyom to'liq to'langan (yopildi).</div>`;
    return `
      <div style="border:1px solid var(--border);border-radius:10px;padding:14px">
        <div style="font-size:15px;font-weight:700">👷 ${this.esc(a.brigada_name)}</div>
        <div style="font-size:12px;color:var(--text-secondary)">📍 ${this.esc(a.obyekt)} · 🏗 ${this.esc(this._avLines(a))}</div>
        ${a.izoh?`<div style="font-size:13px;margin-top:6px">📝 ${this.esc(a.izoh)}</div>`:''}
        ${a.image_url?`<a href="${this.esc(a.image_url)}" target="_blank" style="font-size:12px;color:var(--accent)">📷 Rasm</a>`:''}
        <div style="margin-top:10px;padding-top:10px;border-top:1px solid var(--border)">
          <div style="display:flex;justify-content:space-between;font-size:13px"><span style="color:var(--text-secondary)">Jami</span><b>${this._money(jami)} so'm</b></div>
          <div style="display:flex;justify-content:space-between;font-size:13px"><span style="color:var(--text-secondary)">To'langan</span><b style="color:#10b981">${this._money(paid)} so'm</b></div>
          <div style="display:flex;justify-content:space-between;font-size:14px"><span style="color:var(--text-secondary)">Berilishi kerak (qoldi)</span><b style="color:#ef4444">${this._money(qoldi)} so'm</b></div>
        </div>
        <div class="f-label" style="margin-top:12px">💵 Berilayotgan summa</div>
        <input class="f-input" id="kassa-amount" type="text" inputmode="numeric" data-num="1" placeholder="0" value="${Utils.numFmt(qoldi)}">
        <button class="btn btn-primary btn-full" style="background:#059669;border-color:#059669" onclick="Rasxot._payAbyom('${a.id}')">💰 TO'LOVNI TASDIQLASH</button>
      </div>`;
  },

  async _payAbyom(id) {
    const raw = (document.getElementById('kassa-amount')?.value || '').replace(/\s/g,'').replace(/,/g,'.');
    const amount = parseFloat(raw) || 0;
    if (amount <= 0) { alert('Summani kiriting!'); return; }
    try {
      const res = await API.post('/api/abyom/' + id + '/pay', { amount });
      if (!res.ok) { alert(res.error || 'Xato!'); return; }
      const closed = res.data && res.data.status === 'yopildi';
      alert(closed ? '✅ To\'liq to\'landi — abyom yopildi!' : '✅ To\'lov qabul qilindi. Qoldi: ' + this._money((Number(res.data.jami_summa)||0)-(Number(res.data.paid_summa)||0)) + ' so\'m');
      this._renderKassa();
    } catch(e) { alert('Xato: ' + e.message); }
  },

  // ── Helpers ──
  _hideAll() {
    ['hub','new','list','brigades','hisobot','bloklar','ishhaqi','abyom','kassa','ishchilar'].forEach(v => {
      const el = document.getElementById('rxr-view-' + v);
      if (el) el.style.display = 'none';
    });
  },

  esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  }
};
window.Rasxot = Rasxot;
