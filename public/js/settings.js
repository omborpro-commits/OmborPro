/**
 * Settings — Sozlamalar, Obyektlar, Omborlar, Min Stock
 */
const Settings = {
  renderObyektlar() {
    const list = document.getElementById('settings-obyektlar-list');
    if (!list) return;
    let obyektlar = App.data.obyektlar || [];
    // Obyektlarni arrayga aylantirish
    if (typeof obyektlar === 'string') {
      obyektlar = obyektlar.split(',').map(o => o.trim());
    }
    if (Array.isArray(obyektlar)) {
      obyektlar = obyektlar.flatMap(o => {
        if (typeof o === 'string' && o.includes(',')) {
          return o.split(',').map(x => x.trim());
        }
        return o;
      });
    }
    obyektlar = Array.from(new Set(obyektlar));
    list.innerHTML = obyektlar.map(obj => `
      <div style="display:flex;justify-content:space-between;align-items:center;background:var(--bg-card);padding:10px 14px;border-radius:var(--radius-sm);border:1px solid var(--border);">
        <span>${obj}</span>
        <div style="display:flex;gap:6px">
          ${obj !== 'Barchasi' ? `
            <button class="btn btn-sm btn-outline" style="padding:4px 8px;font-size:10px" onclick="Settings.openObyektConfig('${obj}')">⚙️</button>
            <button class="btn btn-sm btn-outline" style="padding:4px 8px;font-size:10px" onclick="Settings.renameObyekt('${obj}')">✏️</button>
            <button class="btn btn-sm btn-outline" style="padding:4px 8px;font-size:10px;color:var(--red);border-color:var(--red)" onclick="Settings.deleteObyekt('${obj}')">✕</button>
          ` : ''}
        </div>
      </div>
    `).join('');
  },

  async addObyekt() {
    const input = document.getElementById('new-obyekt-name');
    const val = input.value.trim();
    if (!val) return;
    const res = await API.addObyekt(val);
    if (res && res.ok === false) { alert(res.error || 'Xatolik'); return; }
    input.value = '';
    App.loadData();
    setTimeout(() => this.renderObyektlar(), 500);
  },

  async deleteObyekt(name) {
    if (!confirm('O\'chirmoqchimisiz?')) return;
    const res = await API.deleteObyekt(name);
    if (res && res.ok === false) { alert(res.error || 'Xatolik'); return; }
    App.loadData();
    setTimeout(() => this.renderObyektlar(), 500);
  },

  async renameObyekt(name) {
    const newName = prompt('Obyektning yangi nomi:', name);
    if (newName === null) return;
    const val = newName.trim();
    if (!val || val === name) return;
    try {
      const res = await API.renameObyekt(name, val);
      if (res && res.ok === false) { alert(res.error || 'Xatolik'); return; }
      App.loadData();
      setTimeout(() => this.renderObyektlar(), 500);
    } catch (e) {
      alert('Xatolik: ' + (e.message || e));
    }
  },

  _escId(s) {
    return String(s).replace(/[^a-zA-Z0-9_-]/g, '_');
  },

  renderOmborlar() {
    const list = document.getElementById('settings-omborlar-list');
    if (!list) return;
    list.innerHTML = (App.data.omborlar || []).map(omb => `
      <div style="background:var(--bg-card);border-radius:var(--radius-sm);border:1px solid var(--border);overflow:hidden">
        <div style="display:flex;justify-content:space-between;align-items:center;padding:10px 14px;">
          <span style="font-weight:500">${omb}</span>
          <div style="display:flex;gap:6px">
            ${omb !== 'Barchasi' ? `
              <button class="btn btn-sm btn-outline" style="padding:4px 8px;font-size:10px" onclick="Settings.toggleOmborBloks('${omb.replace(/'/g,"\\'")}', this)">🏗️ Bloklar</button>
              <button class="btn btn-sm btn-outline" style="padding:4px 8px;font-size:10px;color:var(--red);border-color:var(--red)" onclick="Settings.deleteOmbor('${omb.replace(/'/g,"\\'")}')">✕</button>
            ` : ''}
          </div>
        </div>
        ${omb !== 'Barchasi' ? `<div id="ombor-bloks-${this._escId(omb)}" style="display:none;border-top:1px solid var(--border);padding:12px 14px;background:var(--bg-secondary)"><div style="color:var(--text-muted);font-size:12px">Yuklanmoqda...</div></div>` : ''}
      </div>
    `).join('');
  },

  async toggleOmborBloks(name, btn) {
    const panelId = 'ombor-bloks-' + this._escId(name);
    const panel = document.getElementById(panelId);
    if (!panel) return;
    if (panel.style.display !== 'none') { panel.style.display = 'none'; return; }
    panel.style.display = 'block';
    await this._loadOmborBloks(name, panel);
  },

  async _loadOmborBloks(name, panel) {
    try {
      const res = await API.get('/api/settings/obyekt-config/' + encodeURIComponent(name));
      const cfg = res?.data || {};
      const blocks = (cfg.settings && cfg.settings.blocks) ? cfg.settings.blocks : [];
      const isQuruvchi = cfg.obyekt_type === 'quruvchi' || !cfg.obyekt_type;
      const oid = this._escId(name);
      panel.innerHTML = `
        <div style="margin-bottom:10px;display:flex;gap:12px;align-items:center;flex-wrap:wrap">
          <span style="font-size:12px;font-weight:600;color:var(--text-secondary)">Tur:</span>
          <label style="font-size:12px;cursor:pointer;display:flex;align-items:center;gap:4px">
            <input type="radio" name="ombor-type-${oid}" value="quruvchi" ${isQuruvchi ? 'checked' : ''} onchange="Settings._saveOmborType('${name.replace(/'/g,"\\'")}','quruvchi')"> Quruvchi
          </label>
          <label style="font-size:12px;cursor:pointer;display:flex;align-items:center;gap:4px">
            <input type="radio" name="ombor-type-${oid}" value="sotuvchi" ${!isQuruvchi ? 'checked' : ''} onchange="Settings._saveOmborType('${name.replace(/'/g,"\\'")}','sotuvchi')"> Sotuvchi
          </label>
        </div>
        ${isQuruvchi ? this._renderOmborBlocksTree(name, blocks) : '<div style="color:var(--text-muted);font-size:12px">Sotuvchi tur uchun blok/etaj kerak emas</div>'}
      `;
    } catch(e) {
      panel.innerHTML = `<div style="color:var(--red);font-size:12px">Xato: ${e.message}</div>`;
    }
  },

  _renderOmborBlocksTree(omborName, blocks) {
    const oid = this._escId(omborName);
    const safe = omborName.replace(/'/g, "\\'");
    return `
      <div id="ombor-blocks-tree-${oid}">
        ${!blocks.length ? '<div style="color:var(--text-muted);font-size:12px;margin-bottom:8px">Bloklar yo\'q</div>' : ''}
        ${blocks.map((blok, bi) => `
          <div style="background:var(--bg-card);border:1px solid var(--border);border-radius:6px;margin-bottom:6px;overflow:hidden">
            <div style="display:flex;align-items:center;gap:8px;padding:8px 10px;background:var(--bg-secondary)">
              <span style="font-size:14px">📁</span>
              <span style="font-weight:600;font-size:13px;flex:1">${this._esc(blok.name)}</span>
              <button class="btn btn-sm btn-outline" style="padding:3px 7px;font-size:11px" onclick="Settings._showAddEtajForm('${safe}',${bi})">+ Qavat</button>
              <button class="btn btn-sm btn-outline" style="padding:3px 7px;font-size:11px;color:var(--red);border-color:var(--red)" onclick="Settings._removeOmborBlock('${safe}',${bi})">✕</button>
            </div>
            <div style="padding:4px 10px 6px 28px">
              ${(blok.etajlar || []).map((etaj, ei) => `
                <div style="display:flex;align-items:center;gap:6px;padding:4px 0;border-bottom:1px solid var(--border)">
                  <span style="font-size:12px">📄</span>
                  <span style="font-size:12px;flex:1">${this._esc(etaj)}</span>
                  <button style="padding:2px 6px;font-size:10px;color:var(--red);background:transparent;border:none;cursor:pointer" onclick="Settings._removeOmborEtaj('${safe}',${bi},${ei})">✕</button>
                </div>
              `).join('')}
              <div id="add-etaj-form-${oid}-${bi}" style="display:none;margin-top:6px">
                <div style="display:flex;gap:4px">
                  <input class="f-input" id="new-etaj-input-${oid}-${bi}" placeholder="Qavat nomi..." style="margin-bottom:0;font-size:12px;flex:1">
                  <button class="btn btn-sm btn-primary" style="font-size:11px;padding:4px 8px" onclick="Settings._addOmborEtaj('${safe}',${bi})">✓</button>
                  <button class="btn btn-sm btn-outline" style="font-size:11px;padding:4px 8px" onclick="document.getElementById('add-etaj-form-${oid}-${bi}').style.display='none'">✕</button>
                </div>
              </div>
            </div>
          </div>
        `).join('')}
      </div>
      <div style="margin-top:6px">
        <div id="add-block-form-${oid}" style="display:none;margin-bottom:6px">
          <div style="display:flex;gap:4px">
            <input class="f-input" id="new-block-input-${oid}" placeholder="Blok nomi (masalan: A)..." style="margin-bottom:0;font-size:12px;flex:1">
            <button class="btn btn-sm btn-primary" style="font-size:11px;padding:4px 8px" onclick="Settings._addOmborBlock('${safe}')">✓</button>
            <button class="btn btn-sm btn-outline" style="font-size:11px;padding:4px 8px" onclick="document.getElementById('add-block-form-${oid}').style.display='none'">✕</button>
          </div>
        </div>
        <button class="btn btn-sm btn-outline" style="font-size:12px" onclick="document.getElementById('add-block-form-${oid}').style.display=''">📁 + Blok qo'shish</button>
      </div>
    `;
  },

  _esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  },

  async _getOmborCfg(name) {
    const res = await API.get('/api/settings/obyekt-config/' + encodeURIComponent(name));
    const cfg = res?.data || {};
    return { cfg, blocks: (cfg.settings && cfg.settings.blocks) ? cfg.settings.blocks : [] };
  },

  async _saveOmborCfg(name, blocks, extra) {
    const { cfg } = await this._getOmborCfg(name);
    const newSettings = Object.assign({}, cfg.settings || {}, { blocks });
    await API.put('/api/settings/obyekt-config/' + encodeURIComponent(name), Object.assign({}, cfg, { settings: newSettings }, extra || {}));
  },

  async _saveOmborType(name, type) {
    try {
      const { cfg } = await this._getOmborCfg(name);
      await API.put('/api/settings/obyekt-config/' + encodeURIComponent(name), Object.assign({}, cfg, { obyekt_type: type }));
      const panel = document.getElementById('ombor-bloks-' + this._escId(name));
      if (panel) await this._loadOmborBloks(name, panel);
    } catch(e) { alert('Xato: ' + e.message); }
  },

  async _addOmborBlock(name) {
    const oid = this._escId(name);
    const input = document.getElementById('new-block-input-' + oid);
    const blockName = (input && input.value.trim()) || '';
    if (!blockName) { alert('Blok nomi kiriting!'); return; }
    try {
      const { cfg, blocks } = await this._getOmborCfg(name);
      if (blocks.find(b => b.name === blockName)) { alert('Bu nom allaqachon mavjud!'); return; }
      blocks.push({ name: blockName, etajlar: [] });
      await this._saveOmborCfg(name, blocks);
      const panel = document.getElementById('ombor-bloks-' + oid);
      if (panel) await this._loadOmborBloks(name, panel);
    } catch(e) { alert('Xato: ' + e.message); }
  },

  async _removeOmborBlock(name, blockIndex) {
    if (!confirm('Blokni o\'chirmoqchimisiz?')) return;
    try {
      const { cfg, blocks } = await this._getOmborCfg(name);
      blocks.splice(blockIndex, 1);
      await this._saveOmborCfg(name, blocks);
      const panel = document.getElementById('ombor-bloks-' + this._escId(name));
      if (panel) await this._loadOmborBloks(name, panel);
    } catch(e) { alert('Xato: ' + e.message); }
  },

  _showAddEtajForm(name, blockIndex) {
    const oid = this._escId(name);
    const form = document.getElementById('add-etaj-form-' + oid + '-' + blockIndex);
    if (form) { form.style.display = ''; const inp = document.getElementById('new-etaj-input-' + oid + '-' + blockIndex); if (inp) inp.focus(); }
  },

  async _addOmborEtaj(name, blockIndex) {
    const oid = this._escId(name);
    const input = document.getElementById('new-etaj-input-' + oid + '-' + blockIndex);
    const etajName = (input && input.value.trim()) || '';
    if (!etajName) { alert('Qavat nomi kiriting!'); return; }
    try {
      const { cfg, blocks } = await this._getOmborCfg(name);
      if (!blocks[blockIndex]) return;
      if (!blocks[blockIndex].etajlar) blocks[blockIndex].etajlar = [];
      if (blocks[blockIndex].etajlar.includes(etajName)) { alert('Bu qavat allaqachon mavjud!'); return; }
      blocks[blockIndex].etajlar.push(etajName);
      await this._saveOmborCfg(name, blocks);
      const panel = document.getElementById('ombor-bloks-' + oid);
      if (panel) await this._loadOmborBloks(name, panel);
    } catch(e) { alert('Xato: ' + e.message); }
  },

  async _removeOmborEtaj(name, blockIndex, etajIndex) {
    try {
      const { cfg, blocks } = await this._getOmborCfg(name);
      if (!blocks[blockIndex] || !blocks[blockIndex].etajlar) return;
      blocks[blockIndex].etajlar.splice(etajIndex, 1);
      await this._saveOmborCfg(name, blocks);
      const panel = document.getElementById('ombor-bloks-' + this._escId(name));
      if (panel) await this._loadOmborBloks(name, panel);
    } catch(e) { alert('Xato: ' + e.message); }
  },

  async addOmbor() {
    const input = document.getElementById('new-ombor-name');
    const val = input.value.trim();
    if (!val) return;
    await API.addOmbor(val);
    input.value = '';
    App.loadData();
    setTimeout(() => this.renderOmborlar(), 500);
  },

  async deleteOmbor(name) {
    if (!confirm('O\'chirmoqchimisiz?')) return;
    await API.deleteOmbor(name);
    App.loadData();
    setTimeout(() => this.renderOmborlar(), 500);
  },

  renderMinStock() {
    const list = document.getElementById('min-stock-list');
    if (!list) return;
    const minStock = App.data.minStock || {};
    const q = Utils.computeQoldiq(App.data.jurnal || []);
    const products = Object.keys(q);

    list.innerHTML = products.length ? products.map(nom => {
      const limit = minStock[nom] || 5;
      const current = q[nom]?.qoldiq || 0;
      const isLow = current <= limit;
      return `
        <div style="display:flex;justify-content:space-between;align-items:center;background:${isLow?'rgba(239,68,68,0.1)':'rgba(30,41,59,0.5)'};padding:10px 14px;border-radius:var(--radius-sm);border:1px solid ${isLow?'rgba(239,68,68,0.3)':'transparent'}">
          <div>
            <span style="font-weight:500">${nom}</span>
            <span style="font-size:11px;color:${isLow?'var(--red)':'var(--text-muted)'};margin-left:8px">Qoldiq: ${Utils.formatNumber(current)}</span>
          </div>
          <div style="display:flex;align-items:center;gap:8px">
            <span style="font-size:10px;color:var(--text-muted)">Min:</span>
            <input type="number" value="${limit}" style="width:60px;padding:4px 8px;background:var(--bg-input);border:1px solid var(--border);border-radius:4px;color:var(--text);font-size:12px;outline:none"
              onchange="Settings.setMinStock('${nom}', this.value)">
          </div>
        </div>`;
    }).join('') : '<div style="color:var(--text-muted);text-align:center;padding:16px">Mahsulotlar yo\'q</div>';
  },

  async setMinStock(productName, minQty) {
    await API.post('/api/settings/min-stock', { productName, minQty: Number(minQty) });
    App.data.minStock[productName] = Number(minQty);
  },

  // --- Katalog ---
  _katalogPage: 1,
  _katalogPerPage: 15,

  renderKatalogSearchResults() {
    const list = document.getElementById('settings-katalog-list');
    const q = (document.getElementById('katalog-search')?.value || '').toLowerCase().trim();
    const katalog = App.data.katalog || [];

    const filtered = q
      ? katalog.filter(k =>
          (k.nom || '').toLowerCase().includes(q) ||
          (k.olv || '').toLowerCase().includes(q) ||
          (k.kategoriya || '').toLowerCase().includes(q)
        )
      : katalog;

    if (!filtered.length) {
      list.innerHTML = `<div class="empty-state-text" style="font-size:12px;text-align:center;color:var(--text-muted)">${q ? 'Topilmadi' : 'Katalog bo\'sh. Yuqoridagi ➕ tugmasi bilan qo\'shing.'}</div>`;
      return;
    }

    const perPage = this._katalogPerPage;
    const totalPages = Math.ceil(filtered.length / perPage);
    if (this._katalogPage > totalPages) this._katalogPage = 1;
    const page = this._katalogPage;
    const start = (page - 1) * perPage;
    const pageItems = filtered.slice(start, start + perPage);

    const esc = s => String(s || '').replace(/\\/g, '\\\\').replace(/'/g, "\\'").replace(/"/g, '&quot;');

    const itemsHtml = pageItems.map(k => `
      <div style="display:flex;justify-content:space-between;align-items:center;background:rgba(30,41,59,0.5);padding:10px 14px;border-radius:var(--radius-sm);">
        <div>
          <div style="font-weight:500;font-size:13px">${k.nom}</div>
          <div style="font-size:11px;color:var(--text-muted)">O'lchov: ${k.olv || '—'}${k.kategoriya ? ' | ' + k.kategoriya : ''}</div>
        </div>
        <div style="display:flex;gap:4px">
          <button class="btn btn-sm btn-outline" style="padding:4px 8px;font-size:10px;color:var(--accent-light);border-color:var(--accent-light)" onclick="Settings.qrPrintOneByNom('${esc(k.nom)}')">🏷️ QR kod</button>
          <button class="btn btn-sm btn-outline" style="padding:4px 8px;font-size:10px" onclick="Settings.editKatalogItem('${esc(k.nom)}','${esc(k.olv)}')">✏️</button>
          <button class="btn btn-sm btn-outline" style="padding:4px 8px;font-size:10px;color:var(--red);border-color:var(--red)" onclick="Settings.deleteKatalogItem('${esc(k.nom)}')">🗑️</button>
        </div>
      </div>
    `).join('');

    // Pagination
    let pageHtml = '';
    if (totalPages > 1) {
      const pages = [];
      for (let i = 1; i <= totalPages; i++) {
        if (i === 1 || i === totalPages || Math.abs(i - page) <= 1) {
          pages.push(i);
        } else if (pages[pages.length - 1] !== '...') {
          pages.push('...');
        }
      }
      const btnStyle = 'padding:3px 9px;font-size:11px;min-width:28px';
      pageHtml = `
        <div style="display:flex;gap:4px;justify-content:center;flex-wrap:wrap;padding-top:10px;border-top:1px solid var(--border);margin-top:4px">
          <button class="btn btn-sm btn-outline" style="${btnStyle}" ${page <= 1 ? 'disabled' : ''} onclick="Settings._katalogPage=${page - 1};Settings.renderKatalogSearchResults()">◀</button>
          ${pages.map(p => p === '...'
            ? `<span style="padding:3px 4px;color:var(--text-muted);line-height:28px">…</span>`
            : `<button class="btn btn-sm ${p === page ? 'btn-primary' : 'btn-outline'}" style="${btnStyle}" onclick="Settings._katalogPage=${p};Settings.renderKatalogSearchResults()">${p}</button>`
          ).join('')}
          <button class="btn btn-sm btn-outline" style="${btnStyle}" ${page >= totalPages ? 'disabled' : ''} onclick="Settings._katalogPage=${page + 1};Settings.renderKatalogSearchResults()">▶</button>
        </div>
      `;
    }

    const rangeEnd = Math.min(start + perPage, filtered.length);
    list.innerHTML = `
      <div style="font-size:11px;color:var(--text-muted);margin-bottom:6px;text-align:right">${start + 1}–${rangeEnd} / ${filtered.length} ta mahsulot</div>
      <div style="display:flex;flex-direction:column;gap:6px">${itemsHtml}</div>
      ${pageHtml}
    `;
  },

  _populateKatOlvSelect(selected) {
    const sel = document.getElementById('kat-form-olv');
    if (!sel || sel.tagName !== 'SELECT') return;
    const units = (window.App && App.data.units && App.data.units.length)
      ? App.data.units
      : ['dona', 'kg', 'metr', 'tonna', 'qop', 'litr', 'quti', 'm²', 'm³'];
    sel.innerHTML = '<option value="">— Tanlang —</option>' + units.map(u =>
      `<option value="${u}"${u === selected ? ' selected' : ''}>${u}</option>`
    ).join('');
    if (selected && !units.includes(selected)) {
      sel.insertAdjacentHTML('beforeend', `<option value="${selected}" selected>${selected}</option>`);
    }
    sel.value = selected || '';
  },

  showAddKatalog() {
    document.getElementById('kat-form-old-nom').value = '';
    document.getElementById('kat-form-nom').value = '';
    this._populateKatOlvSelect('');
    document.getElementById('katalog-form-title').innerText = "Yangi mahsulot qo'shish";
    document.getElementById('katalog-edit-form').style.display = 'block';
    setTimeout(() => document.getElementById('kat-form-nom').focus(), 50);
  },

  editKatalogItem(nom, olv) {
    document.getElementById('kat-form-old-nom').value = nom;
    document.getElementById('kat-form-nom').value = nom;
    this._populateKatOlvSelect(olv);
    document.getElementById('katalog-form-title').innerText = "Mahsulotni tahrirlash";
    document.getElementById('katalog-edit-form').style.display = 'block';
  },

  async saveKatalogItem() {
    const oldNom = document.getElementById('kat-form-old-nom').value.trim();
    const nom = document.getElementById('kat-form-nom').value.trim();
    const olv = document.getElementById('kat-form-olv').value.trim();

    if (!nom) { alert("Mahsulot nomi kiritilishi shart!"); return; }
    if (!olv) { alert("O'lchov birligini tanlang!"); return; }

    const res = await API.post('/api/settings/products', { nom, olv, oldNom });
    if (res.ok) {
       document.getElementById('katalog-edit-form').style.display = 'none';
       App.loadData();
       // biroz kutib yangilaymiz qidiruv natijasini
       setTimeout(() => this.renderKatalogSearchResults(), 500);
    } else {
       alert("Xato: " + (res.error || "Ulanishda xato"));
    }
  },

  async deleteKatalogItem(nom) {
    if (!confirm(`Haqiqatan ham "${nom}" ni katalogdan o'chirmoqchimisiz? (Bazada eski yozuvlar bo'lsa xato berishi mumkin)`)) return;

    const res = await API.post('/api/settings/products/delete', { nom });
    if (res.ok) {
       App.loadData();
       setTimeout(() => this.renderKatalogSearchResults(), 500);
    } else {
       alert("Xato: " + (res.error || "Ulanishda xato"));
    }
  },

  showImportKatalog() {
    document.getElementById('katalog-import-form').style.display = 'block';
    document.getElementById('katalog-edit-form').style.display = 'none';
  },

  async importKatalog() {
    const fileInput = document.getElementById('kat-import-file');
    if (!fileInput.files.length) { alert("Fayl tanlang!"); return; }

    const file = fileInput.files[0];
    const ext = file.name.split('.').pop().toLowerCase();

    if (ext === 'xlsx' || ext === 'xls') {
      // XLS/XLSX fayl
      const reader = new FileReader();
      reader.onload = async (e) => {
        try {
          const data = new Uint8Array(e.target.result);
          const workbook = XLSX.read(data, { type: 'array' });
          const firstSheet = workbook.Sheets[workbook.SheetNames[0]];
          const jsonData = XLSX.utils.sheet_to_json(firstSheet, { header: 1 });

          let imported = 0, errors = 0;

          // Skip header row (first row)
          for (let i = 1; i < jsonData.length; i++) {
            const row = jsonData[i];
            if (!row || !row[0]) continue;
            const nom = String(row[0] || '').trim();
            if (!nom) continue;

            const olv = String(row[1] || '').trim();

            const res = await API.post('/api/settings/products', { nom, olv });
            if (res.ok) imported++;
            else errors++;
          }

          alert(`Import tugadi! ${imported} ta mahsulot qo'shildi, ${errors} ta xato.`);
          document.getElementById('katalog-import-form').style.display = 'none';
          fileInput.value = '';
          App.loadData();
          setTimeout(() => this.renderKatalogSearchResults(), 500);
        } catch (err) {
          alert("XLSX faylni o'qishda xato: " + err.message);
        }
      };
      reader.readAsArrayBuffer(file);
    } else {
      // CSV/TXT fayl
      const reader = new FileReader();
      reader.onload = async (e) => {
        const text = e.target.result;
        const lines = text.split('\n').filter(l => l.trim());
        let imported = 0;
        let errors = 0;

        for (const line of lines) {
          const parts = line.split(';').map(p => p.trim());
          if (parts.length >= 1 && parts[0]) {
            const nom = parts[0];
            const olv = parts[1] || '';

            const res = await API.post('/api/settings/products', { nom, olv });
            if (res.ok) imported++;
            else errors++;
          }
        }

        alert(`Import tugadi! ${imported} ta mahsulot qo'shildi, ${errors} ta xato.`);
        document.getElementById('katalog-import-form').style.display = 'none';
        fileInput.value = '';
        App.loadData();
        setTimeout(() => this.renderKatalogSearchResults(), 500);
      };
      reader.readAsText(file);
    }
  },

  // ===== FIRMALAR =====
  _firmaPage: 1,
  _firmaPerPage: 15,

  renderFirmalarSearchResults() {
    const list = document.getElementById('settings-firmalar-list');
    const q = (document.getElementById('firma-search')?.value || '').toLowerCase().trim();
    const firms = App.data.firms || [];

    const filtered = q
      ? firms.filter(f =>
          (f.name || '').toLowerCase().includes(q) ||
          (f.phone || '').toLowerCase().includes(q) ||
          (f.inn || '').toLowerCase().includes(q)
        )
      : firms;

    if (!filtered.length) {
      list.innerHTML = `<div class="empty-state-text" style="font-size:12px;text-align:center;color:var(--text-muted)">${q ? 'Topilmadi' : 'Firmalar yo\'q. Yuqoridagi ➕ tugmasi bilan qo\'shing.'}</div>`;
      return;
    }

    const perPage = this._firmaPerPage;
    const totalPages = Math.ceil(filtered.length / perPage);
    if (this._firmaPage > totalPages) this._firmaPage = 1;
    const page = this._firmaPage;
    const start = (page - 1) * perPage;
    const pageItems = filtered.slice(start, start + perPage);

    const esc = s => String(s || '').replace(/\\/g, '\\\\').replace(/'/g, "\\'");

    const itemsHtml = pageItems.map(f => `
      <div style="display:flex;justify-content:space-between;align-items:center;background:rgba(30,41,59,0.5);padding:10px 14px;border-radius:var(--radius-sm);">
        <div>
          <div style="font-weight:500;font-size:13px">${f.name || '—'}</div>
          <div style="font-size:11px;color:var(--text-muted)">${f.phone || '—'}${f.inn ? ' | INN: ' + f.inn : ''}${f.address ? ' | ' + f.address : ''}</div>
        </div>
        <div style="display:flex;gap:4px">
          <button class="btn btn-sm btn-outline" style="padding:4px 8px;font-size:10px" onclick="Settings.editFirmaItem('${esc(f.name)}','${esc(f.phone)}','${esc(f.address)}','${esc(f.inn)}')">✏️</button>
          <button class="btn btn-sm btn-outline" style="padding:4px 8px;font-size:10px;color:var(--red);border-color:var(--red)" onclick="Settings.deleteFirmaItem('${esc(f.name)}')">🗑️</button>
        </div>
      </div>
    `).join('');

    // Pagination
    let pageHtml = '';
    if (totalPages > 1) {
      const pages = [];
      for (let i = 1; i <= totalPages; i++) {
        if (i === 1 || i === totalPages || Math.abs(i - page) <= 1) {
          pages.push(i);
        } else if (pages[pages.length - 1] !== '...') {
          pages.push('...');
        }
      }
      const btnStyle = 'padding:3px 9px;font-size:11px;min-width:28px';
      pageHtml = `
        <div style="display:flex;gap:4px;justify-content:center;flex-wrap:wrap;padding-top:10px;border-top:1px solid var(--border);margin-top:4px">
          <button class="btn btn-sm btn-outline" style="${btnStyle}" ${page <= 1 ? 'disabled' : ''} onclick="Settings._firmaPage=${page - 1};Settings.renderFirmalarSearchResults()">◀</button>
          ${pages.map(p => p === '...'
            ? `<span style="padding:3px 4px;color:var(--text-muted);line-height:28px">…</span>`
            : `<button class="btn btn-sm ${p === page ? 'btn-primary' : 'btn-outline'}" style="${btnStyle}" onclick="Settings._firmaPage=${p};Settings.renderFirmalarSearchResults()">${p}</button>`
          ).join('')}
          <button class="btn btn-sm btn-outline" style="${btnStyle}" ${page >= totalPages ? 'disabled' : ''} onclick="Settings._firmaPage=${page + 1};Settings.renderFirmalarSearchResults()">▶</button>
        </div>
      `;
    }

    const rangeEnd = Math.min(start + perPage, filtered.length);
    list.innerHTML = `
      <div style="font-size:11px;color:var(--text-muted);margin-bottom:6px;text-align:right">${start + 1}–${rangeEnd} / ${filtered.length} ta firma</div>
      <div style="display:flex;flex-direction:column;gap:6px">${itemsHtml}</div>
      ${pageHtml}
    `;
  },

  showAddFirma() {
    document.getElementById('frm-form-old-nom').value = '';
    document.getElementById('frm-form-nom').value = '';
    document.getElementById('frm-form-phone').value = '';
    document.getElementById('frm-form-address').value = '';
    document.getElementById('frm-form-inn').value = '';
    document.getElementById('firma-form-title').innerText = "Firma qo'shish";
    document.getElementById('firma-edit-form').style.display = 'block';
  },

  editFirmaItem(name, phone, address, inn) {
    document.getElementById('frm-form-old-nom').value = name;
    document.getElementById('frm-form-nom').value = name;
    document.getElementById('frm-form-phone').value = phone || '';
    document.getElementById('frm-form-address').value = address || '';
    document.getElementById('frm-form-inn').value = inn || '';
    document.getElementById('firma-form-title').innerText = "Firmani tahrirlash";
    document.getElementById('firma-edit-form').style.display = 'block';
  },

  async saveFirmaItem() {
    const oldName = document.getElementById('frm-form-old-nom').value.trim();
    const name = document.getElementById('frm-form-nom').value.trim();
    const phone = document.getElementById('frm-form-phone').value.trim();
    const address = document.getElementById('frm-form-address').value.trim();
    const inn = document.getElementById('frm-form-inn').value.trim();

    if (!name) { alert("Firma nomi kiritilishi shart!"); return; }

    const res = await API.post('/api/settings/firms', { name, phone, address, inn, oldName });
    if (res.ok) {
       document.getElementById('firma-edit-form').style.display = 'none';
       App.loadData();
       setTimeout(() => this.renderFirmalarSearchResults(), 500);
    } else {
       alert("Xato: " + (res.error || "Ulanishda xato"));
    }
  },

  async deleteFirmaItem(name) {
    if (!confirm(`Haqiqatan ham "${name}" ni firmalardan o'chirmoqchimisiz?`)) return;

    const res = await API.deleteFirm(name);
    if (res.ok) {
       App.loadData();
       setTimeout(() => this.renderFirmalarSearchResults(), 500);
    } else {
       alert("Xato: " + (res.error || "Ulanishda xato"));
    }
  },

  // ===== HISOB RAQAMLARI (SCHOTLAR) =====
  renderSchotlarList() {
    const list = document.getElementById('settings-schotlar-list');
    if (!list) return;
    const q = (document.getElementById('schot-search')?.value || '').toLowerCase().trim();
    let rows = App.data.schotlar || [];
    if (q) rows = rows.filter(s =>
      (s.nom || '').toLowerCase().includes(q) ||
      (s.inn || '').toLowerCase().includes(q) ||
      (s.schot || '').toLowerCase().includes(q)
    );
    if (!rows.length) {
      list.innerHTML = `<div class="empty-state-text" style="font-size:12px;text-align:center;color:var(--text-muted)">${q ? 'Topilmadi' : 'Hisob raqamlari yo\'q. Yuqoridagi ➕ tugmasi bilan qo\'shing.'}</div>`;
      return;
    }
    list.innerHTML = rows.map(s => `
      <div style="display:flex;align-items:center;gap:10px;padding:12px;background:var(--bg-card);border:1px solid var(--border);border-radius:8px">
        <div style="flex:1;min-width:0">
          <div style="font-weight:600;font-size:13px">${this._esc(s.nom)}${s.inn ? ` <span style="font-size:11px;color:var(--text-muted)">INN: ${this._esc(s.inn)}</span>` : ''}</div>
          <div style="font-size:11px;color:var(--text-muted)">${s.schot ? 'h/r: ' + this._esc(s.schot) : '—'}${s.bank ? ' | ' + this._esc(s.bank) : ''}${s.mfo ? ' | MFO: ' + this._esc(s.mfo) : ''}</div>
        </div>
        <button class="btn btn-sm btn-outline" style="padding:4px 8px;font-size:10px" onclick="Settings.editSchotItem('${this._esc(s.id)}')">✏️</button>
        <button class="btn btn-sm btn-outline" style="padding:4px 8px;font-size:10px;color:var(--red);border-color:var(--red)" onclick="Settings.deleteSchotItem('${this._esc(s.id)}')">🗑️</button>
      </div>
    `).join('');
  },

  _fillSchotForm(s) {
    s = s || {};
    document.getElementById('schot-form-id').value = s.id || '';
    document.getElementById('schot-form-nom').value = s.nom || '';
    document.getElementById('schot-form-inn').value = s.inn || '';
    document.getElementById('schot-form-schot').value = s.schot || '';
    document.getElementById('schot-form-mfo').value = s.mfo || '';
    document.getElementById('schot-form-bank').value = s.bank || '';
    document.getElementById('schot-form-manzil').value = s.manzil || '';
    document.getElementById('schot-form-izoh').value = s.izoh || '';
    document.getElementById('schot-form-title').innerText = s.id ? 'Hisobni tahrirlash' : "Hisob qo'shish";
    document.getElementById('schot-edit-form').style.display = 'block';
  },

  showAddSchot() { this._fillSchotForm(null); },

  editSchotItem(id) {
    const s = (App.data.schotlar || []).find(x => x.id === id);
    if (!s) { alert('Topilmadi'); return; }
    this._fillSchotForm(s);
  },

  async saveSchotItem() {
    const payload = {
      id: document.getElementById('schot-form-id').value.trim() || undefined,
      nom: document.getElementById('schot-form-nom').value.trim(),
      inn: document.getElementById('schot-form-inn').value.trim(),
      schot: document.getElementById('schot-form-schot').value.trim(),
      mfo: document.getElementById('schot-form-mfo').value.trim(),
      bank: document.getElementById('schot-form-bank').value.trim(),
      manzil: document.getElementById('schot-form-manzil').value.trim(),
      izoh: document.getElementById('schot-form-izoh').value.trim(),
    };
    if (!payload.nom) { alert('Hisob nomi kiritilishi shart!'); return; }
    const res = await API.post('/api/settings/schotlar', payload);
    if (res.ok) {
      document.getElementById('schot-edit-form').style.display = 'none';
      await App.loadData();
      this.renderSchotlarList();
    } else {
      alert('Xato: ' + (res.error || 'Ulanishda xato'));
    }
  },

  async deleteSchotItem(id) {
    const s = (App.data.schotlar || []).find(x => x.id === id);
    if (!confirm(`Haqiqatan ham "${s ? s.nom : id}" ni o'chirmoqchimisiz?`)) return;
    const res = await API.del('/api/settings/schotlar/' + encodeURIComponent(id));
    if (res.ok) {
      await App.loadData();
      this.renderSchotlarList();
    } else {
      alert('Xato: ' + (res.error || 'Ulanishda xato'));
    }
  },

  showImportFirma() {
    document.getElementById('firma-import-form').style.display = 'block';
    document.getElementById('firma-edit-form').style.display = 'none';
  },

  async importFirmalar() {
    const fileInput = document.getElementById('frm-import-file');
    if (!fileInput.files.length) { alert("Fayl tanlang!"); return; }

    const file = fileInput.files[0];
    const ext = file.name.split('.').pop().toLowerCase();

    if (ext === 'xlsx' || ext === 'xls') {
      // XLS/XLSX fayl
      const reader = new FileReader();
      reader.onload = async (e) => {
        try {
          const data = new Uint8Array(e.target.result);
          const workbook = XLSX.read(data, { type: 'array' });
          const firstSheet = workbook.Sheets[workbook.SheetNames[0]];
          const jsonData = XLSX.utils.sheet_to_json(firstSheet, { header: 1 });

          let imported = 0, errors = 0;

          // Skip header row (first row)
          for (let i = 1; i < jsonData.length; i++) {
            const row = jsonData[i];
            if (!row || !row[0]) continue;
            const name = String(row[0] || '').trim();
            if (!name) continue;

            const phone = String(row[1] || '').trim();
            const address = String(row[2] || '').trim();
            const inn = String(row[3] || '').trim();

            const res = await API.post('/api/settings/firms', { name, phone, address, inn });
            if (res.ok) imported++;
            else errors++;
          }

          alert(`Import tugadi! ${imported} ta firma qo'shildi, ${errors} ta xato.`);
          document.getElementById('firma-import-form').style.display = 'none';
          fileInput.value = '';
          App.loadData();
          setTimeout(() => this.renderFirmalarSearchResults(), 500);
        } catch (err) {
          alert("XLSX faylni o'qishda xato: " + err.message);
        }
      };
      reader.readAsArrayBuffer(file);
    } else {
      // CSV/TXT fayl
      const reader = new FileReader();
      reader.onload = async (e) => {
        const text = e.target.result;
        const lines = text.split('\n').filter(l => l.trim());
        let imported = 0;
        let errors = 0;

        for (const line of lines) {
          const parts = line.split(';').map(p => p.trim());
          if (parts.length >= 1 && parts[0]) {
            const name = parts[0];
            const phone = parts[1] || '';
            const address = parts[2] || '';
            const inn = parts[3] || '';

            const res = await API.post('/api/settings/firms', { name, phone, address, inn });
            if (res.ok) imported++;
            else errors++;
          }
        }

        alert(`Import yakunlandi: ${imported} ta qo'shildi${errors ? ', ' + errors + ' ta xato' : ''}`);
        App.loadData();
        setTimeout(() => this.renderFirmalarSearchResults(), 500);
        document.getElementById('firma-import-form').style.display = 'none';
      };
      reader.readAsText(file);
    }
  },

  // ===== MIN QOLDIQ =====
  renderMinStock() {
    const list = document.getElementById('min-stock-list');
    if (!list) return;
    const minStock = App.data.minStock || {};
    const q = Utils.computeQoldiq(App.data.jurnal || []);
    const products = Object.keys(q);

    list.innerHTML = products.length ? products.map(nom => {
      const limit = minStock[nom] || 5;
      const current = q[nom]?.qoldiq || 0;
      const isLow = current <= limit;
      return `
        <div style="display:flex;justify-content:space-between;align-items:center;background:${isLow?'rgba(239,68,68,0.1)':'rgba(30,41,59,0.5)'};padding:10px 14px;border-radius:var(--radius-sm);border:1px solid ${isLow?'rgba(239,68,68,0.3)':'transparent'}">
          <div>
            <span style="font-weight:500">${nom}</span>
            <span style="font-size:11px;color:${isLow?'var(--red)':'var(--text-muted)'};margin-left:8px">Qoldiq: ${Utils.formatNumber(current)}</span>
          </div>
          <div style="display:flex;align-items:center;gap:8px">
            <span style="font-size:10px;color:var(--text-muted)">Min:</span>
            <input type="number" value="${limit}" style="width:60px;padding:4px 8px;background:var(--bg-input);border:1px solid var(--border);border-radius:4px;color:var(--text);font-size:12px;outline:none"
              onchange="Settings.setMinStock('${nom.replace(/'/g,"\\'")}', this.value)">
          </div>
        </div>`;
    }).join('') : '<div style="color:var(--text-muted);text-align:center;padding:16px">Mahsulotlar yo\'q</div>';
  },

  async setMinStock(productName, minQty) {
    await API.post('/api/settings/min-stock', { productName, minQty: Number(minQty) });
    App.data.minStock[productName] = Number(minQty);
  },

  // ===== OBYEKT CONFIG MODAL =====
  ocCurrentObyekt: '',
  ocData: {},

  async openObyektConfig(name) {
    this.ocCurrentObyekt = name;
    this.ocPermCache = {};
    document.getElementById('oc-modal-title').textContent = name;
    document.getElementById('obyekt-config-modal-overlay').style.display = 'flex';
    document.getElementById('oc-save-msg').style.display = 'none';
    document.getElementById('oc-userperm-msg').style.display = 'none';

    // Config ni yuklash
    try {
      const res = await API.get('/api/settings/obyekt-config/' + encodeURIComponent(name));
      const cfg = res?.data || {};
      document.getElementById('oc-require-prorab').checked = cfg.require_prorab_approval !== false;
      const ocPto = document.getElementById('oc-require-pto');
      if (ocPto) ocPto.checked = !!cfg.require_pto_approval;
      // Tip
      const type = cfg.obyekt_type || 'quruvchi';
      const rQuruvchi = document.getElementById('oc-type-quruvchi');
      const rSotuvchi = document.getElementById('oc-type-sotuvchi');
      if (rQuruvchi) rQuruvchi.checked = type === 'quruvchi';
      if (rSotuvchi) rSotuvchi.checked = type === 'sotuvchi';
      this._ocToggleSotuvchiRates(type === 'sotuvchi');
      // Stavkalar
      if (document.getElementById('oc-markup')) document.getElementById('oc-markup').value = cfg.default_markup || 0;
      if (document.getElementById('oc-usluga')) document.getElementById('oc-usluga').value = cfg.default_usluga || 0;
      if (document.getElementById('oc-nds')) document.getElementById('oc-nds').value = cfg.default_nds || 0;
      // Tip o'zgarganda rates ko'rsatish
      [document.getElementById('oc-type-quruvchi'), document.getElementById('oc-type-sotuvchi')].forEach(r => {
        if (r) r.addEventListener('change', () => this._ocToggleSotuvchiRates(r.value === 'sotuvchi' && r.checked));
      });
      this.ocData = cfg;
      this._ocSetImagePreview((cfg.settings && cfg.settings.image) || '');
      const mz = document.getElementById('oc-manzil');
      if (mz) mz.value = (cfg.settings && cfg.settings.manzil) || '';
      const lu = document.getElementById('oc-location-url');
      if (lu) lu.value = (cfg.settings && cfg.settings.location_url) || '';
      // Bloklar va qavatlar
      const blocks = (cfg.settings && cfg.settings.blocks) ? cfg.settings.blocks : [];
      this.ocRenderBlocks(blocks);
      // Bog'langan hisob raqamlari
      this.ocRenderSchotlar();
    } catch (e) {
      document.getElementById('oc-require-prorab').checked = true;
      this.ocData = {};
      this._ocSetImagePreview('');
      const mz = document.getElementById('oc-manzil'); if (mz) mz.value = '';
      const lu = document.getElementById('oc-location-url'); if (lu) lu.value = '';
      this.ocRenderSchotlar();
    }

    await this.ocRenderUserPerms();
    this.ocSwitchTab('settings');
  },

  closeObyektConfig() {
    document.getElementById('obyekt-config-modal-overlay').style.display = 'none';
  },

  // ── Obyekt rasmi ──
  _ocSetImagePreview(img) {
    const prev = document.getElementById('oc-image-preview');
    const rmBtn = document.getElementById('oc-image-remove');
    const msg = document.getElementById('oc-image-msg');
    if (msg) msg.textContent = '';
    if (prev) prev.innerHTML = img ? `<img src="${img}" alt="">` : '🏢';
    if (rmBtn) rmBtn.style.display = img ? '' : 'none';
  },

  // Faylni canvas orqali kichraytirib base64 (JPEG) ga aylantiradi
  _resizeImage(file, maxSize, cb) {
    const reader = new FileReader();
    reader.onload = e => {
      const im = new Image();
      im.onload = () => {
        let w = im.width, h = im.height;
        if (w > h && w > maxSize) { h = Math.round(h * maxSize / w); w = maxSize; }
        else if (h > maxSize) { w = Math.round(w * maxSize / h); h = maxSize; }
        const cv = document.createElement('canvas');
        cv.width = w; cv.height = h;
        cv.getContext('2d').drawImage(im, 0, 0, w, h);
        cb(cv.toDataURL('image/jpeg', 0.82));
      };
      im.onerror = () => cb(null);
      im.src = e.target.result;
    };
    reader.onerror = () => cb(null);
    reader.readAsDataURL(file);
  },

  uploadObyektImage(input) {
    const file = input && input.files && input.files[0];
    if (!file) return;
    const name = this.ocCurrentObyekt;
    const msg = document.getElementById('oc-image-msg');
    if (msg) msg.textContent = '⏳ Yuklanmoqda...';
    this._resizeImage(file, 480, async (dataUrl) => {
      if (!dataUrl) { if (msg) msg.textContent = '❌ Rasm o\'qilmadi'; return; }
      try {
        const res = await API.put('/api/settings/obyekt-image/' + encodeURIComponent(name), { image: dataUrl });
        if (!res || res.ok === false) { if (msg) msg.textContent = '❌ ' + ((res && res.error) || 'Xato'); return; }
        this._ocSetImagePreview(dataUrl);
        if (msg) msg.textContent = '✅ Saqlandi';
        this._applyObyektImage(name, dataUrl);
      } catch (e) { if (msg) msg.textContent = '❌ ' + e.message; }
    });
    input.value = '';
  },

  async removeObyektImage() {
    const name = this.ocCurrentObyekt;
    if (!confirm('Obyekt rasmini o\'chirasizmi?')) return;
    const msg = document.getElementById('oc-image-msg');
    try {
      const res = await API.put('/api/settings/obyekt-image/' + encodeURIComponent(name), { image: '' });
      if (!res || res.ok === false) { if (msg) msg.textContent = '❌ ' + ((res && res.error) || 'Xato'); return; }
      this._ocSetImagePreview('');
      this._applyObyektImage(name, '');
    } catch (e) { if (msg) msg.textContent = '❌ ' + e.message; }
  },

  // Mahalliy App.data ni yangilab, ko'rinishlarni darhol yangilaydi
  _applyObyektImage(name, img) {
    if (!App.data.obyektImageMap) App.data.obyektImageMap = {};
    if (img) App.data.obyektImageMap[name] = img;
    else delete App.data.obyektImageMap[name];
    // ocData.settings ham sinxron — asosiy "Saqlash" rasmni o'chirmasligi uchun
    if (this.ocData) { if (!this.ocData.settings) this.ocData.settings = {}; this.ocData.settings.image = img || ''; }
    if (window.Dashboard && Dashboard.renderObyektlar) Dashboard.renderObyektlar();
  },

  ocSwitchTab(tab) {
    document.getElementById('oc-panel-settings').style.display = tab === 'settings' ? '' : 'none';
    document.getElementById('oc-panel-users').style.display = tab === 'users' ? '' : 'none';
    document.getElementById('oc-tab-settings').style.borderBottom = tab === 'settings' ? '2px solid var(--accent)' : '2px solid transparent';
    document.getElementById('oc-tab-users').style.borderBottom = tab === 'users' ? '2px solid var(--accent)' : '2px solid transparent';
  },

  _ocToggleSotuvchiRates(show) {
    const el = document.getElementById('oc-sotuvchi-rates');
    if (el) el.style.display = show ? '' : 'none';
    const qb = document.getElementById('oc-quruvchi-blocks');
    if (qb) qb.style.display = show ? 'none' : '';
  },

  ocRenderBlocks(blocks) {
    const tree = document.getElementById('oc-blocks-tree');
    if (!tree) return;
    if (!blocks || !blocks.length) {
      tree.innerHTML = '<div style="color:var(--text-muted);font-size:12px;margin-bottom:8px">Bloklar yo\'q — "📁 + Blok qo\'shish" tugmasini bosing</div>';
      return;
    }
    tree.innerHTML = blocks.map((blok, bi) => `
      <div style="background:var(--bg-secondary);border:1px solid var(--border);border-radius:6px;margin-bottom:6px;overflow:hidden">
        <div style="display:flex;align-items:center;gap:8px;padding:8px 10px">
          <span style="font-size:14px">📁</span>
          <span style="font-weight:600;font-size:13px;flex:1">${this._esc(blok.name)}</span>
          <button class="btn btn-sm btn-outline" style="padding:3px 7px;font-size:11px" onclick="Settings.ocShowAddEtaj(${bi})">+ Qavat</button>
          <button class="btn btn-sm btn-outline" style="padding:3px 7px;font-size:11px;color:var(--red);border-color:var(--red)" onclick="Settings.ocRemoveBlock(${bi})">✕</button>
        </div>
        <div style="padding:4px 10px 6px 28px">
          ${(blok.etajlar || []).map((etaj, ei) => `
            <div style="display:flex;align-items:center;gap:6px;padding:4px 0;border-bottom:1px solid var(--border)">
              <span style="font-size:12px">📄</span>
              <span style="font-size:12px;flex:1">${this._esc(etaj)}</span>
              <button style="padding:2px 6px;font-size:10px;color:var(--red);background:transparent;border:none;cursor:pointer" onclick="Settings.ocRemoveEtaj(${bi},${ei})">✕</button>
            </div>
          `).join('')}
          <div id="oc-add-etaj-form-${bi}" style="display:none;margin-top:6px">
            <div style="display:flex;gap:4px">
              <input class="f-input" id="oc-new-etaj-${bi}" placeholder="Qavat nomi (masalan: 1-qavat)..." style="margin-bottom:0;font-size:12px;flex:1">
              <button class="btn btn-sm btn-primary" style="font-size:11px;padding:4px 8px" onclick="Settings.ocAddEtaj(${bi})">✓</button>
              <button class="btn btn-sm btn-outline" style="font-size:11px;padding:4px 8px" onclick="document.getElementById('oc-add-etaj-form-${bi}').style.display='none'">✕</button>
            </div>
          </div>
        </div>
      </div>
    `).join('');
  },

  // Obyektga bog'langan hisob raqamlari — checkbox + asosiy (radio)
  ocRenderSchotlar() {
    const wrap = document.getElementById('oc-schotlar-wrap');
    if (!wrap) return;
    const all = App.data.schotlar || [];
    if (!all.length) {
      wrap.innerHTML = '<div style="color:var(--text-muted);font-size:12px">Hisob raqamlari yo\'q. Pastdagi havola orqali qo\'shing.</div>';
      return;
    }
    const s = (this.ocData && this.ocData.settings) ? this.ocData.settings : {};
    const linked = Array.isArray(s.schotlar) ? s.schotlar : [];
    let asosiy = s.asosiy_schot || '';
    wrap.innerHTML = all.map(sc => {
      const checked = linked.includes(sc.id);
      return `
      <div style="display:flex;align-items:center;gap:8px;padding:8px 10px;background:var(--bg-secondary);border:1px solid var(--border);border-radius:6px;margin-bottom:6px">
        <input type="checkbox" class="oc-schot-cb" value="${this._esc(sc.id)}" ${checked ? 'checked' : ''} onchange="Settings.ocSchotChanged()" style="width:18px;height:18px;cursor:pointer">
        <div style="flex:1;min-width:0">
          <div style="font-size:13px;font-weight:600">${this._esc(sc.nom)}${sc.inn ? ` <span style="font-size:11px;color:var(--text-muted)">INN: ${this._esc(sc.inn)}</span>` : ''}</div>
          <div style="font-size:11px;color:var(--text-muted)">${sc.schot ? 'h/r: ' + this._esc(sc.schot) : ''}${sc.bank ? ' | ' + this._esc(sc.bank) : ''}</div>
        </div>
        <label style="display:flex;align-items:center;gap:4px;font-size:11px;cursor:pointer;${checked ? '' : 'opacity:0.4'}">
          <input type="radio" name="oc-asosiy-schot" class="oc-schot-radio" value="${this._esc(sc.id)}" ${asosiy === sc.id ? 'checked' : ''} ${checked ? '' : 'disabled'} style="cursor:pointer"> ⭐ asosiy
        </label>
      </div>`;
    }).join('');
  },

  // Checkbox o'zgarganda: belgilanmaganlarning radio'sini o'chirish, asosiy yo'q bo'lsa birinchisini tanlash
  ocSchotChanged() {
    const wrap = document.getElementById('oc-schotlar-wrap');
    if (!wrap) return;
    const checkedIds = Array.from(wrap.querySelectorAll('.oc-schot-cb:checked')).map(c => c.value);
    wrap.querySelectorAll('.oc-schot-radio').forEach(r => {
      const on = checkedIds.includes(r.value);
      r.disabled = !on;
      const label = r.closest('label');
      if (label) label.style.opacity = on ? '1' : '0.4';
      if (!on) r.checked = false;
    });
    // Asosiy tanlanmagan bo'lsa — birinchi belgilanganni asosiy qilamiz
    if (checkedIds.length && !wrap.querySelector('.oc-schot-radio:checked')) {
      const first = wrap.querySelector(`.oc-schot-radio[value="${CSS.escape(checkedIds[0])}"]`);
      if (first) first.checked = true;
    }
  },

  ocShowAddEtaj(blockIndex) {
    const form = document.getElementById('oc-add-etaj-form-' + blockIndex);
    if (form) { form.style.display = ''; const inp = document.getElementById('oc-new-etaj-' + blockIndex); if (inp) inp.focus(); }
  },

  ocAddBlock() {
    const input = document.getElementById('oc-new-block-name');
    const name = (input && input.value.trim()) || '';
    if (!name) { alert('Blok nomi kiriting!'); return; }
    if (!this.ocData.settings) this.ocData.settings = {};
    if (!this.ocData.settings.blocks) this.ocData.settings.blocks = [];
    if (this.ocData.settings.blocks.find(b => b.name === name)) { alert('Bu nom allaqachon mavjud!'); return; }
    this.ocData.settings.blocks.push({ name, etajlar: ['Fasad'] });
    if (input) input.value = '';
    document.getElementById('oc-add-block-form').style.display = 'none';
    this.ocRenderBlocks(this.ocData.settings.blocks);
  },

  ocRemoveBlock(blockIndex) {
    if (!confirm('Blokni o\'chirmoqchimisiz?')) return;
    if (!this.ocData.settings || !this.ocData.settings.blocks) return;
    this.ocData.settings.blocks.splice(blockIndex, 1);
    this.ocRenderBlocks(this.ocData.settings.blocks);
  },

  ocAddEtaj(blockIndex) {
    const input = document.getElementById('oc-new-etaj-' + blockIndex);
    const name = (input && input.value.trim()) || '';
    if (!name) { alert('Qavat nomi kiriting!'); return; }
    if (!this.ocData.settings || !this.ocData.settings.blocks || !this.ocData.settings.blocks[blockIndex]) return;
    const blok = this.ocData.settings.blocks[blockIndex];
    if (!blok.etajlar) blok.etajlar = [];
    if (blok.etajlar.includes(name)) { alert('Bu qavat allaqachon mavjud!'); return; }
    blok.etajlar.push(name);
    this.ocRenderBlocks(this.ocData.settings.blocks);
  },

  ocRemoveEtaj(blockIndex, etajIndex) {
    if (!this.ocData.settings || !this.ocData.settings.blocks || !this.ocData.settings.blocks[blockIndex]) return;
    this.ocData.settings.blocks[blockIndex].etajlar.splice(etajIndex, 1);
    this.ocRenderBlocks(this.ocData.settings.blocks);
  },

  async saveObyektConfig() {
    const name = this.ocCurrentObyekt;
    if (!name) return;
    const require_prorab_approval = document.getElementById('oc-require-prorab').checked;
    const require_pto_approval = !!(document.getElementById('oc-require-pto')?.checked);
    const obyekt_type = document.getElementById('oc-type-sotuvchi')?.checked ? 'sotuvchi' : 'quruvchi';
    const default_markup = parseFloat(document.getElementById('oc-markup')?.value || 0) || 0;
    const default_usluga = parseFloat(document.getElementById('oc-usluga')?.value || 0) || 0;
    const default_nds = parseFloat(document.getElementById('oc-nds')?.value || 0) || 0;
    // Bog'langan hisob raqamlari (schotlar) — settings ichiga yoziladi
    const wrap = document.getElementById('oc-schotlar-wrap');
    if (wrap) {
      const linked = Array.from(wrap.querySelectorAll('.oc-schot-cb:checked')).map(c => c.value);
      let asosiy = wrap.querySelector('.oc-schot-radio:checked')?.value || '';
      if (linked.length && (!asosiy || !linked.includes(asosiy))) asosiy = linked[0];
      if (!linked.length) asosiy = '';
      if (!this.ocData.settings) this.ocData.settings = {};
      this.ocData.settings.schotlar = linked;
      this.ocData.settings.asosiy_schot = asosiy;
    }
    // Manzil va lokatsiya URL
    if (!this.ocData.settings) this.ocData.settings = {};
    this.ocData.settings.manzil = (document.getElementById('oc-manzil')?.value || '').trim();
    this.ocData.settings.location_url = (document.getElementById('oc-location-url')?.value || '').trim();
    try {
      const res = await API.put('/api/settings/obyekt-config/' + encodeURIComponent(name), {
        require_prorab_approval,
        require_pto_approval,
        obyekt_type,
        default_markup,
        default_usluga,
        default_nds,
        settings: this.ocData.settings || {}
      });
      const msg = document.getElementById('oc-save-msg');
      if (res.ok) {
        // Zayavka formasi uchun obyekt→schot xaritasini darhol yangilash
        const s = this.ocData.settings || {};
        if (!App.data.obyektSchotMap) App.data.obyektSchotMap = {};
        if ((Array.isArray(s.schotlar) && s.schotlar.length) || s.asosiy_schot) {
          App.data.obyektSchotMap[name] = { schotlar: s.schotlar || [], asosiy_schot: s.asosiy_schot || '' };
        } else {
          delete App.data.obyektSchotMap[name];
        }
        // Manzil/lokatsiya xaritasini darhol yangilash (zayavka uchun)
        if (!App.data.obyektLocMap) App.data.obyektLocMap = {};
        if (s.manzil || s.location_url) {
          App.data.obyektLocMap[name] = { manzil: s.manzil || '', location_url: s.location_url || '' };
        } else {
          delete App.data.obyektLocMap[name];
        }
        msg.textContent = '✅ Saqlandi';
        msg.style.color = 'var(--green)';
        msg.style.display = 'block';
        setTimeout(() => msg.style.display = 'none', 3000);
      } else {
        msg.textContent = '❌ ' + (res.error || 'Xato');
        msg.style.color = 'var(--red)';
        msg.style.display = 'block';
      }
    } catch (e) {
      alert('Xato: ' + e.message);
    }
  },

  // Ruxsat katalogi (backend ruxsat.js bilan mos)
  PERM_CATALOG: [
    { key:'dashboard', label:'📊 Dashboard', acts:['view'] },
    { key:'ombor', label:'📦 Ombor (Kirim/Chiqim/Transfer)', acts:['view','create','edit','delete'],
      covers: {
        view:   ['kirim_view','chiqim_view','transfer_view'],
        create: ['kirim_create','chiqim_create','transfer_create'],
        edit:   ['kirim_edit','chiqim_edit'],
        delete: ['kirim_delete','chiqim_delete']
      }
    },
    { key:'abyom',     label:'📋 Abyom',     acts:['view','approve'] },
    { key:'kassa',     label:'💰 Kassa',     acts:['view','pay'] },
    { key:'ishhaqi',   label:'💵 Ish haqi',  acts:['view','create','edit'] },
    { key:'jurnal',    label:'📜 Jurnal',    acts:['view','edit','delete'] },
    { key:'qoldiq',    label:'📦 Qoldiq',    acts:['view'] },
    { key:'hisobot',   label:'📈 Hisobot',   acts:['view'] },
    { key:'charts',    label:'🎯 Chartlar',  acts:['view'] },
    { key:'zayavka',   label:'📋 Zayavka',   acts:['view','create','assign'] },
    { key:'sotuv',     label:'🛒 Sotuv',     acts:['view','create'] },
    { key:'inventar',  label:'📝 Inventar',  acts:['view','create'] },
    { key:'bank',      label:'🏦 Bank',      acts:['view','edit'] },
    { key:'moliya',    label:'💰 Moliya',    acts:['view','edit'] },
    { key:'katalog',   label:'📚 Katalog',   acts:['view','create','edit','delete'] },
    { key:'firma',     label:'🏢 Firma',     acts:['view','create','edit','delete'] },
    { key:'abyomchi',  label:'👷 Abyomchi',  acts:['view','create','edit','delete'] },
    { key:'pto',       label:'🔬 PTO',       acts:['view','create','edit','delete','approve'] },
    { key:'zadanya',   label:'📅 Zadanyalar', acts:['view','create','edit','delete','comment'] },
    { key:'tolov',     label:'💸 To\'lov rejasi', acts:['view','plan','pay','edit'],
      covers: {
        view: ['tolov_view'],
        plan: ['tolov_plan'],
        pay:  ['tolov_pay'],
        edit: ['tolov_edit']
      }
    },
  ],
  PERM_ACT_LABELS: { view:'Ko\'rish', create:'Kiritish', edit:'Tahrirlash', delete:'O\'chirish', approve:'Tasdiqlash', pay:'To\'lov', assign:'Biriktirish', comment:'Izoh', plan:'Reja' },

  ocRenderUserPerms() {
    const name = this.ocCurrentObyekt;
    const wrap = document.getElementById('oc-user-perms-wrap');
    const sel = document.getElementById('oc-perm-user');
    if (!wrap || !sel) return;

    const users = App.data.users || {};
    const userArr = Object.entries(users)
      .filter(([login, d]) => d.role !== 'owner')
      .sort((a, b) => a[0].localeCompare(b[0]));

    // Foydalanuvchi selectini to'ldirish (tanlovni saqlab)
    const cur = sel.value || (userArr[0] && userArr[0][0]) || '';
    sel.innerHTML = userArr.map(([login, d]) =>
      `<option value="${login}" ${login===cur?'selected':''}>${login}${d.role && d.role!=='user'?' ('+d.role+')':''}</option>`).join('');
    const login = sel.value;
    if (!login) { wrap.innerHTML = '<div style="color:var(--text-muted);font-size:13px">Foydalanuvchi yo\'q</div>'; return; }

    const data = users[login] || {};
    const perms = (data.obyekt_permissions || {})[name] || {};
    // ocPermCache dan joriy o'zgarishlarni ham hisobga olamiz
    const cache = (this.ocPermCache && this.ocPermCache[login]) || {};
    // Obyekt hali aniq sozlanmagan bo'lsa, rol standartlari avtomatik BELGILANGAN ko'rinadi.
    // Aniq sozlangan bo'lsa (saqlangan) — faqat saqlangan holat ko'rsatiladi.
    const configured = perms.__configured === true
      || Object.keys(perms).some(k => k !== '__configured' && perms[k] === true);
    const roleDefs = (typeof App !== 'undefined' && App._roleDefaults) ? App._roleDefaults(data.role) : [];
    const defOn = (key) => !configured && roleDefs.includes(key);
    // covers bo'lsa, qoplangan kalitlardan birortasi true bo'lsa — on hisoblanadi
    const isOn = (k, sec, a) => {
      if (sec && sec.covers && sec.covers[a]) {
        return sec.covers[a].some(ck => (ck in cache) ? cache[ck] : (perms[ck] === true || defOn(ck)));
      }
      return (k in cache) ? cache[k] : (perms[k] === true || defOn(k));
    };

    wrap.innerHTML = `
      <div style="background:var(--bg-card);border:1px solid var(--border);border-radius:8px;overflow:hidden">
        ${this.PERM_CATALOG.map(sec => `
          <div style="display:flex;align-items:center;gap:10px;padding:8px 12px;border-bottom:1px solid var(--border);flex-wrap:wrap">
            <div style="min-width:150px;font-size:13px;font-weight:600">${sec.label}</div>
            <div style="display:flex;gap:14px;flex-wrap:wrap">
              ${sec.acts.map(a => {
                const k = sec.key + '_' + a;
                const on = isOn(k, sec, a);
                return `<label style="display:flex;align-items:center;gap:4px;font-size:12px;cursor:pointer;color:var(--text-secondary)">
                  <input type="checkbox" ${on?'checked':''} style="width:15px;height:15px;cursor:pointer"
                    onchange="Settings.ocTogglePerm('${login}','${k}',this.checked,'${sec.key}','${a}')">
                  ${this.PERM_ACT_LABELS[a] || a}
                </label>`;
              }).join('')}
            </div>
          </div>
        `).join('')}
      </div>`;
  },

  ocPermCache: {},

  ocTogglePerm(login, perm, checked, secKey, act) {
    if (!this.ocPermCache[login]) this.ocPermCache[login] = {};
    // Agar bu "covers" bo'lgan bo'lim bo'lsa, qoplangan kalitlarni ham yangilash
    if (secKey && act) {
      const sec = this.PERM_CATALOG.find(s => s.key === secKey);
      if (sec && sec.covers && sec.covers[act]) {
        sec.covers[act].forEach(ck => { this.ocPermCache[login][ck] = checked; });
      } else {
        this.ocPermCache[login][perm] = checked;
      }
    } else {
      this.ocPermCache[login][perm] = checked;
    }
    const msgEl = document.getElementById('oc-userperm-msg');
    if (msgEl) {
      msgEl.textContent = '⚡ O\'zgarishlar kiritildi. "Ruxsatlarni saqlash" tugmasini bosing.';
      msgEl.style.color = 'var(--accent)';
      msgEl.style.display = 'block';
    }
  },

  // Foydalanuvchi+obyekt uchun ko'rinayotgan TO'LIQ effektiv ruxsat to'plamini hisoblaydi
  // (cache > saqlangan perm > rol standarti[agar obyekt aniq sozlanmagan bo'lsa]).
  _effectivePerms(login, name) {
    const data = (App.data.users || {})[login] || {};
    const perms = (data.obyekt_permissions || {})[name] || {};
    const cache = (this.ocPermCache && this.ocPermCache[login]) || {};
    const configured = perms.__configured === true
      || Object.keys(perms).some(k => k !== '__configured' && perms[k] === true);
    const roleDefs = (typeof App !== 'undefined' && App._roleDefaults) ? App._roleDefaults(data.role) : [];
    const full = {};
    for (const sec of this.PERM_CATALOG) {
      for (const a of sec.acts) {
        const keys = (sec.covers && sec.covers[a]) ? sec.covers[a] : [sec.key + '_' + a];
        for (const ck of keys) {
          const on = (ck in cache) ? cache[ck]
            : (perms[ck] === true || (!configured && roleDefs.includes(ck)));
          if (on) full[ck] = true;
        }
      }
    }
    return full;
  },

  async saveUserPerms() {
    const name = this.ocCurrentObyekt;
    if (!name) return;
    const entries = Object.entries(this.ocPermCache);
    if (!entries.length) {
      document.getElementById('oc-userperm-msg').textContent = '✅ O\'zgarish yo\'q';
      document.getElementById('oc-userperm-msg').style.display = 'block';
      setTimeout(() => document.getElementById('oc-userperm-msg').style.display = 'none', 2000);
      return;
    }

    let ok = 0, err = 0;
    for (const [login] of entries) {
      // Ko'rinayotgan to'liq effektiv holatni saqlaymiz (standartlar + admin o'zgarishlari),
      // shunda obyekt sozlamasi hokim bo'ladi va bitta katakni olib tashlash hammasini buzmaydi
      const full = this._effectivePerms(login, name);
      try {
        const res = await API.put('/api/settings/user-perms', { login, obyekt: name, perms: full });
        if (res.ok) ok++; else err++;
      } catch (e) { err++; }
    }

    this.ocPermCache = {};
    const msg = document.getElementById('oc-userperm-msg');
    if (err === 0) {
      msg.textContent = `✅ ${ok} foydalanuvchi uchun ruxsatlar saqlandi`;
      msg.style.color = 'var(--green)';
    } else {
      msg.textContent = `✅ ${ok} saqlandi, ${err} xato`;
      msg.style.color = 'var(--red)';
    }
    msg.style.display = 'block';
    setTimeout(() => msg.style.display = 'none', 3000);
    App.loadData();
  },

  // ===== HUB NAVIGATION =====
  showSubPage(page) {
    // Hub ni yashirish
    const hub = document.getElementById('settings-view-hub');
    if (hub) hub.style.display = 'none';
    // Barcha sub-page larni yashirish
    document.querySelectorAll('[id^="settings-view-"]').forEach(el => {
      if (el.id !== 'settings-view-hub') el.style.display = 'none';
    });
    // Tanlangan sub-page ni ko'rsatish
    const target = document.getElementById('settings-view-' + page);
    if (target) {
      target.style.display = 'block';
      target.style.animation = 'fadeInUp 0.3s ease forwards';
    }
    // Sub-page specific renders
    if (page === 'obyektlar') this.renderObyektlar();
    if (page === 'omborlar') this.renderOmborlar();
    if (page === 'katalog') this.renderKatalogSearchResults();
    if (page === 'firmalar') this.renderFirmalarSearchResults();
    if (page === 'schotlar') this.renderSchotlarList();
    if (page === 'telegram-upload') this.renderTelegramUploadSettings();
    if (page === 'storage') this.renderStorage();
    if (page === 'kassir') this.renderKassirSettings();
    if (page === 'pto') this.renderPtoSettings();
  },

  // ===== MAHSULOT QR KODLARI (Katalog ichida) =====
  // Bitta mahsulot uchun QR yorliq (katalog qatoridagi "QR" tugmasi)
  qrPrintOneByNom(nom) {
    const katalog = App.data.katalog || [];
    const item = katalog.find(k => k.nom === nom);
    if (!item) { alert('Mahsulot topilmadi'); return; }
    this._qrPrintLabels([item]);
  },

  // "QR — A4 chop" tugmasi: obyekt bo'yicha filtrlash modalini ochadi
  qrPrintKatalogAll() {
    const katalog = App.data.katalog || [];
    if (!katalog.length) { alert('Katalog bo\'sh'); return; }
    this.openQrPrintModal();
  },

  // ===== QR CHOP MODALI (obyekt bo'yicha filtr) =====
  _qrModalObyekt: '',

  // Barcha obyektlar ro'yxatini ishonchli yig'ish
  _allObyektlar() {
    let all = App.data.allObyektlar || App.data.obyektlar || [];
    if (typeof all === 'string') all = all.split(',').map(s => s.trim());
    if (Array.isArray(all)) {
      all = all.flatMap(o => (typeof o === 'string' && o.includes(',')) ? o.split(',').map(x => x.trim()) : o);
    }
    return Array.from(new Set(all)).filter(o => o && o !== 'Barchasi');
  },

  openQrPrintModal() {
    let overlay = document.getElementById('qr-print-modal-overlay');
    if (!overlay) {
      overlay = document.createElement('div');
      overlay.id = 'qr-print-modal-overlay';
      overlay.style.cssText = 'display:none;position:fixed;inset:0;background:rgba(0,0,0,0.85);z-index:9999;justify-content:center;align-items:center;padding:20px';
      overlay.onclick = (e) => { if (e.target === overlay) Settings.closeQrPrintModal(); };
      overlay.innerHTML = `
        <div class="card" style="max-width:520px;width:100%;max-height:88vh;display:flex;flex-direction:column;overflow:hidden">
          <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:14px">
            <div class="card-title" style="margin:0">🏷️ QR — A4 chop etish</div>
            <button class="btn btn-sm btn-outline" style="padding:4px 10px" onclick="Settings.closeQrPrintModal()">✕</button>
          </div>
          <div class="f-label" style="margin-bottom:6px">Obyektni tanlang</div>
          <select class="f-input" id="qr-modal-obyekt" style="margin-bottom:12px" onchange="Settings._qrModalObyekt=this.value;Settings._renderQrModalList()"></select>
          <div style="font-size:12px;color:var(--text-muted);margin-bottom:8px">
            Tanlangan obyektda qoldiqda bor mahsulotlar:
            <span id="qr-modal-count" style="color:var(--accent-light);font-weight:600"></span>
          </div>
          <div id="qr-modal-list" style="flex:1;overflow-y:auto;border:1px solid var(--border);border-radius:8px;padding:8px;background:var(--bg-secondary);min-height:120px"></div>
          <div style="display:flex;gap:8px;margin-top:14px">
            <button class="btn btn-outline btn-sm" style="flex:1" onclick="Settings.closeQrPrintModal()">Bekor qilish</button>
            <button class="btn btn-green btn-sm" style="flex:2" onclick="Settings.qrPrintFiltered()">🖨️ Chop etish</button>
          </div>
        </div>`;
      document.body.appendChild(overlay);
    }
    // Obyekt dropdownni to'ldirish
    const sel = overlay.querySelector('#qr-modal-obyekt');
    const obyektlar = this._allObyektlar();
    sel.innerHTML = obyektlar.map(o => `<option value="${this._esc(o)}">${this._esc(o)}</option>`).join('');
    this._qrModalObyekt = (this._qrModalObyekt && obyektlar.includes(this._qrModalObyekt)) ? this._qrModalObyekt : (obyektlar[0] || '');
    sel.value = this._qrModalObyekt;
    overlay.style.display = 'flex';
    this._renderQrModalList();
  },

  closeQrPrintModal() {
    const overlay = document.getElementById('qr-print-modal-overlay');
    if (overlay) overlay.style.display = 'none';
  },

  // Tanlangan obyektda qoldiqda bor mahsulotlarni hisoblab, katalog bilan moslashtiradi
  _qrModalFilteredItems() {
    const obyekt = this._qrModalObyekt;
    const katalog = App.data.katalog || [];
    if (!obyekt) return [];
    const q = Utils.computeQoldiq(App.data.jurnal || [], obyekt);
    return katalog.filter(k => (q[k.nom]?.qoldiq || 0) > 0);
  },

  _renderQrModalList() {
    const list = document.getElementById('qr-modal-list');
    const countEl = document.getElementById('qr-modal-count');
    if (!list) return;
    const items = this._qrModalFilteredItems();
    if (countEl) countEl.textContent = items.length + ' ta';
    if (!items.length) {
      list.innerHTML = '<div style="font-size:12px;text-align:center;color:var(--text-muted);padding:16px">Bu obyektda qoldiqda mahsulot yo\'q</div>';
      return;
    }
    const q = Utils.computeQoldiq(App.data.jurnal || [], this._qrModalObyekt);
    list.innerHTML = items.map(k => `
      <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;padding:6px 4px;border-bottom:1px solid var(--border)">
        <span style="font-size:13px">${this._esc(k.nom)}</span>
        <span style="font-size:12px;color:var(--accent);white-space:nowrap">${Utils.formatNumber(q[k.nom]?.qoldiq || 0)} ${this._esc(k.olv || '')}</span>
      </div>`).join('');
  },

  qrPrintFiltered() {
    const items = this._qrModalFilteredItems();
    if (!items.length) { alert('Bu obyektda chop etish uchun mahsulot yo\'q'); return; }
    this.closeQrPrintModal();
    this._qrPrintLabels(items);
  },

  _qrPrintLabels(items) {
    const QR_SIZE = 320; // sifat uchun yuqori piksel, 48mm ga siqiladi
    const labelHtml = items.map(p => {
      const pid = p.id != null && p.id !== '' ? p.id : p.nom;
      const text = encodeURIComponent('PRD:' + pid);
      return `<div class="label">
          <img src="/api/qr?text=${text}&size=${QR_SIZE}" alt="QR">
          <div class="name">${this._esc(p.nom)}</div>
        </div>`;
    });
    // Har 12 tadan alohida A4 sahifa (butun varaq: 3×4)
    let sheets = '';
    for (let i = 0; i < labelHtml.length; i += 12) {
      sheets += `<div class="sheet"><div class="grid">${labelHtml.slice(i, i + 12).join('')}</div></div>`;
    }

    const html = `<!DOCTYPE html><html lang="uz"><head><meta charset="UTF-8"><title>QR yorliqlar</title>
      <style>
        @page { size: A4 portrait; margin: 8mm; }
        * { box-sizing: border-box; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
        body { margin: 0; font-family: 'Inter', Arial, sans-serif; background: #fff; color: #000; }
        .sheet { width: 194mm; page-break-after: always; }
        .sheet:last-child { page-break-after: auto; }
        .grid {
          display: grid;
          grid-template-columns: repeat(3, 62mm);
          grid-template-rows: repeat(4, 69mm);
          gap: 3mm;
          height: 281mm; /* butun A4 varaq */
        }
        .label {
          width: 62mm; height: 69mm;
          border: 0.3mm dashed #bbb; /* kesish chizig'i */
          display: flex; flex-direction: column;
          align-items: center; justify-content: center;
          padding: 3mm; overflow: hidden;
        }
        .label img { width: 48mm; height: 48mm; image-rendering: pixelated; }
        .label .name {
          margin-top: 3mm; font-size: 10pt; font-weight: 600;
          text-align: center; line-height: 1.2;
          width: 100%; word-break: break-word;
          display: -webkit-box; -webkit-line-clamp: 3; -webkit-box-orient: vertical; overflow: hidden;
        }
        @media screen { body { padding: 16px; background: #525659; } .sheet { background: #fff; margin: 0 auto 16px; padding: 8mm; box-shadow: 0 2px 12px rgba(0,0,0,0.4); } }
      </style></head>
      <body>${sheets}
        <script>
          window.onload = function(){ setTimeout(function(){ window.print(); }, 400); };
          window.onafterprint = function(){ window.close(); };
        <\/script>
      </body></html>`;

    const w = window.open('', '_blank');
    if (!w) { alert('Chop oynasini ochib bo\'lmadi. Brauzer popup ruxsatini tekshiring.'); return; }
    w.document.open();
    w.document.write(html);
    w.document.close();
  },

  // Tanlangan mahsulotlar QR yorliqlarini bitta PNG rasmga jamlab ulashadi (Telegram va h.k.)
  // navigator.share mavjud bo'lsa ulashadi, bo'lmasa rasmni yuklab oladi.
  async _qrShareLabels(items, titleText) {
    if (!items || !items.length) { alert('Mahsulot tanlanmagan'); return; }
    const QR = 300, PAD = 24, NAME_H = 64;
    const COLS = Math.min(items.length, 3);
    const CELL_W = QR + PAD * 2, CELL_H = QR + PAD + NAME_H;
    const ROWS = Math.ceil(items.length / COLS);
    const W = COLS * CELL_W, H = ROWS * CELL_H + 16;
    const canvas = document.createElement('canvas');
    canvas.width = W; canvas.height = H;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, W, H);
    const loadImg = (src) => new Promise((resolve) => {
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.onload = () => resolve(img);
      img.onerror = () => resolve(null);
      img.src = src;
    });
    for (let i = 0; i < items.length; i++) {
      const p = items[i];
      const pid = (p.id != null && p.id !== '') ? p.id : p.nom;
      const img = await loadImg('/api/qr?text=' + encodeURIComponent('PRD:' + pid) + '&size=' + QR);
      const col = i % COLS, row = Math.floor(i / COLS);
      const x = col * CELL_W, y = row * CELL_H + 8;
      if (img) ctx.drawImage(img, x + PAD, y + PAD / 2, QR, QR);
      ctx.fillStyle = '#000';
      ctx.font = '600 18px Inter, Arial, sans-serif';
      ctx.textAlign = 'center';
      this._wrapText(ctx, String(p.nom || ''), x + CELL_W / 2, y + PAD / 2 + QR + 26, CELL_W - PAD * 2, 22, 2);
    }
    const blob = await new Promise(res => canvas.toBlob(res, 'image/png'));
    if (!blob) { alert('Rasm yaratib bo\'lmadi'); return; }
    const fname = 'QR-kodlar-' + (new Date().toISOString().slice(0, 10)) + '.png';
    const file = new File([blob], fname, { type: 'image/png' });
    try {
      if (navigator.share && navigator.canShare && navigator.canShare({ files: [file] })) {
        await navigator.share({ files: [file], title: titleText || 'Mahsulot QR kodlari' });
        return;
      }
    } catch (e) { if (e.name === 'AbortError') return; }
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = fname;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  },

  // Canvas matnini maxLines qatorgacha o'rab chizadi (oxirgi qatorni … bilan kesadi)
  _wrapText(ctx, text, cx, cy, maxW, lineH, maxLines) {
    const words = String(text).split(/\s+/);
    const lines = [];
    let cur = '';
    for (const w of words) {
      const test = cur ? cur + ' ' + w : w;
      if (ctx.measureText(test).width > maxW && cur) {
        lines.push(cur); cur = w;
        if (lines.length >= maxLines) break;
      } else { cur = test; }
    }
    if (cur && lines.length < maxLines) lines.push(cur);
    if (lines.length >= maxLines) {
      let last = lines[maxLines - 1];
      const joined = lines.join(' ');
      if (joined.replace(/\s+/g, ' ') !== words.join(' ').replace(/\s+/g, ' ')) {
        while (last.length && ctx.measureText(last + '…').width > maxW) last = last.slice(0, -1);
        lines[maxLines - 1] = last + '…';
      }
    }
    lines.forEach((ln, i) => ctx.fillText(ln, cx, cy + i * lineH));
  },

  renderKassirSettings() {
    const red  = localStorage.getItem('kassir_red_days')  || '10';
    const dark = localStorage.getItem('kassir_dark_days') || '15';
    const zRed  = localStorage.getItem('zayavka_red_days')  || '15';
    const zDark = localStorage.getItem('zayavka_dark_days') || '20';
    const el = document.getElementById('kassir-settings-content');
    if (!el) return;
    el.innerHTML = `
      <div class="card" style="margin-bottom:16px">
        <div class="card-title" style="margin-bottom:16px">⏰ Abyom muddati ranglash</div>
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:16px;margin-bottom:16px">
          <div>
            <div class="f-label" style="margin-bottom:6px">🔴 Qizil rang (kun)</div>
            <input class="f-input" id="kassir-red-days" type="number" min="1" max="365" value="${red}" placeholder="10">
            <div style="font-size:11px;color:var(--text-muted);margin-top:4px">Shu kundan keyin qizil bo'ladi</div>
          </div>
          <div>
            <div class="f-label" style="margin-bottom:6px">⚫ Qora rang (kun)</div>
            <input class="f-input" id="kassir-dark-days" type="number" min="1" max="365" value="${dark}" placeholder="15">
            <div style="font-size:11px;color:var(--text-muted);margin-top:4px">Shu kundan keyin qorayadi</div>
          </div>
        </div>
        <div style="display:flex;gap:12px;align-items:center;padding:12px;background:var(--bg-secondary);border-radius:10px;margin-bottom:16px">
          <div style="flex:1;font-size:13px;color:var(--text-muted)">Misol: <b style="color:#ef4444">${red} kun</b> o'tsa qizil, <b style="color:#374151">${dark} kun</b> o'tsa qora bo'ladi</div>
        </div>
        <button class="btn btn-green btn-sm" onclick="Settings.saveKassirSettings()">✅ SAQLASH</button>
        <span id="kassir-save-msg" style="display:none;margin-left:12px;font-size:13px;color:var(--green)"></span>
      </div>
      <div class="card" style="margin-bottom:16px">
        <div class="card-title" style="margin-bottom:16px">📋 Zayavka muddati ranglash</div>
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:16px;margin-bottom:16px">
          <div>
            <div class="f-label" style="margin-bottom:6px">🔴 Qizil rang (kun)</div>
            <input class="f-input" id="zayavka-red-days" type="number" min="1" max="365" value="${zRed}" placeholder="15">
            <div style="font-size:11px;color:var(--text-muted);margin-top:4px">Zayavka shu kundan keyin qizil bo'ladi</div>
          </div>
          <div>
            <div class="f-label" style="margin-bottom:6px">⚫ Qora rang (kun)</div>
            <input class="f-input" id="zayavka-dark-days" type="number" min="1" max="365" value="${zDark}" placeholder="20">
            <div style="font-size:11px;color:var(--text-muted);margin-top:4px">Zayavka shu kundan keyin qorayadi</div>
          </div>
        </div>
        <div style="display:flex;gap:12px;align-items:center;padding:12px;background:var(--bg-secondary);border-radius:10px;margin-bottom:16px">
          <div style="flex:1;font-size:13px;color:var(--text-muted)">Misol: <b style="color:#ef4444">${zRed} kun</b> o'tsa qizil, <b style="color:#374151">${zDark} kun</b> o'tsa qora bo'ladi</div>
        </div>
        <button class="btn btn-green btn-sm" onclick="Settings.saveKassirSettings()">✅ SAQLASH</button>
        <span id="zayavka-save-msg" style="display:none;margin-left:12px;font-size:13px;color:var(--green)"></span>
      </div>
      <div class="card">
        <div class="card-title" style="margin-bottom:12px">🔗 Kassir URL nusxalash</div>
        <div style="font-size:13px;color:var(--text-muted);margin-bottom:8px">Foydalanuvchilar (kassir rolidagi) uchun URL manzilar:</div>
        <div id="kassir-url-list" style="display:flex;flex-direction:column;gap:8px">
          <div style="font-size:12px;color:var(--text-muted)">⏳ Yuklanmoqda...</div>
        </div>
      </div>`;
    this._loadKassirUrls();
  },

  async _loadKassirUrls() {
    const box = document.getElementById('kassir-url-list');
    if (!box) return;
    try {
      const res = await API.get('/api/users');
      const users = res.ok ? Object.values(res.data || {}) : [];
      const kassirUsers = users.filter(u => ['kassir', 'skladchi', 'boshliq'].includes(u.role));
      if (!kassirUsers.length) { box.innerHTML = '<div style="font-size:12px;color:var(--text-muted)">Kassir rolidagi foydalanuvchi yo\'q</div>'; return; }
      box.innerHTML = kassirUsers.map(u => {
        const token = u.worker_token || '';
        const rolePath = u.role === 'boshliq' ? 'boshliq' : 'kassir';
        const url = token ? (location.origin + '/' + rolePath + '/' + token) : '—';
        return `<div style="display:flex;gap:8px;align-items:center;background:var(--bg-secondary);padding:8px 10px;border-radius:8px">
          <div style="flex:1;font-size:13px"><b>${u.login}</b> <span style="color:var(--text-muted);font-size:11px">(${u.role})</span><br><span style="font-size:11px;color:var(--text-muted);word-break:break-all">${url}</span></div>
          ${token ? `<button class="btn btn-outline btn-sm" style="white-space:nowrap;flex-shrink:0" onclick="navigator.clipboard.writeText('${url}').then(()=>alert('Nusxalandi!'))">📋 Nusxa</button>` : ''}
        </div>`;
      }).join('');
    } catch(e) { box.innerHTML = '<div style="font-size:12px;color:var(--text-muted)">Yuklab bo\'lmadi</div>'; }
  },

  saveKassirSettings() {
    const red  = parseInt(document.getElementById('kassir-red-days')?.value) || 10;
    const dark = parseInt(document.getElementById('kassir-dark-days')?.value) || 15;
    if (red >= dark) { alert('Abyom: Qizil kun qora kundan kichik bo\'lishi kerak!'); return; }
    const zRed  = parseInt(document.getElementById('zayavka-red-days')?.value) || 15;
    const zDark = parseInt(document.getElementById('zayavka-dark-days')?.value) || 20;
    if (zRed >= zDark) { alert('Zayavka: Qizil kun qora kundan kichik bo\'lishi kerak!'); return; }
    localStorage.setItem('kassir_red_days',  String(red));
    localStorage.setItem('kassir_dark_days', String(dark));
    localStorage.setItem('zayavka_red_days',  String(zRed));
    localStorage.setItem('zayavka_dark_days', String(zDark));
    const msg = document.getElementById('kassir-save-msg');
    if (msg) { msg.textContent = '✅ Saqlandi!'; msg.style.display = 'inline'; setTimeout(() => { msg.style.display = 'none'; }, 2500); }
    const zmsg = document.getElementById('zayavka-save-msg');
    if (zmsg) { zmsg.textContent = '✅ Saqlandi!'; zmsg.style.display = 'inline'; setTimeout(() => { zmsg.style.display = 'none'; }, 2500); }
  },

  // ===== O'LCHOV BIRLIKLAR =====
  _units: [],

  toggleOlchovBirliklar() {
    const panel = document.getElementById('olchov-birliklar-panel');
    if (!panel) return;
    if (panel.style.display === 'none') {
      panel.style.display = 'block';
      this.loadUnits();
    } else {
      panel.style.display = 'none';
    }
  },

  async loadUnits() {
    try {
      const res = await API.get('/api/settings');
      const raw = res?.data?.olchov_birliklar;
      this._units = raw ? JSON.parse(raw) : [];
    } catch(e) {
      this._units = [];
    }
    // App.data.units ga ham mavjud custom birliklarni qaytaramiz
    if (window.App) {
      const defaults = ['dona', 'kg', 'metr', 'qop', 'litr', 'quti', 'm²', 'm³'];
      App.data.units = Array.from(new Set([...defaults, ...this._units]));
      App._populateUnitsDatalist();
    }
    this.renderUnits();
  },

  renderUnits() {
    const list = document.getElementById('olchov-birliklar-list');
    if (!list) return;
    if (!this._units.length) {
      list.innerHTML = '<span style="font-size:12px;color:var(--text-muted)">Birliklar yo\'q. Yuqoridan qo\'shing.</span>';
      return;
    }
    list.innerHTML = this._units.map((u, i) => `
      <div style="display:inline-flex;align-items:center;gap:4px;background:var(--bg-card);border:1px solid var(--border);border-radius:20px;padding:4px 10px;font-size:12px">
        <span id="unit-text-${i}">${this._esc(u)}</span>
        <button onclick="Settings.editUnit(${i})" style="background:none;border:none;cursor:pointer;padding:0 2px;color:var(--text-muted);font-size:11px" title="Tahrirlash">✏️</button>
        <button onclick="Settings.deleteUnit(${i})" style="background:none;border:none;cursor:pointer;padding:0 2px;color:var(--red);font-size:11px" title="O'chirish">✕</button>
      </div>
    `).join('');
  },

  async addUnit() {
    const input = document.getElementById('new-unit-input');
    const val = (input && input.value.trim()) || '';
    if (!val) return;
    if (this._units.includes(val)) { alert('Bu birlik allaqachon mavjud!'); return; }
    this._units.push(val);
    await this._saveUnits();
    if (input) input.value = '';
    this.renderUnits();
  },

  editUnit(idx) {
    const u = this._units[idx];
    if (u == null) return;
    const newVal = prompt("O'lchov birligini tahrirlash:", u);
    if (!newVal || !newVal.trim()) return;
    this._units[idx] = newVal.trim();
    this._saveUnits();
    this.renderUnits();
  },

  async deleteUnit(idx) {
    if (!confirm(`"${this._units[idx]}" birligini o'chirmoqchimisiz?`)) return;
    this._units.splice(idx, 1);
    await this._saveUnits();
    this.renderUnits();
  },

  async _saveUnits() {
    await API.put('/api/settings', { olchov_birliklar: JSON.stringify(this._units) });
    if (window.App) await App.loadUnitsData();
  },

  // ===== XLS EXPORT =====
  exportKatalogXls() {
    if (typeof XLSX === 'undefined') { alert('XLSX kutubxonasi yuklanmagan!'); return; }
    const katalog = App.data.katalog || [];
    if (!katalog.length) { alert('Katalog bo\'sh!'); return; }
    const wb = XLSX.utils.book_new();
    const data = [["Mahsulot nomi", "O'lchov birligi", 'Kategoriya']].concat(
      katalog.map(k => [k.nom || '', k.olv || '', k.kategoriya || ''])
    );
    const ws = XLSX.utils.aoa_to_sheet(data);
    ws['!cols'] = [{ wch: 30 }, { wch: 15 }, { wch: 20 }];
    XLSX.utils.book_append_sheet(wb, ws, 'Katalog');
    XLSX.writeFile(wb, 'katalog.xlsx');
  },

  exportFirmalarXls() {
    if (typeof XLSX === 'undefined') { alert('XLSX kutubxonasi yuklanmagan!'); return; }
    const firms = App.data.firms || [];
    if (!firms.length) { alert('Firmalar ro\'yxati bo\'sh!'); return; }
    const wb = XLSX.utils.book_new();
    const data = [['Firma nomi', 'Telefon', 'Manzil', 'INN', 'Telegram']].concat(
      firms.map(f => [f.name || '', f.phone || '', f.address || '', f.inn || '', f.telegram || ''])
    );
    const ws = XLSX.utils.aoa_to_sheet(data);
    ws['!cols'] = [{ wch: 30 }, { wch: 18 }, { wch: 30 }, { wch: 15 }, { wch: 15 }];
    XLSX.utils.book_append_sheet(wb, ws, 'Firmalar');
    XLSX.writeFile(wb, 'firmalar.xlsx');
  },

  showHub() {
    // Barcha sub-page larni yashirish
    document.querySelectorAll('[id^="settings-view-"]').forEach(el => {
      if (el.id !== 'settings-view-hub') el.style.display = 'none';
    });
    // Hub ni ko'rsatish
    const hub = document.getElementById('settings-view-hub');
    if (hub) {
      hub.style.display = 'block';
      hub.style.animation = 'fadeIn 0.2s ease forwards';
    }
  },

  // ═════════ STORAGE (Xotira) ═════════
  _orphanSel: new Set(),

  async renderStorage() {
    this._orphanSel = new Set();
    await this.loadStorageUsage();
    await this.loadStorageOrphans();
  },

  async loadStorageUsage() {
    const res = await API.getStorageUsage();
    if (!res.ok) { alert('Xotira ma\'lumoti olinmadi: ' + (res.error || '')); return; }
    const d = res.data || {};
    const lbl = document.getElementById('storage-usage-label');
    const files = document.getElementById('storage-files-label');
    const bar = document.getElementById('storage-bar');
    const pct = document.getElementById('storage-percent-label');
    const quotaInput = document.getElementById('storage-quota-input');
    if (lbl) lbl.textContent = `Band: ${d.usedMb} MB / ${d.quotaGb} GB`;
    if (files) files.textContent = `${d.fileCount} ta fayl`;
    if (bar) {
      bar.style.width = (d.percent || 0) + '%';
      bar.style.background = d.percent >= 90 ? 'var(--red,#ef4444)' : (d.percent >= 70 ? '#f59e0b' : 'var(--green,#22c55e)');
    }
    if (pct) pct.textContent = `${d.percent}% band qilingan`;
    if (quotaInput && !quotaInput.value) quotaInput.value = d.quotaGb;
  },

  async saveStorageQuota() {
    const input = document.getElementById('storage-quota-input');
    const msg = document.getElementById('storage-quota-msg');
    const gb = Number(input && input.value);
    if (!isFinite(gb) || gb <= 0) { alert('Kvotani to\'g\'ri kiriting (GB)'); return; }
    const res = await API.setStorageQuota(gb);
    if (msg) {
      msg.style.display = 'inline';
      msg.textContent = res.ok ? '✅ Saqlandi' : ('❌ ' + (res.error || 'Xato'));
      msg.style.color = res.ok ? 'var(--green,#22c55e)' : 'var(--red,#ef4444)';
      setTimeout(() => { msg.style.display = 'none'; }, 3000);
    }
    if (res.ok) this.loadStorageUsage();
  },

  async loadStorageOrphans() {
    const grid = document.getElementById('storage-orphans-grid');
    const summary = document.getElementById('storage-orphans-summary');
    if (!grid) return;
    grid.innerHTML = '<div style="color:var(--text-muted);font-size:12px">Yuklanmoqda...</div>';
    const res = await API.getStorageOrphans();
    if (!res.ok) { grid.innerHTML = '<div style="color:var(--red)">Xato: ' + (res.error || '') + '</div>'; return; }
    const items = (res.data && res.data.items) || [];
    this._orphanSel = new Set();
    this._updateOrphanActions();
    if (summary) summary.textContent = items.length
      ? `${items.length} ta rasm — ${res.data.totalMb} MB (kirim bo'lgan, lekin o'chmay qolgan)`
      : 'Qolgan rasm yo\'q — hammasi toza ✅';
    if (!items.length) { grid.innerHTML = '<div style="color:var(--text-muted);font-size:12px">Qolgan rasm yo\'q ✅</div>'; return; }
    grid.innerHTML = items.map(o => {
      const mb = ((o.bytes || 0) / 1024 / 1024).toFixed(2);
      const u = o.url.replace(/'/g, '');
      return `<label style="position:relative;border:1px solid var(--border);border-radius:8px;overflow:hidden;cursor:pointer;display:block">
        <input type="checkbox" onchange="Settings.toggleOrphan('${u}', this.checked)"
          style="position:absolute;top:6px;left:6px;width:18px;height:18px;z-index:2;cursor:pointer">
        <img src="${u}" loading="lazy" style="width:100%;height:110px;object-fit:cover;display:block;background:var(--bg-input)">
        <div style="font-size:10px;color:var(--text-muted);padding:4px 6px;text-align:center">${mb} MB</div>
      </label>`;
    }).join('');
  },

  toggleOrphan(url, checked) {
    if (checked) this._orphanSel.add(url); else this._orphanSel.delete(url);
    this._updateOrphanActions();
  },

  _updateOrphanActions() {
    const box = document.getElementById('storage-orphans-actions');
    const cnt = document.getElementById('storage-selected-count');
    if (cnt) cnt.textContent = this._orphanSel.size;
    if (box) box.style.display = this._orphanSel.size ? 'block' : 'none';
  },

  async deleteStorageOrphans(all) {
    let urls = null;
    if (all) {
      if (!confirm('Barcha qolgan mahsulot rasmlarini o\'chirishni tasdiqlaysizmi?')) return;
    } else {
      if (!this._orphanSel.size) return;
      if (!confirm(`${this._orphanSel.size} ta rasmni o'chirishni tasdiqlaysizmi?`)) return;
      urls = Array.from(this._orphanSel);
    }
    const res = await API.deleteStorageOrphans(urls);
    if (!res.ok) { alert('O\'chirishda xato: ' + (res.error || '')); return; }
    await this.loadStorageUsage();
    await this.loadStorageOrphans();
  },

  async deleteNakladnoyOrphans() {
    if (!confirm('Bazada yo\'q nakladnoy rasmlarini o\'chirishni tasdiqlaysizmi?')) return;
    const res = await API.req('DELETE', '/api/storage/nakladnoy-orphans');
    if (!res.ok) { alert('Xato: ' + (res.error || '')); return; }
    alert(`${res.data.deleted} ta nakladnoy rasmi o\'chirildi.`);
    await this.loadStorageUsage();
  },

  // ─── Reset Data Modal ───────────────────────────────────────────
  showResetModal() {
    const overlay = document.getElementById('reset-data-modal-overlay');
    if (!overlay) return;
    // Steplarni reset qilish
    document.getElementById('reset-step-1').style.display = 'block';
    document.getElementById('reset-step-2').style.display = 'none';
    const input = document.getElementById('reset-confirm-input');
    if (input) input.value = '';
    const btn = document.getElementById('reset-confirm-btn');
    if (btn) { btn.disabled = true; btn.style.opacity = '0.5'; }
    const err = document.getElementById('reset-error-msg');
    if (err) err.style.display = 'none';
    overlay.style.display = 'flex';
  },

  closeResetModal() {
    const overlay = document.getElementById('reset-data-modal-overlay');
    if (overlay) overlay.style.display = 'none';
  },

  resetStep2() {
    document.getElementById('reset-step-1').style.display = 'none';
    document.getElementById('reset-step-2').style.display = 'block';
    setTimeout(() => {
      const input = document.getElementById('reset-confirm-input');
      if (input) input.focus();
    }, 50);
  },

  checkResetInput() {
    const input = document.getElementById('reset-confirm-input');
    const btn = document.getElementById('reset-confirm-btn');
    const err = document.getElementById('reset-error-msg');
    if (!input || !btn) return;
    const val = input.value.trim();
    const ok = val === 'TASDIQLASH';
    btn.disabled = !ok;
    btn.style.opacity = ok ? '1' : '0.5';
    if (err) err.style.display = (!ok && val.length > 0) ? 'block' : 'none';
  },

  async executeReset() {
    const btn = document.getElementById('reset-confirm-btn');
    if (btn) { btn.disabled = true; btn.textContent = '⏳ O\'chirilmoqda...'; }
    try {
      const res = await API.post('/api/settings/reset-data', { confirm: 'TASDIQLASH' });
      if (!res.ok) throw new Error(res.error || 'Xato');
      this.closeResetModal();
      App.showToast('✅ Ma\'lumotlar tozalandi. Sahifa yangilanmoqda...', 'success');
      setTimeout(() => location.reload(), 1800);
    } catch (e) {
      App.showToast('❌ Xato: ' + e.message, 'error');
      if (btn) { btn.disabled = false; btn.textContent = '🗑️ O\'chirishni tasdiqlash'; btn.style.opacity = '1'; }
    }
  },

  // ===== TELEGRAM RASM SAQLASH SOZLAMALARI =====
  async renderTelegramUploadSettings() {
    try {
      const res = await API.get('/api/settings');
      const s = res?.data || {};
      if (document.getElementById('tg-bot-token')) document.getElementById('tg-bot-token').value = s.telegram_bot_token || '';
      if (document.getElementById('tg-group-id')) document.getElementById('tg-group-id').value = s.telegram_image_group_id || '';
      if (document.getElementById('tg-product-topic-id')) document.getElementById('tg-product-topic-id').value = s.telegram_product_topic_id || '';
      if (document.getElementById('tg-nakladnoy-topic-id')) document.getElementById('tg-nakladnoy-topic-id').value = s.telegram_nakladnoy_topic_id || '';
    } catch (e) {
      console.warn('Telegram sozlamalar yuklanmadi:', e.message);
    }
  },

  async testTelegramBot() {
    const token = (document.getElementById('tg-bot-token')?.value || '').trim();
    const msg = document.getElementById('tg-bot-test-msg');
    if (!token) { if (msg) { msg.textContent = '⚠️ Token kiriting'; msg.style.color = 'var(--orange)'; msg.style.display = 'block'; } return; }
    if (msg) { msg.textContent = '⏳ Tekshirilmoqda...'; msg.style.color = 'var(--accent)'; msg.style.display = 'block'; }
    try {
      // Avval token saqlash kerak (tekshirishdan oldin)
      await API.put('/api/settings', { telegram_bot_token: token });
      const res = await API.get('/api/settings/telegram-bot-info?token=' + encodeURIComponent(token));
      if (res.ok) {
        const bot = res.bot;
        if (msg) { msg.textContent = `✅ Bot topildi: @${bot.username} (${bot.first_name})`; msg.style.color = 'var(--green)'; }
      } else {
        if (msg) { msg.textContent = '❌ ' + (res.error || 'Token noto\'g\'ri'); msg.style.color = 'var(--red)'; }
      }
    } catch (e) {
      if (msg) { msg.textContent = '❌ ' + e.message; msg.style.color = 'var(--red)'; }
    }
  },

  async loadTelegramTopics() {
    const chatId = (document.getElementById('tg-group-id')?.value || '').trim();
    const token = (document.getElementById('tg-bot-token')?.value || '').trim();
    const area = document.getElementById('tg-topics-area');
    const list = document.getElementById('tg-topics-list');
    if (!chatId) { alert('Chat ID kiriting'); return; }
    if (!area || !list) return;

    list.innerHTML = '<div style="padding:16px;color:var(--text-muted)">⏳ Yuklanmoqda...</div>';
    area.style.display = '';

    try {
      // Token va Chat ID ni oldin saqlash
      const saveBody = { telegram_image_group_id: chatId };
      if (token) saveBody.telegram_bot_token = token;
      await API.put('/api/settings', saveBody);

      // Token ni URL ga ham qo'shamiz (endigina saqlagan, lekin cache uchun)
      const url = '/api/settings/telegram-topics?chat_id=' + encodeURIComponent(chatId) +
        (token ? '&token=' + encodeURIComponent(token) : '');
      const res = await API.get(url);

      if (!res.ok) {
        // Agar chat_title bor bo'lsa — bot guruhda bor, faqat getForumTopics ishlamayapti
        if (res.chat_title) {
          list.innerHTML = `
            <div style="padding:14px">
              <div style="color:var(--green);font-weight:500;margin-bottom:8px">✅ Guruh topildi: <b>${res.chat_title}</b></div>
              <div style="font-size:12px;color:var(--text-secondary);margin-bottom:10px">
                Topiklar ro'yxatini avtomatik olib bo'lmadi (Telegram cheklovi).<br>
                Topik IDlarini aniqlash uchun guruhda kerakli <b>topikga</b> kiring va <code>/chatid</code> yozing — bot topik ID sini ko'rsatadi.
              </div>
              <div style="display:flex;gap:6px;align-items:center;flex-wrap:wrap">
                <span style="font-size:12px;color:var(--text-muted)">Yoki qo'lda kiriting va test qiling:</span>
                <input id="tg-manual-topic-test" class="f-input" placeholder="Topik ID (masalan: 2)" style="width:160px;margin-bottom:0;font-size:12px">
                <button class="btn btn-sm btn-outline" style="font-size:11px" onclick="Settings._testManualTopic()">🧪 Test</button>
              </div>
              <div id="tg-manual-test-msg" style="font-size:12px;margin-top:6px;display:none"></div>
            </div>`;
        } else {
          list.innerHTML = this._topicsErrorHtml(res.error || 'Xato', res.is_forum, res.chat_title);
        }
        return;
      }

      const topics = res.topics || [];
      const chatTitle = res.chat_title ? ` — <b>${res.chat_title}</b>` : '';

      if (!topics.length) {
        list.innerHTML = `
          <div style="padding:16px">
            <div style="color:var(--orange);margin-bottom:10px">⚠️ Guruh${chatTitle} topildi, lekin topiklar bo'sh.</div>
            <div style="font-size:12px;color:var(--text-muted)">
              Agar siz topics yaratgan bo'lsangiz lekin ular ko'rinmasa:<br>
              • Bot guruhda admin bo'lishi kerak<br>
              • Bot "Manage Topics" huquqiga ega bo'lishi kerak
            </div>
          </div>`;
        return;
      }

      list.innerHTML = `<div style="padding:8px 14px 4px;font-size:11px;color:var(--text-muted)">Guruh${chatTitle} — ${topics.length} ta topik topildi</div>` +
        topics.map(t => `
          <div style="display:flex;align-items:center;justify-content:space-between;padding:9px 14px;border-top:1px solid var(--border)">
            <div>
              <span style="font-weight:500">${t.name || 'Topic'}</span>
              <span style="font-size:11px;color:var(--text-muted);margin-left:8px">ID: <b>${t.message_thread_id}</b></span>
            </div>
            <div style="display:flex;gap:5px">
              <button class="btn btn-sm btn-outline" style="font-size:11px;padding:3px 8px;color:#10b981;border-color:#10b981" onclick="Settings.assignTopic('product', ${t.message_thread_id}, '${(t.name||'').replace(/'/g,"\\'")}')">🔄 Transfer</button>
              <button class="btn btn-sm btn-outline" style="font-size:11px;padding:3px 8px;color:#6366f1;border-color:#6366f1" onclick="Settings.assignTopic('nakladnoy', ${t.message_thread_id}, '${(t.name||'').replace(/'/g,"\\'")}')">📦 Nakladnoy</button>
              <button class="btn btn-sm btn-outline" style="font-size:11px;padding:3px 8px;color:var(--accent);border-color:var(--accent)" title="Test xabar yuborish" onclick="Settings.testTopicById(${t.message_thread_id}, '${(t.name||'').replace(/'/g,"\\'")}')">🧪</button>
            </div>
          </div>
        `).join('');
    } catch (e) {
      list.innerHTML = this._topicsErrorHtml(e.message);
    }
  },

  _topicsErrorHtml(error, isForum, chatTitle) {
    const err = error || 'Noma\'lum xato';
    const isNotForum = err.toLowerCase().includes('topics') || err.toLowerCase().includes('forum');

    let hint = '';
    if (isNotForum) {
      hint = `<div style="font-size:12px;color:var(--text-secondary);margin-top:8px;line-height:1.6">
        <b>Topics (Forum rejim) yoqish:</b><br>
        1. Guruhga kiring → nomi ustiga bosing → Edit<br>
        2. "Topics" bandini toping → Enable<br>
        3. Topiklar yarating, keyin qaytadan urinib ko'ring</div>`;
    } else {
      hint = `<div style="font-size:12px;color:var(--text-secondary);margin-top:8px;line-height:1.6">
        <b>Chat ID noto'g'ri bo'lishi mumkin.</b><br>
        Quyidagi tugma orqali bot qatnashgan guruhlarni toping:
      </div>`;
    }

    return `
      <div style="padding:16px">
        <div style="color:var(--red);font-weight:500;margin-bottom:4px">❌ ${err}</div>
        ${hint}
        <div style="margin-top:12px;display:flex;gap:8px;flex-wrap:wrap">
          <button class="btn btn-sm btn-outline" style="font-size:12px;color:var(--accent);border-color:var(--accent)" onclick="Settings.findBotChats()">📡 Bot qatnashgan guruhlarni topish</button>
        </div>
        <div id="tg-find-chats-result" style="margin-top:10px"></div>
        <div style="margin-top:14px;padding-top:12px;border-top:1px solid var(--border)">
          <div style="font-size:12px;color:var(--text-muted);margin-bottom:8px">Yoki topik ID ni qo'lda kiriting va test qiling:</div>
          <div style="display:flex;gap:6px;align-items:center;flex-wrap:wrap">
            <span style="font-size:12px;color:var(--text-muted)">Topik ID:</span>
            <input id="tg-manual-topic-test" class="f-input" placeholder="Masalan: 28" style="width:110px;margin-bottom:0;font-size:12px">
            <button class="btn btn-sm btn-outline" style="font-size:11px" onclick="Settings._testManualTopic()">🧪 Test xabar yuborish</button>
          </div>
          <div id="tg-manual-test-msg" style="font-size:12px;margin-top:6px;display:none"></div>
        </div>
      </div>`;
  },

  async findBotChats() {
    const token = (document.getElementById('tg-bot-token')?.value || '').trim();
    const resultEl = document.getElementById('tg-find-chats-result');
    if (!resultEl) return;
    if (!token) { resultEl.innerHTML = '<div style="color:var(--orange);font-size:12px">⚠️ Avval Bot Token kiriting</div>'; return; }

    resultEl.innerHTML = '<div style="font-size:12px;color:var(--text-muted)">⏳ Qidirilmoqda...</div>';

    try {
      const res = await API.get('/api/settings/telegram-find-chats?token=' + encodeURIComponent(token));
      if (!res.ok) {
        resultEl.innerHTML = `<div style="font-size:12px;color:var(--red)">❌ ${res.error}</div>`;
        return;
      }

      if (res.webhook) {
        resultEl.innerHTML = `<div style="font-size:12px;color:var(--orange)">⚠️ Bot webhook rejimida — so'nggi xabarlar saqlanmagan.<br>
          Chat ID ni qo'lda kiriting. Guruh ID ni topish: Telegram → @userinfobot ga guruhdan forward qiling → ID ko'rinadi.</div>`;
        return;
      }

      const chats = res.chats || [];
      if (!chats.length) {
        resultEl.innerHTML = `<div style="font-size:12px;color:var(--text-muted)">
          Bot hali hech qaysi guruhdan xabar olmagan yoki xabarlar eskirgan.<br>
          <b>Guruhga biror xabar yozing</b>, keyin qayta urinib ko'ring.</div>`;
        return;
      }

      resultEl.innerHTML = `<div style="font-size:12px;color:var(--text-muted);margin-bottom:6px">Bot qatnashgan guruhlar:</div>` +
        chats.map(c => `
          <div style="display:flex;align-items:center;justify-content:space-between;padding:8px 10px;background:var(--bg-card);border:1px solid var(--border);border-radius:6px;margin-bottom:6px">
            <div>
              <span style="font-weight:500;font-size:13px">${c.title || 'Noma\'lum'}</span>
              <span style="font-size:10px;color:var(--text-muted);margin-left:6px">${c.type}</span>
              ${c.is_forum ? '<span style="font-size:10px;background:#10b98122;color:#10b981;padding:1px 5px;border-radius:4px;margin-left:4px">Topics ✓</span>' : ''}
              <div style="font-family:monospace;font-size:11px;color:var(--accent-light);margin-top:1px">${c.id}</div>
            </div>
            <button class="btn btn-sm btn-primary" style="font-size:11px;padding:4px 10px" onclick="Settings._selectFoundChat('${c.id}', '${(c.title||'').replace(/'/g,"\\'")}')">Tanlash</button>
          </div>
        `).join('');
    } catch (e) {
      resultEl.innerHTML = `<div style="font-size:12px;color:var(--red)">❌ ${e.message}</div>`;
    }
  },

  _selectFoundChat(chatId, title) {
    const el = document.getElementById('tg-group-id');
    if (el) { el.value = chatId; el.style.borderColor = 'var(--green)'; setTimeout(() => el.style.borderColor = '', 2000); }
    if (window.App?.showToast) App.showToast(`✅ "${title}" tanlandi (${chatId}). Qayta "📋 Topiklar" bosing.`, 'success');
    else alert(`✅ "${title}" tanlandi. Endi "📋 Topiklar" tugmasini bosing.`);
    const resultEl = document.getElementById('tg-find-chats-result');
    if (resultEl) resultEl.innerHTML = '';
  },

  async _testManualTopic() {
    const topicId = (document.getElementById('tg-manual-topic-test')?.value || '').trim();
    const msgEl = document.getElementById('tg-manual-test-msg');
    if (!topicId) { if (msgEl) { msgEl.textContent = '⚠️ ID kiriting'; msgEl.style.color = 'var(--orange)'; msgEl.style.display = 'block'; } return; }
    if (msgEl) { msgEl.textContent = '⏳ Yuborilmoqda...'; msgEl.style.color = 'var(--accent)'; msgEl.style.display = 'block'; }
    try {
      // Avval saqlash
      const chatId = (document.getElementById('tg-group-id')?.value || '').trim();
      const token = (document.getElementById('tg-bot-token')?.value || '').trim();
      if (chatId || token) await API.put('/api/settings', Object.fromEntries([chatId && ['telegram_image_group_id', chatId], token && ['telegram_bot_token', token]].filter(Boolean)));

      const res = await API.post('/api/settings/telegram-test-topic', { topic_id: parseInt(topicId), label: `Manual test (ID: ${topicId})` });
      if (res.ok) {
        if (msgEl) { msgEl.textContent = `✅ Xabar yuborildi! Bu topikni "Mahsulot" yoki "Nakladnoy" ga biriktiring.`; msgEl.style.color = 'var(--green)'; }
      } else {
        if (msgEl) { msgEl.textContent = `❌ ${res.error}`; msgEl.style.color = 'var(--red)'; }
      }
    } catch (e) {
      if (msgEl) { msgEl.textContent = `❌ ${e.message}`; msgEl.style.color = 'var(--red)'; }
    }
  },

  assignTopic(type, topicId, topicName) {
    if (type === 'product') {
      const el = document.getElementById('tg-product-topic-id');
      if (el) { el.value = topicId; el.style.borderColor = 'var(--green)'; setTimeout(() => el.style.borderColor = '', 2000); }
      App.showToast && App.showToast(`🔄 Transfer topigi: "${topicName}" (ID: ${topicId})`, 'success');
    } else {
      const el = document.getElementById('tg-nakladnoy-topic-id');
      if (el) { el.value = topicId; el.style.borderColor = 'var(--green)'; setTimeout(() => el.style.borderColor = '', 2000); }
      App.showToast && App.showToast(`📦 Nakladnoy topigi: "${topicName}" (ID: ${topicId})`, 'success');
    }
  },

  async testTopicById(topicId, topicName) {
    try {
      const res = await API.post('/api/settings/telegram-test-topic', { topic_id: topicId, label: topicName });
      if (res.ok) App.showToast && App.showToast(`✅ Test xabar "${topicName}" topigiga yuborildi!`, 'success');
      else alert('❌ ' + (res.error || 'Xabar yuborilmadi'));
    } catch (e) { alert('❌ ' + e.message); }
  },

  async testTelegramTopic(type) {
    const inputId = type === 'product' ? 'tg-product-topic-id' : 'tg-nakladnoy-topic-id';
    const msgId = type === 'product' ? 'tg-test-product-msg' : 'tg-test-nakladnoy-msg';
    const topicId = (document.getElementById(inputId)?.value || '').trim();
    const msgEl = document.getElementById(msgId);

    if (!topicId) {
      if (msgEl) { msgEl.textContent = '⚠️ Topic ID kiriting'; msgEl.style.color = 'var(--orange)'; msgEl.style.display = 'inline'; }
      return;
    }
    if (msgEl) { msgEl.textContent = '⏳'; msgEl.style.color = 'var(--accent)'; msgEl.style.display = 'inline'; }

    try {
      const label = type === 'product' ? 'Transfer nakladnoy' : 'Nakladnoy rasmlari';
      const res = await API.post('/api/settings/telegram-test-topic', { topic_id: parseInt(topicId), label });
      if (res.ok) {
        if (msgEl) { msgEl.textContent = '✅ Yuborildi'; msgEl.style.color = 'var(--green)'; }
        setTimeout(() => { if (msgEl) msgEl.style.display = 'none'; }, 4000);
      } else {
        if (msgEl) { msgEl.textContent = '❌ ' + (res.error || 'Xato'); msgEl.style.color = 'var(--red)'; }
      }
    } catch (e) {
      if (msgEl) { msgEl.textContent = '❌ ' + e.message; msgEl.style.color = 'var(--red)'; }
    }
  },

  async saveTelegramUploadSettings() {
    const token = (document.getElementById('tg-bot-token')?.value || '').trim();
    const groupId = (document.getElementById('tg-group-id')?.value || '').trim();
    const productTopic = (document.getElementById('tg-product-topic-id')?.value || '').trim();
    const nakladnoyTopic = (document.getElementById('tg-nakladnoy-topic-id')?.value || '').trim();
    const msg = document.getElementById('tg-upload-msg');

    try {
      await API.put('/api/settings', {
        telegram_bot_token: token,
        telegram_image_group_id: groupId,
        telegram_product_topic_id: productTopic,
        telegram_nakladnoy_topic_id: nakladnoyTopic
      });
      if (msg) { msg.textContent = '✅ Saqlandi'; msg.style.color = 'var(--green)'; msg.style.display = 'block'; }
      setTimeout(() => { if (msg) msg.style.display = 'none'; }, 3000);
    } catch (e) {
      if (msg) { msg.textContent = '❌ ' + e.message; msg.style.color = 'var(--red)'; msg.style.display = 'block'; }
    }
  },

  // ═══════════════════════════════════════════════════════
  // PTO SOZLAMALARI
  // ═══════════════════════════════════════════════════════
  _ptoSettings: {},

  async renderPtoSettings() {
    const cont = document.getElementById('pto-settings-content');
    if (!cont) return;
    try {
      const res = await API.get('/api/pto/settings');
      this._ptoSettings = res?.data || {};
    } catch (e) { this._ptoSettings = {}; }
    cont.innerHTML = this._buildPtoSettingsHtml();
    this._ptoApplySettings();
  },

  _buildPtoSettingsHtml() {
    return `
      <!-- PTO Moduli -->
      <div class="card" style="margin-bottom:16px;padding:20px">
        <div class="card-title" style="margin-bottom:16px">🔬 PTO Moduli</div>
        <div class="pto-switch-row">
          <div>
            <div class="pto-switch-label">PTO modulini yoqish</div>
            <div class="pto-switch-desc">Yoqilsa — nav menyuda PTO ko'rinadi, PTO roli ishlaydi</div>
          </div>
          <label class="pto-toggle">
            <input type="checkbox" id="pto-s-enabled">
            <span class="pto-toggle-slider"></span>
          </label>
        </div>
        <div class="pto-switch-row" style="margin-top:8px">
          <div>
            <div class="pto-switch-label">🚦 Limit nazorati</div>
            <div class="pto-switch-desc">Chiqimda limit oshsa ogohlantirish + sabab majburiy</div>
          </div>
          <label class="pto-toggle">
            <input type="checkbox" id="pto-s-limit">
            <span class="pto-toggle-slider"></span>
          </label>
        </div>
      </div>

      <!-- Amallar ruxsatlari — faqat + qo'shish -->
      <div class="card" style="margin-bottom:16px;padding:20px">
        <div class="card-title" style="margin-bottom:4px">🔐 Amallar ruxsatlari (ketma-ket)</div>
        <div style="font-size:12px;color:var(--text-muted);margin-bottom:14px">
          Foydalanuvchi rollariga PTO amallarini qo'shish uchun quyida <b>+</b> tugmasidan foydalaning.
          Ruxsatlarni o'chirish uchun Foydalanuvchilar bo'limida alohida rolni tahrirlang.
        </div>
        <div style="display:flex;flex-direction:column;gap:6px">
          ${['👁️ Ko\'rish (pto_view)','✏️ Kiritish (pto_create)','🔧 Tahrirlash (pto_edit)','🗑️ O\'chirish (pto_delete)','✅ Tasdiqlash (pto_approve)'].map((label, i) => {
            const acts = ['pto_view','pto_create','pto_edit','pto_delete','pto_approve'];
            return `
              <div style="display:flex;align-items:center;justify-content:space-between;padding:10px 12px;background:var(--bg-secondary);border-radius:var(--radius-sm);border:1px solid var(--border)">
                <span style="font-size:13px">${label}</span>
                <button class="btn btn-sm btn-outline" title="Bu amalga ruxsat berish (foydalanuvchilar ro'yxatiga qarang)" style="font-size:18px;line-height:1;padding:2px 8px">+</button>
              </div>
            `;
          }).join('')}
        </div>
        <div style="margin-top:10px;font-size:12px;color:var(--text-muted)">💡 Ruxsatlarni boshqarish uchun: <a href="#" onclick="Settings.showSubPage('foydalanuvchilar');return false" style="color:var(--accent)">Foydalanuvchilar →</a></div>
      </div>

      <!-- Ish turlari: Excel import -->
      <div class="card" style="margin-bottom:16px;padding:20px">
        <div class="card-title" style="margin-bottom:4px">📥 Ish turlari/normalar — Excel import</div>
        <div style="font-size:12px;color:var(--text-muted);margin-bottom:16px">
          Excel fayl formati: <b>A=Ish turi</b> | <b>B=Birlik</b> | <b>C=Mahsulot</b> | <b>D=Miqdor</b> | <b>E=OLV</b> | F=Izoh (ixtiyoriy).<br>
          Bir ish turi uchun bir nechta qator mumkin (materiallar qo'shiladi). 1-qator: sarlavha.
        </div>
        <div style="display:flex;gap:10px;align-items:center;flex-wrap:wrap">
          <label class="btn btn-outline" style="cursor:pointer;margin-bottom:0">
            📂 Excel faylni tanlash
            <input type="file" id="pto-smeta-file" accept=".xlsx,.xls" style="display:none" onchange="Settings._ptoPreviewSmeta(this)">
          </label>
          <button class="btn btn-outline btn-sm" onclick="Settings._ptoDlTemplate()">⬇️ Namuna yuklab olish</button>
        </div>
        <div id="pto-smeta-preview" style="margin-top:16px"></div>
        <div id="pto-smeta-msg" class="success-msg" style="margin-top:8px"></div>
      </div>

      <!-- Saqlash -->
      <div style="display:flex;gap:10px;margin-top:4px">
        <button class="btn btn-primary" onclick="Settings.savePtoSettings()">💾 Sozlamalarni saqlash</button>
      </div>
      <div id="pto-save-msg" class="success-msg" style="margin-top:8px"></div>
    `;
  },

  _ptoApplySettings() {
    const s = this._ptoSettings;
    const set = (id, val) => { const el = document.getElementById(id); if (el) el.checked = !!val; };
    set('pto-s-enabled', s.enabled !== false);
    set('pto-s-limit',   s.limit_nazorat !== false);
  },

  async savePtoSettings() {
    const checked = (id) => !!(document.getElementById(id)?.checked);
    const settings = {
      enabled:       checked('pto-s-enabled'),
      limit_nazorat: checked('pto-s-limit')
    };
    const msg = document.getElementById('pto-save-msg');
    try {
      const res = await API.put('/api/pto/settings', settings);
      if (res?.ok) {
        this._ptoSettings = settings;
        if (msg) { msg.textContent = '✅ PTO sozlamalari saqlandi!'; msg.style.color = 'var(--green)'; msg.style.display = 'block'; }
        setTimeout(() => { if (msg) msg.style.display = 'none'; }, 3000);
      } else {
        if (msg) { msg.textContent = '❌ ' + (res?.error || 'Xato'); msg.style.color = 'var(--red)'; msg.style.display = 'block'; }
      }
    } catch (e) {
      if (msg) { msg.textContent = '❌ ' + e.message; msg.style.color = 'var(--red)'; msg.style.display = 'block'; }
    }
  },

  _ptoPreviewSmeta(input) {
    const file = input.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (e) => {
      try {
        const wb = XLSX.read(e.target.result, { type: 'array' });
        const ws = wb.Sheets[wb.SheetNames[0]];
        const rows = XLSX.utils.sheet_to_json(ws, { header: 1, defval: '' });
        if (rows.length < 2) { document.getElementById('pto-smeta-preview').innerHTML = '<div style="color:var(--red)">Fayl bo\'sh yoki noto\'g\'ri format</div>'; return; }

        // Parse: skip header row, group by ish turi
        const grouped = {};
        for (let i = 1; i < rows.length; i++) {
          const r = rows[i];
          const ishTuri = String(r[0] || '').trim();
          const birlik  = String(r[1] || 'm2').trim();
          const mahsulot = String(r[2] || '').trim();
          const miqdor  = parseFloat(r[3]) || 0;
          const olv     = String(r[4] || '').trim();
          const izoh    = String(r[5] || '').trim();
          if (!ishTuri) continue;
          if (!grouped[ishTuri]) grouped[ishTuri] = { nom: ishTuri, birlik, izoh, normalar: [] };
          if (mahsulot && miqdor > 0) grouped[ishTuri].normalar.push({ mahsulot, miqdor, olv });
        }
        const parsed = Object.values(grouped);
        this._ptoParsedSmeta = parsed;

        const previewRows = parsed.map(it => `
          <tr>
            <td><b>${it.nom}</b></td>
            <td>${it.birlik}</td>
            <td>${it.normalar.map(n => `${n.mahsulot}: ${n.miqdor} ${n.olv}`).join(', ') || '—'}</td>
          </tr>
        `).join('');
        document.getElementById('pto-smeta-preview').innerHTML = `
          <div style="font-size:13px;color:var(--text-muted);margin-bottom:8px">${parsed.length} ta ish turi topildi</div>
          <div style="overflow-x:auto;max-height:300px;overflow-y:auto">
            <table class="data-table" style="width:100%">
              <thead><tr><th>Ish turi</th><th>Birlik</th><th>Normalar</th></tr></thead>
              <tbody>${previewRows}</tbody>
            </table>
          </div>
          <button class="btn btn-primary" style="margin-top:12px" onclick="Settings._ptoImportSmeta()">📥 Importni boshlash (${parsed.length} ta)</button>
        `;
      } catch (err) {
        document.getElementById('pto-smeta-preview').innerHTML = `<div style="color:var(--red)">Excel o'qishda xato: ${err.message}</div>`;
      }
    };
    reader.readAsArrayBuffer(file);
  },

  _ptoParsedSmeta: [],

  async _ptoImportSmeta() {
    if (!this._ptoParsedSmeta.length) return;
    const msg = document.getElementById('pto-smeta-msg');
    try {
      const res = await API.post('/api/pto/import-smeta', { rows: this._ptoParsedSmeta });
      if (res?.ok) {
        const txt = `✅ Import tugadi! Yangi: ${res.created}, Yangilandi: ${res.updated}${res.errors?.length ? `, Xato: ${res.errors.length}` : ''}`;
        if (msg) { msg.textContent = txt; msg.style.color = 'var(--green)'; msg.style.display = 'block'; }
        document.getElementById('pto-smeta-preview').innerHTML = `<div style="color:var(--green);font-weight:600">${txt}</div>`;
        this._ptoParsedSmeta = [];
      } else {
        if (msg) { msg.textContent = '❌ ' + (res?.error || 'Xato'); msg.style.color = 'var(--red)'; msg.style.display = 'block'; }
      }
    } catch (e) {
      if (msg) { msg.textContent = '❌ ' + e.message; msg.style.color = 'var(--red)'; msg.style.display = 'block'; }
    }
  },

  _ptoDlTemplate() {
    if (!window.XLSX) { alert('XLSX kutubxonasi yuklanmagan'); return; }
    const headers = ['Ish turi nomi', 'Birlik', 'Mahsulot', 'Miqdor', 'OLV', 'Izoh'];
    const example = [
      ["G'isht terish (kladka)", "m2", "G'isht qizil M75", 65, "dona", ""],
      ["G'isht terish (kladka)", "m2", "Sement M400",       5,  "kg",   ""],
      ["G'isht terish (kladka)", "m2", "Qum qurilish",      0.04, "m3", ""],
      ["Shtukaturka",            "m2", "Gips",              10, "kg",   ""],
      ["Shtukaturka",            "m2", "Qum",               0.02, "m3", ""],
    ];
    const ws = XLSX.utils.aoa_to_sheet([headers, ...example]);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Smeta');
    XLSX.writeFile(wb, 'pto-smeta-namuna.xlsx');
  }
};
