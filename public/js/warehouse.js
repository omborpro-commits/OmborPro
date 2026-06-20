/**
 * Warehouse — Transfer va Inventarizatsiya (Skladchi)
 */
const Warehouse = {
  trfRowId: 0,

  // "Qayerga" ro'yxati: BARCHA obyektlar, lekin "Qayerdan"da tanlanganni chiqarib tashlaydi
  refreshTransferTo() {
    const toEl = document.getElementById('trf-to');
    if (!toEl) return;
    const from = document.getElementById('trf-from')?.value || '';
    // Barcha obyektlarni ishonchli manbalardan yig'amiz
    let all = App.data.allObyektlar || App.data.obyektlar || [];
    if (typeof all === 'string') all = all.split(',').map(s => s.trim());
    if (Array.isArray(all)) {
      all = all.flatMap(o => (typeof o === 'string' && o.includes(',')) ? o.split(',').map(x => x.trim()) : o);
    }
    all = Array.from(new Set(all)).filter(o => o && o !== 'Barchasi' && o !== from);
    const prev = toEl.value;
    toEl.innerHTML = all.map(o => `<option value="${o}">${o}</option>`).join('');
    if (prev && all.includes(prev)) toEl.value = prev;
  },

  onFromChange() {
    this.refreshTransferTo();
    this.renderTransferQoldiq();
  },

  // ─── TRANSFER (multi-item) ─────────────────────────────────────────────
  addTransferRow() {
    const container = document.getElementById('trf-rows');
    if (!container) return;
    const rid = 'trf-row-' + (++this.trfRowId);
    const div = document.createElement('div');
    div.className = 'dynamic-row';
    div.id = rid;
    div.style.display = 'grid';
    div.style.gridTemplateColumns = '2fr 1fr 1fr auto';
    div.style.gap = '8px';
    div.style.marginBottom = '8px';
    div.innerHTML = `
      <div style="position:relative" class="prod-col">
        <div class="f-label">Mahsulot</div>
        <input class="f-input prod-name" placeholder="Qidirish..." autocomplete="off"
          oninput="Warehouse.filterTrfProducts(this,'${rid}')"
          onfocus="Warehouse.filterTrfProducts(this,'${rid}')"
          onblur="setTimeout(()=>Warehouse.hideTrfDropdown('${rid}'),200)">
        <div class="autocomplete-dropdown" id="trf-dropdown-${rid}"></div>
      </div>
      <div><div class="f-label">O'lchov</div><input class="f-input prod-unit" readonly style="background:rgba(31,41,55,0.4)"></div>
      <div><div class="f-label">Miqdor</div><input class="f-input prod-qty" type="text" inputmode="decimal" placeholder="0" oninput="KirimChiqim.onNumberInput(this)"></div>
      <div><div class="f-label">&nbsp;</div><button class="btn btn-red btn-sm" onclick="Warehouse.removeTransferRow('${rid}')" style="padding:10px 12px;font-size:14px">✕</button></div>
    `;
    container.appendChild(div);
  },

  removeTransferRow(rid) {
    document.getElementById(rid)?.remove();
    if (document.getElementById('trf-rows').children.length === 0) this.addTransferRow();
  },

  filterTrfProducts(input, rid) {
    const q = input.value.toLowerCase().trim();
    const dd = document.getElementById('trf-dropdown-' + rid);
    if (!dd) return;
    if (q.length < 1) { dd.style.display = 'none'; return; }
    const words = q.split(' ');
    const esc = s => String(s || '').replace(/'/g, "\\'").replace(/"/g, '&quot;');
    const results = (App.data.katalog || []).filter(it => words.every(w => (it.nom || '').toLowerCase().includes(w))).slice(0, 15);
    if (!results.length) { dd.style.display = 'none'; return; }
    dd.innerHTML = results.map(it => `<div class="autocomplete-item" onmousedown="Warehouse.selectTrfProduct('${rid}','${esc(it.nom)}','${esc(it.olv || '')}')">${it.nom} <span style="font-size:10px;color:var(--text-muted);float:right">${it.olv || ''}</span></div>`).join('');
    Utils.showDropdown(dd);
    document.querySelectorAll('#trf-rows .dynamic-row').forEach(r => {
      r.style.zIndex = r.id === rid ? '999' : '1';
      r.style.position = 'relative';
    });
  },

  hideTrfDropdown(rid) { const d = document.getElementById('trf-dropdown-' + rid); if (d) d.style.display = 'none'; },

  selectTrfProduct(rid, nom, olv) {
    const row = document.getElementById(rid);
    if (!row) return;
    row.querySelector('.prod-name').value = nom;
    row.querySelector('.prod-unit').value = olv || '';
    this.hideTrfDropdown(rid);
  },

  async doTransferAll() {
    const fromObyekt = document.getElementById('trf-from').value;
    const toObyekt   = document.getElementById('trf-to').value;
    const izoh       = document.getElementById('trf-note').value.trim();

    if (!fromObyekt || !toObyekt) { Utils.showMsg('trf-msg', 'Qayerdan va qayerga tanlang!', 'err'); return; }
    if (fromObyekt === toObyekt) { Utils.showMsg('trf-msg', 'Qayerdan va qayerga bir xil bo\'lmasligi kerak!', 'err'); return; }

    const rows = Array.from(document.querySelectorAll('#trf-rows .dynamic-row'));
    const items = [];
    const q = Utils.computeQoldiq(App.data.jurnal || [], fromObyekt);
    for (const r of rows) {
      const nom = r.querySelector('.prod-name').value.trim();
      const qty = Number(r.querySelector('.prod-qty').value);
      if (!nom) continue;
      if (!qty || qty <= 0) { Utils.showMsg('trf-msg', `"${nom}" miqdorini kiriting!`, 'err'); return; }
      const avail = q[nom]?.qoldiq || 0;
      if (avail < qty) {
        Utils.showMsg('trf-msg', `❌ "${nom}" dan faqat ${avail} ta mavjud. Siz ${qty} ta so'radingiz.`, 'err');
        return;
      }
      items.push({ mahsulot: nom, miqdor: qty });
    }
    if (!items.length) { Utils.showMsg('trf-msg', 'Hech bo\'lmasa 1 ta mahsulot qo\'shing!', 'err'); return; }

    // Bitta nakladnoy bilan: hammasi bitta so'rovda yuboriladi (PDF nakladnoy + Telegram guruh)
    const res = await API.doTransferBatch({ fromObyekt, toObyekt, items, izoh });
    if (res && res.ok) {
      Utils.showMsg('trf-msg', `✅ ${res.data?.count || items.length} ta mahsulot transfer qilindi (nakladnoy yaratildi)`, 'ok');
      document.getElementById('trf-rows').innerHTML = '';
      document.getElementById('trf-note').value = '';
      this.addTransferRow();
      App.loadData();
      this.renderTransfers();
      this.renderTransferQoldiq();
    } else {
      Utils.showMsg('trf-msg', '❌ ' + (res?.error || 'Transfer bajarilmadi'), 'err');
    }
  },

  // Eski yon panel compatibility: yangi bo'sh qatorga mahsulot qo'yadi
  addToTransfer(nom) {
    const container = document.getElementById('trf-rows');
    if (!container) return;
    let rows = Array.from(container.querySelectorAll('.dynamic-row'));
    let target = rows.find(r => !r.querySelector('.prod-name').value.trim());
    if (!target) { this.addTransferRow(); rows = Array.from(container.querySelectorAll('.dynamic-row')); target = rows[rows.length - 1]; }
    const cat = (App.data.katalog || []).find(x => x.nom === nom);
    target.querySelector('.prod-name').value = nom;
    if (cat) target.querySelector('.prod-unit').value = cat.olv || '';
    target.querySelector('.prod-qty').focus();
  },

  transferSideSortRule: 'name',
  sortTransferSide(type) {
    this.transferSideSortRule = type;
    this.renderTransferQoldiq();
  },

  renderTransferQoldiq() {
    const list = document.getElementById('trf-side-qoldiq-list');
    if (!list) return;

    const fromObyekt = document.getElementById('trf-from')?.value || 'Barchasi';
    const q    = Utils.computeQoldiq(App.data.jurnal || [], fromObyekt);
    const qStr = (document.getElementById('trf-qoldiq-search')?.value || '').toLowerCase();

    let items = Object.entries(q)
      .map(([nom, data]) => ({ nom, ...data }))
      .filter(i => i.qoldiq > 0);

    if (qStr) items = items.filter(i => i.nom.toLowerCase().includes(qStr));

    if (this.transferSideSortRule === 'name') items.sort((a, b) => a.nom.localeCompare(b.nom));
    else if (this.transferSideSortRule === 'qoldiq') items.sort((a, b) => b.qoldiq - a.qoldiq);

    if (!items.length) {
      list.innerHTML = '<div style="color:var(--text-muted);font-size:12px;padding:12px;text-align:center">Qoldiq yo\'q</div>';
      return;
    }

    list.innerHTML = items.map(i => `
      <div class="qoldiq-side-item" ondblclick="Warehouse.addToTransfer('${i.nom.replace(/'/g, "\\'").replace(/"/g, "&quot;")}')">
        <div class="q-name">${i.nom}</div>
        <div class="q-qty" style="color:${i.qoldiq > 0 ? 'var(--green)' : 'var(--red)'}">${Utils.formatNumber(i.qoldiq)}</div>
      </div>
    `).join('');
  },


  renderTransfers() {
    const transfers = App.data.transfers || [];
    document.getElementById('transfer-rows').innerHTML = transfers.length
      ? [...transfers].reverse().map(t => `
        <tr>
          <td class="mono" style="font-size:11px">${t.sana || '—'}</td>
          <td>${t.kimdan || t.fromObyekt || '—'}</td>
          <td>${t.kimga || t.toObyekt || '—'}</td>
          <td style="font-weight:500">${t.mahsulot || '—'}</td>
          <td class="mono">${Utils.formatNumber(t.miqdor)}</td>
          <td style="font-size:11px;color:var(--text-secondary)">${t.operator || '—'}</td>
        </tr>
      `).join('')
      : '<tr><td colspan="6" class="empty-state"><div class="empty-state-text">Transfer tarixi bo\'sh</div></td></tr>';
  },

  // ─── INVENTARIZATSIYA ────────────────────────────────────────────────────
  _invData: [], // joriy inventar mahsulotlar (filter uchun)

  loadInventarItems() {
    const obyekt = document.getElementById('inv-obyekt')?.value || 'Barchasi';
    const q = Utils.computeQoldiq(App.data.jurnal || [], obyekt);
    this._invData = Object.entries(q).map(([nom, data]) => ({ nom, ...data }));

    // Obyekt o'zgarsa QR filtrini tozalaymiz
    this.clearInvScan();
    this.renderInventarItems();
    this.renderInventarHistory();
    this.initResizeHandle();
  },

  filterInventarItems() {
    // Qo'lda qidirilsa QR filtridan chiqamiz
    if (this._invScanNom) {
      this._invScanNom = '';
      const bar = document.getElementById('inv-qr-bar');
      if (bar) bar.style.display = 'none';
    }
    this.renderInventarItems();
  },

  // ── INVENTARIZATSIYA QR SKANER (bitta mahsulotni topish) ──
  _invQr: null,
  _invScanNom: '',

  async _loadInvQrLib() {
    if (typeof Html5Qrcode !== 'undefined') return true;
    return new Promise(resolve => {
      const s = document.createElement('script');
      s.src = 'https://cdn.jsdelivr.net/npm/html5-qrcode@2.3.8/html5-qrcode.min.js';
      s.onload = () => resolve(true);
      s.onerror = () => resolve(false);
      document.head.appendChild(s);
    });
  },

  async startInvScan() {
    if (!window.isSecureContext || !navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      alert('Kamera faqat HTTPS yoki localhost da ishlaydi.');
      return;
    }
    const ok = await this._loadInvQrLib();
    if (!ok || typeof Html5Qrcode === 'undefined') { alert('QR kutubxonasi yuklanmadi. Internetni tekshiring.'); return; }
    const reader = document.getElementById('inv-qr-reader');
    const stopBtn = document.getElementById('inv-qr-stop');
    if (reader) reader.style.display = 'block';
    if (stopBtn) stopBtn.style.display = 'block';
    try {
      this._invQr = new Html5Qrcode('inv-qr-reader');
      await this._invQr.start({ facingMode: 'environment' }, { fps: 10, qrbox: { width: 220, height: 220 } }, (t) => this.onInvQr(t), () => {});
    } catch (e) {
      alert('Kamera xato: ' + ((e && e.message) || e));
      this.stopInvScan();
    }
  },

  stopInvScan() {
    if (this._invQr) { this._invQr.stop().catch(() => {}); this._invQr = null; }
    const reader = document.getElementById('inv-qr-reader');
    const stopBtn = document.getElementById('inv-qr-stop');
    if (reader) reader.style.display = 'none';
    if (stopBtn) stopBtn.style.display = 'none';
  },

  onInvQr(text) {
    this.stopInvScan();
    let v = String(text == null ? '' : text).trim();
    if (v.toUpperCase().startsWith('PRD:')) v = v.slice(4);
    const kat = App.data.katalog || [];
    const p = kat.find(k => String(k.id) === v)
           || kat.find(k => k.nom === v)
           || kat.find(k => (k.nom || '').toLowerCase() === v.toLowerCase());
    const nom = p ? p.nom : v;
    const exists = (this._invData || []).some(x => x.nom === nom);
    this._invScanNom = nom;
    const search = document.getElementById('inv-search');
    if (search) search.value = '';
    const label = document.getElementById('inv-qr-label');
    if (label) label.textContent = (exists ? '🏷️ ' : '⚠️ Tizimda topilmadi: ') + nom;
    const bar = document.getElementById('inv-qr-bar');
    if (bar) bar.style.display = 'flex';
    this.renderInventarItems();
  },

  clearInvScan() {
    this._invScanNom = '';
    const bar = document.getElementById('inv-qr-bar');
    if (bar) bar.style.display = 'none';
    this.renderInventarItems();
  },

  renderInventarItems() {
    const container = document.getElementById('inventar-items');
    const search = (document.getElementById('inv-search')?.value || '').toLowerCase().trim();
    const obyekt = document.getElementById('inv-obyekt')?.value || 'Barchasi';
    const q = Utils.computeQoldiq(App.data.jurnal || [], obyekt);

    let products = this._invData;
    if (this._invScanNom) products = products.filter(p => p.nom === this._invScanNom);
    else if (search) products = products.filter(p => p.nom.toLowerCase().includes(search));

    if (!products.length) {
      container.innerHTML = '<div style="color:var(--text-muted);text-align:center;padding:32px">Mahsulotlar yo\'q</div>';
      return;
    }

    container.innerHTML = products.map((item, i) => `
      <div style="display:grid; grid-template-columns:2fr 80px 90px 60px; gap:10px; align-items:center;
                  padding:10px 12px; margin-bottom:6px; background:var(--bg-secondary);
                  border-radius:8px; border:1px solid var(--border); transition:border-color 0.2s;"
           class="inv-row">
        <div style="font-size:13px;font-weight:500;overflow:hidden;text-overflow:ellipsis;white-space:nowrap"
             title="${item.nom}">${item.nom}</div>
        <div style="text-align:center">
          <div style="font-size:9px;color:var(--text-muted);margin-bottom:2px">Tizimda</div>
          <div class="mono" style="font-size:13px;color:var(--accent)">${Utils.formatNumber(item.qoldiq)}</div>
        </div>
        <div>
          <input type="number" class="f-input inv-actual" data-product="${item.nom}"
                 data-tizimda="${item.qoldiq}" value="${item.qoldiq}" min="0"
                 style="margin-bottom:0;padding:7px 8px;text-align:center;font-size:13px;"
                 oninput="Warehouse._updateDiff(this)">
        </div>
        <div class="inv-diff-cell" style="text-align:center;font-weight:700;font-size:14px;color:var(--text-muted)">±0</div>
      </div>
    `).join('');

    // Reset diff displays
    container.querySelectorAll('.inv-actual').forEach(input => {
      this._updateDiff(input);
    });
  },

  _updateDiff(input) {
    const tizimda = Number(input.dataset.tizimda) || 0;
    const haqiqiy = Number(input.value) || 0;
    const farq    = haqiqiy - tizimda;
    const row     = input.closest('.inv-row');
    const diffEl  = row?.querySelector('.inv-diff-cell');
    if (!diffEl) return;
    diffEl.textContent = farq > 0 ? '+' + farq : String(farq);
    diffEl.style.color = farq === 0 ? 'var(--text-muted)' : farq > 0 ? 'var(--green)' : 'var(--red)';
    // Highlight row
    row.style.borderColor = farq !== 0 ? (farq > 0 ? 'var(--green)' : 'var(--red)') : 'var(--border)';
  },

  renderInventarHistory() {
    const inv     = App.data.inventarizatsiya || [];
    const isAdmin = App.getUserRole() === 'admin';

    document.getElementById('inventar-rows').innerHTML = inv.length
      ? [...inv].reverse().map((item, idx) => {
          const jamiSumma = (item.diffs || []).reduce((s, d) => s + (Math.abs(d.farq) * (d.narx || 0)), 0);
          const detailId = `inv-hist-detail-${idx}`;
          return `
            <tr onclick="Warehouse.toggleInvHistDetail(${idx})" style="cursor:pointer" title="Batafsil ko'rish">
              <td class="mono" style="color:var(--text-muted)">${inv.length - idx}</td>
              <td class="mono" style="font-size:11px">${item.sana || '—'}</td>
              <td style="font-weight:500">${item.obyekt || '—'}</td>
              <td class="mono" style="color:${(item.diffsCount||0)>0?'var(--orange)':'var(--green)'}">
                ${item.diffsCount || 0} ta
              </td>
              <td class="mono" style="color:${jamiSumma?'var(--accent)':'var(--text-muted)'}">
                ${jamiSumma ? Utils.formatSum(jamiSumma) : '—'}
              </td>
              <td onclick="event.stopPropagation()" style="display:flex;gap:5px;align-items:center">
                <button class="btn btn-sm btn-outline" style="font-size:10px;padding:4px 8px">Ko'rish</button>
                ${isAdmin ? `<button class="btn btn-sm btn-outline" onclick="Warehouse.deleteInventar(${idx})"
                  style="padding:4px 8px;font-size:10px;color:var(--red);border-color:var(--red-dim)">🗑️</button>` : ''}
              </td>
            </tr>
            <tr id="${detailId}" style="display:none; background:rgba(0,0,0,0.05)">
              <td colspan="6" style="padding:12px; border-left:3px solid var(--accent)">
                <div class="inv-hist-detail-content"></div>
              </td>
            </tr>
          `;
        }).join('')
      : '<tr><td colspan="6" class="empty-state"><div class="empty-state-text">Inventarizatsiya tarixi bo\'sh</div></td></tr>';
  },

  toggleInvHistDetail(idx) {
    const detailRow = document.getElementById(`inv-hist-detail-${idx}`);
    if (!detailRow) return;

    if (detailRow.style.display === 'table-row') {
      detailRow.style.display = 'none';
      return;
    }

    // Close others
    document.querySelectorAll('[id^="inv-hist-detail-"]').forEach(el => el.style.display = 'none');

    const inv = (App.data.inventarizatsiya || []).slice().reverse();
    const item = inv[idx];
    if (!item) return;

    const container = detailRow.querySelector('.inv-hist-detail-content');
    const diffs = item.diffs || [];

    if (!diffs.length) {
      container.innerHTML = '<div style="color:var(--green);font-size:12px">✅ Farqlar yo\'q!</div>';
    } else {
      container.innerHTML = diffs.map((d, i) => `
        <div style="display:flex;justify-content:space-between;padding:5px 0;font-size:12px;border-bottom:1px solid rgba(255,255,255,0.05)">
          <span>${i+1}. ${d.mahsulot}</span>
          <span style="color:${d.farq>0?'var(--green)':'var(--red)'}">
            ${d.farq>0?'+':''}${d.farq} ta × ${(d.narx||0).toLocaleString()} = ${(Math.abs(d.farq)*(d.narx||0)).toLocaleString()} so'm
          </span>
        </div>
      `).join('');

      const total = diffs.reduce((s, d) => s + (Math.abs(d.farq) * (d.narx || 0)), 0);
      container.innerHTML += `
        <div style="display:flex;justify-content:space-between;padding:8px 0;margin-top:5px;font-weight:700;font-size:12px;color:var(--accent)">
          <span>JAMI FARQ SUMMA:</span>
          <span>${total.toLocaleString()} so'm</span>
        </div>
      `;
    }

    detailRow.style.display = 'table-row';
  },

  toggleInvLinkDetail(idx) {
    const detailRow = document.getElementById(`inv-link-detail-${idx}`);
    if (!detailRow) return;

    if (detailRow.style.display === 'table-row') {
      detailRow.style.display = 'none';
      return;
    }

    // Close others
    document.querySelectorAll('[id^="inv-link-detail-"]').forEach(el => el.style.display = 'none');

    const links = (App.data.invLinks || []).slice().reverse();
    const item = links[idx];
    if (!item) return;

    const container = detailRow.querySelector('.inv-link-detail-content');
    const diffs = item.diffs || [];

    container.innerHTML = diffs.map((d, i) => `
      <div style="display:flex;justify-content:space-between;padding:5px 0;font-size:12px;border-bottom:1px solid rgba(255,255,255,0.05)">
        <span>${i+1}. ${d.mahsulot}</span>
        <span style="color:${d.farq>0?'var(--green)':'var(--red)'}">
          ${d.farq>0?'+':''}${d.farq} ta × ${(d.narx||0).toLocaleString()} = ${(Math.abs(d.farq)*(d.narx||0)).toLocaleString()} so'm
        </span>
      </div>
    `).join('');

    const total = diffs.reduce((s, d) => s + (Math.abs(d.farq) * (d.narx || 0)), 0);
    container.innerHTML += `
      <div style="display:flex;justify-content:space-between;padding:8px 0;margin-top:5px;font-weight:700;font-size:12px;color:var(--accent)">
        <span>JAMI FARQ SUMMA:</span>
        <span>${total.toLocaleString()} so'm</span>
      </div>
    `;

    detailRow.style.display = 'table-row';
  },

  createLinkDetailSection() {
    const card = document.querySelector('#tab-inventar .card');
    const section = document.createElement('div');
    section.id = 'inv-link-detail-section';
    section.style.cssText = 'display:none;margin-top:16px;padding:16px;background:var(--bg-secondary);border-radius:8px;border-left:3px solid var(--accent);';
    section.innerHTML = `
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:12px;">
        <div style="font-weight:600;color:var(--accent);">📋 Farqlar ro'yxati</div>
        <button onclick="Warehouse.closeLinkDetail()" style="background:none;border:none;color:var(--text-muted);cursor:pointer;font-size:16px;">✕</button>
      </div>
      <div id="inv-link-detail-items"></div>
    `;
    card.appendChild(section);
    return section;
  },

  closeLinkDetail() {
    const section = document.getElementById('inv-link-detail-section');
    if (section) section.style.display = 'none';
  },

  closeInvDetail() {
    document.getElementById('inv-detail-section').style.display = 'none';
  },

  async submitInventar() {
    const obyekt = document.getElementById('inv-obyekt')?.value || 'Barchasi';
    const q      = Utils.computeQoldiq(App.data.jurnal || [], obyekt);
    const items  = [];

    document.querySelectorAll('.inv-actual').forEach(input => {
      items.push({ mahsulot: input.dataset.product, haqiqiy: Number(input.value) || 0, tizimda: q[input.dataset.product]?.qoldiq || 0 });
    });

    if (!items.length) { Utils.showMsg('inv-msg', 'Mahsulotlar yo\'q!', 'err'); return; }

    const res = await API.submitInventar({ obyekt, items });
    if (res.ok) {
      Utils.showMsg('inv-msg', 'Inventarizatsiya saqlandi! ✅', 'ok');
      App.loadData();
    } else {
      Utils.showMsg('inv-msg', res.error || 'Xato!', 'err');
    }
  },

  // ─── MOBILE LINK ─────────────────────────────────────────────────────────
  async createMobileLink() {
    const obyekt = document.getElementById('inv-obyekt')?.value;
    if (!obyekt || obyekt === 'Barchasi') {
      Utils.showMsg('inv-msg', 'Aniq obyekt tanlang!', 'err'); return;
    }

    const res = await API.createMobileInventarLink(obyekt);
    if (res.ok) {
      const section = document.getElementById('inv-mobile-link-section');
      section.style.display = 'block';
      document.getElementById('inv-mobile-link').value = res.link;
      section.dataset.token = res.token;
      document.getElementById('inv-link-status').textContent = '⏳ Kutilmoqda...';
      Utils.showMsg('inv-msg', 'Link yaratildi! 📋', 'ok');
      this.loadInvLinks();
    } else {
      Utils.showMsg('inv-msg', res.error || 'Xato!', 'err');
    }
  },

  copyMobileLink() {
    const input = document.getElementById('inv-mobile-link');
    input.select();
    document.execCommand('copy');
    Utils.showMsg('inv-msg', 'Nusxalandi! ✅', 'ok');
  },

  cancelLink() {
    const section = document.getElementById('inv-mobile-link-section');
    if (!section) return;
    section.style.display  = 'none';
    section.dataset.token  = '';
    document.getElementById('inv-mobile-link').value = '';
  },

  copyLink(token) {
    const link = window.location.protocol + '//' + window.location.host + '/api/warehouse/mobile/inventar/' + token;
    const done = () => Utils.showMsg('inv-msg', 'Link nusxalandi! ✅', 'ok');
    // navigator.clipboard faqat HTTPS/localhost da — LAN IP (http) uchun execCommand fallback
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(link).then(done).catch(() => { this._copyFallback(link); done(); });
    } else {
      this._copyFallback(link); done();
    }
  },

  _copyFallback(text) {
    try {
      const ta = document.createElement('textarea');
      ta.value = text; ta.style.position = 'fixed'; ta.style.opacity = '0';
      document.body.appendChild(ta); ta.focus(); ta.select();
      document.execCommand('copy');
      document.body.removeChild(ta);
    } catch (e) { prompt('Nusxalang (Ctrl+C):', text); }
  },

  async cancelLinkById(id) {
    if (!confirm(__('Linkni bekor qilishni tasdiqlaysizmi?'))) return;
    try {
      const res = await API.post('/api/warehouse/inv-links/cancel', { id });
      if (res.ok) {
        Utils.showMsg('inv-msg', 'Link bekor qilindi', 'ok');
        this.loadInvLinks();
      }
    } catch (e) {
      Utils.showMsg('inv-msg', 'Xato: ' + e.message, 'err');
    }
  },

  async loadInvLinks() {
    try {
      const res   = await API.get('/api/warehouse/inv-links');
      const links = res.data || [];
      App.data.invLinks = links;
      const tbody = document.getElementById('inv-links-rows');

      if (!links.length) {
        tbody.innerHTML = '<tr><td colspan="5" class="empty-state"><div class="empty-state-text">Linklar yo\'q</div></td></tr>';
        return;
      }

      tbody.innerHTML = [...links].reverse().map((l, i) => {
        const rowId = `inv-link-row-${i}`;
        const detailId = `inv-link-detail-${i}`;
        const hasDiffs = (l.diffs?.length || 0) > 0;
        
        return `
          <tr id="${rowId}">
            <td class="mono" style="font-size:11px">${l.sana || '—'}<br><span style="color:var(--text-secondary)">${l.vaqt || ''}</span></td>
            <td style="font-weight:500">${l.obyekt || '—'}</td>
            <td>
              ${l.status === 'yakunlandi'
                ? '<span style="color:var(--green);font-weight:600">✅</span>'
                : l.status === 'bekor'
                  ? '<span style="color:var(--red)">❌</span>'
                  : '<span style="color:var(--orange)">⏳</span>'}
            </td>
            <td class="mono" style="color:${hasDiffs ? 'var(--accent)' : 'var(--text-muted)'}">${l.diffs?.length || 0}</td>
            <td>
              ${l.status === 'jarayonda' ? `
                <button class="btn btn-sm btn-outline" onclick="Warehouse.copyLink('${l.token}')" title="Nusxala">📋</button>
                <button class="btn btn-sm btn-outline" onclick="Warehouse.cancelLinkById('${l.id}')" title="Bekor" style="color:var(--red)">✕</button>
              ` : l.status === 'yakunlandi' && hasDiffs ? `
                <button class="btn btn-sm btn-outline" onclick="Warehouse.toggleInvLinkDetail(${i})" style="font-size:10px;padding:4px 8px">Ko'rish</button>
              ` : '<span style="color:var(--text-muted);font-size:11px">—</span>'}
            </td>
          </tr>
          <tr id="${detailId}" style="display:none; background:rgba(0,0,0,0.05)">
            <td colspan="5" style="padding:12px; border-left:3px solid var(--accent)">
              <div class="inv-link-detail-content"></div>
            </td>
          </tr>
        `;
      }).join('');
    } catch (e) {
      console.error('Linklarni yuklashda xato:', e);
    }
  },

  async refreshLinksStatus() {
    await this.loadInvLinks();
    const section  = document.getElementById('inv-mobile-link-section');
    const statusEl = document.getElementById('inv-link-status');
    if (section && section.style.display !== 'none' && section.dataset.token) {
      const links = App.data.invLinks || [];
      const link  = links.find(l => l.token === section.dataset.token);
      if (link) {
        if (link.status === 'yakunlandi') {
          statusEl.textContent = '✅ Ishlatildi';
          statusEl.style.color = 'var(--green)';
        } else {
          statusEl.textContent = '⏳ Jarayonda...';
          statusEl.style.color = 'var(--orange)';
        }
      }
    }
  },

  historyVisible: true,
  toggleHistory() {
    const section = document.getElementById('inv-history-section');
    const btn     = document.getElementById('inv-history-toggle-btn');
    this.historyVisible = !this.historyVisible;
    section.style.display = this.historyVisible ? 'block' : 'none';
    btn.textContent       = this.historyVisible ? '▼ Yashirish' : '▶️ Ko\'rsatish';
  },

  async deleteInventar(idx) {
    if (!confirm(__('Bu inventarizatsiyani o\'chirishni tasdiqlaysizmi?'))) return;
    const inv  = (App.data.inventarizatsiya || []).slice().reverse();
    const item = inv[idx];
    if (!item) return;

    try {
      const res = await API.deleteInventar(item.id);
      if (res.ok) {
        App.loadData();
        this.loadInventarItems();
      } else {
        alert(res.error || 'Xato!');
      }
    } catch (e) {
      alert('Xato: ' + e.message);
    }
  },

  // ─── RESIZE HANDLE ───────────────────────────────────────────────────────
  initResizeHandle() {
    const handle = document.getElementById('inventar-resize-handle');
    const leftPanel = document.querySelector('.inventar-left-panel');
    const rightPanel = document.querySelector('.inventar-right-panel');
    const container = document.querySelector('.inventar-resize-container');

    if (!handle || !leftPanel || !rightPanel || !container) return;

    let isResizing = false;
    let startX = 0;
    let startLeftWidth = 0;
    let startRightWidth = 0;

    handle.addEventListener('mousedown', (e) => {
      isResizing = true;
      startX = e.clientX;
      startLeftWidth = leftPanel.offsetWidth;
      startRightWidth = rightPanel.offsetWidth;
      handle.classList.add('active');
      document.body.style.cursor = 'col-resize';
      document.body.style.userSelect = 'none';
      e.preventDefault();
    });

    document.addEventListener('mousemove', (e) => {
      if (!isResizing) return;

      const deltaX = e.clientX - startX;
      const containerWidth = container.offsetWidth;
      const gap = 12; // gap size

      let newLeftWidth = startLeftWidth + deltaX;
      let newRightWidth = startRightWidth - deltaX;

      // Minimum width constraints
      const minWidth = 300;
      if (newLeftWidth < minWidth) {
        newLeftWidth = minWidth;
        newRightWidth = containerWidth - gap - minWidth;
      }
      if (newRightWidth < minWidth) {
        newRightWidth = minWidth;
        newLeftWidth = containerWidth - gap - minWidth;
      }

      // Convert to flex ratios
      const totalWidth = newLeftWidth + newRightWidth + gap;
      const leftFlex = newLeftWidth / totalWidth;
      const rightFlex = newRightWidth / totalWidth;

      leftPanel.style.flex = leftFlex.toFixed(4);
      rightPanel.style.flex = rightFlex.toFixed(4);
    });

    document.addEventListener('mouseup', () => {
      if (isResizing) {
        isResizing = false;
        handle.classList.remove('active');
        document.body.style.cursor = '';
        document.body.style.userSelect = '';
      }
    });

    // --- Right Panel Horizontal Resize Handle ---
    const handleH = document.getElementById('inv-right-resize-handle');
    const topCard = document.querySelector('.inv-top-card');
    const bottomCard = document.querySelector('.inv-bottom-card');

    if (!handleH || !topCard || !bottomCard) return;

    let isResizingH = false;
    let startY = 0;
    let startTopHeight = 0;
    let startBottomHeight = 0;

    handleH.addEventListener('mousedown', (e) => {
      isResizingH = true;
      startY = e.clientY;
      startTopHeight = topCard.offsetHeight;
      startBottomHeight = bottomCard.offsetHeight;
      handleH.classList.add('active');
      document.body.style.cursor = 'row-resize';
      document.body.style.userSelect = 'none';
      e.preventDefault();
    });

    document.addEventListener('mousemove', (e) => {
      if (!isResizingH) return;

      const deltaY = e.clientY - startY;
      const rightPanel = document.querySelector('.inventar-right-panel');
      const containerHeight = rightPanel.offsetHeight;
      const gapH = 12; // margins

      let newTopHeight = startTopHeight + deltaY;
      let newBottomHeight = startBottomHeight - deltaY;

      const minHeight = 100;
      if (newTopHeight < minHeight) {
        newTopHeight = minHeight;
        newBottomHeight = containerHeight - gapH - minHeight;
      }
      if (newBottomHeight < minHeight) {
        newBottomHeight = minHeight;
        newTopHeight = containerHeight - gapH - minHeight;
      }

      const totalHeight = newTopHeight + newBottomHeight + gapH;
      const topFlex = newTopHeight / totalHeight;
      const bottomFlex = newBottomHeight / totalHeight;

      topCard.style.flex = topFlex.toFixed(4);
      bottomCard.style.flex = bottomFlex.toFixed(4);
    });

    document.addEventListener('mouseup', () => {
      if (isResizingH) {
        isResizingH = false;
        handleH.classList.remove('active');
        document.body.style.cursor = '';
        document.body.style.userSelect = '';
      }
    });
  }
};
