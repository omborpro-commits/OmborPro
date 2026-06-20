/**
 * Prorab jurnali — yo'naltirish jurnali (faqat chiqim)
 * Skladchidan chiqqan materiallarni ishga (ish_turi) yo'naltirish + tasdiqlash.
 * Daraxt: Obyekt → Blok → Qavat → Ish turi → Material → (timeline: kirim/chiqim).
 * Narx/kirim ma'lumoti jurnal-1 dan havola orqali keladi.
 */
const ProrabJurnal = {
  _obyektlar: [],
  _obyekt: '',
  _pending: [],
  _routed: [],
  _ishTurlari: [],
  _expanded: {},
  _timeline: {}, // mahsulot|blok|qavat → {kirim, chiqim}

  async init() {
    const root = document.getElementById('prorab-jurnal-root');
    if (!root) return;
    this._obyektlar = (App.data?.obyektlar || []).map(o => typeof o === 'string' ? o : (o.nom || o.name || o));
    this._renderShell();
  },

  _renderShell() {
    const root = document.getElementById('prorab-jurnal-root');
    if (!root) return;
    const obOpts = this._obyektlar.map(o => `<option value="${o}" ${o===this._obyekt?'selected':''}>${o}</option>`).join('');
    root.innerHTML = `
      <div style="padding:20px 0 0">
        <div style="display:flex;gap:10px;align-items:flex-end;flex-wrap:wrap;margin-bottom:18px">
          <div>
            <div class="f-label">Obyekt tanlang</div>
            <select class="f-select" id="prj-obyekt" style="width:240px" onchange="ProrabJurnal._onObyekt(this.value)">
              <option value="">— Obyekt —</option>${obOpts}
            </select>
          </div>
          <button class="btn btn-primary" onclick="ProrabJurnal._tayinlaAbyomchi()">👷 Abyomchiga ish tayinlash</button>
        </div>
        <div id="prj-body">${this._obyekt ? '' : '<div style="color:var(--text-muted)">Yuqoridan obyekt tanlang</div>'}</div>
      </div>
    `;
    if (this._obyekt) this._renderBody();
  },

  async _onObyekt(ob) {
    this._obyekt = ob;
    const body = document.getElementById('prj-body');
    if (!ob) { if (body) body.innerHTML = ''; return; }
    if (body) body.innerHTML = '<div style="padding:20px;color:var(--text-muted)">⏳ Yuklanmoqda...</div>';
    await this._load(ob);
    this._renderBody();
  },

  async _load(ob) {
    const q = '?obyekt=' + encodeURIComponent(ob);
    const [p, r, it] = await Promise.all([
      API.get('/api/prorab/jurnal/pending' + q),
      API.get('/api/prorab/jurnal' + q),
      API.get('/api/prorab/ish-turlari'),
    ]);
    this._pending = p?.data || [];
    this._routed  = r?.data || [];
    this._ishTurlari = it?.data || [];
  },

  _renderBody() {
    const body = document.getElementById('prj-body');
    if (!body) return;
    body.innerHTML = `
      ${this._renderPending()}
      ${this._renderTree()}
    `;
  },

  // ── Yo'naltirilmagan chiqimlar ──
  _renderPending() {
    const ishOpts = (this._ishTurlari || []).map(it => `<option value="${this._escAttr(it.nom)}">${it.nom}</option>`).join('');
    const rows = this._pending.map(j => `
      <tr id="prj-pend-${j.id}">
        <td style="font-size:12px;color:var(--text-muted)">${j.sana || '—'}</td>
        <td><b>${j.mahsulot || '—'}</b></td>
        <td>${this._num(j.miqdor)}</td>
        <td>${j.tomon || '—'}</td>
        <td><span style="background:var(--bg-secondary);padding:2px 6px;border-radius:4px;font-size:11px">${j.blok || '—'}${j.qavat ? ' / ' + j.qavat : ''}</span></td>
        <td>
          <select class="f-select" id="prj-ish-${j.id}" style="font-size:12px;min-width:150px">
            <option value="">— Ish turi —</option>${ishOpts}
          </select>
        </td>
        <td><button class="btn btn-primary btn-sm" onclick="ProrabJurnal._assign('${j.id}')">➡️ Yo'naltir</button></td>
      </tr>
    `).join('');
    return `
      <div class="card" style="padding:0;overflow:hidden;margin-bottom:20px;border:1px solid ${this._pending.length?'var(--yellow,#f59e0b)':'var(--border)'}">
        <div style="padding:12px 16px;font-weight:600;border-bottom:1px solid var(--border);display:flex;justify-content:space-between;align-items:center">
          <span>⏳ Yo'naltirilmagan chiqimlar</span>
          <span style="font-size:12px;color:var(--text-muted)">${this._pending.length} ta</span>
        </div>
        ${this._pending.length ? `
          <div style="overflow-x:auto">
            <table class="data-table" style="width:100%">
              <thead><tr><th>Sana</th><th>Mahsulot</th><th>Miqdor</th><th>Kim oldi</th><th>Joy</th><th>Ish turi</th><th></th></tr></thead>
              <tbody>${rows}</tbody>
            </table>
          </div>` : '<div style="padding:16px;color:var(--text-muted)">Barcha chiqimlar yo\'naltirilgan ✅</div>'}
      </div>
    `;
  },

  async _assign(jurnalId) {
    const ish = document.getElementById('prj-ish-' + jurnalId)?.value || '';
    if (!ish) { alert('Ish turini tanlang!'); return; }
    const res = await API.post('/api/prorab/jurnal/assign', { jurnal_id: jurnalId, ish_turi: ish, obyekt: this._obyekt });
    if (res?.ok) { await this._load(this._obyekt); this._renderBody(); }
    else alert(res?.error || 'Xato!');
  },

  // ── Yo'naltirilgan daraxt: blok → qavat → ish_turi → material ──
  _renderTree() {
    if (!this._routed.length) {
      return '<div class="card" style="padding:16px;color:var(--text-muted)">Hali yo\'naltirilgan chiqim yo\'q</div>';
    }
    // guruhlash
    const tree = {}; // blok → qavat → ish_turi → [rows]
    for (const r of this._routed) {
      const b = r.blok || '—', q = r.qavat || '—', i = r.ish_turi || '— Boshqa —';
      ((((tree[b] = tree[b] || {})[q] = tree[b][q] || {})[i] = tree[b][q][i] || [])).push(r);
    }
    const blokHtml = Object.keys(tree).sort().map(b => {
      const bKey = this._esc('b-' + b);
      const bExp = this._expanded[bKey] !== false;
      const qHtml = Object.keys(tree[b]).sort().map(q => {
        const qKey = this._esc('q-' + b + '-' + q);
        const qExp = this._expanded[qKey] !== false;
        const iHtml = Object.keys(tree[b][q]).sort().map(i => this._renderIshGroup(b, q, i, tree[b][q][i])).join('');
        return `
          <div style="margin:6px 0 6px 14px;border-left:2px solid var(--green,#22c55e);padding-left:10px">
            <div class="smeta-header" style="display:flex;gap:8px;align-items:center;padding:6px 10px;background:var(--bg-input);border:1px solid var(--border);border-radius:var(--radius-sm);cursor:pointer" onclick="ProrabJurnal._toggle('${qKey}')">
              <span>🏢</span><span style="font-weight:500;flex:1">${q}</span>
              <span id="chev-${qKey}" style="font-size:10px">${qExp?'▼':'▶'}</span>
            </div>
            <div id="node-${qKey}" style="display:${qExp?'block':'none'}">${iHtml}</div>
          </div>`;
      }).join('');
      return `
        <div class="smeta-node" style="margin:10px 0">
          <div class="smeta-header" style="display:flex;gap:8px;align-items:center;padding:10px 14px;background:var(--bg-secondary);border:1px solid var(--border);border-radius:var(--radius-sm);cursor:pointer" onclick="ProrabJurnal._toggle('${bKey}')">
            <span>🏗️</span><span style="font-weight:600;flex:1">${b}</span>
            <span id="chev-${bKey}" style="font-size:10px">${bExp?'▼':'▶'}</span>
          </div>
          <div id="node-${bKey}" style="display:${bExp?'block':'none'}">${qHtml}</div>
        </div>`;
    }).join('');
    return `
      <div class="card" style="padding:16px">
        <div style="font-weight:600;margin-bottom:10px">📒 Yo'naltirilgan chiqimlar — ${this._obyekt}</div>
        ${blokHtml}
      </div>`;
  },

  _renderIshGroup(blok, qavat, ishTuri, rows) {
    const total = rows.reduce((s, r) => s + (Number(r.summa) || 0), 0);
    const matHtml = rows.map(r => {
      const tlKey = this._esc('tl-' + r.id);
      const tl = this._timeline[r.id];
      return `
        <div style="margin:3px 0">
          <div style="display:flex;gap:10px;align-items:center;padding:6px 10px;background:var(--bg-card);border:1px solid var(--border);border-radius:var(--radius-sm);cursor:pointer" onclick="ProrabJurnal._showTimeline('${r.id}','${this._escAttr(r.mahsulot)}','${this._escAttr(r.blok||'')}','${this._escAttr(r.qavat||'')}')">
            <span>📦</span>
            <div style="flex:1"><b>${r.mahsulot}</b> <span style="font-size:11px;color:var(--text-muted)">${r.olv||''}</span></div>
            <div style="font-size:12px">${this._num(r.miqdor)}</div>
            <div style="font-size:12px;color:var(--text-muted)">${r.sana||''}</div>
            <span style="font-size:10px;color:var(--text-muted)">▾ tarix</span>
            <button class="btn btn-sm btn-outline" style="color:var(--red)" onclick="event.stopPropagation();ProrabJurnal._unassign('${r.id}')">↩️</button>
          </div>
          <div id="tl-${tlKey}" style="display:none;margin:2px 0 6px 28px">${tl ? this._renderTimeline(tl) : ''}</div>
        </div>`;
    }).join('');
    return `
      <div style="margin:6px 0 6px 14px;border-left:3px solid var(--accent);padding-left:10px">
        <div style="display:flex;gap:8px;align-items:center;padding:4px 0">
          <span>🔧</span><span style="font-weight:600;flex:1;color:var(--accent-light)">${ishTuri}</span>
          <span style="font-size:11px;color:var(--text-muted)">${rows.length} material · ${total.toLocaleString('uz')} so'm</span>
        </div>
        ${matHtml}
      </div>`;
  },

  async _showTimeline(rowId, mahsulot, blok, qavat) {
    const tlKey = this._esc('tl-' + rowId);
    const box = document.getElementById('tl-' + tlKey);
    if (!box) return;
    if (box.style.display !== 'none') { box.style.display = 'none'; return; }
    box.style.display = 'block';
    if (!this._timeline[rowId]) {
      box.innerHTML = '<div style="color:var(--text-muted);font-size:12px;padding:6px">⏳...</div>';
      const p = new URLSearchParams({ obyekt: this._obyekt, mahsulot });
      if (blok) p.set('blok', blok);
      if (qavat) p.set('qavat', qavat);
      const res = await API.get('/api/prorab/jurnal/timeline?' + p.toString());
      this._timeline[rowId] = res?.ok ? res.data : { kirim: [], chiqim: [] };
    }
    box.innerHTML = this._renderTimeline(this._timeline[rowId]);
  },

  _renderTimeline(tl) {
    const kirim = tl.kirim || [], chiqim = tl.chiqim || [];
    const nak = r => r.nakladnoy_no ? `📄 ${r.nakladnoy_no}` : (r.nakladnoy_id ? '📄 nakladnoy' : '');
    const line = (r, color) => `
      <div style="display:flex;gap:10px;font-size:12px;padding:4px 8px;border-bottom:1px solid var(--border)">
        <span style="color:${color};min-width:80px">${r.sana||'—'}</span>
        <span style="min-width:70px">${this._num(r.miqdor)} ${''}</span>
        <span style="min-width:90px;color:var(--text-muted)">${r.narx?Number(r.narx).toLocaleString('uz')+' so\'m':''}</span>
        <span style="flex:1;color:var(--text-muted)">${r.tomon||''} ${nak(r)}</span>
      </div>`;
    return `
      <div style="background:var(--bg-secondary);border:1px solid var(--border);border-radius:var(--radius-sm);padding:8px 4px">
        <div style="font-size:11px;font-weight:600;color:var(--green);padding:2px 8px">⬇️ Kirim (qachon keldi) — ${kirim.length}</div>
        ${kirim.map(r => line(r, 'var(--green)')).join('') || '<div style="font-size:11px;color:var(--text-muted);padding:2px 8px">Kirim yo\'q</div>'}
        <div style="font-size:11px;font-weight:600;color:var(--red);padding:6px 8px 2px">⬆️ Chiqim (qachon chiqdi) — ${chiqim.length}</div>
        ${chiqim.map(r => line(r, 'var(--red)')).join('') || '<div style="font-size:11px;color:var(--text-muted);padding:2px 8px">Chiqim yo\'q</div>'}
      </div>`;
  },

  async _unassign(id) {
    if (!confirm('Yo\'naltirishni bekor qilasizmi? (chiqim "yo\'naltirilmagan"ga qaytadi)')) return;
    const res = await API.del('/api/prorab/jurnal/' + id);
    if (res?.ok) { await this._load(this._obyekt); this._renderBody(); }
    else alert(res?.error || 'Xato!');
  },

  _toggle(key) {
    this._expanded[key] = !(this._expanded[key] !== false);
    const node = document.getElementById('node-' + key);
    const chev = document.getElementById('chev-' + key);
    if (node) node.style.display = this._expanded[key] ? 'block' : 'none';
    if (chev) chev.textContent = this._expanded[key] ? '▼' : '▶';
  },

  // Abyomchiga (brigadaga) ish tayinlash — Zadanyalar moduli modalini ochadi
  _tayinlaAbyomchi() {
    if (!this._obyekt) { alert('Avval obyekt tanlang'); return; }
    if (window.Zadanya && Zadanya.openCreate) {
      Zadanya.openCreate({ obyekt: this._obyekt, role: 'abyomchi' });
    } else {
      alert('Zadanyalar moduli yuklanmadi');
    }
  },

  _num(v) { const n = Number(v) || 0; return n % 1 === 0 ? n : n.toFixed(2); },
  _esc(s) { return String(s || '').replace(/[^a-zA-Z0-9_\-]/g, '_'); },
  _escAttr(s) { return String(s || '').replace(/'/g, "\\'").replace(/"/g, '&quot;'); },
};
