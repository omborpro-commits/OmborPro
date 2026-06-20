const TolovBoard = {
  _obyekt: '',
  _viewMode: 'board', // 'board' | 'calendar'
  _boardTab: 'bugun', // 'bugun' | 'amallar'
  _calView: 'yillik', // 'yillik' | 'oylik'
  _selectedOy: '', // YYYY-MM
  _rows: [],
  _balances: {},
  _styleInjected: false,
  _editId: null,
  _editGroupRows: null,
  _editGroupList: null,
  _damKunlar: new Set(),
  _weekdays: [],

  async init() {
    const root = document.getElementById('tolov-root');
    if (!root) return;

    this._injectStyles();

    this._obyektlar = (App.data?.obyektlar || []).filter(o => o && o !== 'Barchasi');
    if (!this._obyekt) this._obyekt = this._obyektlar[0] || 'Barchasi';
    if (!this._sana) this._sana = new Date().toISOString().slice(0, 10);
    if (!this._selectedOy) this._selectedOy = new Date().toISOString().slice(0, 7);

    root.innerHTML = `
      <div class="tolov-container">
        <!-- Control Header -->
        <div class="tolov-header card">
          <div class="header-left">
            <div class="f-group">
              <label>Obyekt:</label>
              <select id="tolov-filter-obyekt" onchange="TolovBoard.changeObyekt(this.value)">
                <option value="Barchasi">Barchasi</option>
                ${this._obyektlar.map(o => `<option value="${Utils.escapeHtml(o)}" ${this._obyekt === o ? 'selected' : ''}>${Utils.escapeHtml(o)}</option>`).join('')}
              </select>
            </div>
            
            <div class="f-group" id="tolov-date-group">
              <label>Sana:</label>
              <input type="date" id="tolov-filter-sana" value="${this._sana}" onchange="TolovBoard.changeSana(this.value)">
            </div>
          </div>

          <div class="header-right">
            <div class="view-switch-btns">
              <button class="btn btn-tab ${this._viewMode === 'board' ? 'active' : ''}" onclick="TolovBoard.setViewMode('board')">📋 Jurnal Board</button>
              <button class="btn btn-tab ${this._viewMode === 'calendar' ? 'active' : ''}" onclick="TolovBoard.setViewMode('calendar')">📅 Kalendar</button>
            </div>
            
            <div class="action-btns">
              <button class="btn btn-success" onclick="TolovBoard.openAddModal()" id="btn-add-reja">➕ Reja qo'shish</button>
              <button class="btn btn-primary" onclick="TolovBoard.openInstallmentModal()" id="btn-split-reja">📅 Bo'lib to'lash</button>
              <button class="btn btn-outline" onclick="TolovBoard._setBoardTab('amallar')" id="btn-amallar">📋 Amallar</button>
            </div>
          </div>
        </div>

        <div id="tolov-content-pane"></div>
      </div>
    `;

    this._updateButtonsVisibility();
    await Promise.all([this._loadBalances(), this._loadDamKunlar()]);
    await this._load();
    this._render();
  },

  _updateButtonsVisibility() {
    const canPlan = this._can('tolov_plan');
    const btnAdd = document.getElementById('btn-add-reja');
    const btnSplit = document.getElementById('btn-split-reja');
    if (btnAdd) btnAdd.style.display = canPlan ? 'inline-block' : 'none';
    if (btnSplit) btnSplit.style.display = canPlan ? 'inline-block' : 'none';
  },

  _can(a) {
    return App.canDoAction && App.canDoAction(a, this._obyekt === 'Barchasi' ? '' : this._obyekt);
  },

  async _loadDamKunlar() {
    try {
      const res = await API.get('/api/tolov/dam-kunlar');
      this._damKunlar = new Set((res?.data || []).map(r => r.sana));
    } catch (e) { this._damKunlar = new Set(); }
  },

  _isDamKun(sana) {
    if (!sana) return false;
    const dow = new Date(sana + 'T00:00:00').getDay();
    return dow === 0 || dow === 6 || this._damKunlar.has(sana);
  },

  _nextIshKuni(sana) {
    if (!sana) return sana;
    const d = new Date(sana + 'T00:00:00');
    let limit = 0;
    while (this._isDamKun(d.toISOString().slice(0, 10)) && limit++ < 14) {
      d.setDate(d.getDate() + 1);
    }
    return d.toISOString().slice(0, 10);
  },

  async toggleDamKun(sana) {
    const dow = new Date(sana + 'T00:00:00').getDay();
    if (dow === 0 || dow === 6) return;
    if (this._damKunlar.has(sana)) {
      await API.del('/api/tolov/dam-kun/' + sana);
      this._damKunlar.delete(sana);
    } else {
      await API.post('/api/tolov/dam-kun', { sana });
      this._damKunlar.add(sana);
    }
    this._render();
  },

  async _loadBalances() {
    try {
      const res = await API.getFirmaBalances();
      this._balances = {};
      (res?.data || []).forEach(b => {
        this._balances[b.name] = b.balance;
      });
    } catch (e) {
      this._balances = {};
    }
  },

  async _load() {
    let q = `?obyekt=${encodeURIComponent(this._obyekt)}`;
    const res = await API.get('/api/tolov' + q);
    this._rows = res?.data || [];
  },

  changeObyekt(val) {
    this._obyekt = val;
    this._updateButtonsVisibility();
    this._load().then(() => this._render());
  },

  changeSana(val) {
    this._sana = val;
    this._render();
  },

  setViewMode(mode) {
    this._viewMode = mode;
    const btns = document.querySelectorAll('.view-switch-btns .btn');
    btns[0].classList.toggle('active', mode === 'board');
    btns[1].classList.toggle('active', mode === 'calendar');

    const dateGroup = document.getElementById('tolov-date-group');
    if (dateGroup) {
      dateGroup.style.display = mode === 'board' ? 'flex' : 'none';
    }

    this._render();
  },

  _render() {
    const pane = document.getElementById('tolov-content-pane');
    if (!pane) return;

    if (this._viewMode === 'board') {
      this._renderBoard(pane);
    } else {
      this._renderCalendar(pane);
    }
  },

  // ───── BOARD RENDERING ─────
  _renderBoard(pane) {
    pane.innerHTML = `
      <div class="board-tabs-bar">
        <button class="btn btn-tab ${this._boardTab === 'bugun' ? 'active' : ''}" onclick="TolovBoard._setBoardTab('bugun')">📅 Bugun & Qarzdorlar</button>
        <button class="btn btn-tab ${this._boardTab === 'amallar' ? 'active' : ''}" onclick="TolovBoard._setBoardTab('amallar')">📋 Amallar</button>
      </div>
      <div id="board-tab-content"></div>`;
    const content = document.getElementById('board-tab-content');
    if (this._boardTab === 'bugun') this._renderBugun(content);
    else this._renderAmallar(content);
  },

  _setBoardTab(tab) {
    this._boardTab = tab;
    document.querySelectorAll('.board-tabs-bar .btn').forEach((b, i) => {
      b.classList.toggle('active', (i === 0 && tab === 'bugun') || (i === 1 && tab === 'amallar'));
    });
    const content = document.getElementById('board-tab-content');
    if (!content) return;
    if (tab === 'bugun') this._renderBugun(content);
    else this._renderAmallar(content);
  },

  _renderBugun(content) {
    const today = new Date().toISOString().slice(0, 10);
    const canPay = this._can('tolov_pay');

    const overdue = this._rows
      .filter(r => this._nextIshKuni(r.sana) < today && r.status !== 'tolandi')
      .sort((a, b) => a.sana.localeCompare(b.sana));
    const todayRows = this._rows.filter(r => this._nextIshKuni(r.sana) === today);

    const allShown = [...overdue, ...todayRows];
    const totalReja = allShown.reduce((s, r) => s + (Number(r.reja_summa) || 0), 0);
    const totalFakt = allShown.reduce((s, r) => s + (Number(r.fakt_summa) || 0), 0);

    const rowHtml = (rows, isOverdue) => rows.map(r => {
      const qarz = this._balances[r.firma_nomi] || 0;
      const isPaid = r.status === 'tolandi';
      const statusLabel = isPaid ? '✅ To\'landi' : r.status === 'qisman' ? '🟡 Qisman' : isOverdue ? '❌ To\'lanmagan' : '🕒 Rejada';
      return `
        <tr>
          <td>
            ${isOverdue ? `<div style="font-size:10px;font-weight:700;color:var(--red);margin-bottom:2px">❌ ${r.sana} — to'lanmagan</div>` : ''}
            <div style="font-weight:600">${Utils.escapeHtml(r.firma_nomi)}</div>
            <div style="font-size:11px;color:var(--text-muted)">${Utils.escapeHtml(r.obyekt || '—')}${r.izoh ? ' · ' + Utils.escapeHtml(r.izoh) : ''}</div>
          </td>
          <td class="mono" style="text-align:right;color:var(--orange);font-weight:700">${Utils.formatCompact(qarz)}</td>
          <td class="mono" style="text-align:right">${Utils.formatSum(r.reja_summa)}</td>
          <td class="mono" style="text-align:right;color:${r.fakt_summa > 0 ? 'var(--green)' : 'var(--text-muted)'}">${r.fakt_summa > 0 ? Utils.formatSum(r.fakt_summa) : '—'}</td>
          <td style="text-align:center"><span class="status-pill status-${r.status}">${statusLabel}</span></td>
          <td style="text-align:center">
            ${canPay && !isPaid
              ? `<button class="btn btn-sm btn-primary" onclick="TolovBoard.openPayModal('${r.id}')">💸 To'lash</button>`
              : '<span style="color:var(--text-muted);font-size:12px">—</span>'}
          </td>
        </tr>`;
    }).join('');

    content.innerHTML = `
      <div class="card" style="margin-top:12px;padding:20px">
        <div class="col-header" style="margin-bottom:12px">
          <h3 class="col-title">📅 Bugun & Qarzdorlar <span style="font-size:13px;font-weight:400;color:var(--text-muted)">(${today})</span></h3>
          <div style="display:flex;gap:8px;flex-wrap:wrap">
            ${overdue.length ? `<span class="badge badge-warning">⚠️ ${overdue.length} ta to'lanmagan</span>` : ''}
            <span class="badge badge-info">📅 ${todayRows.length} ta bugun</span>
          </div>
        </div>
        ${allShown.length ? `
          <div style="display:flex;gap:24px;padding:10px 0;border-bottom:1px solid var(--border);margin-bottom:12px;font-size:13px;flex-wrap:wrap">
            <span>📋 Reja: <strong class="mono">${Utils.formatSum(totalReja)}</strong></span>
            <span style="color:var(--green)">✅ To'langan: <strong class="mono">${Utils.formatSum(totalFakt)}</strong></span>
            <span style="color:var(--red)">⚠️ Qoldiq: <strong class="mono">${Utils.formatSum(totalReja - totalFakt)}</strong></span>
          </div>
        ` : ''}
        <div class="table-wrap">
          <table>
            <thead><tr>
              <th>Firma nomi</th>
              <th style="text-align:right">Joriy qarz</th>
              <th style="text-align:right">Reja</th>
              <th style="text-align:right">To'langan</th>
              <th style="text-align:center">Holat</th>
              <th style="text-align:center">Amal</th>
            </tr></thead>
            <tbody>
              ${overdue.length ? `
                <tr><td colspan="6" class="tlv-section-row tlv-section-overdue">⚠️ O'TGAN SANALAR — TO'LANMAGAN</td></tr>
                ${rowHtml(overdue, true)}
              ` : ''}
              ${todayRows.length ? `
                <tr><td colspan="6" class="tlv-section-row tlv-section-today">📅 BUGUN — ${today}</td></tr>
                ${rowHtml(todayRows, false)}
              ` : ''}
              ${!overdue.length && !todayRows.length
                ? `<tr><td colspan="6" style="padding:32px;text-align:center;color:var(--text-muted)">✅ Bugun va o'tgan sanalarda to'lanmagan rejalar yo'q</td></tr>`
                : ''}
            </tbody>
          </table>
        </div>
      </div>`;
  },

  _renderAmallar(content) {
    const canPay = this._can('tolov_pay');
    const canPlan = this._can('tolov_plan');
    const canEdit = this._can('tolov_edit');
    const today = new Date().toISOString().slice(0, 10);

    const allRows = [...this._rows].sort((a, b) => b.sana.localeCompare(a.sana));
    const groupCounts = {};
    allRows.forEach(r => { if (r.plan_group) groupCounts[r.plan_group] = (groupCounts[r.plan_group] || 0) + 1; });

    content.innerHTML = `
      <div class="card" style="margin-top:12px;padding:20px">
        <div class="col-header" style="margin-bottom:12px">
          <h3 class="col-title">📋 Barcha to'lov rejalari</h3>
          <span class="badge badge-secondary">${allRows.length} ta yozuv</span>
        </div>
        <div class="table-wrap" style="max-height:600px;overflow-y:auto">
          <table>
            <thead><tr>
              <th>Sana</th>
              <th>Firma</th>
              <th>Obyekt</th>
              <th style="text-align:right">Reja</th>
              <th style="text-align:right">Fakt</th>
              <th style="text-align:center">Holat</th>
              <th style="text-align:center">Amallar</th>
            </tr></thead>
            <tbody>
              ${allRows.length ? allRows.map(r => {
                const isPast = r.sana < today;
                const isPaid = r.status === 'tolandi';
                const isOverdue = isPast && !isPaid;
                const gc = r.plan_group ? (groupCounts[r.plan_group] || 0) : 0;
                const canEditThis = isPast ? canEdit : canPlan;
                const statusLabel = isPaid ? '✅ To\'landi' : r.status === 'qisman' ? '🟡 Qisman' : isOverdue ? '❌ To\'lanmagan' : '🕒 Rejada';
                return `
                  <tr style="${isOverdue ? 'background:rgba(239,68,68,0.05)' : ''}">
                    <td class="mono" style="font-size:12px;font-weight:600;white-space:nowrap;${isOverdue ? 'color:var(--red)' : ''}">
                      ${r.sana}
                      ${isOverdue ? '<div style="font-size:10px">❌ to\'lanmagan</div>' : ''}
                    </td>
                    <td>
                      <div style="font-weight:600">${Utils.escapeHtml(r.firma_nomi)}</div>
                      ${gc > 1 ? `<div style="font-size:10px;color:var(--text-muted)">📦 guruh · ${gc} ta</div>` : ''}
                      ${r.izoh ? `<div style="font-size:11px;color:var(--text-muted)">${Utils.escapeHtml(r.izoh)}</div>` : ''}
                    </td>
                    <td style="font-size:12px;color:var(--text-muted)">${Utils.escapeHtml(r.obyekt || '—')}</td>
                    <td class="mono" style="text-align:right">${Utils.formatCompact(r.reja_summa)}</td>
                    <td class="mono" style="text-align:right;color:${r.fakt_summa > 0 ? 'var(--green)' : 'var(--text-muted)'}">${r.fakt_summa > 0 ? Utils.formatCompact(r.fakt_summa) : '—'}</td>
                    <td style="text-align:center"><span class="status-pill status-${r.status}">${statusLabel}</span></td>
                    <td style="text-align:center;white-space:nowrap">
                      <div style="display:flex;gap:4px;justify-content:center">
                        ${canPay && !isPaid ? `<button class="btn btn-sm btn-primary" onclick="TolovBoard.openPayModal('${r.id}')" title="To'lov qilish">💸</button>` : ''}
                        ${canEditThis ? `<button class="btn btn-sm btn-outline" onclick="TolovBoard.openEditModal('${r.id}')" title="Tahrirlash">✏️</button>` : ''}
                        ${canEdit ? `<button class="btn btn-sm btn-danger" onclick="TolovBoard.deleteRow('${r.id}')" title="O'chirish">🗑</button>` : ''}
                      </div>
                    </td>
                  </tr>`;
              }).join('') : `<tr><td colspan="7" style="padding:32px;text-align:center;color:var(--text-muted)">Rejalar yo'q</td></tr>`}
            </tbody>
          </table>
        </div>
      </div>`;
  },

  // ── To'lov qilish modali (buxgalter) ──
  openPayModal(id) {
    if (!this._can('tolov_pay')) return alert("Ruxsat yo'q");
    const row = this._rows.find(r => r.id === id);
    if (!row) return;
    this._showModal('tlv-pay', '💸 To\'lov qilish', `
      <div style="background:rgba(255,255,255,0.04);border-radius:8px;padding:12px 16px;margin-bottom:12px">
        <div style="font-size:12px;color:var(--text-muted)">Firma</div>
        <div style="font-weight:700;font-size:15px">${this._esc(row.firma_nomi)}</div>
        <div style="font-size:12px;color:var(--text-muted);margin-top:4px">
          Reja: <span class="mono" style="color:var(--orange)">${Utils.formatSum(row.reja_summa)}</span>
          &nbsp;·&nbsp; Sana: <span class="mono">${row.sana}</span>
          ${row.fakt_summa > 0 ? `&nbsp;·&nbsp; Avval to'langan: <span class="mono" style="color:var(--green)">${Utils.formatSum(row.fakt_summa)}</span>` : ''}
        </div>
      </div>
      <div class="tf-2col">
        <div class="tf-row">
          <label>To'langan summa (so'm) *</label>
          <input type="text" inputmode="numeric" data-num="1" class="f-input" id="pay-summa" value="${row.fakt_summa > 0 ? row.fakt_summa : ''}" placeholder="${row.reja_summa}" style="width:100%">
        </div>
        <div class="tf-row">
          <label>To'lov sanasi</label>
          <input type="date" class="f-input" id="pay-sana" value="${new Date().toISOString().slice(0, 10)}" style="width:100%">
        </div>
      </div>
      <div class="tf-row">
        <label>Izoh (ixtiyoriy)</label>
        <input type="text" class="f-input" id="pay-izoh" placeholder="Masalan: bank orqali" value="${this._esc(row.izoh || '')}" style="width:100%">
      </div>
    `, [
      { label: 'Bekor', cls: 'btn-outline', fn: 'TolovBoard._closeModal("tlv-pay")' },
      { label: '✅ Saqlash', cls: 'btn-primary', fn: `TolovBoard.submitPay("${id}")` },
    ]);
    setTimeout(() => document.getElementById('pay-summa')?.focus(), 50);
  },

  async submitPay(id) {
    const summa = Utils.numParse(document.getElementById('pay-summa')?.value) || 0;
    const sana = document.getElementById('pay-sana')?.value || new Date().toISOString().slice(0, 10);
    const izoh = (document.getElementById('pay-izoh')?.value || '').trim();
    if (summa <= 0) { alert('To\'langan summani kiriting'); return; }
    const res = await API.patch('/api/tolov/' + id + '/fakt', { fakt_summa: summa, fakt_sana: sana, izoh: izoh || null });
    if (res?.ok) { this._closeModal('tlv-pay'); await this._load(); this._render(); }
    else alert(res?.error || 'Saqlashda xato');
  },

  // ── Tahrirlash modali (to'liq, guruh bilan) ──
  openEditModal(id) {
    const row = this._rows.find(r => r.id === id);
    if (!row) return;
    const today = new Date().toISOString().slice(0, 10);
    const isPast = row.sana < today;
    if (!this._can(isPast ? 'tolov_edit' : 'tolov_plan')) return alert("Ruxsat yo'q");

    const firms = (App.data?.firms || []).map(f => `<option value="${this._esc(f.name)}">`).join('');
    const obyektOpts = this._obyektlar.map(o =>
      `<option value="${this._esc(o)}" ${row.obyekt === o ? 'selected' : ''}>${this._esc(o)}</option>`
    ).join('');
    const chastotaOpts = `
      <option value="kunlik">Kunda 1 marta</option>
      <option value="hafta3">Haftada 3 marta</option>
      <option value="hafta2">Haftada 2 marta</option>
      <option value="haftalik" selected>Haftada 1 marta</option>
      <option value="oylik">Oyiga 1 marta</option>`;

    const groupRows = row.plan_group
      ? this._rows.filter(r => r.plan_group === row.plan_group).sort((a, b) => a.sana.localeCompare(b.sana))
      : [];
    const isGroup = groupRows.length > 1;
    this._editId = id;
    this._editGroupRows = isGroup ? groupRows : null;
    this._editGroupList = null;
    this._weekdays = [];
    const firstSana = isGroup ? groupRows[0].sana : row.sana;

    this._showModal('tlv-edit', '✏️ To\'lov rejasini tahrirlash', `
      <div class="tf-row">
        <label>Firma nomi *</label>
        <input class="f-input" id="ed-firma" list="ed-firms" value="${this._esc(row.firma_nomi)}" style="width:100%">
        <datalist id="ed-firms">${firms}</datalist>
      </div>
      <div class="tf-2col">
        <div class="tf-row">
          <label>Sana *</label>
          <input type="date" class="f-input" id="ed-sana" value="${row.sana}" style="width:100%">
        </div>
        <div class="tf-row">
          <label>Obyekt</label>
          <select class="f-select" id="ed-obyekt" style="width:100%">
            <option value="">—</option>${obyektOpts}
          </select>
        </div>
      </div>
      <div class="tf-2col">
        <div class="tf-row">
          <label>Reja summa (so'm) *</label>
          <input type="text" inputmode="numeric" data-num="1" class="f-input" id="ed-reja" value="${row.reja_summa}" style="width:100%">
        </div>
        <div class="tf-row">
          <label>Jami qarz (so'm)</label>
          <input type="text" inputmode="numeric" data-num="1" class="f-input" id="ed-jami-s" value="${row.jami_summa || ''}" placeholder="Ixtiyoriy" style="width:100%">
        </div>
      </div>
      <div class="tf-row">
        <label>Izoh</label>
        <input type="text" class="f-input" id="ed-izoh" value="${this._esc(row.izoh || '')}" placeholder="Ixtiyoriy" style="width:100%">
      </div>
      ${isGroup ? `
        <div style="background:rgba(251,191,36,0.08);border:1px solid rgba(251,191,36,0.25);border-radius:8px;padding:12px;margin-top:4px">
          <div style="font-size:12px;font-weight:700;color:var(--orange);margin-bottom:8px">📦 Bu qator ${groupRows.length} ta to'lovli guruh tarkibida</div>
          <label style="display:flex;align-items:center;gap:8px;cursor:pointer;font-size:13px">
            <input type="checkbox" id="ed-group-mode" onchange="TolovBoard._onEditModeChange()">
            Butun guruhni qayta hisoblash (${groupRows.length} ta qator o'chirib qayta yaratiladi)
          </label>
        </div>
        <div id="ed-group-section" style="display:none;margin-top:12px;border-top:1px solid var(--border);padding-top:12px">
          <div class="tf-row">
            <label>Rejim</label>
            <div style="display:flex;gap:8px">
              <label style="display:flex;align-items:center;gap:6px;cursor:pointer;font-size:13px;padding:6px 12px;border:1px solid var(--border);border-radius:6px;flex:1;justify-content:center">
                <input type="radio" name="ed-mode" value="bolish" checked onchange="TolovBoard._onEditModeChange()">
                🔢 Jami qarzni bo'lish
              </label>
              <label style="display:flex;align-items:center;gap:6px;cursor:pointer;font-size:13px;padding:6px 12px;border:1px solid var(--border);border-radius:6px;flex:1;justify-content:center">
                <input type="radio" name="ed-mode" value="belgilangan" onchange="TolovBoard._onEditModeChange()">
                📌 Har to'lovda shuncha
              </label>
            </div>
          </div>
          <div class="tf-2col">
            <div class="tf-row">
              <label id="ed-jami-label">Jami summa (so'm) *</label>
              <input type="text" inputmode="numeric" data-num="1" class="f-input" id="ed-jami" value="${row.jami_summa || ''}" oninput="TolovBoard._previewEditGroup()" style="width:100%">
            </div>
            <div class="tf-row" id="ed-perperiod-wrap">
              <label>Har to'lovda (so'm)</label>
              <input type="text" inputmode="numeric" data-num="1" class="f-input" id="ed-perperiod" disabled oninput="TolovBoard._previewEditGroup()" style="width:100%">
            </div>
          </div>
          <div class="tf-2col">
            <div class="tf-row">
              <label>1-to'lov sanasi</label>
              <input type="date" class="f-input" id="ed-start" value="${firstSana}" onchange="TolovBoard._previewEditGroup()" style="width:100%">
            </div>
            <div class="tf-row">
              <label>Chastota</label>
              <select class="f-select" id="ed-chastota" onchange="TolovBoard._onChastotaChange('ed')" style="width:100%">${chastotaOpts}</select>
            </div>
          </div>
          <div class="tf-row" id="ed-weekday-wrap" style="display:none">
            <label id="ed-weekday-label">📅 To'lov kunlari</label>
            <div class="weekday-picker" id="ed-weekday-picker">
              <button type="button" class="wday-btn" data-day="1" onclick="TolovBoard._toggleWeekday(this,1,'ed')">Du</button>
              <button type="button" class="wday-btn" data-day="2" onclick="TolovBoard._toggleWeekday(this,2,'ed')">Se</button>
              <button type="button" class="wday-btn" data-day="3" onclick="TolovBoard._toggleWeekday(this,3,'ed')">Ch</button>
              <button type="button" class="wday-btn" data-day="4" onclick="TolovBoard._toggleWeekday(this,4,'ed')">Pa</button>
              <button type="button" class="wday-btn" data-day="5" onclick="TolovBoard._toggleWeekday(this,5,'ed')">Ju</button>
              <button type="button" class="wday-btn wday-weekend" disabled>Sha 🔴</button>
              <button type="button" class="wday-btn wday-weekend" disabled>Yak 🔴</button>
            </div>
            <div id="ed-weekday-hint" style="font-size:11px;margin-top:6px"></div>
          </div>
          <div class="tf-row" id="ed-bolaklar-wrap">
            <label>Bo'laklar soni</label>
            <input type="number" class="f-input" id="ed-bolaklar" min="1" value="${groupRows.length}" oninput="TolovBoard._previewEditGroup()" style="width:200px">
          </div>
          <div class="tf-row">
            <label>Ko'rinish</label>
            <div class="tf-preview" id="ed-preview"><span style="color:var(--text-muted);font-size:13px">Summani kiriting...</span></div>
          </div>
        </div>
      ` : ''}
    `, [
      { label: 'Bekor', cls: 'btn-outline', fn: 'TolovBoard._closeModal("tlv-edit")' },
      { label: '💾 Saqlash', cls: 'btn-primary', fn: `TolovBoard.submitEdit("${id}")` },
    ]);
    const modal = document.getElementById('tlv-edit');
    if (modal) { const card = modal.querySelector('div'); if (card) card.style.maxWidth = '600px'; }
  },

  _onEditModeChange() {
    const groupChecked = document.getElementById('ed-group-mode')?.checked;
    const section = document.getElementById('ed-group-section');
    if (section) section.style.display = groupChecked ? 'block' : 'none';
    if (!groupChecked) return;
    const mode = document.querySelector('input[name="ed-mode"]:checked')?.value || 'bolish';
    const ppInput = document.getElementById('ed-perperiod');
    const bWrap = document.getElementById('ed-bolaklar-wrap');
    const jamiLabel = document.getElementById('ed-jami-label');
    if (mode === 'belgilangan') {
      if (ppInput) ppInput.disabled = false;
      if (bWrap) bWrap.style.display = 'none';
      if (jamiLabel) jamiLabel.textContent = 'Jami qarz (so\'m) *';
    } else {
      if (ppInput) { ppInput.disabled = true; ppInput.value = ''; }
      if (bWrap) bWrap.style.display = '';
      if (jamiLabel) jamiLabel.textContent = 'Jami summa (so\'m) *';
    }
    this._updateWeekdayPickerUI('ed');
    this._previewEditGroup();
  },

  _previewEditGroup() {
    const mode = document.querySelector('input[name="ed-mode"]:checked')?.value || 'bolish';
    const jami = Utils.numParse(document.getElementById('ed-jami')?.value) || 0;
    const perperiod = Utils.numParse(document.getElementById('ed-perperiod')?.value) || 0;
    const startSana = document.getElementById('ed-start')?.value || '';
    const chastota = document.getElementById('ed-chastota')?.value || 'haftalik';
    const bolaklar = Number(document.getElementById('ed-bolaklar')?.value) || 1;
    const el = document.getElementById('ed-preview');
    if (!el || !startSana) return;
    const ready = mode === 'bolish' ? jami > 0 : (jami > 0 && perperiod > 0);
    if (!ready) { el.innerHTML = '<span style="color:var(--text-muted);font-size:13px">Summani kiriting...</span>'; return; }
    const useWeekdays = ['haftalik', 'hafta2', 'hafta3'].includes(chastota);
    const maxMap = { haftalik: 1, hafta2: 2, hafta3: 3 };
    if (useWeekdays && this._weekdays.length < (maxMap[chastota] || 1)) {
      el.innerHTML = `<span style="color:var(--orange);font-size:13px">⚠️ Iltimos, ${maxMap[chastota]} ta hafta kuni tanlang</span>`;
      this._editGroupList = null;
      return;
    }
    let list;
    if (useWeekdays) {
      list = mode === 'belgilangan'
        ? this._genByFixedAmountByWeekdays(jami, perperiod, startSana, this._weekdays)
        : this._genInstallmentsByWeekdays(jami, startSana, this._weekdays, bolaklar);
    } else {
      list = mode === 'belgilangan'
        ? this._genByFixedAmount(jami, perperiod, startSana, chastota)
        : this._genInstallments(jami, startSana, chastota, bolaklar);
    }
    if (list.length === 1 && list[0]?._tooMany) {
      el.innerHTML = `<div style="color:var(--red);font-size:13px">⚠️ Juda ko'p bo'lak: ${list[0].n} ta (max 500)</div>`;
      return;
    }
    this._editGroupList = list;
    const jamiHisob = list.reduce((s, r) => s + (r.summa || 0), 0);
    el.innerHTML = list.map((p, i) => `
      <div class="tf-preview-row">
        <span style="color:var(--text-muted)">${i + 1}-to'lov <strong style="color:var(--text-main)">${p.sana}</strong></span>
        <span class="mono" style="font-weight:600">${Utils.formatSum(p.summa)}</span>
      </div>`).join('') +
      `<div style="display:flex;justify-content:space-between;padding:6px 0 0;font-size:12px;color:var(--text-muted)">
        <span>${list.length} ta to'lov</span><span class="mono">Jami: ${Utils.formatSum(jamiHisob)}</span>
      </div>`;
  },

  async submitEdit(id) {
    const firma = (document.getElementById('ed-firma')?.value || '').trim();
    const sana = document.getElementById('ed-sana')?.value || '';
    const obyekt = document.getElementById('ed-obyekt')?.value || '';
    const reja = Utils.numParse(document.getElementById('ed-reja')?.value) || 0;
    const jami = Utils.numParse(document.getElementById('ed-jami-s')?.value) || 0;
    const izoh = (document.getElementById('ed-izoh')?.value || '').trim();
    if (!firma) { alert('Firma nomini kiriting'); return; }
    if (!sana) { alert('Sanani kiriting'); return; }
    if (reja <= 0) { alert('Reja summani kiriting'); return; }

    const groupMode = document.getElementById('ed-group-mode')?.checked;
    if (groupMode && this._editGroupRows?.length && this._editGroupList?.length) {
      const firstRow = this._editGroupRows[0];
      for (const gr of this._editGroupRows) await API.del('/api/tolov/' + gr.id);
      const jamiSumma = Utils.numParse(document.getElementById('ed-jami')?.value) || 0;
      const res = await API.post('/api/tolov/plan', {
        obyekt: obyekt || firstRow.obyekt,
        firma_nomi: firma,
        nakladnoy_id: firstRow.nakladnoy_id || null,
        jami_summa: jamiSumma,
        installments: this._editGroupList
      });
      if (res?.ok) { this._closeModal('tlv-edit'); await this._load(); this._render(); }
      else alert(res?.error || 'Saqlashda xato');
    } else {
      const res = await API.put('/api/tolov/' + id, {
        firma_nomi: firma, sana, obyekt, reja_summa: reja,
        jami_summa: jami || null, izoh: izoh || null
      });
      if (res?.ok) { this._closeModal('tlv-edit'); await this._load(); this._render(); }
      else alert(res?.error || 'Saqlashda xato');
    }
  },

  async deleteRow(id) {
    if (!confirm("Haqiqatan ham bu reja qatorini o'chirmoqchimisiz?")) return;
    const res = await API.del('/api/tolov/' + id);
    if (res?.ok) { await this._load(); this._render(); }
    else alert(res?.error || "O'chirishda xato yuz berdi");
  },

  // ───── CALENDAR RENDERING ─────
  _renderCalendar(pane) {
    if (this._calView === 'yillik') {
      this._renderYillik(pane);
    } else {
      this._renderOylik(pane);
    }
  },

  async _renderYillik(pane) {
    if (!this._calYear) this._calYear = new Date().getFullYear();
    const year = this._calYear;
    let res;
    try {
      res = await API.get(`/api/tolov/yillik?year=${year}&obyekt=${encodeURIComponent(this._obyekt)}`);
    } catch(e) {
      pane.innerHTML = `<div class="empty-state">Yillik xulosani yuklab bo'lmadi: ${e.message}</div>`;
      return;
    }

    const data = res?.data || [];
    const months = ['01','02','03','04','05','06','07','08','09','10','11','12'];
    const mNames = {
      '01':'Yanvar','02':'Fevral','03':'Mart','04':'Aprel','05':'May','06':'Iyun',
      '07':'Iyul','08':'Avgust','09':'Sentyabr','10':'Oktyabr','11':'Noyabr','12':'Dekabr'
    };

    const monthlyMap = {};
    data.forEach(row => { monthlyMap[row.oy] = row; });

    const totalReja   = data.reduce((s, r) => s + (Number(r.reja) || 0), 0);
    const totalFakt   = data.reduce((s, r) => s + (Number(r.fakt) || 0), 0);
    const totalQoldiq = totalReja - totalFakt;
    const totalCnt    = data.reduce((s, r) => s + (Number(r.cnt)  || 0), 0);

    pane.innerHTML = `
      <div class="calendar-yillik-wrapper card">
        <div style="display:flex;align-items:center;gap:12px;margin-bottom:16px">
          <button class="btn btn-sm btn-outline tlv-nav-btn" onclick="TolovBoard.navYear(-1)" title="Oldingi yil">
            <img src="/icons/icons8-right-100.png" style="width:18px;height:18px;transform:rotate(180deg);opacity:.85;display:block">
          </button>
          <h3 class="col-title" style="margin:0;flex:1">📅 Yillik to'lovlar (${year}-yil)</h3>
          <button class="btn btn-sm btn-outline tlv-nav-btn" onclick="TolovBoard.navYear(1)" title="Keyingi yil">
            <img src="/icons/icons8-right-100.png" style="width:18px;height:18px;opacity:.85;display:block">
          </button>
        </div>

        <div class="yil-summary-bar">
          <div class="yil-sum-item">
            <div class="yil-sum-label">📋 Jami rejalar</div>
            <div class="yil-sum-val">${totalCnt} ta</div>
          </div>
          <div class="yil-sum-item">
            <div class="yil-sum-label">📈 Yillik reja</div>
            <div class="yil-sum-val text-info mono">${Utils.formatSum(totalReja)}</div>
          </div>
          <div class="yil-sum-item">
            <div class="yil-sum-label">✅ To'langan</div>
            <div class="yil-sum-val text-success mono">${Utils.formatSum(totalFakt)}</div>
          </div>
          <div class="yil-sum-item yil-sum-qarz">
            <div class="yil-sum-label">⚠️ Qoldiq qarz</div>
            <div class="yil-sum-val ${totalQoldiq > 0 ? 'text-warning' : 'text-success'} mono">${Utils.formatSum(totalQoldiq)}</div>
          </div>
        </div>

        <div class="yillik-grid">
          ${months.map(m => {
            const oyKey = `${year}-${m}`;
            const mData = monthlyMap[oyKey] || { reja: 0, fakt: 0, cnt: 0 };
            const reja = Number(mData.reja) || 0;
            const fakt = Number(mData.fakt) || 0;
            const qoldiq = reja - fakt;
            return `
              <div class="oy-card" onclick="TolovBoard.openOylikGrid('${oyKey}')">
                <div class="oy-name">${mNames[m]}</div>
                <div class="oy-stats">
                  <div class="oy-stat-row"><span>📋 Rejalar:</span><span class="mono">${mData.cnt} ta</span></div>
                  <div class="oy-stat-row"><span>📈 Reja:</span><span class="mono text-info">${Utils.formatCompact(reja)}</span></div>
                  <div class="oy-stat-row"><span>✅ Fakt:</span><span class="mono text-success">${Utils.formatCompact(fakt)}</span></div>
                  <div class="oy-stat-row font-bold"><span>⚖️ Qarz:</span><span class="mono ${qoldiq > 0 ? 'text-warning' : ''}">${Utils.formatCompact(qoldiq)}</span></div>
                </div>
              </div>`;
          }).join('')}
        </div>
      </div>`;
  },

  navYear(dir) {
    if (!this._calYear) this._calYear = new Date().getFullYear();
    this._calYear += dir;
    this._renderCalendar(document.getElementById('tolov-content-pane'));
  },

  openOylikGrid(oy) {
    this._calView = 'oylik';
    this._selectedOy = oy;
    this._render();
  },

  _renderOylik(pane) {
    const oy = this._selectedOy;
    const parts = oy.split('-');
    const year = parseInt(parts[0]);
    const month = parseInt(parts[1]) - 1; // 0-indexed

    // Calendar grid calculations
    const firstDayIdx = new Date(year, month, 1).getDay(); // Sunday=0, Monday=1...
    // Adjust so Monday is 0
    const startOffset = firstDayIdx === 0 ? 6 : firstDayIdx - 1;
    const daysInMonth = new Date(year, month + 1, 0).getDate();

    // Group rows by effective (shifted) day for this month
    const monthRows = this._rows.filter(r => r.sana.startsWith(oy));
    const dayMap = {};
    monthRows.forEach(r => {
      const effDate = this._nextIshKuni(r.sana);
      const d = effDate.startsWith(oy) ? effDate.slice(8, 10) : r.sana.slice(8, 10);
      if (!dayMap[d]) dayMap[d] = { reja: 0, count: 0 };
      dayMap[d].reja += Number(r.reja_summa) || 0;
      dayMap[d].count += 1;
    });

    const mNames = ['Yanvar','Fevral','Mart','Aprel','May','Iyun','Iyul','Avgust','Sentyabr','Oktyabr','Noyabr','Dekabr'];

    const oyReja    = monthRows.reduce((s, r) => s + (Number(r.reja_summa) || 0), 0);
    const oyFakt    = monthRows.reduce((s, r) => s + (Number(r.fakt_summa) || 0), 0);
    const oyQoldiq  = oyReja - oyFakt;
    const unpaidCnt = monthRows.filter(r => r.status !== 'tolandi').length;
    const paidCnt   = monthRows.filter(r => r.status === 'tolandi').length;

    pane.innerHTML = `
      <div class="calendar-oylik-wrapper card">
        <div class="col-header" style="margin-bottom:12px">
          <div style="display:flex;align-items:center;gap:12px">
            <button class="btn btn-outline btn-sm" onclick="TolovBoard.backToYillik()">⬅️ Yillik</button>
            <h3 class="col-title">${mNames[month]} ${year}</h3>
          </div>
          <div class="month-navigation">
            <button class="btn btn-outline btn-sm" onclick="TolovBoard.navigateMonth(-1)">◀️ Oldingi</button>
            <button class="btn btn-outline btn-sm" onclick="TolovBoard.navigateMonth(1)">Keyingi ▶️</button>
          </div>
        </div>

        <div class="oy-summary-bar">
          <div class="oy-sum-item">
            <div class="oy-sum-label">📋 Reja</div>
            <div class="oy-sum-val text-info mono">${Utils.formatSum(oyReja)}</div>
          </div>
          <div class="oy-sum-item">
            <div class="oy-sum-label">✅ To'langan</div>
            <div class="oy-sum-val text-success mono">${Utils.formatSum(oyFakt)}</div>
          </div>
          <div class="oy-sum-item ${oyQoldiq > 0 ? 'oy-sum-alert' : ''}">
            <div class="oy-sum-label">⚠️ Qoldiq qarz</div>
            <div class="oy-sum-val ${oyQoldiq > 0 ? 'text-warning' : 'text-success'} mono">${Utils.formatSum(oyQoldiq)}</div>
          </div>
          <div class="oy-sum-item">
            <div class="oy-sum-label">📊 Holat</div>
            <div class="oy-sum-val" style="font-size:12px">
              <span class="text-success">✅ ${paidCnt} ta</span>
              ${unpaidCnt > 0 ? `&nbsp;·&nbsp;<span style="color:#f87171">❌ ${unpaidCnt} ta</span>` : ''}
            </div>
          </div>
        </div>

        <div class="calendar-grid-header">
          <div>Dush</div><div>Sesh</div><div>Chor</div><div>Pay</div><div>Jum</div>
          <div style="color:#f87171">Shan 🔴</div><div style="color:#f87171">Yak 🔴</div>
        </div>

        <div class="calendar-grid-body">
          ${Array(startOffset).fill(0).map(() => `<div class="grid-cell empty"></div>`).join('')}
          ${Array(daysInMonth).fill(0).map((_, i) => {
            const dayNum = i + 1;
            const dayKey = String(dayNum).padStart(2, '0');
            const dData = dayMap[dayKey];
            const fullDate = `${oy}-${dayKey}`;
            const dow = new Date(fullDate + 'T00:00:00').getDay();
            const isWeekend = dow === 0 || dow === 6;
            const isHoliday = this._damKunlar.has(fullDate);
            const isDamKun = isWeekend || isHoliday;
            const canPlan = this._can('tolov_plan');

            return `
              <div class="grid-cell ${isDamKun ? 'dam-kuni' : ''} ${dData ? 'has-events' : ''}"
                   onclick="TolovBoard.openDayDetails('${fullDate}')">
                <div style="display:flex;justify-content:space-between;align-items:flex-start">
                  <div class="day-num ${isDamKun ? 'day-red' : ''}">${dayNum}${isHoliday && !isWeekend ? ' 🏖️' : isWeekend ? ' 🔴' : ''}</div>
                  ${!isWeekend && canPlan ? `<button class="btn-dam-toggle ${isHoliday ? 'active' : ''}"
                    onclick="event.stopPropagation(); TolovBoard.toggleDamKun('${fullDate}')"
                    title="${isHoliday ? 'Dam kunini bekor qilish' : 'Dam kuni qilish'}">🏖</button>` : ''}
                </div>
                ${dData ? `
                  <div class="cell-event-chip">
                    📋 ${dData.count} ta
                    <div style="font-size:10px">${Utils.formatCompact(dData.reja)}</div>
                  </div>
                ` : ''}
              </div>
            `;
          }).join('')}
        </div>
      </div>
    `;
  },

  backToYillik() {
    this._calView = 'yillik';
    this._render();
  },

  navigateMonth(dir) {
    const parts = this._selectedOy.split('-');
    let year = parseInt(parts[0]);
    let month = parseInt(parts[1]) - 1 + dir;

    if (month < 0) { month = 11; year--; }
    if (month > 11) { month = 0; year++; }

    this._selectedOy = `${year}-${String(month + 1).padStart(2, '0')}`;
    this._render();
  },

  // ── Kunlik detal modal ──
  openDayDetails(sana) {
    const dayRows = this._rows.filter(r => r.sana === sana);
    const activeFirms = Object.entries(this._balances).filter(([,b]) => b > 0.5).sort((a,b) => b[1] - a[1]);
    const leftTable = `
      <table><thead><tr><th>Firma</th><th style="text-align:right">Reja</th><th style="text-align:right">Fakt</th><th>Holat</th></tr></thead><tbody>
      ${dayRows.length ? dayRows.map(r => `
        <tr>
          <td><div style="font-weight:600">${this._esc(r.firma_nomi)}</div><div style="font-size:11px;color:var(--text-muted)">${this._esc(r.obyekt||'')}</div></td>
          <td class="mono" style="text-align:right">${Utils.formatCompact(r.reja_summa)}</td>
          <td class="mono" style="text-align:right">${Utils.formatCompact(r.fakt_summa)}</td>
          <td><span class="status-pill status-${r.status}">${r.status==='tolandi'?'✅ To\'landi':r.status==='qisman'?'🟡 Qisman':'🕒 Rejada'}</span></td>
        </tr>`).join('') : `<tr><td colspan="4" style="text-align:center;color:var(--text-muted);padding:16px">Rejalar yo'q</td></tr>`}
      </tbody></table>`;
    const rightTable = `
      <table><thead><tr><th>Firma</th><th style="text-align:right">Joriy qarz</th></tr></thead><tbody>
      ${activeFirms.length ? activeFirms.map(([name, bal]) => `
        <tr style="cursor:pointer" title="2 marta bosing — reja qo'shish"
            ondblclick="TolovBoard._closeModal('tlv-day');TolovBoard.selectFirmaForNewReja('${this._esc(name)}')">
          <td>${this._esc(name)}</td>
          <td class="mono" style="text-align:right;color:var(--orange);font-weight:700">${Utils.formatSum(bal)}</td>
        </tr>`).join('') : `<tr><td colspan="2" style="text-align:center;color:var(--text-muted);padding:16px">Qarz yo'q</td></tr>`}
      </tbody></table>`;
    this._showModal('tlv-day', `📅 Kunlik tafsilot — ${sana}`, `
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:16px">
        <div>
          <div style="font-size:12px;font-weight:600;color:var(--text-muted);margin-bottom:8px">📋 TO'LOV REJASI</div>
          <div class="table-wrap" style="max-height:360px;overflow-y:auto">${leftTable}</div>
        </div>
        <div>
          <div style="font-size:12px;font-weight:600;color:var(--text-muted);margin-bottom:8px">💸 FIRMALAR QARZ BALANSI</div>
          <div class="table-wrap" style="max-height:360px;overflow-y:auto">${rightTable}</div>
        </div>
      </div>
    `, [{ label: 'Yopish', cls: 'btn-outline', fn: 'TolovBoard._closeModal("tlv-day")' }]);
    // kenglikni oshirib yuborish
    const card = document.querySelector('#tlv-day > div');
    if (card) card.style.maxWidth = '860px';
  },

  selectFirmaForNewReja(firmaNomi) {
    this.openAddModal();
    const inp = document.getElementById('new-reja-firma');
    if (inp) inp.value = firmaNomi;
  },

  // ── Modal yordamchilar (Zadanya._showModal naqshi) ──
  _showModal(id, title, bodyHtml, buttons) {
    this._closeModal(id);
    const btns = (buttons || []).map(b =>
      `<button class="btn ${b.cls || 'btn-outline'}" onclick="${b.fn.replace(/"/g, '&quot;')}">${b.label}</button>`
    ).join(' ');
    const ov = document.createElement('div');
    ov.id = id;
    ov.style.cssText = 'position:fixed;inset:0;background:rgba(0,0,0,.55);z-index:9999;display:flex;align-items:center;justify-content:center;padding:16px';
    ov.onclick = (e) => { if (e.target === ov) this._closeModal(id); };
    ov.innerHTML = `
      <style>
        #${id} .tf-row{margin-bottom:12px}
        #${id} .tf-row label{display:block;font-size:12px;color:var(--text-muted);margin-bottom:4px}
        #${id} .tf-2col{display:grid;grid-template-columns:1fr 1fr;gap:12px}
        #${id} .tf-preview{background:var(--bg-secondary,rgba(255,255,255,.04));border:1px solid var(--border);border-radius:var(--radius-sm,6px);padding:10px;margin-top:4px;max-height:180px;overflow-y:auto}
        #${id} .tf-preview-row{display:flex;justify-content:space-between;align-items:center;padding:5px 0;border-bottom:1px solid var(--border);font-size:13px}
        #${id} .tf-preview-row:last-child{border-bottom:none}
      </style>
      <div style="background:var(--bg-card);border:1px solid var(--border);border-radius:var(--radius);max-width:500px;width:100%;max-height:90vh;overflow:auto">
        <div style="padding:14px 16px;border-bottom:1px solid var(--border);display:flex;justify-content:space-between;align-items:center">
          <div style="font-weight:600;font-size:15px">${title}</div>
          <button class="btn btn-sm btn-outline" onclick="TolovBoard._closeModal('${id}')">✕</button>
        </div>
        <div style="padding:16px">${bodyHtml}</div>
        <div style="padding:12px 16px;border-top:1px solid var(--border);display:flex;justify-content:flex-end;gap:8px">${btns}</div>
      </div>`;
    document.body.appendChild(ov);
  },

  _closeModal(id) {
    const el = document.getElementById(id || 'tlv-modal');
    if (el) el.remove();
  },

  // ── Reja qo'shish modali ──
  openAddModal() {
    this._closeModal('tlv-day');
    const firms = (App.data?.firms || []).map(f => `<option value="${this._esc(f.name)}">`).join('');
    this._showModal('tlv-add', '➕ Yangi to\'lov rejasi', `
      <div class="tf-row">
        <label>Firma nomi</label>
        <input class="f-input" id="nr-firma" list="nr-firms" placeholder="Firma nomini tanlang yoki yozing" style="width:100%">
        <datalist id="nr-firms">${firms}</datalist>
      </div>
      <div class="tf-2col">
        <div class="tf-row">
          <label>To'lov sanasi</label>
          <input type="date" class="f-input" id="nr-sana" value="${this._sana}" style="width:100%">
        </div>
        <div class="tf-row">
          <label>Summa (so'm)</label>
          <input type="text" inputmode="numeric" data-num="1" class="f-input" id="nr-summa" min="1" placeholder="5 000 000" style="width:100%">
        </div>
      </div>
      <div class="tf-row">
        <label>Izoh</label>
        <textarea class="f-input" id="nr-izoh" rows="2" placeholder="Ixtiyoriy..." style="width:100%;resize:vertical"></textarea>
      </div>
    `, [
      { label: 'Bekor', cls: 'btn-outline', fn: 'TolovBoard._closeModal("tlv-add")' },
      { label: '💾 Saqlash', cls: 'btn-primary', fn: 'TolovBoard.submitNewReja()' },
    ]);
  },

  async submitNewReja() {
    const firma_nomi = (document.getElementById('nr-firma')?.value || '').trim();
    const sana = document.getElementById('nr-sana')?.value || '';
    const reja_summa = Utils.numParse(document.getElementById('nr-summa')?.value) || 0;
    const izoh = document.getElementById('nr-izoh')?.value || '';
    if (!firma_nomi) { alert('Firma nomini kiriting'); return; }
    if (!sana) { alert('Sanani kiriting'); return; }
    if (reja_summa <= 0) { alert('Summani kiriting'); return; }
    if (this._isDamKun(sana)) {
      const next = this._nextIshKuni(sana);
      if (!confirm(`⚠️ ${sana} — dam kuni!\nKeyingi ish kuni: ${next}\n\n${next} ga o'tkazilsinmi?`)) return;
      sana = next;
    }
    const res = await API.post('/api/tolov', {
      obyekt: this._obyekt === 'Barchasi' ? (this._obyektlar[0] || 'Asosiy') : this._obyekt,
      firma_nomi, sana, reja_summa, izoh
    });
    if (res?.ok) { this._closeModal('tlv-add'); await this._load(); this._render(); }
    else alert(res?.error || 'Saqlashda xato');
  },

  // ── Bo'lib to'lash modali (ikki rejim) ──
  openInstallmentModal() {
    const firms = (App.data?.firms || []).map(f => `<option value="${this._esc(f.name)}">`).join('');
    const chastotaOpts = `
      <option value="kunlik">Kunda 1 marta</option>
      <option value="hafta3">Haftada 3 marta</option>
      <option value="hafta2">Haftada 2 marta</option>
      <option value="haftalik" selected>Haftada 1 marta</option>
      <option value="oylik">Oyiga 1 marta</option>`;
    this._showModal('tlv-split', '📅 Bo\'lib to\'lash rejasi', `
      <div class="tf-row">
        <label>Firma nomi</label>
        <input class="f-input" id="sp-firma" list="sp-firms" placeholder="Firma nomini tanlang yoki yozing" style="width:100%">
        <datalist id="sp-firms">${firms}</datalist>
      </div>

      <div class="tf-row">
        <label>Rejim</label>
        <div style="display:flex;gap:8px">
          <label style="display:flex;align-items:center;gap:6px;cursor:pointer;font-size:13px;padding:6px 12px;border:1px solid var(--border);border-radius:6px;flex:1;justify-content:center" id="sp-mode-a-lbl">
            <input type="radio" name="sp-mode" id="sp-mode-a" value="bolish" checked onchange="TolovBoard._onModeChange()">
            🔢 Jami qarzni bo'lish
          </label>
          <label style="display:flex;align-items:center;gap:6px;cursor:pointer;font-size:13px;padding:6px 12px;border:1px solid var(--border);border-radius:6px;flex:1;justify-content:center" id="sp-mode-b-lbl">
            <input type="radio" name="sp-mode" id="sp-mode-b" value="belgilangan" onchange="TolovBoard._onModeChange()">
            📌 Har to'lovda shuncha
          </label>
        </div>
      </div>

      <div class="tf-2col">
        <div class="tf-row">
          <label id="sp-jami-label">Jami qarz (so'm)</label>
          <input type="text" inputmode="numeric" data-num="1" class="f-input" id="sp-jami" min="1" placeholder="12 000 000" oninput="TolovBoard.previewInstallments()" style="width:100%">
        </div>
        <div class="tf-row" id="sp-perperiod-wrap">
          <label>Har to'lovda (so'm)</label>
          <input type="text" inputmode="numeric" data-num="1" class="f-input" id="sp-perperiod" min="1" placeholder="100 000 000" oninput="TolovBoard.previewInstallments()" style="width:100%" disabled>
        </div>
      </div>

      <div class="tf-2col">
        <div class="tf-row">
          <label>1-to'lov sanasi</label>
          <input type="date" class="f-input" id="sp-start" value="${this._sana}" onchange="TolovBoard.previewInstallments()" style="width:100%">
        </div>
        <div class="tf-row">
          <label>Chastota</label>
          <select class="f-select" id="sp-chastota" onchange="TolovBoard._onChastotaChange('sp')" style="width:100%">${chastotaOpts}</select>
        </div>
      </div>

      <div class="tf-row" id="sp-weekday-wrap" style="display:none">
        <label id="sp-weekday-label">📅 To'lov kunlari</label>
        <div class="weekday-picker" id="sp-weekday-picker">
          <button type="button" class="wday-btn" data-day="1" onclick="TolovBoard._toggleWeekday(this,1,'sp')">Du</button>
          <button type="button" class="wday-btn" data-day="2" onclick="TolovBoard._toggleWeekday(this,2,'sp')">Se</button>
          <button type="button" class="wday-btn" data-day="3" onclick="TolovBoard._toggleWeekday(this,3,'sp')">Ch</button>
          <button type="button" class="wday-btn" data-day="4" onclick="TolovBoard._toggleWeekday(this,4,'sp')">Pa</button>
          <button type="button" class="wday-btn" data-day="5" onclick="TolovBoard._toggleWeekday(this,5,'sp')">Ju</button>
          <button type="button" class="wday-btn wday-weekend" disabled>Sha 🔴</button>
          <button type="button" class="wday-btn wday-weekend" disabled>Yak 🔴</button>
        </div>
        <div id="sp-weekday-hint" style="font-size:11px;margin-top:6px"></div>
      </div>

      <div class="tf-row" id="sp-bolaklar-wrap">
        <label>Bo'laklar soni</label>
        <input type="number" class="f-input" id="sp-bolaklar" min="1" value="4" oninput="TolovBoard.previewInstallments()" style="width:200px">
      </div>

      <div class="tf-row">
        <label>Ko'rinish</label>
        <div class="tf-preview" id="sp-preview">
          <span style="color:var(--text-muted);font-size:13px">Summani kiriting...</span>
        </div>
      </div>
    `, [
      { label: 'Bekor', cls: 'btn-outline', fn: 'TolovBoard._closeModal("tlv-split")' },
      { label: '✅ Yaratish', cls: 'btn-primary', fn: 'TolovBoard.submitInstallmentPlan()' },
    ]);
    this._weekdays = [];
    this.previewInstallments();
    setTimeout(() => this._updateWeekdayPickerUI('sp'), 0);
  },

  // Radio o'zgarganda (faqat) maydonlarni yoqish/o'chirish — previewInstallments dan ajratilgan
  _onModeChange() {
    const mode = document.querySelector('input[name="sp-mode"]:checked')?.value || 'bolish';
    const ppInput = document.getElementById('sp-perperiod');
    const bWrap = document.getElementById('sp-bolaklar-wrap');
    const jamiLabel = document.getElementById('sp-jami-label');
    if (mode === 'belgilangan') {
      if (ppInput) ppInput.disabled = false;
      if (bWrap) bWrap.style.display = 'none';
      if (jamiLabel) jamiLabel.textContent = 'Jami qarz (so\'m)';
    } else {
      if (ppInput) { ppInput.disabled = true; ppInput.value = ''; }
      if (bWrap) bWrap.style.display = '';
      if (jamiLabel) jamiLabel.textContent = 'Jami summa (so\'m)';
    }
    this._updateWeekdayPickerUI('sp');
    this.previewInstallments();
  },

  previewInstallments() {
    const mode = document.querySelector('input[name="sp-mode"]:checked')?.value || 'bolish';
    const jami = Utils.numParse(document.getElementById('sp-jami')?.value) || 0;
    const perperiod = Utils.numParse(document.getElementById('sp-perperiod')?.value) || 0;
    const startSana = document.getElementById('sp-start')?.value || this._sana;
    const chastota = document.getElementById('sp-chastota')?.value || 'haftalik';
    const bolaklar = Number(document.getElementById('sp-bolaklar')?.value) || 1;
    const el = document.getElementById('sp-preview');

    if (!el) return;
    const ready = mode === 'bolish' ? jami > 0 : (jami > 0 && perperiod > 0);
    if (!ready) {
      el.innerHTML = '<span style="color:var(--text-muted);font-size:13px">Summani kiriting...</span>';
      return;
    }

    const useWeekdays = ['haftalik', 'hafta2', 'hafta3'].includes(chastota);
    const maxMap = { haftalik: 1, hafta2: 2, hafta3: 3 };
    if (useWeekdays && this._weekdays.length < (maxMap[chastota] || 1)) {
      el.innerHTML = `<span style="color:var(--orange);font-size:13px">⚠️ Iltimos, ${maxMap[chastota]} ta hafta kuni tanlang</span>`;
      return;
    }

    let list;
    if (useWeekdays) {
      list = mode === 'belgilangan'
        ? this._genByFixedAmountByWeekdays(jami, perperiod, startSana, this._weekdays)
        : this._genInstallmentsByWeekdays(jami, startSana, this._weekdays, bolaklar);
    } else {
      list = mode === 'belgilangan'
        ? this._genByFixedAmount(jami, perperiod, startSana, chastota)
        : this._genInstallments(jami, startSana, chastota, bolaklar);
    }

    if (list.length === 1 && list[0]?._tooMany) {
      el.innerHTML = `<div style="color:var(--red);font-size:13px;padding:8px">
        ⚠️ Juda ko'p bo'lak: ${list[0].n} ta (max 500). "Har to'lovda" summasini oshiring yoki "Jami qarzni bo'lish" rejimini tanlang.
      </div>`;
      return;
    }

    const jamiHisob = list.reduce((s, r) => s + (r.summa || 0), 0);
    el.innerHTML = list.map((p, i) => `
      <div class="tf-preview-row">
        <span style="color:var(--text-muted)">${i + 1}-to'lov &nbsp;<strong style="color:var(--text-main)">${p.sana}</strong></span>
        <span class="mono" style="font-weight:600">${Utils.formatSum(p.summa)}</span>
      </div>`).join('') +
      `<div style="display:flex;justify-content:space-between;padding:6px 0 0;font-size:12px;color:var(--text-muted)">
        <span>${list.length} ta to'lov</span>
        <span class="mono">Jami: ${Utils.formatSum(jamiHisob)}</span>
       </div>`;
  },

  // Rejim A: jami summani N bo'lakka teng bo'lish
  _genInstallments(jami, startSana, chastota, bolaklar) {
    const total = Number(jami) || 0;
    const n = Math.max(1, Number(bolaklar) || 1);
    const stepDays = { kunlik: 1, hafta3: 2, hafta2: 3, haftalik: 7, oylik: 30 }[chastota] || 7;
    const per = Math.floor((total / n) * 100) / 100;
    const out = [];
    const d = new Date(startSana + 'T00:00:00');
    let sum = 0;
    for (let i = 0; i < n; i++) {
      const bSumma = (i === n - 1) ? Math.round((total - sum) * 100) / 100 : per;
      sum += per;
      out.push({ sana: this._nextIshKuni(d.toISOString().slice(0, 10)), summa: bSumma });
      if (chastota === 'oylik') d.setMonth(d.getMonth() + 1);
      else d.setDate(d.getDate() + stepDays);
    }
    return out;
  },

  // Rejim B: har to'lovda belgilangan summa, oxirgisi qoldiqni yopadi
  _genByFixedAmount(totalDebt, fixedPerPeriod, startSana, chastota) {
    const debt = Number(totalDebt) || 0;
    const fixed = Number(fixedPerPeriod) || 0;
    if (fixed <= 0 || debt <= 0) return [];
    const n = Math.ceil(debt / fixed);
    if (n > 500) return [{ _tooMany: true, n }]; // himoya
    const stepDays = { kunlik: 1, hafta3: 2, hafta2: 3, haftalik: 7, oylik: 30 }[chastota] || 7;
    const out = [];
    const d = new Date(startSana + 'T00:00:00');
    let remaining = debt;
    for (let i = 0; i < n; i++) {
      const summa = Math.min(fixed, Math.round(remaining * 100) / 100);
      out.push({ sana: this._nextIshKuni(d.toISOString().slice(0, 10)), summa });
      remaining -= summa;
      if (chastota === 'oylik') d.setMonth(d.getMonth() + 1);
      else d.setDate(d.getDate() + stepDays);
    }
    return out;
  },

  async submitInstallmentPlan() {
    const firma_nomi = (document.getElementById('sp-firma')?.value || '').trim();
    const mode = document.querySelector('input[name="sp-mode"]:checked')?.value || 'bolish';
    const jami = Utils.numParse(document.getElementById('sp-jami')?.value) || 0;
    const perperiod = Utils.numParse(document.getElementById('sp-perperiod')?.value) || 0;
    const startSana = document.getElementById('sp-start')?.value || '';
    const chastota = document.getElementById('sp-chastota')?.value || 'haftalik';
    const bolaklar = Number(document.getElementById('sp-bolaklar')?.value) || 1;
    if (!firma_nomi) { alert('Firma nomini kiriting'); return; }
    if (jami <= 0) { alert('Jami summani kiriting'); return; }
    if (mode === 'belgilangan' && perperiod <= 0) { alert('Har to\'lovdagi summani kiriting'); return; }
    if (!startSana) { alert('Sanani kiriting'); return; }
    const useWeekdays = ['haftalik', 'hafta2', 'hafta3'].includes(chastota);
    const maxMap = { haftalik: 1, hafta2: 2, hafta3: 3 };
    if (useWeekdays && this._weekdays.length < (maxMap[chastota] || 1)) {
      alert('To\'lov kunlarini tanlang'); return;
    }
    const installments = useWeekdays
      ? (mode === 'belgilangan'
          ? this._genByFixedAmountByWeekdays(jami, perperiod, startSana, this._weekdays)
          : this._genInstallmentsByWeekdays(jami, startSana, this._weekdays, bolaklar))
      : (mode === 'belgilangan'
          ? this._genByFixedAmount(jami, perperiod, startSana, chastota)
          : this._genInstallments(jami, startSana, chastota, bolaklar));
    const res = await API.post('/api/tolov/plan', {
      obyekt: this._obyekt === 'Barchasi' ? (this._obyektlar[0] || 'Asosiy') : this._obyekt,
      firma_nomi, jami_summa: jami, installments
    });
    if (res?.ok) { this._closeModal('tlv-split'); await this._load(); this._render(); }
    else alert(res?.error || 'Yaratishda xato');
  },

  _onChastotaChange(prefix) {
    this._weekdays = [];
    this._updateWeekdayPickerUI(prefix);
    if (prefix === 'sp') this.previewInstallments();
    else this._previewEditGroup();
  },

  _updateWeekdayPickerUI(prefix) {
    const chastota = document.getElementById(`${prefix}-chastota`)?.value;
    const wrap = document.getElementById(`${prefix}-weekday-wrap`);
    if (!wrap) return;
    const needs = ['haftalik', 'hafta2', 'hafta3'].includes(chastota);
    wrap.style.display = needs ? '' : 'none';
    if (!needs) return;
    const maxMap = { haftalik: 1, hafta2: 2, hafta3: 3 };
    const max = maxMap[chastota] || 1;
    const lblMap = { haftalik: '1 kun tanlang', hafta2: '2 kun tanlang', hafta3: '3 kun tanlang' };
    const lbl = document.getElementById(`${prefix}-weekday-label`);
    if (lbl) lbl.textContent = `📅 To'lov kunlari (${lblMap[chastota]})`;
    if (this._weekdays.length > max) {
      this._weekdays = this._weekdays.slice(0, max);
      this._syncWeekdayBtns(prefix);
    }
    this._updateWeekdayHint(prefix);
  },

  _syncWeekdayBtns(prefix) {
    const picker = document.getElementById(`${prefix}-weekday-picker`);
    if (!picker) return;
    picker.querySelectorAll('.wday-btn[data-day]').forEach(btn => {
      btn.classList.toggle('active', this._weekdays.includes(parseInt(btn.dataset.day)));
    });
  },

  _toggleWeekday(btn, day, prefix) {
    const chastota = document.getElementById(`${prefix}-chastota`)?.value;
    const maxMap = { haftalik: 1, hafta2: 2, hafta3: 3 };
    const max = maxMap[chastota] || 1;
    const idx = this._weekdays.indexOf(day);
    if (idx >= 0) {
      this._weekdays.splice(idx, 1);
      btn.classList.remove('active');
    } else {
      if (this._weekdays.length >= max) {
        const removed = this._weekdays.shift();
        document.querySelector(`#${prefix}-weekday-picker [data-day="${removed}"]`)?.classList.remove('active');
      }
      this._weekdays.push(day);
      this._weekdays.sort((a, b) => a - b);
      btn.classList.add('active');
    }
    this._updateWeekdayHint(prefix);
    if (prefix === 'sp') this.previewInstallments();
    else this._previewEditGroup();
  },

  _updateWeekdayHint(prefix) {
    const hint = document.getElementById(`${prefix}-weekday-hint`);
    if (!hint) return;
    const chastota = document.getElementById(`${prefix}-chastota`)?.value;
    const maxMap = { haftalik: 1, hafta2: 2, hafta3: 3 };
    const max = maxMap[chastota] || 1;
    const dayNames = { 1: 'Dushanba', 2: 'Seshanba', 3: 'Chorshanba', 4: 'Payshanba', 5: 'Juma' };
    const selected = this._weekdays.map(d => dayNames[d]).join(', ');
    if (this._weekdays.length === 0) {
      hint.textContent = `⚠️ ${max} ta kun tanlang`;
      hint.style.color = 'var(--orange, #fb923c)';
    } else if (this._weekdays.length < max) {
      hint.textContent = `Tanlangan: ${selected} · yana ${max - this._weekdays.length} ta tanlang`;
      hint.style.color = 'var(--orange, #fb923c)';
    } else {
      hint.textContent = `✅ Tanlangan: ${selected}`;
      hint.style.color = 'var(--green, #34d399)';
    }
  },

  _genInstallmentsByWeekdays(jami, startSana, weekdays, n) {
    const total = Number(jami) || 0;
    const per = Math.floor((total / n) * 100) / 100;
    const out = [];
    const d = new Date(startSana + 'T00:00:00');
    let sum = 0;
    let count = 0;
    let limit = 0;
    while (count < n && limit < 2000) {
      limit++;
      const dow = d.getDay(); // 0=Yak, 1=Du, 2=Se, 3=Ch, 4=Pa, 5=Ju, 6=Sha
      const dateStr = d.toISOString().slice(0, 10);
      if (weekdays.includes(dow) && !this._damKunlar.has(dateStr)) {
        const bSumma = count === n - 1 ? Math.round((total - sum) * 100) / 100 : per;
        sum += per;
        out.push({ sana: dateStr, summa: bSumma });
        count++;
      }
      d.setDate(d.getDate() + 1);
    }
    return out;
  },

  _genByFixedAmountByWeekdays(totalDebt, fixedPerPeriod, startSana, weekdays) {
    const debt = Number(totalDebt) || 0;
    const fixed = Number(fixedPerPeriod) || 0;
    if (fixed <= 0 || debt <= 0) return [];
    const n = Math.ceil(debt / fixed);
    if (n > 500) return [{ _tooMany: true, n }];
    const out = [];
    const d = new Date(startSana + 'T00:00:00');
    let remaining = debt;
    let limit = 0;
    while (remaining > 0.005 && limit < 5000) {
      limit++;
      const dow = d.getDay();
      const dateStr = d.toISOString().slice(0, 10);
      if (weekdays.includes(dow) && !this._damKunlar.has(dateStr)) {
        const summa = Math.min(fixed, Math.round(remaining * 100) / 100);
        out.push({ sana: dateStr, summa });
        remaining -= summa;
      }
      d.setDate(d.getDate() + 1);
    }
    return out;
  },

  _esc(s) { return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/"/g, '&quot;'); },

  // eski closeModal — day-details modal uchun saqlanadi
  closeModal(id) { this._closeModal(id); },

  // ───── STYLE INJECTION (Modern premium aesthetics, dark mode friendly) ─────
  _injectStyles() {
    if (this._styleInjected) return;
    const css = `
      .tolov-container {
        display: flex;
        flex-direction: column;
        gap: 20px;
        color: var(--text-main);
      }
      
      .tolov-header {
        display: flex;
        justify-content: space-between;
        align-items: center;
        flex-wrap: wrap;
        gap: 16px;
        padding: 16px 20px;
      }
      
      .header-left, .header-right {
        display: flex;
        align-items: center;
        gap: 16px;
        flex-wrap: wrap;
      }
      
      .f-group {
        display: flex;
        align-items: center;
        gap: 8px;
      }
      
      .f-group label {
        font-weight: 600;
        font-size: 14px;
        color: var(--text-secondary);
      }
      
      .f-group select, .f-group input {
        background: rgba(255, 255, 255, 0.05);
        border: 1px solid rgba(255, 255, 255, 0.1);
        border-radius: 6px;
        color: var(--text-main);
        padding: 6px 12px;
        font-size: 14px;
        outline: none;
      }
      
      .btn-tab {
        background: transparent;
        border: 1px solid rgba(255,255,255,0.1);
        color: var(--text-secondary);
      }
      
      .btn-tab.active {
        background: var(--accent);
        color: #fff;
        border-color: var(--accent);
      }
      
      .tolov-board-grid {
        display: grid;
        grid-template-columns: 1fr 1fr;
        gap: 20px;
      }
      
      @media(max-width: 900px) {
        .tolov-board-grid {
          grid-template-columns: 1fr;
        }
      }
      
      .board-col {
        padding: 20px;
        display: flex;
        flex-direction: column;
        gap: 16px;
      }
      
      .col-header {
        display: flex;
        justify-content: space-between;
        align-items: center;
      }
      
      .col-title {
        font-size: 16px;
        font-weight: 700;
        margin: 0;
      }
      
      .badge {
        font-size: 11px;
        padding: 4px 8px;
        border-radius: 12px;
        font-weight: 600;
      }
      
      .badge-info { background: rgba(59, 130, 246, 0.2); color: #60a5fa; }
      .badge-secondary { background: rgba(156, 163, 175, 0.2); color: #9ca3af; }
      .badge-warning { background: rgba(239, 68, 68, 0.2); color: #f87171; }

      .board-tabs-bar { display:flex; gap:8px; margin-top:12px; }

      .tlv-section-row {
        padding: 5px 12px;
        font-size: 11px;
        font-weight: 700;
        letter-spacing: .5px;
      }
      .tlv-section-overdue { color: var(--red, #f87171); background: rgba(239,68,68,0.08); }
      .tlv-section-today { color: var(--accent, #60a5fa); background: rgba(96,165,250,0.08); }
      
      .status-pill {
        display: inline-block;
        font-size: 11px;
        padding: 2px 8px;
        border-radius: 10px;
        font-weight: 600;
      }
      
      .status-rejada { background: rgba(245, 158, 11, 0.15); color: #fbbf24; }
      .status-qisman { background: rgba(59, 130, 246, 0.15); color: #60a5fa; }
      .status-tolandi { background: rgba(16, 185, 129, 0.15); color: #34d399; }
      
      .grid-input {
        background: rgba(255, 255, 255, 0.03);
        border: 1px solid rgba(255, 255, 255, 0.08);
        border-radius: 4px;
        color: var(--text-main);
        padding: 4px 8px;
        width: 100px;
        text-align: right;
        font-family: monospace;
      }
      
      .grid-input:focus {
        border-color: var(--accent);
        background: rgba(255,255,255,0.06);
      }
      
      /* Calendar styling */
      .tlv-nav-btn {
        width: 34px; height: 34px; padding: 0;
        display: flex; align-items: center; justify-content: center;
        flex-shrink: 0;
      }
      .tlv-nav-btn:hover img { opacity: 1; }

      /* Yillik summary bar */
      .yil-summary-bar {
        display: grid;
        grid-template-columns: repeat(4, 1fr);
        gap: 12px;
        margin-bottom: 20px;
      }
      @media(max-width: 700px) { .yil-summary-bar { grid-template-columns: repeat(2, 1fr); } }

      .yil-sum-item {
        background: rgba(255,255,255,0.04);
        border: 1px solid rgba(255,255,255,0.08);
        border-radius: 10px;
        padding: 12px 16px;
      }
      .yil-sum-qarz {
        background: rgba(251,191,36,0.06);
        border-color: rgba(251,191,36,0.2);
      }
      .yil-sum-label { font-size: 11px; color: var(--text-muted); margin-bottom: 4px; }
      .yil-sum-val   { font-size: 15px; font-weight: 700; }

      /* Oylik summary bar */
      .oy-summary-bar {
        display: grid;
        grid-template-columns: repeat(4, 1fr);
        gap: 10px;
        margin-bottom: 16px;
      }
      @media(max-width: 700px) { .oy-summary-bar { grid-template-columns: repeat(2, 1fr); } }

      .oy-sum-item {
        background: rgba(255,255,255,0.04);
        border: 1px solid rgba(255,255,255,0.08);
        border-radius: 8px;
        padding: 10px 14px;
      }
      .oy-sum-alert {
        background: rgba(251,191,36,0.07);
        border-color: rgba(251,191,36,0.22);
      }
      .oy-sum-label { font-size: 11px; color: var(--text-muted); margin-bottom: 3px; }
      .oy-sum-val   { font-size: 14px; font-weight: 700; }

      .yillik-grid {
        display: grid;
        grid-template-columns: repeat(auto-fill, minmax(200px, 1fr));
        gap: 16px;
        margin-top: 10px;
      }
      
      .oy-card {
        background: rgba(255, 255, 255, 0.06);
        backdrop-filter: blur(12px);
        -webkit-backdrop-filter: blur(12px);
        border: 1px solid rgba(255, 255, 255, 0.12);
        border-radius: 12px;
        padding: 16px;
        cursor: pointer;
        transition: all 0.2s ease;
        box-shadow: 0 4px 16px rgba(0,0,0,0.3), inset 0 1px 0 rgba(255,255,255,0.1);
      }

      .oy-card:hover {
        background: rgba(255, 255, 255, 0.11);
        transform: translateY(-2px);
        box-shadow: 0 8px 24px rgba(0,0,0,0.4), inset 0 1px 0 rgba(255,255,255,0.15);
        border-color: rgba(255, 255, 255, 0.25);
      }
      
      .oy-name {
        font-size: 16px;
        font-weight: 700;
        border-bottom: 1px solid rgba(255,255,255,0.08);
        padding-bottom: 8px;
        margin-bottom: 12px;
      }
      
      .oy-stats {
        display: flex;
        flex-direction: column;
        gap: 6px;
        font-size: 13px;
      }
      
      .oy-stat-row {
        display: flex;
        justify-content: space-between;
      }
      
      .text-info { color: #60a5fa; }
      .text-success { color: #34d399; }
      .text-warning { color: #fbbf24; }
      .font-bold { font-weight: 700; }
      
      .calendar-grid-header {
        display: grid;
        grid-template-columns: repeat(7, 1fr);
        text-align: center;
        font-weight: 700;
        background: rgba(255,255,255,0.03);
        padding: 10px 0;
        border-radius: 6px;
        margin-bottom: 8px;
        font-size: 13px;
        color: var(--text-secondary);
      }
      
      .calendar-grid-body {
        display: grid;
        grid-template-columns: repeat(7, 1fr);
        gap: 6px;
      }
      
      .grid-cell {
        position: relative;
        background: rgba(255, 255, 255, 0.02);
        border: 1px solid rgba(255, 255, 255, 0.05);
        border-radius: 6px;
        min-height: 80px;
        padding: 8px;
        cursor: pointer;
        display: flex;
        flex-direction: column;
        justify-content: space-between;
        transition: all 0.15s ease;
      }

      .grid-cell.dam-kuni {
        background: rgba(239, 68, 68, 0.09);
        border-color: rgba(239, 68, 68, 0.18);
      }
      .grid-cell.dam-kuni:hover:not(.empty) {
        background: rgba(239, 68, 68, 0.15);
        border-color: rgba(239, 68, 68, 0.35);
      }
      .day-red { color: #f87171 !important; }

      .btn-dam-toggle {
        background: none;
        border: 1px solid transparent;
        border-radius: 3px;
        cursor: pointer;
        font-size: 10px;
        padding: 1px 3px;
        line-height: 14px;
        color: var(--text-muted);
        opacity: 0;
        transition: opacity 0.15s;
        flex-shrink: 0;
      }
      .grid-cell:hover .btn-dam-toggle { opacity: 0.5; }
      .btn-dam-toggle.active { opacity: 1 !important; color: #fb923c; border-color: #fb923c; }

      .grid-cell:hover:not(.empty) {
        background: rgba(255, 255, 255, 0.06);
        border-color: var(--accent);
      }

      .grid-cell.empty {
        background: transparent;
        border: none;
        cursor: default;
      }

      .grid-cell.has-events {
        background: rgba(59, 130, 246, 0.05);
        border-color: rgba(59, 130, 246, 0.2);
      }
      .grid-cell.dam-kuni.has-events {
        background: rgba(239, 68, 68, 0.07);
        border-color: rgba(239, 68, 68, 0.22);
      }

      .day-num {
        font-weight: 700;
        font-size: 13px;
      }
      
      .cell-event-chip {
        background: rgba(59, 130, 246, 0.2);
        color: #93c5fd;
        font-size: 10px;
        padding: 4px;
        border-radius: 4px;
        text-align: center;
        font-weight: 600;
      }
      
      /* Modals */
      .tolov-modal-overlay {
        position: fixed;
        top: 0; left: 0; right: 0; bottom: 0;
        background: rgba(0,0,0,0.6);
        backdrop-filter: blur(4px);
        display: flex;
        align-items: center;
        justify-content: center;
        z-index: 2000;
        animation: fadeIn 0.2s ease;
      }
      
      .tolov-modal-card {
        padding: 24px;
        border: 1px solid rgba(255,255,255,0.1);
        box-shadow: 0 10px 30px rgba(0,0,0,0.5);
        animation: slideUp 0.2s ease;
      }
      
      .modal-header {
        display: flex;
        justify-content: space-between;
        align-items: center;
        margin-bottom: 20px;
        border-bottom: 1px solid rgba(255,255,255,0.1);
        padding-bottom: 10px;
      }
      
      .modal-header h3 { margin: 0; font-size: 18px; font-weight: 700; }
      
      .btn-close {
        background: transparent;
        border: none;
        color: var(--text-secondary);
        font-size: 18px;
        cursor: pointer;
      }
      
      .btn-close:hover { color: #fff; }
      
      .f-group textarea {
        background: rgba(255, 255, 255, 0.05);
        border: 1px solid rgba(255, 255, 255, 0.1);
        border-radius: 6px;
        color: var(--text-main);
        padding: 8px 12px;
        font-size: 14px;
        outline: none;
        width: 100%;
        min-height: 80px;
        resize: vertical;
      }
      
      .preview-box {
        background: rgba(255, 255, 255, 0.03);
        border: 1px solid rgba(255,255,255,0.06);
        border-radius: 6px;
        padding: 12px;
        margin-top: 12px;
      }
      
      @keyframes fadeIn { from { opacity: 0; } to { opacity: 1; } }
      @keyframes slideUp { from { transform: translateY(20px); opacity: 0; } to { transform: translateY(0); opacity: 1; } }

      /* Weekday picker */
      .weekday-picker {
        display: flex;
        gap: 6px;
        margin-top: 4px;
        flex-wrap: nowrap;
      }
      .wday-btn {
        flex: 1;
        padding: 9px 4px;
        border: 1px solid rgba(255,255,255,0.12);
        border-radius: 7px;
        background: rgba(255,255,255,0.04);
        color: var(--text-secondary);
        cursor: pointer;
        font-size: 12px;
        font-weight: 700;
        transition: all 0.15s;
        text-align: center;
        line-height: 1.2;
      }
      .wday-btn:hover:not(:disabled) {
        background: rgba(96,165,250,0.12);
        border-color: rgba(96,165,250,0.4);
        color: var(--text-main);
        transform: translateY(-1px);
      }
      .wday-btn.active {
        background: rgba(96,165,250,0.22);
        border-color: #60a5fa;
        color: #60a5fa;
        box-shadow: 0 0 0 2px rgba(96,165,250,0.18);
      }
      .wday-btn.wday-weekend {
        cursor: not-allowed;
        opacity: 0.45;
        color: #f87171;
        border-color: rgba(239,68,68,0.22);
        background: rgba(239,68,68,0.06);
        font-size: 11px;
      }
    `;
    
    const styleEl = document.createElement('style');
    styleEl.textContent = css;
    document.head.appendChild(styleEl);
    this._styleInjected = true;
  }
};
window.TolovBoard = TolovBoard;
