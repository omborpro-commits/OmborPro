/**
 * Zayavka — 3 view: hub / new (multi-item) / status
 */
const Zayavka = {
  data: [],
  rowId: 0,
  currentView: 'hub',

  async init() {
    this.populateForm();
    await this.load();
    this.showView(this.currentView || 'hub');
  },

  showView(name) {
    this.currentView = name;
    ['hub', 'new', 'status', 'jurnal'].forEach(v => {
      const el = document.getElementById('zyv-view-' + v);
      if (el) el.style.display = (v === name) ? '' : 'none';
    });
    if (name === 'new') {
      // Bitta default qator ochiq bo'lsin
      const c = document.getElementById('zyv-rows');
      if (c && c.children.length === 0) this.addRow();
      const s = document.getElementById('zyv-sana');
      if (s && !s.value) s.value = Utils.today();
    }
    if (name === 'status') this.render();
    if (name === 'jurnal') {
      this.populateJurnalFilters();
      this.renderJurnal();
    }
  },

  populateForm() {
    // Firmalar datalist
    const firms = (App.data.firms || []).map(f => f.name);
    const fl = document.getElementById('zyv-firms-list');
    if (fl) fl.innerHTML = firms.map(f => `<option value="${this.esc(f)}">`).join('');

    // Obyektlar
    const allowed = this.getAllowedObyekts();
    const sel = document.getElementById('zyv-obyekt');
    if (sel) {
      sel.innerHTML = allowed.map(o => `<option value="${this.esc(o)}">${this.esc(o)}</option>`).join('');
      // Boshlang'ich obyekt uchun schotlarni ko'rsatish
      this.onObyektChange();
    }

    const filterSel = document.getElementById('zyv-filter-obyekt');
    if (filterSel) {
      const cur = filterSel.value;
      filterSel.innerHTML = '<option value="">🏢 Barchasi</option>' +
        allowed.map(o => `<option value="${this.esc(o)}">${this.esc(o)}</option>`).join('');
      filterSel.value = cur;
    }
  },

  // Obyekt tanlanganda: bog'langan hisob raqamlarini ko'rsatish (default = asosiy, tahrirlanadi)
  onObyektChange() {
    const obyekt = document.getElementById('zyv-obyekt')?.value || '';
    this.renderObyektManzil(obyekt);
    const block = document.getElementById('zyv-schot-block');
    const sel = document.getElementById('zyv-schot');
    if (!block || !sel) return;

    const map = (App.data.obyektSchotMap || {})[obyekt];
    const allSchotlar = App.data.schotlar || [];
    let linked = [];
    let asosiy = '';
    if (map) {
      asosiy = map.asosiy_schot || '';
      const ids = Array.isArray(map.schotlar) ? map.schotlar : [];
      linked = ids.map(id => allSchotlar.find(s => s.id === id)).filter(Boolean);
    }

    // Obyektga schot bog'lanmagan bo'lsa — blokni yashiramiz (zayavka schotsiz beriladi)
    if (!linked.length) {
      block.style.display = 'none';
      sel.innerHTML = '';
      this.renderSchotDetails();
      return;
    }

    block.style.display = 'block';
    sel.innerHTML = linked.map(s =>
      `<option value="${this.esc(s.id)}" ${s.id === asosiy ? 'selected' : ''}>${this.esc(s.nom)}${s.inn ? ' — INN: ' + this.esc(s.inn) : ''}</option>`
    ).join('');
    if (asosiy && linked.some(s => s.id === asosiy)) sel.value = asosiy;
    this.renderSchotDetails();
  },

  // Obyekt manzili + Yandex Maps lokatsiyasini ko'rsatadi
  renderObyektManzil(obyekt) {
    const box = document.getElementById('zyv-obyekt-manzil');
    if (!box) return;
    const loc = (App.data.obyektLocMap || {})[obyekt];
    if (!loc || (!loc.manzil && !loc.location_url)) { box.style.display = 'none'; box.innerHTML = ''; return; }
    const url = (loc.location_url || '').trim();
    const safeUrl = /^https?:\/\//i.test(url) ? url : '';
    box.style.display = 'block';
    box.innerHTML = `
      <div class="zyv-manzil-ico">📍</div>
      <div class="zyv-manzil-body">
        <div class="zyv-manzil-lbl">Obyekt manzili</div>
        <div class="zyv-manzil-txt">${loc.manzil ? this.esc(loc.manzil) : '<span style="color:var(--text-muted)">Manzil kiritilmagan</span>'}</div>
      </div>
      ${safeUrl ? `<a class="zyv-manzil-btn" href="${this.esc(safeUrl)}" target="_blank" rel="noopener">🗺 Xaritada</a>` : ''}`;
  },

  renderSchotDetails() {
    const sel = document.getElementById('zyv-schot');
    const box = document.getElementById('zyv-schot-details');
    if (!box) return;
    const id = sel?.value || '';
    const s = (App.data.schotlar || []).find(x => x.id === id);
    if (!s) { box.style.display = 'none'; box.innerHTML = ''; return; }
    const parts = [];
    if (s.inn) parts.push(`<div><b>INN:</b> ${this.esc(s.inn)}</div>`);
    if (s.schot) parts.push(`<div><b>Hisob raqami:</b> ${this.esc(s.schot)}</div>`);
    if (s.bank) parts.push(`<div><b>Bank:</b> ${this.esc(s.bank)}</div>`);
    if (s.mfo) parts.push(`<div><b>MFO:</b> ${this.esc(s.mfo)}</div>`);
    if (s.manzil) parts.push(`<div><b>Manzil:</b> ${this.esc(s.manzil)}</div>`);
    box.innerHTML = `<div style="font-weight:600;color:var(--text);margin-bottom:4px">${this.esc(s.nom)}</div>${parts.join('')}`;
    box.style.display = 'block';
  },

  getAllowedObyekts() {
    const all = (App.data.obyektlar || []).filter(o => o !== 'Barchasi');
    const u = App.user || {};
    if (u.role === 'admin' || u.role === 'owner') return all;
    let mine = u.obyekt || ['Barchasi'];
    if (typeof mine === 'string') {
      try { mine = JSON.parse(mine); } catch (e) { mine = [mine]; }
    }
    if (!Array.isArray(mine)) mine = [mine];
    if (mine.includes('Barchasi')) return all;
    return mine.filter(o => o && o !== 'Barchasi');
  },

  // ─── Multi-item form ───
  addRow() {
    const container = document.getElementById('zyv-rows');
    if (!container) return;
    const rid = 'zrow-' + (++this.rowId);
    const div = document.createElement('div');
    div.className = 'dynamic-row';
    div.id = rid;
    div.innerHTML = `
      <div style="position:relative" class="prod-col">
        <div class="f-label">Mahsulot</div>
        <input class="f-input prod-name" placeholder="Qidirish..." autocomplete="off"
          oninput="Zayavka.filterProducts(this,'${rid}')"
          onfocus="Zayavka.filterProducts(this,'${rid}')"
          onblur="setTimeout(()=>Zayavka.hideDropdown('${rid}'),200)">
        <div class="autocomplete-dropdown" id="zdropdown-${rid}"></div>
      </div>
      <div><div class="f-label">O'lchov</div><input class="f-input prod-unit" readonly style="background:rgba(31,41,55,0.4)"></div>
      <div><div class="f-label">Miqdor</div><input class="f-input prod-qty" type="text" inputmode="decimal" placeholder="0" oninput="KirimChiqim.onNumberInput(this)"></div>
      <div><div class="f-label">Izoh</div><input class="f-input prod-note" placeholder="—"></div>
      <div style="display:flex;flex-direction:column;gap:4px">
        <div class="f-label">&nbsp;</div>
        <div style="display:flex;gap:4px">
          <span id="img-badge-${rid}" style="display:none;cursor:pointer;font-size:16px" title="Rasmni ko'rish"></span>
          <label title="Mahsulot rasmi qo'shish" style="cursor:pointer;background:var(--bg-input);border:1px solid var(--border);border-radius:var(--radius-sm);padding:9px 10px;font-size:14px;line-height:1;display:flex;align-items:center">
            📷<input type="file" accept="image/*" style="display:none" onchange="Zayavka.uploadProductImage('${rid}',this)">
          </label>
          <button class="btn btn-red btn-sm" onclick="Zayavka.removeRow('${rid}')" style="padding:10px 12px;font-size:14px">✕</button>
        </div>
      </div>
    `;
    // Grid (6 columns: product(2fr) / unit / qty / note / img+del)
    div.style.display = 'grid';
    div.style.gridTemplateColumns = '2fr 1fr 1fr 1.5fr auto';
    div.style.gap = '8px';
    div.style.marginBottom = '8px';
    container.appendChild(div);
  },

  removeRow(rid) {
    document.getElementById(rid)?.remove();
    if (document.getElementById('zyv-rows').children.length === 0) this.addRow();
  },

  filterProducts(input, rid) {
    const q = input.value.toLowerCase().trim();
    const dd = document.getElementById('zdropdown-' + rid);
    if (!dd) return;
    if (q.length < 1) { dd.style.display = 'none'; return; }
    const words = q.split(' ');
    const results = (App.data.katalog || []).filter(it => words.every(w => (it.nom || '').toLowerCase().includes(w))).slice(0, 15);
    let html = '';
    if (!results.length) {
      html = `<div class="autocomplete-item" style="color:var(--accent)" onmousedown="Zayavka.promptNewProduct('${rid}', '${q.replace(/'/g,"\\'")}')">➕ Yangi mahsulot qo'shish</div>`;
    } else {
      html = results.map(it => `<div class="autocomplete-item" onmousedown="Zayavka.selectProduct('${rid}','${this.esc(it.nom)}','${this.esc(it.olv||'')}')">${this.esc(it.nom)} <span style="font-size:10px;color:var(--text-muted);float:right">${this.esc(it.olv||'')}</span></div>`).join('');
      html += `<div class="autocomplete-item" style="color:var(--accent);border-top:1px solid var(--border);margin-top:4px;padding-top:8px" onmousedown="Zayavka.promptNewProduct('${rid}', '${q.replace(/'/g,"\\'")}')">➕ Qo'shish</div>`;
    }
    dd.innerHTML = html;
    Utils.showDropdown(dd);
    document.querySelectorAll('#zyv-rows .dynamic-row').forEach(row => {
      row.style.zIndex = row.id === rid ? '999' : '1';
      row.style.position = 'relative';
    });
  },

  hideDropdown(rid) { const d = document.getElementById('zdropdown-' + rid); if (d) d.style.display = 'none'; },

  selectProduct(rid, nom, olv) {
    const row = document.getElementById(rid);
    if (!row) return;
    row.querySelector('.prod-name').value = nom;
    row.querySelector('.prod-unit').value = olv || '';
    this.hideDropdown(rid);
  },

  promptNewProduct(rid, defaultName) {
    NewProductModal.open(defaultName, (prd) => {
      this.selectProduct(rid, prd.nom, prd.olv);
    });
  },

  async submitAll() {
    const sana = document.getElementById('zyv-sana').value.trim() || Utils.today();
    const obyekt = document.getElementById('zyv-obyekt').value;
    const tomon = '';
    const izoh = document.getElementById('zyv-izoh').value.trim();

    if (!obyekt) { Utils.showMsg('zyv-msg', 'Obyektni tanlang!', 'err'); return; }

    // To'lov hisob raqami (obyektga bog'langan bo'lsa)
    const schotId = document.getElementById('zyv-schot')?.value || '';
    const schotObj = (App.data.schotlar || []).find(s => s.id === schotId);
    const schotNomi = schotObj ? schotObj.nom : '';

    // Katalogdagi mahsulot nomlari (aniq moslik uchun) — kichik harfda
    const katalogSet = new Set((App.data.katalog || []).map(k => (k.nom || '').toLowerCase().trim()));

    const rows = Array.from(document.querySelectorAll('#zyv-rows .dynamic-row'));
    const items = [];
    for (const r of rows) {
      const nom = r.querySelector('.prod-name').value.trim();
      const qty = Number(r.querySelector('.prod-qty').value);
      const olv = r.querySelector('.prod-unit').value.trim();
      const note = r.querySelector('.prod-note').value.trim();
      if (!nom) continue;
      // Mahsulot katalogda bo'lishi shart — ixtiyoriy nom bilan zayavka berib bo'lmaydi
      if (!katalogSet.has(nom.toLowerCase())) {
        Utils.showMsg('zyv-msg', `"${nom}" katalogda yo'q. Ro'yxatdan tanlang yoki "➕ Qo'shish" orqali katalogga qo'shing!`, 'err');
        return;
      }
      if (!qty || qty <= 0) { Utils.showMsg('zyv-msg', `"${nom}" miqdorini kiriting!`, 'err'); return; }
      items.push({ mahsulot: nom, miqdor: qty, olv, izoh: note || izoh, image_path: r.dataset.imagePath || null });
    }
    if (!items.length) { Utils.showMsg('zyv-msg', 'Hech bo\'lmasa 1 ta mahsulot qo\'shing!', 'err'); return; }

    try {
      let ok = 0;
      for (const it of items) {
        const res = await API.addZayavka({
          sana, mahsulot: it.mahsulot, miqdor: it.miqdor, olv: it.olv,
          obyekt, tomon, izoh: it.izoh, image_path: it.image_path,
          schot_id: schotId || null, schot_nomi: schotNomi
        });
        if (res.ok) ok++;
      }
      if (ok === items.length) {
        Utils.showMsg('zyv-msg', `✅ ${ok} ta zayavka yuborildi!`, 'ok');
        // Tozalash
        document.getElementById('zyv-rows').innerHTML = '';
        const tomonEl = document.getElementById('zyv-tomon');
        if (tomonEl) tomonEl.value = '';
        document.getElementById('zyv-izoh').value = '';
        this.addRow();
        await this.load();
        // 1.5 sek keyin status view'ga o'tish
        setTimeout(() => this.showView('status'), 1200);
      } else {
        Utils.showMsg('zyv-msg', `${ok}/${items.length} saqlandi. Qolganlarini qaytadan urining.`, 'err');
      }
    } catch (e) {
      Utils.showMsg('zyv-msg', 'Xato: ' + e.message, 'err');
    }
  },

  // ─── Status list ───
  async load() {
    try {
      const res = await API.getZayavka();
      if (!res.ok) { console.error('Zayavka load:', res.error); return; }
      this.data = res.data || [];
      this.updateHubCounts();
      this.render();
      // Jurnal ko'rinishi ochiq bo'lsa — uni ham yangilaymiz
      if (document.getElementById('zyv-jurnal-tbody')) {
        this.populateJurnalFilters();
        this.renderJurnal();
      }
    } catch (e) {
      console.error('Zayavka load xato:', e);
    }
  },

  updateHubCounts() {
    const count = { pending: 0, keldi: 0, kelmadi: 0 };
    let jurnalCount = 0;
    this.data.forEach(r => {
      if (count[r.status] !== undefined) count[r.status]++;
      // Zayavka Jurnal: qabul qilinmagan va kelmadi bo'lmagan (pending + keldi)
      if (!r.accepted_at && r.status !== 'kelmadi') jurnalCount++;
    });
    const p = document.getElementById('zyv-hub-pending');
    const k = document.getElementById('zyv-hub-keldi');
    const n = document.getElementById('zyv-hub-kelmadi');
    const j = document.getElementById('zyv-hub-jurnal-count');
    if (p) p.textContent = '⏳ ' + count.pending;
    if (k) k.textContent = '✅ ' + count.keldi;
    if (n) n.textContent = '❌ ' + count.kelmadi;
    if (j) j.textContent = '📥 ' + jurnalCount + ' ' + __('ta') + ' ' + __('kutilmoqda');
    if (typeof App !== 'undefined') setTimeout(() => App.translateAllText(), 0);
  },

  render() {
    const tbody = document.getElementById('zyv-tbody');
    if (!tbody) return;
    const countEl = document.getElementById('zyv-count');

    const fStatus = document.getElementById('zyv-filter-status')?.value || '';
    const fObyekt = document.getElementById('zyv-filter-obyekt')?.value || '';

    let rows = this.data.slice();
    if (fStatus) rows = rows.filter(r => r.status === fStatus);
    if (fObyekt) rows = rows.filter(r => r.obyekt === fObyekt);

    if (countEl) countEl.textContent = rows.length + ' ta';

    if (!rows.length) {
      tbody.innerHTML = '<tr><td colspan="11" class="empty-state">📝 Zayavkalar yo\'q</td></tr>';
      return;
    }

    const role = App.currentUser?.role;
    const isAdmin = ['admin','owner'].includes(role);
    // canAssign: admin/owner yoki "Zayavka biriktirish" ruxsatiga ega foydalanuvchi
    const canAssign = isAdmin || !!App.currentUser?.canAssignZayavka;

    tbody.innerHTML = rows.map((r, i) => {
      const st = this.statusBadge(r.status);
      const canResolve = r.status === 'pending';
      return `
        <tr data-id="${r.id}">
          <td>${i + 1}</td>
          <td>${this.esc(r.sana || '')}</td>
          <td><b>${this.esc(r.mahsulot)}</b>${r.izoh ? `<div style="font-size:11px;color:var(--text-muted)">${this.esc(r.izoh)}</div>` : ''}</td>
          <td>${Utils.formatNumber(r.miqdor)} ${this.esc(r.olv || '')}</td>
          <td>${this.esc(r.obyekt || '—')}</td>
          <td>${this.renderSchotCell(r, canAssign)}</td>
          <td>${this.esc(r.tomon || '—')}</td>
          <td>${this.esc(r.operator || '—')}</td>
          <td>${st}</td>
          <td>${this.renderAssignCell(r, canAssign)}</td>
          <td style="white-space:nowrap">
            ${canResolve ? `
              <button class="btn btn-sm btn-green" title="Keldi" onclick="Zayavka.setStatus('${r.id}','keldi')">✅</button>
              <button class="btn btn-sm btn-red" title="Kelmadi" onclick="Zayavka.setStatus('${r.id}','kelmadi')">❌</button>
            ` : `
              <button class="btn btn-sm btn-outline" title="Qayta ochish" onclick="Zayavka.setStatus('${r.id}','pending')">↩️</button>
            `}
            ${canAssign ? `<button class="btn btn-sm btn-outline" style="color:var(--red);border-color:var(--red)" onclick="Zayavka.del('${r.id}')">🗑</button>` : ''}
          </td>
        </tr>
      `;
    }).join('');
  },

  renderPrixodItems() {
    const c = document.getElementById('zpx-items');
    if (!c) return;
    const items = this.prixodItems;

    if (!items.length) {
      c.innerHTML = __('<div class="empty-state">Mahsulot yo\'q</div>');
      this.updatePrixodTotal();
      return;
    }

    c.innerHTML = __(items.map((it, i) => {
      const miqdor = Number(it.miqdor) || 0;
      return `
        <div class="zpx-row" draggable="true" data-idx="${i}"
             ondragstart="Zayavka.dragStart(event, ${i})"
             ondragover="event.preventDefault()"
             ondrop="Zayavka.dragDrop(event, ${i})"
             style="display:grid;grid-template-columns:auto 28px 1fr 110px 130px 28px;gap:8px;align-items:center;padding:10px;background:var(--bg-secondary);border:1px solid var(--border);border-radius:8px">
          <div style="cursor:grab;font-size:18px;color:var(--text-muted);user-select:none" title="Tortish">⇅</div>
          <div style="display:flex;flex-direction:column;gap:2px">
            <button class="btn btn-sm btn-outline" onclick="Zayavka.movePrixodItem(${i}, -1)" ${i === 0 ? 'disabled' : ''} style="padding:0;width:24px;height:18px;font-size:10px">▲</button>
            <button class="btn btn-sm btn-outline" onclick="Zayavka.movePrixodItem(${i}, 1)" ${i === items.length - 1 ? 'disabled' : ''} style="padding:0;width:24px;height:18px;font-size:10px">▼</button>
          </div>
          <div>
            <div style="font-weight:600">${i + 1}. ${this.esc(it.mahsulot)}</div>
            <div style="font-size:11px;color:var(--text-muted)">${this.esc(it.obyekt)} • Snabjenec: ${this.esc(it.assigned_to || '—')}</div>
          </div>
          <div style="text-align:right">
            <div style="font-size:11px;color:var(--text-muted)">Miqdor</div>
            <div style="font-weight:600">${Utils.formatNumber(miqdor)} ${this.esc(it.olv || '')}</div>
          </div>
          <div>
            <div style="font-size:11px;color:var(--text-muted)">Narx</div>
            <input type="text" inputmode="numeric" data-num="1" class="f-input" value="${Utils.numFmt(it.narx || 0)}"
                   oninput="Zayavka.updatePrixodNarx(${i}, this.value)"
                   style="margin-bottom:0;padding:4px 8px;font-size:13px;text-align:right">
          </div>
          <button class="btn btn-sm btn-outline" onclick="Zayavka.removePrixodItem(${i})"
                  style="padding:0;width:28px;height:28px;color:var(--red);border-color:var(--red)" title="Olib tashlash">✕</button>
        </div>
      `;
    }).join(''));

    this.updatePrixodTotal();
  },

  updatePrixodNarx(idx, val) {
    if (!this.prixodItems[idx]) return;
    this.prixodItems[idx].narx = Utils.numParse(val);
    this.updatePrixodTotal();
  },

  updatePrixodTotal() {
    const total = this.prixodItems.reduce((s, it) => s + (Number(it.miqdor) || 0) * (Number(it.narx) || 0), 0);
    const el = document.getElementById('zpx-total');
    if (el) el.textContent = Utils.formatNumber(total) + ' so\'m';
  },

  movePrixodItem(idx, dir) {
    const newIdx = idx + dir;
    if (newIdx < 0 || newIdx >= this.prixodItems.length) return;
    const arr = this.prixodItems;
    [arr[idx], arr[newIdx]] = [arr[newIdx], arr[idx]];
    this.renderPrixodItems();
  },

  removePrixodItem(idx) {
    const it = this.prixodItems[idx];
    if (!it) return;
    const t = (typeof App !== 'undefined') ? App.t.bind(App) : (s => s);
    if (!confirm(`"${it.mahsulot}" ${t('prixodChiqarish')}`)) return;
    this.prixodItems.splice(idx, 1);
    if (!this.prixodItems.length) { this.closePrixodModal(); return; }
    this.renderPrixodItems();
  },

  // Drag-and-drop tartiblash
  _dragFrom: null,
  dragStart(ev, idx) { this._dragFrom = idx; ev.dataTransfer.effectAllowed = 'move'; },
  dragDrop(ev, idx) {
    ev.preventDefault();
    const from = this._dragFrom;
    if (from == null || from === idx) return;
    const arr = this.prixodItems;
    const [moved] = arr.splice(from, 1);
    arr.splice(idx, 0, moved);
    this._dragFrom = null;
    this.renderPrixodItems();
  },

  async savePrixod() {
    if (!this.prixodItems.length) { alert(App.t('mahsulotYoq2')); return; }

    const sana = document.getElementById('zpx-sana')?.value || '';
    const tomon = document.getElementById('zpx-tomon')?.value.trim() || '';
    const izoh = document.getElementById('zpx-izoh')?.value.trim() || '';

    // Narx validatsiya
    for (const it of this.prixodItems) {
      if (!isFinite(Number(it.narx)) || Number(it.narx) < 0) {
        alert(App.t('narxNotogri') + it.mahsulot);
        return;
      }
    }

    // Nakladnoy rasmi yuklab olish (agar tanlangan bo'lsa)
    let photoLink = this._nakladnoyPhotoLink || null;
    const photoInput = document.getElementById('zpx-nakladnoy-photo');
    if (photoInput?.files?.[0] && !photoLink) {
      const photoStatus = document.getElementById('zpx-photo-status');
      if (photoStatus) { photoStatus.textContent = '⏳ Rasm yuklanmoqda...'; photoStatus.style.color = 'var(--accent)'; }
      try {
        const b64 = await Utils.fileToBase64(photoInput.files[0]);
        const upRes = await API.post('/api/upload/nakladnoy-image', {
          image_base64: b64,
          firma: tomon,
          sana: sana
        });
        if (upRes.ok) {
          photoLink = upRes.link;
          if (photoStatus) { photoStatus.textContent = '✅ Yuklandi'; photoStatus.style.color = 'var(--green)'; }
        }
      } catch (upErr) {
        console.warn('Nakladnoy rasm yuklanmadi:', upErr.message);
        if (photoStatus) { photoStatus.textContent = '⚠️ Rasm yuklanmadi, prixod davom etadi'; photoStatus.style.color = 'var(--orange)'; }
      }
    }

    const payload = {
      sana, tomon, izoh,
      telegram_msg_link: photoLink || undefined,
      items: this.prixodItems.map(it => ({ id: it.id, narx: Number(it.narx) || 0 }))
    };

    const btn = document.getElementById('zpx-save-btn');
    if (btn) { btn.disabled = true; btn.textContent = '⏳ Saqlanmoqda...'; }

    try {
      const res = await fetch('/api/zayavka/accept', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': 'Bearer ' + localStorage.getItem('token')
        },
        body: JSON.stringify(payload)
      });
      const json = await res.json();
      if (!json.ok) {
        Utils.showMsg('zpx-msg', json.error || 'Xato', 'err');
        if (btn) { btn.disabled = false; btn.textContent = '✅ PRIXOD QILISH'; }
        return;
      }
      Utils.showMsg('zpx-msg', `✅ ${json.data.count} ta prixod qilindi!`, 'ok');
      this.jurnalSelected.clear();
      setTimeout(() => {
        this.closePrixodModal();
        this.load(); // ro'yxat yangilanadi
        // Jurnal'da yangi yozuvlar paydo bo'lganligi uchun bootstrap'ni yangilash
        if (App.loadData) App.loadData();
      }, 800);
    } catch (e) {
      Utils.showMsg('zpx-msg', 'Server xato: ' + e.message, 'err');
      if (btn) { btn.disabled = false; btn.textContent = '✅ PRIXOD QILISH'; }
    }
  },

  // ─── Biriktirish dropdown ───
  renderAssignCell(r, canAssign) {
    const assigned = r.assigned_to;
    if (!canAssign) {
      return assigned ? `<span style="color:var(--accent);font-weight:600">${this.esc(assigned)}</span>` : '<span style="color:var(--text-muted)">\u2014</span>';
    }
    const users = App.data.users || {};
    const snabs = Object.entries(users)
      .filter(([_, u]) => u.role === 'snabjenec' && u.active)
      .map(([login]) => login)
      .sort();
    if (!snabs.length) {
      return '<span style="color:var(--text-muted);font-size:11px">Snabjenec yo\'q. Avval qo\'shing!</span>';
    }
    const options = ['<option value="">\u2014 Biriktirish \u2014</option>']
      .concat(snabs.map(s => `<option value="${this.esc(s)}" ${s === assigned ? 'selected' : ''}>${this.esc(s)}</option>`))
      .join('');
    return `
      <select class="f-select" style="padding:4px 8px;font-size:12px;margin-bottom:0;min-width:140px"
              onchange="Zayavka.assign('${r.id}', this.value)">
        ${options}
      </select>
      ${assigned ? `<div style="font-size:10px;color:var(--text-muted);margin-top:2px">\u2713 ${this.esc(assigned)}</div>` : ''}
      <div style="margin-top:4px;display:flex;align-items:center;gap:4px">
        <span style="font-size:10px;color:var(--text-muted)">\ud83d\ude9a</span>
        <input type="date" style="font-size:11px;padding:2px 6px;background:rgba(255,255,255,0.05);border:1px solid var(--border);border-radius:4px;color:var(--text-main)"
               value="${r.yetkazish_sana || ''}" title="Yetkazish sanasi (kalendarda ko'rinadi)"
               onchange="Zayavka.saveYetkazishSana('${r.id}', this.value)">
      </div>
    `;
  },

  // ─── Zayavka muddati ranglash (Sozlamalar → Abyomchilar hisoboti dan) ───
  _zRedDays() { return parseInt(localStorage.getItem('zayavka_red_days') || '15') || 15; },
  _zDarkDays() { return parseInt(localStorage.getItem('zayavka_dark_days') || '20') || 20; },
  // Sana matnini Date ga: ISO (2026-05-30), DD.MM.YYYY, DD/MM/YYYY
  _parseUzDate(s) {
    if (!s) return null;
    s = String(s).trim();
    let m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
    if (m) return new Date(+m[1], +m[2] - 1, +m[3]);
    m = s.match(/^(\d{1,2})[./-](\d{1,2})[./-](\d{4})/);
    if (m) return new Date(+m[3], +m[2] - 1, +m[1]);
    const t = new Date(s);
    return isNaN(t.getTime()) ? null : t;
  },
  // Zayavka yoshi (kun) — kiritilgan SANA bo'yicha, bo'lmasa created_at
  _zayavkaAge(r) {
    let d = this._parseUzDate(r && r.sana);
    if (!d && r && r.created_at) d = new Date(r.created_at);
    if (!d || isNaN(d.getTime())) return 0;
    return Math.floor((Date.now() - d.getTime()) / 86400000);
  },
  // Rang CSS klassi (style.css dagi .zyv-age-red / .zyv-age-dark bilan mos)
  _ageClassFor(age) {
    if (age >= this._zDarkDays()) return 'zyv-age-dark';
    if (age >= this._zRedDays()) return 'zyv-age-red';
    return '';
  },
  _ageBadgeFor(age) {
    if (age >= this._zDarkDays()) return ` <span style="font-size:10px;font-weight:700;background:#e5e7eb;color:#374151;padding:2px 8px;border-radius:12px">⚫ ${age} kun</span>`;
    if (age >= this._zRedDays()) return ` <span style="font-size:10px;font-weight:700;background:#fee2e2;color:#b91c1c;padding:2px 8px;border-radius:12px">🔴 ${age} kun</span>`;
    return '';
  },
  // Faqat hal qilinmagan (pending) zayavkalar yoshiga qarab ranglanadi
  zayavkaAgeClass(r) {
    if (!r || r.status !== 'pending') return '';
    return this._ageClassFor(this._zayavkaAge(r));
  },
  zayavkaAgeBadge(r) {
    if (!r || r.status !== 'pending') return '';
    return this._ageBadgeFor(this._zayavkaAge(r));
  },
  // Guruh (yig'ilgan ko'rinish) uchun — eng "qarigan" pending zayavka bo'yicha
  _groupMaxAge(group) {
    const pend = (group.rows || []).filter(r => r.status === 'pending');
    if (!pend.length) return -1;
    return Math.max(...pend.map(r => this._zayavkaAge(r)));
  },
  zayavkaGroupAgeClass(group) {
    const a = this._groupMaxAge(group);
    return a < 0 ? '' : this._ageClassFor(a);
  },
  zayavkaGroupAgeBadge(group) {
    const a = this._groupMaxAge(group);
    return a < 0 ? '' : this._ageBadgeFor(a);
  },

  // Status ro'yxatida schot ko'rsatish/tahrirlash.
  // Obyektga biriktirilgan schotlar ⭐/🏢 bilan ajratiladi; boshqa schotni ham tanlash mumkin.
  renderSchotCell(r, canEdit) {
    const all = App.data.schotlar || [];
    const map = (App.data.obyektSchotMap || {})[r.obyekt] || {};
    const boundIds = Array.isArray(map.schotlar) ? map.schotlar : [];
    const asosiy = map.asosiy_schot || '';
    const cur = (all.find(s => s.id === r.schot_id)) || null;

    // Tahrirlash huquqi yo'q bo'lsa — faqat matn
    if (!canEdit) {
      if (!r.schot_nomi && !cur) return '<span style="color:var(--text-muted)">—</span>';
      const isBound = cur && boundIds.includes(cur.id);
      return `<span style="color:var(--accent);font-weight:600">${this.esc(cur ? cur.nom : r.schot_nomi)}</span>${isBound ? ' <span title="Obyektga biriktirilgan" style="font-size:10px">🏢</span>' : ''}`;
    }

    if (!all.length) return '<span style="color:var(--text-muted);font-size:11px">—</span>';

    // Obyektga biriktirilganlar yuqorida, qolganlari "Boshqa" guruhida
    const boundSchotlar = boundIds.map(id => all.find(s => s.id === id)).filter(Boolean);
    const otherSchotlar = all.filter(s => !boundIds.includes(s.id));
    const opt = (s) => {
      const star = s.id === asosiy ? '⭐ ' : '';
      const sel = s.id === r.schot_id ? 'selected' : '';
      return `<option value="${this.esc(s.id)}" ${sel}>${star}${this.esc(s.nom)}</option>`;
    };
    let options = `<option value="">— Schot yo'q —</option>`;
    if (boundSchotlar.length) {
      options += `<optgroup label="🏢 Obyektga biriktirilgan">${boundSchotlar.map(opt).join('')}</optgroup>`;
    }
    if (otherSchotlar.length) {
      options += `<optgroup label="Boshqa schotlar">${otherSchotlar.map(opt).join('')}</optgroup>`;
    }
    // Tanlangan schot biriktirilmagan bo'lsa — ogohlantirish belgisi
    const warn = (r.schot_id && !boundIds.includes(r.schot_id))
      ? `<div style="font-size:10px;color:var(--orange,#e08a00);margin-top:2px">⚠️ boshqa schot</div>` : '';
    return `
      <select class="f-select" style="padding:4px 8px;font-size:12px;margin-bottom:0;min-width:150px"
              onchange="Zayavka.setSchot('${r.id}', this.value)">
        ${options}
      </select>${warn}
    `;
  },

  async setSchot(id, schotId) {
    const s = (App.data.schotlar || []).find(x => x.id === schotId);
    try {
      const res = await API.put('/api/zayavka/' + id, { schot_id: schotId || null, schot_nomi: s ? s.nom : '' });
      if (!res.ok) { alert('Xato: ' + (res.error || 'saqlanmadi')); return; }
      // Lokal ma'lumotni yangilab, qayta render qilamiz
      const row = this.data.find(x => x.id === id);
      if (row) { row.schot_id = schotId || null; row.schot_nomi = s ? s.nom : ''; }
      this.render();
    } catch (e) {
      alert('Xato: ' + e.message);
    }
  },

  async sendToTelegram() {
    const fObyekt = document.getElementById('zyv-filter-obyekt')?.value || '';
    const fStatus = document.getElementById('zyv-filter-status')?.value || '';
    let candidates = this.data.filter(r => r.assigned_to);
    if (fObyekt) candidates = candidates.filter(r => r.obyekt === fObyekt);
    if (fStatus) candidates = candidates.filter(r => r.status === fStatus);
    else candidates = candidates.filter(r => r.status === 'pending');
    if (!candidates.length) {
      alert(__("Yuboriladigan zayavka yo'q"));
      return;
    }
    const byUser = {};
    candidates.forEach(r => { (byUser[r.assigned_to] = byUser[r.assigned_to] || []).push(r); });
    const summary = Object.entries(byUser).map(([u, list]) => `  \u2022 ${u}: ${list.length} ta`).join('\n');
    if (!confirm(`\u{1F4E4} Telegram bot orqali yuborish:\n\n${summary}\n\nDavom ettirilsinmi?`)) return;
    const btn = document.getElementById('zyv-tg-send-btn');
    if (btn) { btn.disabled = true; btn.textContent = '\u23F3 Yuborilmoqda...'; }
    try {
      const res = await fetch('/api/zayavka/notify', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': 'Bearer ' + localStorage.getItem('token')
        },
        body: JSON.stringify({ ids: candidates.map(r => r.id) })
      });
      const json = await res.json();
      if (!json.ok) { alert('Xato: ' + (json.error || 'noma\'lum')); return; }
      const results = json.data?.results || [];
      const okList = results.filter(r => r.ok).map(r => `\u2705 ${r.login} (${r.count} ta)`);
      const errList = results.filter(r => !r.ok).map(r => `\u274C ${r.login}: ${r.error}`);
      const msg = [
        `\u{1F4E4} Yuborildi: ${json.data?.sent || 0} / ${results.length}`,
        ...okList,
        ...(errList.length ? ['', 'Xatolar:', ...errList] : [])
      ].join('\n');
      alert(msg);
    } catch (e) {
      alert('Server xato: ' + e.message);
    } finally {
      if (btn) { btn.disabled = false; btn.textContent = '\u{1F4E4} Telegram\'ga yuborish'; }
    }
  },

  async assign(id, login) {
    try {
      const res = await API.assignZayavka(id, login || null);
      if (!res.ok) { alert(res.error || 'Xato!'); return; }
      await this.load();
    } catch (e) { alert('Server xato: ' + e.message); }
  },

  async saveYetkazishSana(id, sana) {
    try {
      const res = await API.put('/api/zayavka/' + id, { yetkazish_sana: sana || null });
      if (!res?.ok) alert(res?.error || 'Saqlashda xato');
      else await this.load();
    } catch (e) { alert('Server xato: ' + e.message); }
  },

  statusBadge(s) {
    if (s === 'keldi') return '<span style="background:#10b98122;color:#10b981;padding:4px 10px;border-radius:8px;font-size:12px;font-weight:600">\u2705 Keldi</span>';
    if (s === 'kelmadi') return '<span style="background:#ef444422;color:#ef4444;padding:4px 10px;border-radius:8px;font-size:12px;font-weight:600">\u274C Kelmadi</span>';
    return '<span style="background:#f59e0b22;color:#f59e0b;padding:4px 10px;border-radius:8px;font-size:12px;font-weight:600">\u23F3 Kutilmoqda</span>';
  },

  async setStatus(id, status) {
    try {
      const res = await API.setZayavkaStatus(id, status);
      if (!res.ok) { alert(res.error || 'Xato!'); return; }
      await this.load();
    } catch (e) { alert('Server xato: ' + e.message); }
  },

  async del(id) {
    const t = (typeof App !== 'undefined') ? App.t.bind(App) : (s => s);
    if (!confirm(t('zawykaOchirish'))) return;
    try {
      const res = await API.deleteZayavka(id);
      if (!res.ok) { alert(res.error || 'Xato!'); return; }
      await this.load();
    } catch (e) { alert('Server xato: ' + e.message); }
  },

  // Jurnal ro'yxatidan bitta zayavkani qabul qilish (prixod modal orqali, narx kiritiladi)
  acceptJurnalRow(id) {
    this.jurnalSelected = new Set([id]);
    this.renderJurnal();
    this.openPrixodModal();
  },

  // Jurnal ro'yxatidagi zayavkani tahrirlash (mahsulot/miqdor/narx)
  async editJurnalRow(id) {
    const r = this.data.find(x => x.id === id);
    if (!r) return;
    const mahsulot = prompt('Mahsulot nomi:', r.mahsulot || '');
    if (mahsulot === null) return;
    if (!mahsulot.trim()) { alert('Mahsulot nomi bo\'sh bo\'lmasin'); return; }
    const miqdorStr = prompt('Miqdor:', r.miqdor != null ? r.miqdor : 0);
    if (miqdorStr === null) return;
    const miqdor = Number(miqdorStr);
    if (!isFinite(miqdor) || miqdor <= 0) { alert('Miqdor noto\'g\'ri'); return; }
    const narxStr = prompt('Narx (so\'m):', r.narx != null ? r.narx : 0);
    if (narxStr === null) return;
    const narx = Number(narxStr);
    if (!isFinite(narx) || narx < 0) { alert('Narx noto\'g\'ri'); return; }
    try {
      const res = await API.updateZayavka(id, { mahsulot: mahsulot.trim(), miqdor, narx });
      if (!res.ok) { alert(res.error || 'Xato!'); return; }
      await this.load();
      this.renderJurnal();
    } catch (e) { alert('Server xato: ' + e.message); }
  },

  // ─── JURNAL ───
  populateJurnalFilters() {
    const sel = document.getElementById('zyv-jurnal-filter-obyekt');
    if (sel) {
      const allowed = this.getAllowedObyekts();
      const cur = sel.value;
      sel.innerHTML = '<option value="">\u{1F3E2} Barcha obyektlar</option>' +
        allowed.map(o => `<option value="${this.esc(o)}">${this.esc(o)}</option>`).join('');
      sel.value = cur;
    }
    // Snabjenec filtri — biriktirilgan snabjeneclar ro'yxati
    const snabSel = document.getElementById('zyv-jurnal-filter-snab');
    if (snabSel) {
      const cur = snabSel.value;
      const snabs = [...new Set(this.data.map(r => r.assigned_to).filter(Boolean))].sort();
      snabSel.innerHTML = '<option value="">\u{1F464} Barcha snabjenec</option>' +
        snabs.map(s => `<option value="${this.esc(s)}">${this.esc(s)}</option>`).join('');
      snabSel.value = cur;
    }
  },

  getJurnalRows() {
    const fObyekt = document.getElementById('zyv-jurnal-filter-obyekt')?.value || '';
    const fSnab = document.getElementById('zyv-jurnal-filter-snab')?.value || '';
    return this.data.filter(r => {
      if (r.accepted_at) return false;          // allaqachon qabul qilingan
      if (r.status === 'kelmadi') return false; // kelmadi
      if (fObyekt && r.obyekt !== fObyekt) return false;
      if (fSnab && (r.assigned_to || '') !== fSnab) return false;
      return true;
    });
  },

  renderJurnal() {
    const tbody = document.getElementById('zyv-jurnal-tbody');
    if (!tbody) return;
    const rows = this.getJurnalRows();
    const countEl = document.getElementById('zyv-jurnal-count');
    if (countEl) countEl.textContent = rows.length;
    const validIds = new Set(rows.map(r => r.id));
    [...this.jurnalSelected].forEach(id => { if (!validIds.has(id)) this.jurnalSelected.delete(id); });
    if (!rows.length) {
      tbody.innerHTML = '<tr><td colspan="12" class="empty-state">\u{1F4ED} Qabul qilish kerak bo\'lgan zayavka yo\'q</td></tr>';
      this.updateJurnalSelection();
      return;
    }
    tbody.innerHTML = rows.map((r, i) => {
      const checked = this.jurnalSelected.has(r.id) ? 'checked' : '';
      const narx = Number(r.narx) || 0;
      const miqdor = Number(r.miqdor) || 0;
      const summa = miqdor * narx;
      return `
        <tr data-id="${r.id}" ${checked ? 'style="background:rgba(99,102,241,0.08)"' : ''}>
          <td><input type="checkbox" data-zid="${r.id}" ${checked} onchange="Zayavka.toggleJurnalRow('${r.id}', this.checked)"></td>
          <td>${i + 1}</td>
          <td>${this.esc(r.sana || '')}</td>
          <td><b>${this.esc(r.mahsulot)}</b></td>
          <td>${Utils.formatNumber(miqdor)} ${this.esc(r.olv || '')}</td>
          <td>${narx ? Utils.formatNumber(narx) : '<span style="color:var(--red)">\u2014</span>'}</td>
          <td><b>${Utils.formatNumber(summa)}</b></td>
          <td>${this.esc(r.obyekt || '\u2014')}</td>
          <td>${this.esc(r.tomon || '\u2014')}</td>
          <td><span style="color:var(--accent-light);font-weight:600">${this.esc(r.assigned_to || r.resolved_by || '\u2014')}</span></td>
          <td>${this.statusBadge(r.status)}</td>
          <td style="white-space:nowrap">
            <button class="btn btn-sm btn-green" title="Qabul qilish (prixod)" onclick="Zayavka.acceptJurnalRow('${r.id}')">\ud83d\udce5</button>
            <button class="btn btn-sm btn-outline" title="Tahrirlash" onclick="Zayavka.editJurnalRow('${r.id}')">\u270f\ufe0f</button>
            <button class="btn btn-sm btn-outline" style="color:var(--red);border-color:var(--red)" title="O'chirish" onclick="Zayavka.del('${r.id}')">\ud83d\uddd1</button>
          </td>
        </tr>
      `;
    }).join('');
    this.updateJurnalSelection();
  },

  toggleJurnalRow(id, checked) {
    if (checked) this.jurnalSelected.add(id);
    else this.jurnalSelected.delete(id);
    this.renderJurnal();
  },

  toggleAllJurnal(cb) {
    const rows = this.getJurnalRows();
    if (cb.checked) rows.forEach(r => this.jurnalSelected.add(r.id));
    else rows.forEach(r => this.jurnalSelected.delete(r.id));
    this.renderJurnal();
  },

  updateJurnalSelection() {
    const n = this.jurnalSelected.size;
    const btn = document.getElementById('zyv-jurnal-prixod-btn');
    const span = document.getElementById('zyv-jurnal-selected');
    if (span) span.textContent = n;
    if (btn) btn.disabled = n === 0;
    const all = document.getElementById('zyv-jurnal-checkall');
    if (all) {
      const total = this.getJurnalRows().length;
      all.checked = total > 0 && n === total;
    }
  },

  openPrixodModal() {
    const t = (typeof App !== 'undefined') ? App.t.bind(App) : (s => s);
    if (!this.jurnalSelected.size) { alert(t('mahsulotTanla')); return; }
    const rows = this.getJurnalRows().filter(r => this.jurnalSelected.has(r.id));
    this.prixodItems = rows.map(r => ({ ...r, narx: Number(r.narx) || 0 }));
    const sana = document.getElementById('zpx-sana');
    if (sana) sana.value = new Date().toISOString().slice(0, 10);
    const tomon = document.getElementById('zpx-tomon');
    if (tomon) {
      const tomons = [...new Set(rows.map(r => r.tomon).filter(Boolean))];
      tomon.value = tomons.length === 1 ? tomons[0] : '';
    }
    const izoh = document.getElementById('zpx-izoh');
    if (izoh) izoh.value = '';
    const firms = (App.data.firms || []).map(f => f.name);
    const fl = document.getElementById('zpx-firms-list');
    if (fl) fl.innerHTML = firms.map(f => `<option value="${this.esc(f)}">`).join('');
    document.getElementById('zpx-msg').textContent = '';
    // Rasm fieldni reset qilish
    const photoInput = document.getElementById('zpx-nakladnoy-photo');
    if (photoInput) photoInput.value = '';
    const photoStatus = document.getElementById('zpx-photo-status');
    if (photoStatus) { photoStatus.textContent = 'Tanlanmagan'; photoStatus.style.color = 'var(--text-muted)'; }
    this._nakladnoyPhotoLink = null;
    document.getElementById('zpx-modal').style.display = 'flex';
    this.renderPrixodItems();
  },

  closePrixodModal() {
    document.getElementById('zpx-modal').style.display = 'none';
    this.prixodItems = [];
  },

  onNakladnoyPhotoSelected(input) {
    const file = input.files[0];
    const status = document.getElementById('zpx-photo-status');
    if (!file) { if (status) { status.textContent = 'Tanlanmagan'; status.style.color = 'var(--text-muted)'; } return; }
    if (status) { status.textContent = `📷 ${file.name} (${(file.size/1024).toFixed(0)} KB)`; status.style.color = 'var(--text)'; }
    this._nakladnoyPhotoLink = null;
  },

  esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  },

  async uploadProductImage(rid, input) {
    const file = input.files[0];
    if (!file) return;
    const row = document.getElementById(rid);
    const badge = document.getElementById('img-badge-' + rid);
    if (badge) { badge.textContent = '⏳'; badge.style.display = 'inline'; }

    try {
      const b64 = await Utils.fileToBase64(file);
      // Local storage'ga saqlanadi (Telegramsiz). Kirim bo'lgach avtomatik o'chiriladi.
      const res = await API.post('/api/zayavka/upload-image', { image_base64: b64 });
      if (!res.ok) throw new Error(res.error || 'Yuklash xato');
      if (row) row.dataset.imagePath = res.url; // submitAll buni image_path sifatida yuboradi
      if (badge) {
        badge.textContent = '📷';
        badge.title = 'Rasmni ko\'rish';
        badge.onclick = () => window.open(res.url, '_blank');
      }
    } catch (e) {
      if (badge) { badge.textContent = '❌'; badge.title = e.message; }
      alert('Rasm yuklanmadi: ' + e.message);
    }
    input.value = '';
  }
};

Zayavka.statusSelected = new Set();
Zayavka.statusExpanded = new Set();
Zayavka.jurnalSelected = new Set();

Zayavka.updateHubCounts = function updateHubCountsClean() {
  const count = { pending: 0, keldi: 0, kelmadi: 0, accepted: 0 };
  let jurnalCount = 0;
  this.data.forEach((r) => {
    if (count[r.status] !== undefined) count[r.status] += 1;
    if (r.accepted_at) count.accepted += 1;
    if (!r.accepted_at && r.status !== 'kelmadi') jurnalCount += 1;
  });
  const p = document.getElementById('zyv-hub-pending');
  const k = document.getElementById('zyv-hub-keldi');
  const n = document.getElementById('zyv-hub-kelmadi');
  const j = document.getElementById('zyv-hub-jurnal-count');
  if (p) p.textContent = __('Kutilmoqda') + ': ' + count.pending;
  if (k) k.textContent = __('Keldi') + ': ' + count.keldi;
  if (n) n.textContent = __('Kelmadi') + ': ' + count.kelmadi;
  if (j) j.textContent = __('Prixod kutilmoqda') + ': ' + jurnalCount + ' ' + __('ta');
};

Zayavka.statusBadge = function statusBadgeClean(s, acceptedAt) {
  if (acceptedAt) return __('<span style="background:#dbeafe;color:#1d4ed8;padding:4px 10px;border-radius:8px;font-size:12px;font-weight:600">Qabul qilindi</span>');
  if (s === 'keldi') return __('<span style="background:#10b98122;color:#10b981;padding:4px 10px;border-radius:8px;font-size:12px;font-weight:600">Keldi</span>');
  if (s === 'kelmadi') return __('<span style="background:#ef444422;color:#ef4444;padding:4px 10px;border-radius:8px;font-size:12px;font-weight:600">Kelmadi</span>');
  return __('<span style="background:#f59e0b22;color:#f59e0b;padding:4px 10px;border-radius:8px;font-size:12px;font-weight:600">Kutilmoqda</span>');
};

Zayavka.getStatusGroupKey = function getStatusGroupKey(r) {
  const created = r.created_at ? String(r.created_at).slice(0, 16) : '';
  return [r.operator || '', r.obyekt || '', r.tomon || '', r.sana || '', created].join('|');
};

// Har bir zayavka (guruh) uchun BARQAROR № — butun ma'lumot bo'yicha xronologik tartibda
// (eng eski zayavka = №1). Yangi zayavka eng katta raqamni oladi, eskilari siljimaydi.
Zayavka._zayavkaNumbers = {};
Zayavka.rebuildZayavkaNumbers = function rebuildZayavkaNumbers() {
  const all = (this.data || []).slice().sort((a, b) => {
    const ta = new Date(a.created_at || 0).getTime();
    const tb = new Date(b.created_at || 0).getTime();
    return ta - tb; // eng eski birinchi
  });
  const nums = {};
  let n = 0;
  all.forEach((r) => {
    const k = this.getStatusGroupKey(r);
    if (!(k in nums)) { n += 1; nums[k] = n; }
  });
  this._zayavkaNumbers = nums;
};

Zayavka.getStatusGroups = function getStatusGroups(rows) {
  const groups = [];
  const map = new Map();
  rows.forEach((row) => {
    const key = this.getStatusGroupKey(row);
    if (!map.has(key)) {
      const group = { key, rows: [], leader: row };
      map.set(key, group);
      groups.push(group);
    }
    map.get(key).rows.push(row);
  });
  return groups;
};

Zayavka.ensureStatusToolbar = function ensureStatusToolbar() {
  const card = document.querySelector('#zyv-view-status .card');
  if (!card || document.getElementById('zyv-bulk-assign')) return;
  const wrap = document.createElement('div');
  wrap.id = 'zyv-bulk-assign';
  wrap.style.cssText = 'display:flex;gap:8px;flex-wrap:wrap;margin:0 0 12px 0;align-items:center';
      wrap.innerHTML = __(`
    <span id="zyv-selected-count" style="font-size:12px;color:var(--text-muted)">Tanlangan: 0 ta</span>
    <select class="f-select" id="zyv-bulk-user" style="margin-bottom:0;min-width:180px"></select>
    <button class="btn btn-sm" onclick="Zayavka.assignSelected()" style="background:#2563eb;color:#fff;border:none">Tanlanganni biriktirish</button>
    <button class="btn btn-outline btn-sm" onclick="Zayavka.clearSelectedStatus()">Tozalash</button>
  `);
  const tableWrap = card.querySelector('.table-wrap');
  if (tableWrap) card.insertBefore(wrap, tableWrap);
};

Zayavka.populateBulkUsers = function populateBulkUsers() {
  const sel = document.getElementById('zyv-bulk-user');
  if (!sel) return;
  const users = App.data.users || {};
  const snabs = Object.entries(users)
    .filter(([_, u]) => u.role === 'snabjenec' && u.active)
    .map(([login]) => login)
    .sort();
  const t = (typeof App !== 'undefined') ? App.t.bind(App) : (s => s);
  sel.innerHTML = '<option value="">' + t('snabjenecTanlang') + '</option>' + snabs.map((s) => `<option value="${this.esc(s)}">${this.esc(s)}</option>`).join('');
};

Zayavka.toggleStatusRow = function toggleStatusRow(id, checked) {
  if (checked) this.statusSelected.add(id);
  else this.statusSelected.delete(id);
  this.render();
};

Zayavka.toggleStatusGroup = function toggleStatusGroup(key, checked) {
  const rows = this._lastStatusGroups?.find((g) => g.key === key)?.rows || [];
  rows.forEach((r) => {
    if (checked) this.statusSelected.add(r.id);
    else this.statusSelected.delete(r.id);
  });
  this.render();
};

Zayavka.toggleStatusExpand = function toggleStatusExpand(key) {
  if (this.statusExpanded.has(key)) this.statusExpanded.delete(key);
  else this.statusExpanded.add(key);
  this.render();
};

Zayavka.clearSelectedStatus = function clearSelectedStatus() {
  this.statusSelected.clear();
  this.render();
};

Zayavka.assignSelected = async function assignSelected() {
  const login = document.getElementById('zyv-bulk-user')?.value || '';
  const ids = [...this.statusSelected];
  const t = (typeof App !== 'undefined') ? App.t.bind(App) : (s => s);
  if (!login) { alert(t('snabjenecTanlang')); return; }
  if (!ids.length) { alert(t('kamidaBirTa')); return; }
  const assignmentGroup = 'ASG_' + Date.now();
  for (const id of ids) {
    const res = await API.assignZayavka(id, login, assignmentGroup);
    if (!res.ok) {
      alert(res.error || (t('biriktiribBolmadi') + id));
      return;
    }
  }
  this.statusSelected.clear();
  await this.load();
};

Zayavka.render = function renderGroupedStatus() {
  this.ensureStatusToolbar();
  this.populateBulkUsers();
  const tbody = document.getElementById('zyv-tbody');
  if (!tbody) return;
  const countEl = document.getElementById('zyv-count');
  const fStatus = document.getElementById('zyv-filter-status')?.value || '';
  const fObyekt = document.getElementById('zyv-filter-obyekt')?.value || '';
  let rows = this.data.slice();
  if (fStatus) rows = rows.filter((r) => r.status === fStatus);
  if (fObyekt) rows = rows.filter((r) => r.obyekt === fObyekt);
  if (countEl) countEl.textContent = rows.length + __(' ta');
  this.rebuildZayavkaNumbers();
  const groups = this.getStatusGroups(rows);
  this._lastStatusGroups = groups;
  const validIds = new Set(rows.map((r) => r.id));
  [...this.statusSelected].forEach((id) => { if (!validIds.has(id)) this.statusSelected.delete(id); });
  const selectedCount = document.getElementById('zyv-selected-count');
  if (selectedCount) selectedCount.textContent = __('Tanlangan') + ': ' + this.statusSelected.size + __(' ta');
  if (!rows.length) {
    tbody.innerHTML = __("Zayavkalar yo'q");
    return;
  }
  const role = App.currentUser?.role;
  const isAdmin = ['admin', 'owner'].includes(role);
  const canAssign = isAdmin || !!App.currentUser?.canAssignZayavka;
  let index = 0;
  tbody.innerHTML = groups.map((group, gIdx) => {
    const expanded = this.statusExpanded.has(group.key);
    const selectedInGroup = group.rows.filter((r) => this.statusSelected.has(r.id)).length;
    const allSelected = group.rows.length > 0 && selectedInGroup === group.rows.length;
    const summary = group.rows.map((r) => `${this.esc(r.mahsulot)} (${Utils.formatNumber(r.miqdor)})`).join(', ');
    const groupNo = this._zayavkaNumbers[group.key] || (gIdx + 1);
    const headClass = this.zayavkaGroupAgeClass(group);
    const headBadge = this.zayavkaGroupAgeBadge(group);
    const head = `
      <tr class="zyv-group-head ${headClass}" ${headClass ? '' : 'style="background:rgba(99,102,241,0.08)"'}>
        <td colspan="11" style="padding:10px">
          <div style="display:flex;gap:10px;align-items:flex-start;justify-content:space-between;flex-wrap:wrap">
            <div style="display:flex;gap:10px;align-items:flex-start">
              <span style="font-weight:800;min-width:28px;font-size:14px" title="Zayavka raqami">№${groupNo}</span>
              <input type="checkbox" ${allSelected ? 'checked' : ''} onchange="Zayavka.toggleStatusGroup('${this.esc(group.key)}', this.checked)">
              <button class="btn btn-sm btn-outline" onclick="Zayavka.toggleStatusExpand('${this.esc(group.key)}')">${expanded ? 'Yopish' : 'Ochish'}</button>
              <div>
                <div style="font-weight:700">${this.esc(group.leader.operator || 'Noma\'lum')} | ${this.esc(group.leader.obyekt || '-')} | ${this.esc(group.leader.sana || '')}${headBadge}</div>
                <div class="zyv-group-sub" style="font-size:12px;${headClass ? '' : 'color:var(--text-muted)'}">${group.rows.length} ta mahsulot: ${summary}</div>
              </div>
            </div>
            <div class="zyv-group-sub" style="font-size:12px;${headClass ? '' : 'color:var(--text-muted)'}">Tanlangan: ${selectedInGroup}/${group.rows.length}</div>
          </div>
        </td>
      </tr>`;
    if (!expanded) return head;
    const items = group.rows.map((r) => {
      index += 1;
      const canResolve = r.status === 'pending';
      const checked = this.statusSelected.has(r.id) ? 'checked' : '';
      const ageClass = this.zayavkaAgeClass(r);
      const ageBadge = this.zayavkaAgeBadge(r);
      return `
        <tr data-id="${r.id}"${ageClass ? ` class="${ageClass}"` : ''}>
          <td><input type="checkbox" ${checked} onchange="Zayavka.toggleStatusRow('${r.id}', this.checked)"></td>
          <td>${this.esc(r.sana || '')}${ageBadge}</td>
          <td><b>${index}. ${this.esc(r.mahsulot)}</b>${r.izoh ? `<div style="font-size:11px;color:var(--text-muted)">${this.esc(r.izoh)}</div>` : ''}</td>
          <td>${Utils.formatNumber(r.miqdor)} ${this.esc(r.olv || '')}</td>
          <td>${this.esc(r.obyekt || '-')}</td>
          <td>${this.renderSchotCell(r, canAssign)}</td>
          <td>${this.esc(r.tomon || '-')}</td>
          <td>${this.esc(r.operator || '-')}</td>
          <td>${this.statusBadge(r.status, r.accepted_at)}</td>
          <td>${this.renderAssignCell(r, canAssign)}</td>
          <td style="white-space:nowrap">
            ${canResolve ? `
              <button class="btn btn-sm btn-green" title="Keldi" onclick="Zayavka.setStatus('${r.id}','keldi')">OK</button>
              <button class="btn btn-sm btn-red" title="Kelmadi" onclick="Zayavka.setStatus('${r.id}','kelmadi')">NO</button>
            ` : `
              <button class="btn btn-sm btn-outline" title="Qayta ochish" onclick="Zayavka.setStatus('${r.id}','pending')">Qayta</button>
            `}
            ${canAssign ? `<button class="btn btn-sm btn-outline" style="color:var(--red);border-color:var(--red)" onclick="Zayavka.del('${r.id}')">Del</button>` : ''}
          </td>
        </tr>`;
    }).join('');
    return head + items;
  }).join('');
  if (typeof App !== 'undefined') setTimeout(() => App.translateAllText(), 0);
};
