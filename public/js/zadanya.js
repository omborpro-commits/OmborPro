/**
 * Zadanyalar — obyekt bo'yicha sanali topshiriqlar (oylik kalendar).
 * Har zadanya aniq ijrochiga (foydalanuvchi yoki abyomchi-brigada) + ish turiga biriktiriladi.
 * Boshlanish kuniga ▶, tugash kuniga ⏹ marker chiziladi. Boshliq/prorab/PTO izoh yoza oladi.
 */
const Zadanya = {
  _obyektlar: [],
  _obyekt: '',
  _oy: '',                 // "YYYY-MM"
  _items: [],
  _ishTurlari: [],
  _blocks: [],
  _meta: { users: [], brigades: [] },
  _ROLE_LABELS: { prorab: 'Prorab', skladchi: 'Skladchi', snabjenec: 'Snabjenec', abyomchi: 'Abyomchi (brigada)' },
  _STATUS_LABELS: { rejada: 'Rejada', jarayonda: 'Jarayonda', bajarildi: 'Bajarildi', kechikkan: 'Kechikkan' },
  _WD: ['Du', 'Se', 'Cho', 'Pa', 'Ju', 'Sha', 'Ya'],
  _MON: ['Yanvar', 'Fevral', 'Mart', 'Aprel', 'May', 'Iyun', 'Iyul', 'Avgust', 'Sentabr', 'Oktabr', 'Noyabr', 'Dekabr'],

  async init() {
    const root = document.getElementById('zadanya-root');
    if (!root) return;
    this._obyektlar = (App.data?.obyektlar || [])
      .map(o => typeof o === 'string' ? o : (o.nom || o.name || o))
      .filter(o => o && o !== 'Barchasi');
    if (!this._obyekt && this._obyektlar.length) this._obyekt = this._obyektlar[0];
    if (!this._oy) { const d = new Date(); this._oy = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`; }
    this._renderShell();
    if (this._obyekt) { await this._load(); this._renderBody(); }
  },

  _canCreate() {
    const r = App.currentUser?.role;
    return ['admin', 'owner', 'prorab'].includes(r) || (App.canDoAction && App.canDoAction('zadanya_create', this._obyekt));
  },
  _canComment() {
    const r = App.currentUser?.role;
    return ['admin', 'owner', 'boshliq', 'prorab', 'pto'].includes(r) || (App.canDoAction && App.canDoAction('zadanya_comment', this._obyekt));
  },
  _canEdit() {
    const r = App.currentUser?.role;
    return ['admin', 'owner', 'prorab'].includes(r) || (App.canDoAction && App.canDoAction('zadanya_edit', this._obyekt));
  },

  _renderShell() {
    const root = document.getElementById('zadanya-root');
    if (!root) return;
    const obOpts = this._obyektlar.map(o => `<option value="${this._a(o)}" ${o === this._obyekt ? 'selected' : ''}>${o}</option>`).join('');
    root.innerHTML = `
      <div style="padding:20px 0 0">
        <div style="display:flex;gap:12px;align-items:flex-end;flex-wrap:wrap;margin-bottom:16px">
          <div>
            <div class="f-label">Obyekt</div>
            <select class="f-select" id="zdn-obyekt" style="width:220px" onchange="Zadanya._onObyekt(this.value)">
              <option value="">— Obyekt —</option>${obOpts}
            </select>
          </div>
          <div style="display:flex;gap:6px;align-items:center">
            <button class="btn btn-outline btn-sm" onclick="Zadanya._navOy(-1)">◀</button>
            <div id="zdn-oy-label" style="min-width:140px;text-align:center;font-weight:600">${this._oyLabel()}</div>
            <button class="btn btn-outline btn-sm" onclick="Zadanya._navOy(1)">▶</button>
          </div>
          <div style="flex:1"></div>
          ${this._canCreate() ? `<button class="btn btn-primary" onclick="Zadanya.openCreate()">➕ Yangi zadanya</button>` : ''}
        </div>
        <div id="zdn-body">${this._obyekt ? '' : '<div style="color:var(--text-muted)">Obyekt tanlang</div>'}</div>
      </div>
    `;
  },

  _oyLabel() {
    const [y, m] = this._oy.split('-').map(Number);
    return `${this._MON[m - 1]} ${y}`;
  },

  async _onObyekt(ob) {
    this._obyekt = ob;
    const body = document.getElementById('zdn-body');
    if (!ob) { if (body) body.innerHTML = ''; return; }
    if (body) body.innerHTML = '<div style="padding:20px;color:var(--text-muted)">⏳ Yuklanmoqda...</div>';
    await this._load();
    this._renderBody();
  },

  async _navOy(delta) {
    let [y, m] = this._oy.split('-').map(Number);
    m += delta;
    if (m < 1) { m = 12; y--; }
    if (m > 12) { m = 1; y++; }
    this._oy = `${y}-${String(m).padStart(2, '0')}`;
    const lab = document.getElementById('zdn-oy-label');
    if (lab) lab.textContent = this._oyLabel();
    if (this._obyekt) { await this._load(); this._renderBody(); }
  },

  async _load() {
    const q = `?obyekt=${encodeURIComponent(this._obyekt)}&oy=${this._oy}`;
    const res = await API.get('/api/zadanya' + q);
    this._items = res?.data || [];
    this._zayavkaDeliveries = [];
    try {
      const zRes = await API.getZayavka({ obyekt: this._obyekt });
      if (zRes?.ok) {
        this._zayavkaDeliveries = (zRes.data || []).filter(z => z.yetkazish_sana && z.yetkazish_sana.startsWith(this._oy));
      }
    } catch (e) {
      console.warn("Zayavkalarni yuklashda xato:", e);
    }
  },

  // ── Kalendar grid ──
  _renderBody() {
    const body = document.getElementById('zdn-body');
    if (!body) return;
    const [y, m] = this._oy.split('-').map(Number);
    const first = new Date(y, m - 1, 1);
    const daysInMonth = new Date(y, m, 0).getDate();
    let startWd = first.getDay(); // 0=Yak..6=Shan
    startWd = (startWd + 6) % 7    // sana → { starts:[], ends:[], deliveries:[] }
    const byDay = {};
    const dayKey = (d) => `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
    for (const z of this._items) {
      if (z.sana_boshlanish && z.sana_boshlanish.startsWith(this._oy)) {
        const d = Number(z.sana_boshlanish.slice(8, 10));
        (byDay[d] = byDay[d] || { starts: [], ends: [], deliveries: [] }).starts.push(z);
      }
      if (z.sana_tugash && z.sana_tugash.startsWith(this._oy)) {
        const d = Number(z.sana_tugash.slice(8, 10));
        (byDay[d] = byDay[d] || { starts: [], ends: [], deliveries: [] }).ends.push(z);
      }
    }
    for (const z of (this._zayavkaDeliveries || [])) {
      const d = Number(z.yetkazish_sana.slice(8, 10));
      (byDay[d] = byDay[d] || { starts: [], ends: [], deliveries: [] }).deliveries.push(z);
    }
 
    const today = this._today();
    const cells = [];
    for (let i = 0; i < startWd; i++) cells.push('<div class="zdn-cell zdn-empty"></div>');
    for (let d = 1; d <= daysInMonth; d++) {
      const key = dayKey(d);
      const isToday = key === today;
      const dd = byDay[d] || { starts: [], ends: [], deliveries: [] };
      const chips = [
        ...dd.starts.map(z => this._chip(z, 'start')),
        ...dd.ends.map(z => this._chip(z, 'end')),
        ...dd.deliveries.map(z => this._zayavkaChip(z)),
      ].join('');
      cells.push(`
        <div class="zdn-cell">
          <div class="zdn-daynum ${isToday ? 'zdn-today' : ''}">${d}</div>
          <div class="zdn-chips">${chips}</div>
        </div>`);
    }
    const wdHead = this._WD.map(w => `<div class="zdn-wd">${w}</div>`).join('');
    body.innerHTML = `
      <style>
        .zdn-grid{display:grid;grid-template-columns:repeat(7,1fr);gap:6px}
        .zdn-wd{text-align:center;font-size:12px;font-weight:600;color:var(--text-muted);padding:4px 0}
        .zdn-cell{min-height:96px;background:var(--bg-card);border:1px solid var(--border);border-radius:var(--radius-sm);padding:4px}
        .zdn-empty{background:transparent;border:none}
        .zdn-daynum{font-size:12px;color:var(--text-muted);font-weight:600;margin-bottom:3px}
        .zdn-today{display:inline-block;background:var(--accent);color:#fff;border-radius:50%;width:20px;height:20px;text-align:center;line-height:20px}
        .zdn-chips{display:flex;flex-direction:column;gap:3px}
        .zdn-chip{font-size:11px;padding:2px 5px;border-radius:4px;cursor:pointer;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;border-left:3px solid transparent}
        .zdn-chip:hover{filter:brightness(1.1)}
        .zdn-start{background:rgba(34,197,94,.15);border-left-color:#22c55e}
        .zdn-end{background:rgba(239,68,68,.12);border-left-color:#ef4444}
        .zdn-delivery{background:rgba(249,115,22,.15);border-left-color:#f97316}
        .zdn-overdue{outline:1px solid #ef4444}
        .zdn-done{opacity:.55;text-decoration:line-through}
        @media(max-width:640px){.zdn-cell{min-height:64px}.zdn-chip{font-size:10px}}
      </style>
      <div class="card" style="padding:14px">
        <div class="zdn-grid" style="margin-bottom:6px">${wdHead}</div>
        <div class="zdn-grid">${cells.join('')}</div>
        <div style="margin-top:12px;font-size:12px;color:var(--text-muted);display:flex;gap:16px;flex-wrap:wrap">
          <span>▶ Boshlanish</span><span>⏹ Tugash</span><span>🚚 Snabjenec yuklari</span>
          <span>Jami: ${this._items.length} ta zadanya, ${(this._zayavkaDeliveries || []).length} ta yuk</span>
        </div>
      </div>`;
  },

  _chip(z, kind) {
    const overdue = this._isOverdue(z);
    const cls = ['zdn-chip', kind === 'start' ? 'zdn-start' : 'zdn-end'];
    if (z.status === 'bajarildi') cls.push('zdn-done');
    else if (overdue) cls.push('zdn-overdue');
    const who = z.assignee_role === 'abyomchi' ? (z.brigada_name || 'Brigada') : (z.assignee_login || '—');
    const label = z.title || z.ish_turi || who;
    const icon = kind === 'start' ? '▶' : '⏹';
    return `<div class="${cls.join(' ')}" title="${this._a(label)} — ${this._a(who)}" onclick="Zadanya.openDetail('${z.id}')">${icon} ${this._h(label)}</div>`;
  },
 
  _zayavkaChip(z) {
    const label = `🚚 ${z.mahsulot} (${Utils.formatNumber(z.miqdor)})`;
    return `<div class="zdn-chip zdn-delivery" title="${this._a(label)}" onclick="Zadanya.openZayavkaDetail('${z.id}')">${this._h(label)}</div>`;
  },
 
  async openZayavkaDetail(id) {
    const z = (this._zayavkaDeliveries || []).find(x => x.id === id);
    if (!z) return;
    this._showModal('🚚 Snabjenec yuki tafsiloti', `
      <div class="zf-row"><label>Mahsulot</label><div style="font-weight:700">${this._h(z.mahsulot)}</div></div>
      <div class="zf-row"><label>Miqdor</label><div>${Utils.formatNumber(z.miqdor)} ${this._h(z.olv || '')}</div></div>
      <div class="zf-row"><label>Obyekt</label><div>${this._h(z.obyekt || '—')}</div></div>
      <div class="zf-row"><label>Snabjenec</label><div><b>${this._h(z.assigned_to || 'Biriktirilmagan')}</b></div></div>
      <div class="zf-row"><label>Yetkazish sanasi</label><div><b>${this._h(z.yetkazish_sana)}</b></div></div>
      ${z.izoh ? `<div class="zf-row"><label>Izoh</label><div style="white-space:pre-wrap">${this._h(z.izoh)}</div></div>` : ''}
      <div class="zf-row"><label>Status</label><div><span class="status-pill status-${z.status}">${z.status === 'keldi' ? '✅ Keldi' : z.status === 'kelmadi' ? '❌ Kelmadi' : '⏳ Kutilmoqda'}</span></div></div>
    `, [
      { label: 'Yopish', cls: 'btn-outline', fn: 'Zadanya._closeModal()' }
    ]);
  },
 
  // ── Yaratish modali ──
  // opts: { obyekt, role, blok, qavat } — prorab-jurnal integratsiyasi uchun
  async openCreate(opts = {}) {
    const obyekt = opts.obyekt || this._obyekt;
    if (!obyekt) { alert('Avval obyekt tanlang'); return; }
    this._obyekt = obyekt;
    await this._loadMeta(obyekt);
    await this._loadBlocks(obyekt);
    if (!this._ishTurlari.length) await this._loadIshTurlari();
    const role = opts.role || 'skladchi';
    const ishOpts = this._ishTurlari.map(it => `<option value="${this._a(it.nom)}">${this._h(it.nom)}</option>`).join('');
    const roleOpts = Object.keys(this._ROLE_LABELS).map(r => `<option value="${r}" ${r === role ? 'selected' : ''}>${this._ROLE_LABELS[r]}</option>`).join('');
    this._showModal('➕ Yangi zadanya', `
      <input type="hidden" id="zf-obyekt" value="${this._a(obyekt)}">
      <div class="zf-row"><label>Obyekt</label><div style="font-weight:600">${this._h(obyekt)}</div></div>
      <div class="zf-row"><label>Nom (qisqacha)</label><input class="f-input" id="zf-title" placeholder="masalan: 3-blok armatura"></div>
      <div style="display:flex;gap:10px">
        <div class="zf-row" style="flex:1"><label>Blok</label>${this._blokFieldHtml(opts.blok || '')}</div>
        <div class="zf-row" style="flex:1"><label>Qavat</label>${this._qavatFieldHtml(opts.blok || '', opts.qavat || '')}</div>
      </div>
      <div class="zf-row"><label>Ish turi</label>
        <input class="f-input" id="zf-ish" list="zf-ish-list" placeholder="Ish turini tanlang yoki yozing">
        <datalist id="zf-ish-list">${ishOpts}</datalist>
      </div>
      <div class="zf-row"><label>Ijrochi roli</label>
        <select class="f-select" id="zf-role" onchange="Zadanya._renderAssignee(this.value)">${roleOpts}</select>
      </div>
      <div class="zf-row" id="zf-assignee-wrap"></div>
      <div style="display:flex;gap:10px">
        <div class="zf-row" style="flex:1"><label>Boshlanish sanasi</label><input type="date" class="f-input" id="zf-start"></div>
        <div class="zf-row" style="flex:1"><label>Tugash sanasi</label><input type="date" class="f-input" id="zf-end"></div>
      </div>
      <div class="zf-row"><label>Tavsif</label><textarea class="f-input" id="zf-tavsif" rows="2"></textarea></div>
    `, [
      { label: 'Bekor', cls: 'btn-outline', fn: 'Zadanya._closeModal()' },
      { label: '💾 Saqlash', cls: 'btn-primary', fn: 'Zadanya._save()' },
    ]);
    this._renderAssignee(role);
  },

  // Obyekt blok/qavat strukturasi (obyekt_config.settings.blocks = [{name, etajlar:[]}])
  async _loadBlocks(obyekt) {
    try {
      const res = await API.get('/api/settings/obyekt-config/' + encodeURIComponent(obyekt));
      const cfg = res?.data || {};
      this._blocks = (cfg.settings && Array.isArray(cfg.settings.blocks)) ? cfg.settings.blocks : [];
    } catch (e) { this._blocks = []; }
  },

  // Blok: struktura bo'lsa select, bo'lmasa erkin matn (fallback)
  _blokFieldHtml(sel) {
    const blocks = this._blocks || [];
    if (!blocks.length) return `<input class="f-input" id="zf-blok" value="${this._a(sel)}">`;
    const opts = blocks.map(b => `<option value="${this._a(b.name)}" ${b.name === sel ? 'selected' : ''}>${this._h(b.name)}</option>`).join('');
    return `<select class="f-select" id="zf-blok" onchange="Zadanya._onBlokChange()"><option value="">— Blok —</option>${opts}</select>`;
  },

  _qavatFieldHtml(selBlok, selQavat) {
    const blocks = this._blocks || [];
    if (!blocks.length) return `<input class="f-input" id="zf-qavat" value="${this._a(selQavat)}">`;
    const blok = blocks.find(b => b.name === selBlok);
    const etajlar = (blok && Array.isArray(blok.etajlar)) ? blok.etajlar : [];
    const opts = etajlar.map(e => `<option value="${this._a(e)}" ${e === selQavat ? 'selected' : ''}>${this._h(e)}</option>`).join('');
    return `<select class="f-select" id="zf-qavat"><option value="">— Qavat —</option>${opts}</select>`;
  },

  _onBlokChange() {
    const blokVal = document.getElementById('zf-blok')?.value || '';
    const qavatSel = document.getElementById('zf-qavat');
    if (!qavatSel || qavatSel.tagName !== 'SELECT') return;
    const blok = (this._blocks || []).find(b => b.name === blokVal);
    const etajlar = (blok && Array.isArray(blok.etajlar)) ? blok.etajlar : [];
    qavatSel.innerHTML = '<option value="">— Qavat —</option>' +
      etajlar.map(e => `<option value="${this._a(e)}">${this._h(e)}</option>`).join('');
  },

  _renderAssignee(role) {
    const wrap = document.getElementById('zf-assignee-wrap');
    if (!wrap) return;
    if (role === 'abyomchi') {
      const opts = this._meta.brigades.map(b => `<option value="${this._a(b.id)}" data-name="${this._a(b.name)}">${this._h(b.name)}</option>`).join('');
      wrap.innerHTML = `<label>Brigada</label><select class="f-select" id="zf-brigada"><option value="">— Brigada —</option>${opts}</select>`;
    } else {
      const opts = this._meta.users.filter(u => u.role === role)
        .map(u => `<option value="${this._a(u.login)}">${this._h(u.full_name || u.login)} (${u.login})</option>`).join('');
      wrap.innerHTML = `<label>Foydalanuvchi</label><select class="f-select" id="zf-user"><option value="">— Tanlang —</option>${opts}</select>`;
    }
  },

  async _save() {
    const role = document.getElementById('zf-role').value;
    const body = {
      obyekt: document.getElementById('zf-obyekt').value,
      title: document.getElementById('zf-title').value.trim(),
      blok: document.getElementById('zf-blok').value.trim(),
      qavat: document.getElementById('zf-qavat').value.trim(),
      ish_turi: document.getElementById('zf-ish').value.trim(),
      assignee_role: role,
      sana_boshlanish: document.getElementById('zf-start').value,
      sana_tugash: document.getElementById('zf-end').value,
      tavsif: document.getElementById('zf-tavsif').value.trim(),
    };
    if (role === 'abyomchi') {
      const sel = document.getElementById('zf-brigada');
      body.brigada_id = sel.value;
      body.brigada_name = sel.options[sel.selectedIndex]?.dataset.name || '';
      if (!body.brigada_id) { alert('Brigadani tanlang'); return; }
    } else {
      body.assignee_login = document.getElementById('zf-user').value;
      if (!body.assignee_login) { alert('Ijrochini tanlang'); return; }
    }
    if (!body.sana_boshlanish || !body.sana_tugash) { alert('Boshlanish va tugash sanasini kiriting'); return; }
    if (body.sana_tugash < body.sana_boshlanish) { alert('Tugash sanasi boshlanishdan oldin bo\'lishi mumkin emas'); return; }
    const res = await API.post('/api/zadanya', body);
    if (res?.ok) {
      this._closeModal();
      const onCalendar = document.getElementById('zdn-body');
      if (onCalendar && this._obyekt === body.obyekt) { await this._load(); this._renderBody(); }
      else alert('Zadanya yaratildi ✅');
    } else {
      alert(res?.error || 'Xato!');
    }
  },

  // ── Tafsilot + izohlar modali ──
  async openDetail(id) {
    const res = await API.get('/api/zadanya/' + id);
    if (!res?.ok) { alert(res?.error || 'Topilmadi'); return; }
    const z = res.data;
    const who = z.assignee_role === 'abyomchi' ? (z.brigada_name || 'Brigada') : (z.assignee_login || '—');
    const st = this._isOverdue(z) && z.status !== 'bajarildi' ? 'kechikkan' : z.status;
    const statusBtns = this._canEdit() ? ['rejada', 'jarayonda', 'bajarildi'].map(s =>
      `<button class="btn btn-sm ${z.status === s ? 'btn-primary' : 'btn-outline'}" onclick="Zadanya._setStatus('${z.id}','${s}')">${this._STATUS_LABELS[s]}</button>`
    ).join(' ') : `<span class="badge">${this._STATUS_LABELS[st] || st}</span>`;

    const comments = (z.comments || []).map(c => `
      <div style="padding:6px 8px;border-bottom:1px solid var(--border)">
        <div style="font-size:11px;color:var(--text-muted)">
          <b>${this._h(c.author_login || '—')}</b> · ${c.author_role || ''} · ${this._dt(c.created_at)}
        </div>
        <div style="font-size:13px;white-space:pre-wrap">${this._h(c.matn)}</div>
      </div>`).join('') || '<div style="color:var(--text-muted);font-size:12px;padding:6px">Hali izoh yo\'q</div>';

    const commentBox = this._canComment() ? `
      <div style="display:flex;gap:6px;margin-top:8px">
        <input class="f-input" id="zd-comment" placeholder="Izoh yozing..." style="flex:1"
               onkeydown="if(event.key==='Enter')Zadanya._addComment('${z.id}')">
        <button class="btn btn-primary btn-sm" onclick="Zadanya._addComment('${z.id}')">Yuborish</button>
      </div>` : '';

    const delBtn = this._canEdit() ? `<button class="btn btn-sm btn-outline" style="color:var(--red)" onclick="Zadanya._delete('${z.id}')">🗑 O'chirish</button>` : '';

    this._showModal(z.title || z.ish_turi || 'Zadanya', `
      <div class="zf-row"><label>Joy</label><div>${this._h(z.obyekt)}${z.blok ? ' / ' + this._h(z.blok) : ''}${z.qavat ? ' / ' + this._h(z.qavat) : ''}</div></div>
      <div class="zf-row"><label>Ish turi</label><div>${this._h(z.ish_turi || '—')}</div></div>
      <div class="zf-row"><label>Ijrochi</label><div>${this._ROLE_LABELS[z.assignee_role] || z.assignee_role || '—'}: <b>${this._h(who)}</b></div></div>
      <div class="zf-row"><label>Muddat</label><div>${z.sana_boshlanish || '?'} → ${z.sana_tugash || '?'}</div></div>
      ${z.tavsif ? `<div class="zf-row"><label>Tavsif</label><div style="white-space:pre-wrap">${this._h(z.tavsif)}</div></div>` : ''}
      <div class="zf-row"><label>Status</label><div style="display:flex;gap:6px;flex-wrap:wrap">${statusBtns}</div></div>
      <div style="margin-top:10px;border-top:1px solid var(--border);padding-top:8px">
        <div style="font-weight:600;font-size:13px;margin-bottom:4px">💬 Izohlar</div>
        <div id="zd-comments" style="max-height:200px;overflow:auto">${comments}</div>
        ${commentBox}
      </div>
    `, [
      ...(delBtn ? [{ raw: delBtn }] : []),
      { label: 'Yopish', cls: 'btn-outline', fn: 'Zadanya._closeModal()' },
    ]);
    this._detailId = z.id;
  },

  async _setStatus(id, status) {
    const res = await API.patch('/api/zadanya/' + id + '/status', { status });
    if (res?.ok) { await this._refreshAfter(); this.openDetail(id); }
    else alert(res?.error || 'Xato!');
  },

  async _addComment(id) {
    const inp = document.getElementById('zd-comment');
    const matn = (inp?.value || '').trim();
    if (!matn) return;
    const res = await API.post('/api/zadanya/' + id + '/comments', { matn });
    if (res?.ok) { this.openDetail(id); }
    else alert(res?.error || 'Xato!');
  },

  async _delete(id) {
    if (!confirm('Zadanyani o\'chirasizmi?')) return;
    const res = await API.del('/api/zadanya/' + id);
    if (res?.ok) { this._closeModal(); await this._refreshAfter(); }
    else alert(res?.error || 'Xato!');
  },

  async _refreshAfter() {
    if (this._obyekt) { await this._load(); this._renderBody(); }
  },

  async _loadMeta(obyekt) {
    const res = await API.get('/api/zadanya/meta?obyekt=' + encodeURIComponent(obyekt));
    this._meta = res?.data || { users: [], brigades: [] };
  },
  async _loadIshTurlari() {
    try {
      const res = await API.get('/api/prorab/ish-turlari');
      this._ishTurlari = res?.data || [];
    } catch (e) { this._ishTurlari = []; }
  },

  // ── Modal infratuzilmasi ──
  _showModal(title, bodyHtml, buttons) {
    this._closeModal();
    const btns = (buttons || []).map(b => b.raw ? b.raw
      : `<button class="btn ${b.cls || 'btn-outline'}" onclick="${b.fn}">${b.label}</button>`).join(' ');
    const ov = document.createElement('div');
    ov.id = 'zdn-modal';
    ov.style.cssText = 'position:fixed;inset:0;background:rgba(0,0,0,.5);z-index:9999;display:flex;align-items:center;justify-content:center;padding:16px';
    ov.onclick = (e) => { if (e.target === ov) this._closeModal(); };
    ov.innerHTML = `
      <style>.zf-row{margin-bottom:10px}.zf-row label{display:block;font-size:12px;color:var(--text-muted);margin-bottom:3px}</style>
      <div style="background:var(--bg-card);border:1px solid var(--border);border-radius:var(--radius);max-width:520px;width:100%;max-height:90vh;overflow:auto">
        <div style="padding:14px 16px;border-bottom:1px solid var(--border);display:flex;justify-content:space-between;align-items:center">
          <div style="font-weight:600">${this._h(title)}</div>
          <button class="btn btn-sm btn-outline" onclick="Zadanya._closeModal()">✕</button>
        </div>
        <div style="padding:16px">${bodyHtml}</div>
        <div style="padding:12px 16px;border-top:1px solid var(--border);display:flex;justify-content:flex-end;gap:8px">${btns}</div>
      </div>`;
    document.body.appendChild(ov);
  },
  _closeModal() {
    const ov = document.getElementById('zdn-modal');
    if (ov) ov.remove();
  },

  // ── yordamchilar ──
  _today() { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; },
  _isOverdue(z) { return z.sana_tugash && z.status !== 'bajarildi' && z.sana_tugash < this._today(); },
  _dt(s) { if (!s) return ''; const d = new Date(s); return isNaN(d) ? s : d.toLocaleString('uz'); },
  _h(s) { return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;'); },
  _a(s) { return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/"/g, '&quot;'); },
};
window.Zadanya = Zadanya;
