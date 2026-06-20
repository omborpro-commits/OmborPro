/**
 * KirimChiqim — Kirim/Chiqim formasi va side qoldiq
 */
const KirimChiqim = {
  rowId: 0,
  sideSortField: 'name',
  sideSortDir: 'asc',

  _unitOptions(selected) {
    const units = (window.App && App.data.units && App.data.units.length) ? App.data.units : ['dona', 'kg', 'metr', 'tonna', 'qop', 'litr', 'quti', 'm²', 'm³'];
    return '<option value="">— Tanlang —</option>' + units.map(u => `<option value="${u}"${u === selected ? ' selected' : ''}>${u}</option>`).join('');
  },

  _ptoBlocks: [],

  init() {
    const today = Utils.today();
    document.getElementById('k-sana').value = today;
    document.getElementById('c-sana').value = today;
    if (document.getElementById('kirim-rows').children.length === 0) this.addRow('kirim');
    if (document.getElementById('chiqim-rows').children.length === 0) this.addRow('chiqim');
    App.populateObyektFilters();
    this.loadBrigades();
    this.renderSideQoldiq();
    // Obyekt allaqachon tanlangan bo'lsa blok/qavat maydonlarini yuklash
    this.onChiqimObyektChange();
  },

  async onChiqimObyektChange() {
    this.renderSideQoldiq();
    const obyekt = document.getElementById('c-oluvchi')?.value || '';
    if (!obyekt) { this._ptoBlocks = []; this._renderChiqimBloklar([]); return; }
    try {
      const res = await API.get('/api/settings/obyekt-config/' + encodeURIComponent(obyekt));
      this._ptoBlocks = (res?.data?.settings?.blocks) || [];
    } catch (_e) { this._ptoBlocks = []; }
    this._renderChiqimBloklar(this._ptoBlocks);
  },

  _renderChiqimBloklar(blocks) {
    const wrap = document.getElementById('c-blok-wrap');
    if (!wrap) return;
    if (!blocks.length) { wrap.style.display = 'none'; return; }
    wrap.style.display = '';
    const blokSel = document.getElementById('c-blok');
    if (blokSel) {
      blokSel.innerHTML = '<option value="">— Blok —</option>' +
        blocks.map(b => `<option value="${b.name}">${b.name}</option>`).join('');
    }
    this._renderChiqimQavatlar('');
  },

  onChiqimBlokChange() {
    const blokVal = document.getElementById('c-blok')?.value || '';
    const blok = this._ptoBlocks.find(b => b.name === blokVal);
    this._renderChiqimQavatlar(blokVal);
    const etajlar = blok?.etajlar || [];
    const qavatWrap = document.getElementById('c-qavat-wrap');
    if (qavatWrap) qavatWrap.style.display = etajlar.length ? '' : 'none';
  },

  _renderChiqimQavatlar(blokVal) {
    const qavatSel = document.getElementById('c-qavat');
    if (!qavatSel) return;
    const blok = this._ptoBlocks.find(b => b.name === blokVal);
    const etajlar = blok?.etajlar || [];
    const qavatWrap = document.getElementById('c-qavat-wrap');
    if (qavatWrap) qavatWrap.style.display = etajlar.length ? '' : 'none';
    qavatSel.innerHTML = '<option value="">— Qavat —</option>' +
      etajlar.map(e => `<option value="${e}">${e}</option>`).join('');
  },

  async loadBrigades() {
    const sel = document.getElementById('c-brigada');
    if (!sel) return;
    try {
      const res = await API.get('/api/rasxot/brigades');
      const list = (res && res.ok && Array.isArray(res.data)) ? res.data : [];
      sel.innerHTML = '<option value="">— Tanlang —</option>' +
        list.map(b => `<option value="${b.id}" data-name="${(b.name||'').replace(/"/g,'&quot;')}">${b.name||''}${b.phone?' ('+b.phone+')':''}</option>`).join('');
    } catch (e) {
      console.error('loadBrigades:', e);
    }
  },

  switchKC(tur) {
    document.getElementById('kc-form-kirim').style.display = tur==='kirim'?'block':'none';
    document.getElementById('kc-form-chiqim').style.display = tur==='chiqim'?'block':'none';
    const vForm = document.getElementById('kc-form-vozvrat');
    if (vForm) vForm.style.display = tur==='vozvrat'?'block':'none';
    document.getElementById('kc-title').innerHTML = tur==='kirim'
      ? '📥 ' + App.t('kirim') + ' (' + App.t('prixod') + ')'
      : (tur==='vozvrat' ? '↩️ Vozvrat (qaytarish)' : '📤 ' + App.t('chiqim') + ' (' + App.t('chiqimCap') + ')');
    document.getElementById('btn-toggle-kirim').className = tur==='kirim'?'btn btn-sm btn-green':'btn btn-sm btn-outline';
    document.getElementById('btn-toggle-chiqim').className = tur==='chiqim'?'btn btn-sm btn-red':'btn btn-sm btn-outline';
    const vBtn = document.getElementById('btn-toggle-vozvrat');
    if (vBtn) vBtn.className = tur==='vozvrat'?'btn btn-sm btn-primary':'btn btn-sm btn-outline';
    // Vozvrat formaga kamida bitta qator bo'lsin
    if (tur === 'vozvrat' && document.getElementById('vozvrat-rows') && !document.querySelector('#vozvrat-rows .dynamic-row')) {
      this.addRow('vozvrat');
    }
    this.renderSideQoldiq();
  },

  addRow(type) {
    const container = document.getElementById(type + '-rows');
    const rid = 'row-' + (++this.rowId);
    const div = document.createElement('div');
    div.className = 'dynamic-row';
    div.id = rid;
    div.innerHTML = `
      <div style="position:relative" class="prod-col">
        <div class="f-label">${App.t('mahsulot')}</div>
        <input class="f-input prod-name" placeholder="${App.t('qidirish')}" autocomplete="off" oninput="KirimChiqim.filterProducts(this,'${rid}'); KirimChiqim.autofillUnit(this,'${rid}')" onfocus="KirimChiqim.filterProducts(this,'${rid}')" onblur="setTimeout(()=>{KirimChiqim.hideDropdown('${rid}'); KirimChiqim.autofillUnit(this,'${rid}');},200)">
        <div class="autocomplete-dropdown" id="dropdown-${rid}"></div>
      </div>
      <div><div class="f-label">${App.t('olchov')}</div><input class="f-input prod-unit" readonly placeholder="—" style="padding:10px 8px;background:rgba(31,41,55,0.4);color:var(--text);cursor:default"></div>
      <div><div class="f-label">${App.t('miqdor')}</div><input class="f-input prod-qty" type="text" inputmode="decimal" placeholder="0" oninput="KirimChiqim.onNumberInput(this); KirimChiqim.calcRowSum('${rid}','${type}')"></div>
      <div><div class="f-label">${App.t('narx')}</div><input class="f-input prod-price" type="text" inputmode="numeric" data-num="1" placeholder="0" oninput="KirimChiqim.calcRowSum('${rid}','${type}')"></div>
      <div><div class="f-label">${App.t('summa')}</div><input class="f-input prod-sum" type="text" placeholder="0" readonly style="background:rgba(31,41,55,0.4);color:var(--text)"></div>
      <div><div class="f-label">&nbsp;</div><button class="btn btn-red btn-sm" onclick="KirimChiqim.removeRow('${rid}','${type}')" style="padding:10px 12px;font-size:14px">✕</button></div>
    `;
    container.appendChild(div);
  },

  onNumberInput(input) {
    // Faqat raqamlar, nuqta va vergulni qabul qilish
    let value = input.value;
    // Vergulni nuqtaga almashtirish
    value = value.replace(/,/g, '.');
    // Faqat raqamlar va bitta nuqtani qoldirish
    value = value.replace(/[^0-9.]/g, '');
    // Bir nechta nuqtani oldini olish
    const parts = value.split('.');
    if (parts.length > 2) {
      value = parts[0] + '.' + parts.slice(1).join('');
    }
    input.value = value;
  },

  removeRow(rid, type) {
    document.getElementById(rid)?.remove();
    this.calcTotal(type);
  },

  filterProducts(input, rid) {
    const query = input.value.toLowerCase().trim();
    const dropdown = document.getElementById('dropdown-' + rid);
    if (query.length < 1) { dropdown.style.display = 'none'; return; }
    const words = query.split(' ');
    const results = (App.data.katalog || []).filter(item => words.every(w => item.nom.toLowerCase().includes(w))).slice(0,15);
    
    let html = '';
    const safeQuery = Utils.escapeHtml(query);
    if (results.length === 0) {
      html = `<div class="autocomplete-item" style="color:var(--accent)" data-query="${safeQuery}" onmousedown="KirimChiqim.promptNewProduct('${rid}', this.dataset.query)">➕ ${App.t('yangiMahsulot') || 'Yangi mahsulot qo\'shish'}</div>`;
    } else {
      html = results.map(item => {
        const safeNom = Utils.escapeHtml(item.nom);
        const safeOlv = Utils.escapeHtml(item.olv || '');
        return `<div class="autocomplete-item" data-nom="${safeNom}" data-olv="${safeOlv}" onmousedown="KirimChiqim.selectProduct('${rid}', this.dataset.nom, this.dataset.olv || '')">${safeNom} <span style="font-size:10px;color:var(--text-muted);float:right">${safeOlv}</span></div>`;
      }).join('');
      html += `<div class="autocomplete-item" style="color:var(--accent); border-top:1px solid var(--border); margin-top:4px; padding-top:8px" data-query="${safeQuery}" onmousedown="KirimChiqim.promptNewProduct('${rid}', this.dataset.query)">➕ ${App.t('qoshish')}</div>`;
    }
    dropdown.innerHTML = html;
    Utils.showDropdown(dropdown);

    // Qatorlarni z-index orqali tartiblash (orqadagilarning ustiga chiqishi uchun)
    document.querySelectorAll('.dynamic-row').forEach(row => {
      row.style.zIndex = row.id === rid ? '999' : '1';
      row.style.position = 'relative';
    });
  },

  promptNewProduct(rid, defaultName) {
    NewProductModal.open(defaultName, (prd) => {
      this.selectProduct(rid, prd.nom, prd.olv);
    });
  },

  hideDropdown(rid) { const d = document.getElementById('dropdown-'+rid); if(d) d.style.display='none'; },

  filterFirmas(input) {
    const query = input.value.toLowerCase().trim();
    const dropdown = document.getElementById('dropdown-firma-kc');
    if (!dropdown) return;
    if (query.length < 1) { dropdown.style.display = 'none'; return; }
    const results = (App.data.firms || []).filter(f => f.name.toLowerCase().includes(query)).slice(0, 12);
    let html = '';
    if (!results.length) {
      html = `<div class="autocomplete-item" style="color:var(--text-muted);font-size:12px">Topilmadi. ➕ bilan yangi firma qo'shing.</div>`;
    } else {
      html = results.map(f => {
        const safeNom = Utils.escapeHtml(f.name);
        const safePhone = f.phone ? Utils.escapeHtml(f.phone) : '';
        return `<div class="autocomplete-item" data-nom="${safeNom}" onmousedown="KirimChiqim.selectFirma(this.dataset.nom)">${safeNom}${safePhone ? `<span style="font-size:10px;color:var(--text-muted);float:right">${safePhone}</span>` : ''}</div>`;
      }).join('');
    }
    dropdown.innerHTML = html;
    Utils.showDropdown(dropdown);
  },

  selectFirma(name) {
    const input = document.getElementById('k-yetkazuvchi');
    if (input) input.value = name;
    const dropdown = document.getElementById('dropdown-firma-kc');
    if (dropdown) dropdown.style.display = 'none';
  },

  hideFirmaDropdown() {
    const d = document.getElementById('dropdown-firma-kc');
    if (d) d.style.display = 'none';
  },

  selectProduct(rid, nom, olv) {
    if (rid === 'trf') {
      const input = document.getElementById('trf-product');
      if (input) input.value = nom;
      this.hideDropdown(rid);
      return;
    }
    const row = document.getElementById(rid);
    if (!row) return;
    row.querySelector('.prod-name').value = nom;

    // olv bo'sh bo'lsa katalogdan qidiramiz
    let unitValue = olv;
    if (!unitValue) {
      const cat = (App.data.katalog || []).find(p => p.nom === nom);
      unitValue = cat?.olv || '';
    }

    const unitEl = row.querySelector('.prod-unit');
    if (unitEl) unitEl.value = unitValue;
    this.hideDropdown(rid);

    // Chiqimda narxni FIFO bo'yicha avtomatik taklif qilish (edit mumkin)
    if (row.closest('#chiqim-rows')) {
      this.autofillChiqimPrice(rid);
    }
  },

  autofillUnit(input, rid) {
    const nm = (input.value || '').trim();
    if (!nm) return;
    const cat = (App.data.katalog || []).find(p => (p.nom || '').toLowerCase() === nm.toLowerCase());
    if (!cat || !cat.olv) return;
    const row = document.getElementById(rid);
    if (!row) return;
    const unitEl = row.querySelector('.prod-unit');
    if (!unitEl) return;
    unitEl.value = cat.olv;
  },

  calcRowSum(rid, type) {
    const row = document.getElementById(rid);
    if (!row) return;

    // Chiqimda: qty o'zgarganda (va narx kiritilmagan bo'lsa) FIFO narxni taklif qilamiz
    if (type === 'chiqim') {
      this.autofillChiqimPrice(rid);
    }

    const qty = parseFloat(row.querySelector('.prod-qty').value.replace(/,/g,'.')) || 0;
    const price = Utils.numParse(row.querySelector('.prod-price').value);
    const sum = qty * price;
    row.querySelector('.prod-sum').value = sum > 0 ? Utils.formatNumber(sum) : '';
    this.calcTotal(type);
  },

  calcTotal(type) {
    const container = document.getElementById(type + '-rows');
    let total = 0;
    container.querySelectorAll('.dynamic-row').forEach(row => {
      total += parseFloat(row.querySelector('.prod-sum').value.replace(/,/g,'.')) || 0;
    });
    const _pref = type==='kirim'?'k':(type==='vozvrat'?'v':'c');
    const _totEl = document.getElementById(_pref + '-jami-summa');
    if (_totEl) _totEl.textContent = Utils.formatNumber(total);
  },

  async saveNewFirm() {
    const name = document.getElementById('knf-nom').value.trim();
    if (!name) return Utils.showMsg('k-msg', 'Firma nomi kiritilishi shart!', 'err');
    const inn = document.getElementById('knf-inn').value.trim();
    const telegram = document.getElementById('knf-telegram').value.trim();
    const phone = document.getElementById('knf-phone').value.trim();
    const address = document.getElementById('knf-address').value.trim();
    const res = await API.post('/api/settings/firms', { name, inn, telegram, phone, address });
    if (res.ok) {
       document.getElementById('kirim-new-firm-form').style.display = 'none';
       await App.loadData();
       const sel = document.getElementById('k-yetkazuvchi');
       if (sel) sel.value = name;
    } else Utils.showMsg('k-msg', res.error || 'Xato!', 'err');
  },

  _nakladnoyImgData: '',
  // Nakladnoy rasmini tanlash — kichraytirib (max 1200px, JPEG 0.7) base64 ga o'qiydi
  onNakladnoyImg(input) {
    const file = input.files && input.files[0];
    const nameEl = document.getElementById('k-nakladnoy-imgname');
    if (!file) { this._nakladnoyImgData = ''; if (nameEl) nameEl.textContent = ''; return; }
    const reader = new FileReader();
    reader.onload = (e) => {
      const img = new Image();
      img.onload = () => {
        const max = 1200;
        let { width, height } = img;
        if (width > max || height > max) {
          if (width > height) { height = Math.round(height * max / width); width = max; }
          else { width = Math.round(width * max / height); height = max; }
        }
        const canvas = document.createElement('canvas');
        canvas.width = width; canvas.height = height;
        canvas.getContext('2d').drawImage(img, 0, 0, width, height);
        this._nakladnoyImgData = canvas.toDataURL('image/jpeg', 0.7);
        if (nameEl) nameEl.textContent = '📷 Rasm biriktirildi: ' + file.name;
      };
      img.src = e.target.result;
    };
    reader.readAsDataURL(file);
  },

  async submitKirim() {
    const yetkazuvchi = document.getElementById('k-yetkazuvchi').value.trim();
    if (!yetkazuvchi) return Utils.showMsg('k-msg', '⚠️ Firma tanlanishi shart! Ro\'yxatdan tanlang.', 'err');

    const izoh = document.getElementById('k-izoh').value.trim();
    const kObyekt = document.getElementById('k-obyekt').value || 'Barchasi';
    const kSana = document.getElementById('k-sana').value.trim() || Utils.today();
    // Nakladnoy rasmi majburiy (raqam ixtiyoriy)
    const nakladnoyNo = document.getElementById('k-nakladnoy-no')?.value.trim() || '';
    const nakladnoyImg = this._nakladnoyImgData || '';
    if (!nakladnoyImg) {
      return Utils.showMsg('k-msg', '📄 Nakladnoy rasmi majburiy! 📷 orqali rasm biriktiring.', 'err');
    }
    const rows = document.getElementById('kirim-rows').querySelectorAll('.dynamic-row');
    const records = [];
    const katalog = App.data.katalog || [];
    let invalidProduct = null;

    rows.forEach(r => {
      const mahsulot = r.querySelector('.prod-name').value.trim();
      const unit = r.querySelector('.prod-unit').value.trim();
      const miqdor = parseFloat(r.querySelector('.prod-qty').value.replace(/,/g,'.')) || 0;
      const narx = Utils.numParse(r.querySelector('.prod-price').value);

      if (mahsulot) {
        const prodExists = katalog.find(k => k.nom.toLowerCase() === mahsulot.toLowerCase());
        if (!prodExists) invalidProduct = mahsulot;
      }

      if (mahsulot && miqdor > 0 && !invalidProduct) {
        records.push({ tur:'Kirim', mahsulot, olv: unit, miqdor, narx, summa: miqdor*narx, tomon: yetkazuvchi, obyekt: kObyekt, izoh, sana: kSana,
          nakladnoy_no: nakladnoyNo || null, nakladnoy_img: nakladnoyImg || null });
      }
    });

    if (invalidProduct) return Utils.showMsg('k-msg', `Mahsulot (${invalidProduct}) bazada yo'q! Oldin ➕ tugmasi orqali katalogga qo'shing.`, 'err');
    if (records.length === 0) { Utils.showMsg('k-msg', 'Kamida bitta mahsulot kiriting!', 'err'); return; }

    const res = await API.addJournalBulk(records);
    if (res.ok) {
      Utils.showMsg('k-msg', res.count + ' ta mahsulot qo\'shildi! ✅', 'ok');
      document.getElementById('k-yetkazuvchi').value = '';
      document.getElementById('k-izoh').value = '';
      document.getElementById('k-nakladnoy-no').value = '';
      this._nakladnoyImgData = '';
      const nklName = document.getElementById('k-nakladnoy-imgname'); if (nklName) nklName.textContent = '';
      const nklFile = document.getElementById('k-nakladnoy-img'); if (nklFile) nklFile.value = '';
      document.getElementById('kirim-rows').innerHTML = '';
      this.addRow('kirim');
      this.calcTotal('kirim');
      App.loadData();
    } else {
      Utils.showMsg('k-msg', res.error || 'Xato!', 'err');
    }
  },

  async submitChiqim(limitSabab) {
    const cObyekt = document.getElementById('c-oluvchi').value.trim();
    if (!cObyekt) { Utils.showMsg('c-msg', 'Obyektni tanlang!', 'err'); return; }

    // Blok/qavat validatsiyasi (agar obyektda sozlangan bo'lsa)
    const blok  = document.getElementById('c-blok')?.value  || '';
    const qavat = document.getElementById('c-qavat')?.value || '';
    const blokWrap  = document.getElementById('c-blok-wrap');
    const qavatWrap = document.getElementById('c-qavat-wrap');
    if (blokWrap && blokWrap.style.display !== 'none' && !blok) {
      Utils.showMsg('c-msg', 'Blokni tanlang!', 'err');
      document.getElementById('c-blok')?.focus();
      return;
    }
    if (qavatWrap && qavatWrap.style.display !== 'none' && !qavat) {
      Utils.showMsg('c-msg', 'Qavatni tanlang!', 'err');
      document.getElementById('c-qavat')?.focus();
      return;
    }

    // Brigada — tomon sifatida ishlatiladi (kim oldi)
    const brigSel = document.getElementById('c-brigada');
    const brigManual = (document.getElementById('c-brigada-name')?.value || '').trim();
    let oluvchi = brigManual;
    if (!oluvchi && brigSel && brigSel.value) {
      const opt = brigSel.selectedOptions[0];
      oluvchi = opt?.dataset?.name || opt?.textContent || '';
    }
    if (!oluvchi) {
      Utils.showMsg('c-msg', 'Brigada / Ishchini tanlang yoki nom yozing!', 'err');
      return;
    }
    const izoh = document.getElementById('c-izoh').value.trim();
    const cSana = document.getElementById('c-sana').value.trim() || Utils.today();
    const rows = document.getElementById('chiqim-rows').querySelectorAll('.dynamic-row');
    const records = [];
    const katalog = App.data.katalog || [];
    let invalidProduct = null;

    rows.forEach(r => {
      const mahsulot = r.querySelector('.prod-name').value.trim();
      const unit = r.querySelector('.prod-unit').value.trim();
      const miqdor = parseFloat(r.querySelector('.prod-qty').value.replace(/,/g,'.')) || 0;
      const narx = Utils.numParse(r.querySelector('.prod-price').value);

      if (mahsulot) {
        const prodExists = katalog.find(k => k.nom.toLowerCase() === mahsulot.toLowerCase());
        if (!prodExists) invalidProduct = mahsulot;
      }

      if (mahsulot && miqdor > 0 && !invalidProduct) {
        const rec = { tur:'Chiqim', mahsulot, olv: unit, miqdor, narx, summa: miqdor*narx, tomon: oluvchi, obyekt: cObyekt || 'Barchasi', izoh, sana: cSana };
        if (blok) rec.blok = blok;
        if (qavat) rec.qavat = qavat;
        if (limitSabab) rec.limit_sabab = limitSabab;
        records.push(rec);
      }
    });

    if (invalidProduct) return Utils.showMsg('c-msg', `Mahsulot (${invalidProduct}) bazada yo'q! Dastlab katalogga qo'shish kerak.`, 'err');
    if (records.length === 0) { Utils.showMsg('c-msg', 'Kamida bitta mahsulot kiriting!', 'err'); return; }

    const res = await API.addJournalBulk(records);
    if (res.ok) {
      Utils.showMsg('c-msg', res.count + ' ta mahsulot qo\'shildi! ✅', 'ok');
      document.getElementById('c-izoh').value = '';
      const cbn = document.getElementById('c-brigada-name'); if (cbn) cbn.value = '';
      const cbs = document.getElementById('c-brigada'); if (cbs) cbs.value = '';
      document.getElementById('chiqim-rows').innerHTML = '';
      this.addRow('chiqim');
      this.calcTotal('chiqim');
      App.loadData();
    } else if (res.limitWarning) {
      // Limit oshgan — modal ko'rsatish
      this._showLimitModal(res);
    } else {
      Utils.showMsg('c-msg', res.error || 'Xato!', 'err');
    }
  },

  _showLimitModal(info) {
    let modal = document.getElementById('pto-limit-modal');
    if (!modal) {
      modal = document.createElement('div');
      modal.id = 'pto-limit-modal';
      modal.style.cssText = 'position:fixed;inset:0;background:rgba(0,0,0,0.7);display:flex;align-items:center;justify-content:center;z-index:9999';
      document.body.appendChild(modal);
    }
    modal.innerHTML = `
      <div style="background:var(--bg-card);border-radius:var(--radius);padding:24px;max-width:420px;width:90%;border:1px solid var(--border)">
        <div style="font-size:16px;font-weight:700;margin-bottom:12px;color:var(--red)">⚠️ Limit oshmoqda!</div>
        <div style="font-size:13px;color:var(--text-secondary);margin-bottom:16px">
          <b>${info.mahsulot}</b> uchun:<br>
          Limit: <b>${info.limit}</b> | Ishlatilgan: <b>${info.ishlatilgan}</b> | Qoladi: <b>${info.qoladi}</b>
        </div>
        <div class="f-label">Sabab (majburiy):</div>
        <textarea id="pto-limit-sabab" class="f-input" rows="3" placeholder="Limit oshishining sababini yozing..." style="resize:vertical"></textarea>
        <div style="display:flex;gap:10px;margin-top:16px">
          <button class="btn btn-red" style="flex:1" onclick="KirimChiqim._submitWithLimitSabab()">Baribir saqlash</button>
          <button class="btn btn-outline" style="flex:1" onclick="document.getElementById('pto-limit-modal').style.display='none'">Bekor</button>
        </div>
      </div>
    `;
    modal.style.display = 'flex';
  },

  async _submitWithLimitSabab() {
    const sabab = (document.getElementById('pto-limit-sabab')?.value || '').trim();
    if (!sabab) { alert('Sabab yozish majburiy!'); return; }
    document.getElementById('pto-limit-modal').style.display = 'none';
    await this.submitChiqim(sabab);
  },

  renderSideQoldiq() {
    const kirimForm = document.getElementById('kc-form-kirim');
    const vozvratForm = document.getElementById('kc-form-vozvrat');
    let obyekt;
    if (vozvratForm && vozvratForm.style.display !== 'none') {
      obyekt = document.getElementById('v-obyekt')?.value || 'Barchasi';
    } else if (kirimForm && kirimForm.style.display !== 'none') {
      obyekt = document.getElementById('k-obyekt')?.value || 'Barchasi';
    } else {
      obyekt = document.getElementById('c-oluvchi')?.value || 'Barchasi';
    }
    const qoldiq = Utils.computeQoldiq(App.data.jurnal, obyekt);
    const list = document.getElementById('side-qoldiq-list');
    const search = (document.getElementById('qoldiq-search')?.value || '').toLowerCase();
    let items = Object.entries(qoldiq).filter(([nom]) => nom.toLowerCase().includes(search));

    items.sort((a,b) => {
      if (this.sideSortField === 'name') return this.sideSortDir === 'asc' ? a[0].localeCompare(b[0]) : b[0].localeCompare(a[0]);
      return this.sideSortDir === 'asc' ? a[1].qoldiq - b[1].qoldiq : b[1].qoldiq - a[1].qoldiq;
    });

    if (!items.length) { list.innerHTML = `<div style="font-size:12px;color:var(--text-muted);padding:10px">${App.t('yozuvlarYoq')} (${obyekt})</div>`; return; }
    list.innerHTML = `<div style="font-size:10px;color:var(--text-muted);padding:4px 8px;margin-bottom:8px;border-bottom:1px solid var(--border)">${App.t('obyekt')}: ${obyekt}</div>` +
      items.map(([nom,st]) => `
        <div class="qoldiq-side-item" ondblclick="KirimChiqim.addFromSide('${Utils.escapeHtml(nom)}')">
          <div class="q-name">${nom}</div>
          <div class="q-qty" style="color:${st.qoldiq>0?'var(--green)':'var(--red)'}">${Utils.formatNumber(st.qoldiq)}</div>
        </div>
      `).join('');
  },

  sortSide(field) {
    if (this.sideSortField === field) this.sideSortDir = this.sideSortDir === 'asc' ? 'desc' : 'asc';
    else { this.sideSortField = field; this.sideSortDir = 'asc'; }
    document.getElementById('sort-qoldiq-name').textContent = field === 'name' ? (this.sideSortDir === 'asc' ? 'A-Z ↓' : 'Z-A ↓') : 'A-Z';
    document.getElementById('sort-qoldiq-qoldiq').textContent = field === 'qoldiq' ? (this.sideSortDir === 'asc' ? App.t('qoldiq') + ' ↓' : App.t('qoldiq') + ' ↑') : App.t('qoldiq');
    this.renderSideQoldiq();
  },

  autofillChiqimPrice(rid) {
    const row = document.getElementById(rid);
    if (!row) return;
    if (!row.closest('#chiqim-rows')) return;

    const mahsulot = row.querySelector('.prod-name')?.value?.trim() || '';
    const qty = parseFloat((row.querySelector('.prod-qty')?.value || '').replace(/,/g, '.')) || 0;
    const priceInput = row.querySelector('.prod-price');
    if (!priceInput) return;

    // Agar user narxni qo'lda kiritgan bo'lsa, tegmaymiz
    const current = (priceInput.value || '').trim();
    if (current && Utils.numParse(current) > 0) return;

    if (!mahsulot || qty <= 0) return;

    const obyekt = document.getElementById('c-oluvchi')?.value || 'Barchasi';
    const suggested = this.computeFifoUnitPrice(App.data.jurnal || [], obyekt, mahsulot, qty);
    if (suggested == null) return;

    // Narxni qo'yib beramiz (edit mumkin)
    priceInput.value = Utils.numFmt(Math.round(suggested));
  },

  computeFifoUnitPrice(jurnal, obyekt, mahsulot, requestedMiqdor) {
    const pName = String(mahsulot || '').trim();
    const pObyekt = String(obyekt || 'Barchasi').trim();
    const req = Number(requestedMiqdor) || 0;
    if (!pName || req <= 0) return null;

    // 1) Shu mahsulot+obyekt bo'yicha jurnalni vaqt bo'yicha tartiblash (kirim/chiqim)
    const rows = (jurnal || []).filter(r => {
      if ((r.mahsulot || '').trim() !== pName) return false;
      const o = (r.obyekt || 'Barchasi').trim();
      if (pObyekt !== 'Barchasi' && o !== pObyekt) return false;
      return r.tur === 'Kirim' || r.tur === 'Chiqim';
    }).slice();

    rows.sort((a, b) => {
      const ta = a.created_at ? new Date(a.created_at).getTime() : (Utils.parseDate(a.sana)?.getTime() || 0);
      const tb = b.created_at ? new Date(b.created_at).getTime() : (Utils.parseDate(b.sana)?.getTime() || 0);
      if (ta !== tb) return ta - tb;
      return String(a.id || '').localeCompare(String(b.id || ''));
    });

    // 2) Kirim lotlarini yig'amiz
    const lots = [];
    for (const r of rows) {
      const miqdor = Number(r.miqdor) || 0;
      if (miqdor <= 0) continue;

      if (r.tur === 'Kirim') {
        const narx = Number(r.narx) || 0;
        // narx 0 bo'lsa ham lot kiradi (fallback), lekin suggested 0 bo'lishi mumkin
        lots.push({ remaining: miqdor, unitPrice: narx });
      } else {
        // FIFO consume
        let toConsume = miqdor;
        for (const lot of lots) {
          if (toConsume <= 0) break;
          const take = Math.min(lot.remaining, toConsume);
          lot.remaining -= take;
          toConsume -= take;
        }
        // Agar chiqim kirimdan ko'p bo'lsa — saldo manfiy bo'lishi mumkin. Suggested'ni bermaymiz.
        if (toConsume > 0.0001) {
          return null;
        }
      }
    }

    // 3) Requested miqdorni lots'dan hisoblab, weighted avg unit price qaytaramiz
    let remaining = req;
    let cost = 0;
    let taken = 0;

    for (const lot of lots) {
      if (remaining <= 0) break;
      if (lot.remaining <= 0) continue;
      const take = Math.min(lot.remaining, remaining);
      cost += take * (Number(lot.unitPrice) || 0);
      taken += take;
      remaining -= take;
    }

    if (taken <= 0 || remaining > 0.0001) return null;
    return cost / taken;
  },

  addToChiqim(nom) {
    this.switchKC('chiqim');
    const container = document.getElementById('chiqim-rows');
    let rows = Array.from(container.querySelectorAll('.dynamic-row'));
    let target = rows.find(r => r.querySelector('.prod-name').value.trim() === '');
    if (!target) { this.addRow('chiqim'); rows = Array.from(container.querySelectorAll('.dynamic-row')); target = rows[rows.length-1]; }
    const cat = (App.data.katalog || []).find(x => x.nom === nom);
    target.querySelector('.prod-name').value = nom;
    if (cat) target.querySelector('.prod-unit').value = cat.olv || '';
    target.style.outline = '2px solid var(--accent)';
    setTimeout(() => target.style.outline = 'none', 500);

    // narxni ham avtomatik taklif qilamiz
    this.autofillChiqimPrice(target.id);
  },

  // O'ng paneldan ikki marta bosilganda — faol formaga qo'shadi
  addFromSide(nom) {
    const vForm = document.getElementById('kc-form-vozvrat');
    if (vForm && vForm.style.display !== 'none') return this.addToVozvrat(nom);
    return this.addToChiqim(nom);
  },

  addToVozvrat(nom) {
    this.switchKC('vozvrat');
    const container = document.getElementById('vozvrat-rows');
    if (!container) return;
    let rows = Array.from(container.querySelectorAll('.dynamic-row'));
    let target = rows.find(r => r.querySelector('.prod-name').value.trim() === '');
    if (!target) { this.addRow('vozvrat'); rows = Array.from(container.querySelectorAll('.dynamic-row')); target = rows[rows.length-1]; }
    const cat = (App.data.katalog || []).find(x => x.nom === nom);
    target.querySelector('.prod-name').value = nom;
    if (cat) target.querySelector('.prod-unit').value = cat.olv || '';
    target.style.outline = '2px solid var(--accent)';
    setTimeout(() => target.style.outline = 'none', 500);
  },

  // VOZVRAT (qaytarish) — firmaga qaytariladi, zaxiradan kamayadi (tur='Vozvrat')
  async submitVozvrat() {
    const firma = document.getElementById('v-firma').value.trim();
    if (!firma) return Utils.showMsg('v-msg', '⚠️ Firma tanlanishi shart! Ro\'yxatdan tanlang.', 'err');
    const firms = App.data.firms || [];
    if (!firms.some(f => (f.name || '').toLowerCase() === firma.toLowerCase())) {
      return Utils.showMsg('v-msg', 'Firma katalogda topilmadi! Mavjud firmadan tanlang yoki ➕ orqali qo\'shing.', 'err');
    }
    const izoh = document.getElementById('v-izoh').value.trim();
    const vObyekt = document.getElementById('v-obyekt').value || 'Barchasi';
    const vSana = document.getElementById('v-sana').value.trim() || Utils.today();
    const rows = document.getElementById('vozvrat-rows').querySelectorAll('.dynamic-row');
    const records = [];
    const katalog = App.data.katalog || [];
    let invalidProduct = null;

    rows.forEach(r => {
      const mahsulot = r.querySelector('.prod-name').value.trim();
      const unit = r.querySelector('.prod-unit').value.trim();
      const miqdor = parseFloat(r.querySelector('.prod-qty').value.replace(/,/g,'.')) || 0;
      const narx = Utils.numParse(r.querySelector('.prod-price').value);
      if (mahsulot) {
        const prodExists = katalog.find(k => k.nom.toLowerCase() === mahsulot.toLowerCase());
        if (!prodExists) invalidProduct = mahsulot;
      }
      if (mahsulot && miqdor > 0 && !invalidProduct) {
        records.push({ tur:'Vozvrat', mahsulot, olv: unit, miqdor, narx, summa: miqdor*narx, tomon: firma, obyekt: vObyekt, izoh, sana: vSana });
      }
    });

    if (invalidProduct) return Utils.showMsg('v-msg', `Mahsulot (${invalidProduct}) bazada yo'q! Oldin katalogga qo'shing.`, 'err');
    if (records.length === 0) { Utils.showMsg('v-msg', 'Kamida bitta mahsulot kiriting!', 'err'); return; }

    const res = await API.addJournalBulk(records);
    if (res.ok) {
      Utils.showMsg('v-msg', res.count + ' ta mahsulot qaytarildi! ✅', 'ok');
      document.getElementById('v-firma').value = '';
      document.getElementById('v-izoh').value = '';
      document.getElementById('vozvrat-rows').innerHTML = '';
      this.addRow('vozvrat');
      this.calcTotal('vozvrat');
      App.loadData();
    } else {
      Utils.showMsg('v-msg', res.error || 'Xato!', 'err');
    }
  }
};
