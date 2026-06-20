/**
 * Bank - XLS import, Jurnal, Aks Sverka
 */
const Bank = {
  entries: [],
  sverkaData: [],
  pendingEntries: [],
  rawRows: [],
  detectedHeaderRow: 0,
  detectedDataStartRow: 1,
  suggestedMapping: {
    sana: 1,
    doc_number: 4,
    summa: 7,
    info: 8,
    kontragent: 12,
    inn: 15
  },

  showView(view) {
    document.querySelectorAll('[id^="bank-view-"]').forEach(el => el.style.display = 'none');
    const target = document.getElementById('bank-view-' + view);
    if (target) {
      target.style.display = 'block';
      target.style.animation = 'fadeInUp 0.3s ease forwards';
    }
    if (view === 'jurnal') this.loadData();
    if (view === 'sverka') this.loadSverka();
    if (view === 'hub') this.updateHubCounts();
  },

  updateHubCounts() {
    const el = document.getElementById('bank-hub-total');
    if (el) el.textContent = '📊 ' + this.entries.length + ' ta yozuv';
  },

  init() {
    this.showView('hub');
    this.loadData();
  },

  async loadData() {
    try {
      const res = await API.get('/api/bank');
      if (res.ok) {
        this.entries = res.data || [];
        this.updateHubCounts();
        this.renderJurnal();
      }
    } catch (e) {
      console.error('Bank load error:', e);
    }
  },

  onBankFileSelected() {
    const fileInput = document.getElementById('bank-file-input');
    const nameEl = document.getElementById('bank-file-name');
    const parseBtn = document.getElementById('bank-parse-btn');
    const dropZone = document.getElementById('bank-drop-zone');
    if (!fileInput.files.length) return;
    const file = fileInput.files[0];
    if (nameEl) { nameEl.textContent = `📄 ${file.name} (${(file.size / 1024).toFixed(0)} KB)`; nameEl.style.display = 'block'; }
    if (parseBtn) { parseBtn.style.display = ''; }
    if (dropZone) { dropZone.style.borderColor = 'var(--green)'; dropZone.style.background = 'rgba(16,185,129,0.05)'; }
  },

  parseFile() {
    const fileInput = document.getElementById('bank-file-input');
    if (!fileInput.files.length) {
      alert('Fayl tanlang!');
      return;
    }

    const file = fileInput.files[0];
    const reader = new FileReader();
    reader.onload = (e) => {
      try {
        const data = new Uint8Array(e.target.result);
        const workbook = XLSX.read(data, { type: 'array' });
        const firstSheet = workbook.Sheets[workbook.SheetNames[0]];
        const rows = XLSX.utils.sheet_to_json(firstSheet, { header: 1, defval: '', raw: false });

        this.rawRows = rows.map(row => Array.isArray(row) ? row : []);
        this.pendingEntries = [];
        this.detectInitialMapping();
        this.renderMappingBuilder();
      } catch (err) {
        alert("XLS faylni o'qishda xato: " + err.message);
      }
    };
    reader.readAsArrayBuffer(file);
  },

  detectInitialMapping() {
    let headerIdx = -1;
    let bestScore = -1;
    for (let i = 0; i < Math.min(10, this.rawRows.length); i++) {
      const row = (this.rawRows[i] || []).map(cell => String(cell || '').trim().toLowerCase());
      const rowStr = row.join(' ');
      const nonEmptyCells = row.filter(Boolean);
      const shortCells = nonEmptyCells.filter(cell => cell.length > 0 && cell.length <= 24).length;
      const score = [
        row.some(cell => cell === '№ п/п' || cell.includes('п/п')),
        row.some(cell => cell === 'дата' || cell.includes('дата')),
        row.some(cell => cell === 'номер' || cell.includes('номер')),
        row.some(cell => cell === 'сумма' || cell.includes('сумма') || cell.includes('summa')),
        row.some(cell => cell === 'получатель' || cell.includes('получатель')),
        row.some(cell => cell.includes('инн'))
      ].filter(Boolean).length;

      const boostedScore = score
        + Math.min(nonEmptyCells.length, 8)
        + Math.min(shortCells, 8)
        + ((rowStr.includes('п/п') && rowStr.includes('дата')) ? 2 : 0)
        + ((rowStr.includes('сумма') && rowStr.includes('получатель')) ? 2 : 0)
        - (nonEmptyCells.length === 1 && (nonEmptyCells[0] || '').length > 30 ? 6 : 0);

      if (boostedScore > bestScore) {
        bestScore = boostedScore;
        headerIdx = i;
      }
    }

    if (headerIdx === -1 || bestScore <= 0) headerIdx = 0;
    this.detectedHeaderRow = headerIdx;
    this.detectedDataStartRow = Math.min(headerIdx + 1, Math.max(this.rawRows.length - 1, 0));
    this.suggestedMapping = this.detectColumnMapping(headerIdx);
  },

  detectColumnMapping(headerIdx) {
    const headerRow = (this.rawRows[headerIdx] || []).map(cell => String(cell || '').trim().toLowerCase());
    const findIndex = (predicates, fallback) => {
      const idx = headerRow.findIndex(cell => predicates.some(fn => fn(cell)));
      return idx >= 0 ? idx : fallback;
    };

    return {
      sana: findIndex([
        cell => cell === 'дата',
        cell => cell.includes('дата')
      ], 1),
      doc_number: findIndex([
        cell => cell === 'номер',
        cell => cell.includes('номер')
      ], 4),
      summa: findIndex([
        cell => cell === 'сумма',
        cell => cell.includes('сумма'),
        cell => cell.includes('summa')
      ], 7),
      info: findIndex([
        cell => cell === 'информация',
        cell => cell.includes('информация'),
        cell => cell.includes("ma'lumot")
      ], 8),
      kontragent: findIndex([
        cell => cell === 'получатель',
        cell => cell.includes('получатель'),
        cell => cell.includes('kontragent')
      ], 12),
      inn: findIndex([
        cell => cell.includes('инн'),
        cell => cell.includes('.инн'),
        cell => cell === 'inn'
      ], 15)
    };
  },

  renderMappingBuilder() {
    const builder = document.getElementById('bank-mapping-builder');
    const preview = document.getElementById('bank-preview');
    if (!builder) return;

    builder.style.display = 'block';
    if (preview) preview.style.display = 'none';

    const maxCols = this.rawRows.reduce((max, row) => Math.max(max, row.length), 0);
    this.fillRowSelect('bank-map-header-row', this.detectedHeaderRow);
    this.fillRowSelect('bank-map-data-start', this.detectedDataStartRow);

    this.fillColumnSelect('bank-map-sana', maxCols, this.suggestedMapping.sana);
    this.fillColumnSelect('bank-map-doc', maxCols, this.suggestedMapping.doc_number);
    this.fillColumnSelect('bank-map-summa', maxCols, this.suggestedMapping.summa);
    this.fillColumnSelect('bank-map-info', maxCols, this.suggestedMapping.info);
    this.fillColumnSelect('bank-map-kontragent', maxCols, this.suggestedMapping.kontragent);
    this.fillColumnSelect('bank-map-inn', maxCols, this.suggestedMapping.inn);

    this.renderMappingPreview();
  },

  fillRowSelect(id, selectedValue) {
    const el = document.getElementById(id);
    if (!el) return;
    el.innerHTML = this.rawRows
      .slice(0, Math.min(this.rawRows.length, 20))
      .map((row, idx) => {
        const label = row.filter(Boolean).slice(0, 4).join(' | ') || '(bo‘sh qator)';
        return `<option value="${idx}" ${idx === selectedValue ? 'selected' : ''}>${idx + 1}-qator: ${this.escHtml(label.slice(0, 70))}</option>`;
      })
      .join('');
  },

  fillColumnSelect(id, maxCols, preferredIndex) {
    const el = document.getElementById(id);
    if (!el) return;
    const headerRowIndex = Number(document.getElementById('bank-map-header-row')?.value || this.detectedHeaderRow);
    const headerRow = this.rawRows[headerRowIndex] || [];
    const options = ['<option value="-1">Tanlanmagan</option>'];

    for (let i = 0; i < maxCols; i++) {
      const label = String(headerRow[i] || `Ustun ${i + 1}`).trim() || `Ustun ${i + 1}`;
      options.push(`<option value="${i}" ${i === preferredIndex ? 'selected' : ''}>${i + 1}: ${this.escHtml(label.slice(0, 50))}</option>`);
    }

    el.innerHTML = options.join('');
  },

  renderMappingPreview() {
    const tbody = document.getElementById('bank-mapping-preview');
    if (!tbody) return;

    const headerRowIndex = Number(document.getElementById('bank-map-header-row')?.value || this.detectedHeaderRow);
    if (headerRowIndex !== this.detectedHeaderRow) {
      this.detectedHeaderRow = headerRowIndex;
      this.suggestedMapping = this.detectColumnMapping(headerRowIndex);
      const maxCols = this.rawRows.reduce((max, row) => Math.max(max, row.length), 0);
      this.fillColumnSelect('bank-map-sana', maxCols, this.suggestedMapping.sana);
      this.fillColumnSelect('bank-map-doc', maxCols, this.suggestedMapping.doc_number);
      this.fillColumnSelect('bank-map-summa', maxCols, this.suggestedMapping.summa);
      this.fillColumnSelect('bank-map-info', maxCols, this.suggestedMapping.info);
      this.fillColumnSelect('bank-map-kontragent', maxCols, this.suggestedMapping.kontragent);
      this.fillColumnSelect('bank-map-inn', maxCols, this.suggestedMapping.inn);
    }
    const previewRows = this.rawRows.slice(Math.max(0, headerRowIndex - 1), Math.min(this.rawRows.length, headerRowIndex + 6));

    const current = {
      sana: Number(document.getElementById('bank-map-sana')?.value ?? this.suggestedMapping.sana),
      doc: Number(document.getElementById('bank-map-doc')?.value ?? this.suggestedMapping.doc_number),
      summa: Number(document.getElementById('bank-map-summa')?.value ?? this.suggestedMapping.summa),
      info: Number(document.getElementById('bank-map-info')?.value ?? this.suggestedMapping.info),
      kontragent: Number(document.getElementById('bank-map-kontragent')?.value ?? this.suggestedMapping.kontragent),
      inn: Number(document.getElementById('bank-map-inn')?.value ?? this.suggestedMapping.inn)
    };

    tbody.innerHTML = previewRows.map((row, idx) => {
      const realIndex = Math.max(0, headerRowIndex - 1) + idx;
      const cells = row
        .map((cell, cellIdx) => {
          const isMapped = Object.values(current).includes(cellIdx);
          return `<span style="display:inline-block;margin:2px 6px 2px 0;padding:2px 6px;border-radius:6px;background:${isMapped ? 'rgba(99,102,241,0.18)' : 'rgba(255,255,255,0.04)'};border:1px solid ${isMapped ? 'rgba(99,102,241,0.35)' : 'rgba(255,255,255,0.06)'}"><strong>${cellIdx + 1}</strong>: ${this.escHtml(String(cell).slice(0, 28) || '—')}</span>`;
        })
        .join('');
      return `
        <tr ${realIndex === headerRowIndex ? 'style="background:rgba(16,185,129,0.08)"' : ''}>
          <td class="mono">${realIndex + 1}</td>
          <td style="font-size:12px">${cells || '<span style="color:var(--text-muted)">Bo‘sh qator</span>'}</td>
        </tr>
      `;
    }).join('');
  },

  applyColumnMapping() {
    const dataStart = Number(document.getElementById('bank-map-data-start')?.value || this.detectedDataStartRow);
    const mapping = {
      sana: Number(document.getElementById('bank-map-sana')?.value || -1),
      doc_number: Number(document.getElementById('bank-map-doc')?.value || -1),
      summa: Number(document.getElementById('bank-map-summa')?.value || -1),
      info: Number(document.getElementById('bank-map-info')?.value || -1),
      kontragent: Number(document.getElementById('bank-map-kontragent')?.value || -1),
      inn: Number(document.getElementById('bank-map-inn')?.value || -1)
    };

    if (mapping.sana < 0 || mapping.summa < 0) {
      alert("Kamida 'Sana' va 'Summa' ustunlarini tanlang.");
      return;
    }

    const entries = [];
    for (let i = dataStart; i < this.rawRows.length; i++) {
      const row = this.rawRows[i] || [];
      const sana = this.getMappedCell(row, mapping.sana);
      const docNumber = this.getMappedCell(row, mapping.doc_number);
      const summaRaw = this.getMappedCell(row, mapping.summa);
      const info = this.getMappedCell(row, mapping.info);
      const kontragent = this.getMappedCell(row, mapping.kontragent);
      const inn = this.getMappedCell(row, mapping.inn);
      const summa = this.parseSum(summaRaw);

      if (!sana && !summaRaw && !info && !kontragent && !inn) continue;
      if (!sana || summa <= 0) continue;

      entries.push({
        sana,
        doc_number: docNumber,
        summa,
        info,
        kontragent,
        inn,
        tur: 'debit'
      });
    }

    this.pendingEntries = entries;
    this.renderPreview(entries);
  },

  getMappedCell(row, index) {
    if (index < 0) return '';
    return String(row[index] || '').trim();
  },

  parseSum(str) {
    if (!str) return 0;
    const normalized = String(str).replace(/\s/g, '').replace(/,/g, '');
    return Number(normalized) || 0;
  },

  renderPreview(entries) {
    const builder = document.getElementById('bank-mapping-builder');
    const preview = document.getElementById('bank-preview');
    const tbody = document.getElementById('bank-preview-rows');
    const count = document.getElementById('bank-preview-count');

    if (builder) builder.style.display = 'none';
    if (preview) preview.style.display = 'block';
    if (count) count.textContent = entries.length;

    tbody.innerHTML = entries.map((e, i) => `
      <tr>
        <td>${i + 1}</td>
        <td class="mono" style="font-size:11px">${this.escHtml(e.sana)}</td>
        <td class="mono" style="font-size:11px">${this.escHtml(e.doc_number || '—')}</td>
        <td class="mono" style="color:var(--red);font-weight:600">${Utils.formatSum(e.summa)}</td>
        <td style="max-width:250px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-size:11px" title="${this.escAttr(e.info)}">${this.escHtml((e.info || '').slice(0, 60))}</td>
        <td style="font-size:12px">${this.escHtml(e.kontragent || '—')}</td>
        <td class="mono" style="font-size:11px;color:var(--accent-light)">${this.escHtml(e.inn || '—')}</td>
      </tr>
    `).join('');
  },

  cancelPreview() {
    document.getElementById('bank-preview').style.display = 'none';
    document.getElementById('bank-mapping-builder').style.display = 'none';
    document.getElementById('bank-file-input').value = '';
    const msg = document.getElementById('bank-upload-msg');
    if (msg) msg.textContent = '';
    this.pendingEntries = [];
    this.rawRows = [];
  },

  async confirmUpload() {
    if (!this.pendingEntries.length) return;

    const msgEl = document.getElementById('bank-upload-msg');
    msgEl.textContent = 'Yuklanmoqda...';
    msgEl.style.color = 'var(--accent-light)';

    try {
      const res = await API.post('/api/bank/bulk', { entries: this.pendingEntries });
      if (res.ok) {
        msgEl.textContent = `✅ ${res.added} ta qo'shildi, ${res.skipped} ta o'tkazib yuborildi`;
        msgEl.style.color = 'var(--green)';
        this.pendingEntries = [];
        this.rawRows = [];
        document.getElementById('bank-file-input').value = '';

        await this.loadData();
        setTimeout(() => {
          document.getElementById('bank-preview').style.display = 'none';
          msgEl.textContent = '';
        }, 3000);
      } else {
        msgEl.textContent = '❌ Xato: ' + (res.error || "Noma'lum");
        msgEl.style.color = 'var(--red)';
      }
    } catch (e) {
      msgEl.textContent = '❌ Server xatosi';
      msgEl.style.color = 'var(--red)';
    }
  },

  renderJurnal() {
    const tbody = document.getElementById('bank-jurnal-rows');
    const countEl = document.getElementById('bank-jurnal-count');
    if (!tbody) return;

    const search = (document.getElementById('bank-jurnal-search')?.value || '').toLowerCase();
    let filtered = this.entries;

    if (search) {
      filtered = filtered.filter(e =>
        (e.sana || '').toLowerCase().includes(search) ||
        (e.info || '').toLowerCase().includes(search) ||
        (e.kontragent || '').toLowerCase().includes(search) ||
        (e.inn || '').toLowerCase().includes(search) ||
        String(e.summa).includes(search)
      );
    }

    countEl.textContent = filtered.length + ' ta yozuv';

    if (!filtered.length) {
      tbody.innerHTML = '<tr><td colspan="8" class="empty-state"><div class="empty-state-icon">🏦</div><div class="empty-state-text">Bank yozuvlari yo\'q</div></td></tr>';
      return;
    }

    tbody.innerHTML = filtered.map((e, i) => `
      <tr>
        <td>${i + 1}</td>
        <td class="mono" style="font-size:11px">${this.escHtml(e.sana || '—')}</td>
        <td class="mono" style="font-size:11px">${this.escHtml(e.doc_number || '—')}</td>
        <td class="mono" style="color:var(--red);font-weight:600;cursor:pointer" ondblclick="Bank.showDetail('${e.id}')">${Utils.formatSum(e.summa)}</td>
        <td style="max-width:200px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-size:11px" title="${this.escAttr(e.info || '')}">${this.escHtml((e.info || '').slice(0, 50))}</td>
        <td style="font-size:12px">${this.escHtml(e.kontragent || '—')}</td>
        <td class="mono" style="font-size:11px;color:var(--accent-light)">${this.escHtml(e.inn || '—')}</td>
        <td>
          <div style="display:flex;gap:6px;justify-content:flex-end">
            <button class="btn btn-sm btn-outline" style="padding:2px 8px;font-size:10px" onclick="Bank.openEditModal('${e.id}')">✏️</button>
            <button class="btn btn-sm btn-outline" style="padding:2px 8px;font-size:10px;color:var(--red);border-color:var(--red)" onclick="Bank.deleteEntry('${e.id}')">🗑️</button>
          </div>
        </td>
      </tr>
    `).join('');
  },

  async deleteEntry(id) {
    if (!confirm("Haqiqatan ham o'chirmoqchimisiz?")) return;
    try {
      const res = await API.del('/api/bank/' + id);
      if (!res.ok) {
        alert('Xato: ' + (res.error || "O'chirib bo'lmadi"));
        return;
      }
      this.entries = this.entries.filter(e => e.id !== id);
      this.sverkaData = this.sverkaData.filter(e => e.id !== id);
      this.renderJurnal();
      this.renderSverka();
      this.updateHubCounts();
    } catch (e) {
      alert('Xato: ' + e.message);
    }
  },

  showDetail(id) {
    const entry = this.getEntryById(id);
    if (!entry) return;
    alert(
      `Sana: ${entry.sana}\n` +
      `Dok №: ${entry.doc_number}\n` +
      `Summa: ${Utils.formatSum(entry.summa)} so'm\n` +
      `Ma'lumot: ${entry.info}\n` +
      `Kontragent: ${entry.kontragent}\n` +
      `INN: ${entry.inn}`
    );
  },

  async loadSverka() {
    try {
      const res = await API.get('/api/bank/sverka');
      if (res.ok) {
        this.sverkaData = res.data || [];
        // Firma datalist ni to'ldirish
        const firmas = [...new Set(this.sverkaData.map(e => e.kontragent).filter(Boolean))].sort();
        const dl = document.getElementById('sv-firma-list');
        if (dl) dl.innerHTML = firmas.map(f => `<option value="${this.escHtml(f)}">`).join('');
      }
    } catch (e) {
      console.error('Sverka load error:', e);
    }
  },

  onSverkaFirmaInput() { /* live filter placeholder */ },

  showAktSverka() {
    const firmaVal = (document.getElementById('sv-firma-input')?.value || '').trim();
    const fromVal = document.getElementById('sv-from')?.value || '';
    const toVal = document.getElementById('sv-to')?.value || '';
    const resultArea = document.getElementById('sv-result-area');
    if (!resultArea) return;

    if (!firmaVal) {
      resultArea.innerHTML = `<div style="text-align:center;padding:50px;color:var(--text-muted)"><div style="font-size:42px;margin-bottom:10px">🔍</div><div>Firma nomi kiriting</div></div>`;
      return;
    }

    // Filtrlash
    let rows = this.sverkaData.filter(e => {
      const k = (e.kontragent || '').toLowerCase();
      const match = k.includes(firmaVal.toLowerCase()) || (e.firmName || '').toLowerCase().includes(firmaVal.toLowerCase());
      if (!match) return false;
      if (fromVal && e.sana < fromVal) return false;
      if (toVal && e.sana > toVal) return false;
      return true;
    });

    if (!rows.length) {
      resultArea.innerHTML = `<div class="card" style="text-align:center;padding:40px;color:var(--text-muted)"><div style="font-size:36px;margin-bottom:10px">📭</div><div><b>${this.escHtml(firmaVal)}</b> uchun yozuvlar topilmadi</div></div>`;
      return;
    }

    rows = rows.sort((a, b) => (a.sana || '') < (b.sana || '') ? -1 : 1);

    const firma = this.sverkaData.find(e => (e.kontragent || '').toLowerCase().includes(firmaVal.toLowerCase()));
    const firmaName = firma?.firmName || firmaVal;
    const firmaInfo = App?.data?.firms?.find(f => f.name === firmaName);
    const tel = firmaInfo?.phone || '';

    const periodStr = fromVal && toVal ? `${this._fmtDateRu(fromVal)} - ${this._fmtDateRu(toVal)}` : (fromVal ? `${this._fmtDateRu(fromVal)} dan` : (toVal ? `${this._fmtDateRu(toVal)} gacha` : 'Barcha davr'));

    let totalKirim = 0; let totalChiqim = 0;
    const tableRows = rows.map((e, i) => {
      const summa = Number(e.summa) || 0;
      const isKirim = (e.tur || 'debit') !== 'credit';
      if (isKirim) totalKirim += summa; else totalChiqim += summa;
      return `<tr>
        <td class="mono" style="color:var(--text-muted);text-align:center">${i + 1}</td>
        <td style="font-size:12px">${this.escHtml(e.doc_number || e.info || '—')}</td>
        <td class="mono" style="font-size:11px;color:var(--text-muted)">${this._fmtDateRu(e.sana)}</td>
        <td class="mono" style="color:var(--green);text-align:right">${isKirim ? Utils.formatNumber(summa) : ''}</td>
        <td class="mono" style="color:var(--red);text-align:right">${!isKirim ? Utils.formatNumber(summa) : ''}</td>
      </tr>`;
    }).join('');

    const saldo = totalKirim - totalChiqim;

    resultArea.innerHTML = `
      <div class="card" style="max-width:800px;margin:0 auto">
        <div style="text-align:center;padding-bottom:16px;border-bottom:1px solid var(--border);margin-bottom:16px">
          <div style="font-size:18px;font-weight:700;margin-bottom:4px">${this.escHtml(firmaName)}</div>
          ${tel ? `<div style="font-size:13px;color:var(--text-secondary)">Тел: ${this.escHtml(tel)}</div>` : ''}
          <div style="font-size:12px;color:var(--text-muted);margin-top:6px">За период: ${periodStr}</div>
        </div>
        <div style="display:flex;justify-content:flex-end;gap:8px;margin-bottom:12px">
          <button class="btn btn-sm btn-outline" onclick="Bank.exportAktSverka('xlsx')">📄 XLS</button>
          <button class="btn btn-sm btn-outline" onclick="window.print()">🖨️ Chop</button>
        </div>
        <div style="overflow-x:auto">
          <table class="table" style="width:100%;font-size:13px">
            <thead>
              <tr style="background:var(--bg-secondary)">
                <th style="text-align:center;width:40px">№</th>
                <th>Dokument</th>
                <th>Sana</th>
                <th style="text-align:right">Kirim (С)</th>
                <th style="text-align:right">Chiqim (С)</th>
              </tr>
            </thead>
            <tbody>
              ${tableRows}
            </tbody>
            <tfoot>
              <tr style="background:var(--bg-secondary);font-weight:700;border-top:2px solid var(--border)">
                <td colspan="3" style="text-align:right">Оборот за период:</td>
                <td class="mono" style="text-align:right;color:var(--green)">${Utils.formatNumber(totalKirim)}</td>
                <td class="mono" style="text-align:right;color:var(--red)">${Utils.formatNumber(totalChiqim)}</td>
              </tr>
              <tr style="background:var(--bg-secondary)">
                <td colspan="3" style="text-align:right;font-weight:700">Сальдо итоговый:</td>
                <td colspan="2" class="mono" style="text-align:right;font-size:15px;font-weight:700;color:${saldo >= 0 ? 'var(--green)' : 'var(--red)'}">${Utils.formatNumber(Math.abs(saldo))} ${saldo >= 0 ? 'Дебет' : 'Кредит'}</td>
              </tr>
            </tfoot>
          </table>
        </div>
      </div>
    `;
    this._lastAktRows = rows;
    this._lastAktFirma = firmaName;
    this._lastAktPeriod = periodStr;
  },

  _fmtDateRu(sana) {
    if (!sana) return '—';
    const d = String(sana).slice(0, 10).split('-');
    if (d.length === 3) return `${d[2]}.${d[1]}.${d[0]}`;
    return sana;
  },

  exportAktSverka(format) {
    const rows = this._lastAktRows;
    if (!rows?.length) { alert('Avval aks sverka natijasini chiqaring.'); return; }
    if (format === 'xlsx') {
      const data = rows.map((r, i) => ({
        '№': i + 1,
        'Dokument': r.doc_number || r.info || '',
        'Sana': this._fmtDateRu(r.sana),
        'Kirim': (r.tur || 'debit') !== 'credit' ? Number(r.summa) : 0,
        'Chiqim': (r.tur || 'debit') === 'credit' ? Number(r.summa) : 0,
      }));
      const ws = XLSX.utils.json_to_sheet(data);
      const wb = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(wb, ws, 'Aks Sverka');
      XLSX.writeFile(wb, `aks-sverka-${this._lastAktFirma || 'firma'}.xlsx`);
    }
  },

  renderSverka() { /* eski compatibility — showAktSverka orqali */ },

  getFilteredSverkaRows() {
    const filter = document.getElementById('bank-sverka-filter')?.value || 'all';
    const search = (document.getElementById('bank-sverka-search')?.value || '').toLowerCase();

    let filtered = this.sverkaData.slice();
    if (filter === 'matched') filtered = filtered.filter(e => e.matched);
    if (filter === 'unmatched') filtered = filtered.filter(e => !e.matched);

    if (search) {
      filtered = filtered.filter(e =>
        (e.sana || '').toLowerCase().includes(search) ||
        (e.kontragent || '').toLowerCase().includes(search) ||
        (e.inn || '').toLowerCase().includes(search) ||
        (e.firmName || '').toLowerCase().includes(search) ||
        String(e.summa).includes(search)
      );
    }
    return filtered;
  },

  exportSverka(format) {
    const rows = this.getFilteredSverkaRows();
    if (!rows.length) {
      alert("Avval aks sverka natijasini chiqaring.");
      return;
    }

    if (format === 'xlsx') {
      const data = rows.map((r, i) => ({
        '#': i + 1,
        Sana: r.sana || '',
        Summa: Number(r.summa) || 0,
        Kontragent: r.kontragent || '',
        INN: r.inn || '',
        Topildi: r.matched ? 'Ha' : "Yo'q",
        Firma: r.firmName || ''
      }));
      const ws = XLSX.utils.json_to_sheet(data);
      const wb = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(wb, ws, 'Aks Sverka');
      XLSX.writeFile(wb, 'bank_aks_sverka_' + new Date().toISOString().slice(0, 10) + '.xlsx');
      return;
    }

    const html = `
      <html>
      <head>
        <title>Bank Aks Sverka</title>
        <style>
          body { font-family: Arial, sans-serif; padding: 24px; color: #111; }
          h1 { margin: 0 0 8px; font-size: 24px; }
          p { margin: 0 0 16px; color: #444; }
          table { width: 100%; border-collapse: collapse; }
          th, td { border: 1px solid #ccc; padding: 8px; font-size: 12px; text-align: left; }
          th { background: #f3f4f6; }
        </style>
      </head>
      <body>
        <h1>Bank Aks Sverka</h1>
        <p>Sana: ${new Date().toLocaleString('uz-UZ')}</p>
        <table>
          <thead>
            <tr><th>#</th><th>Sana</th><th>Summa</th><th>Kontragent</th><th>INN</th><th>Bizda</th></tr>
          </thead>
          <tbody>
            ${rows.map((r, i) => `
              <tr>
                <td>${i + 1}</td>
                <td>${Utils.escapeHtml(r.sana || '')}</td>
                <td>${Utils.formatSum(r.summa || 0)}</td>
                <td>${Utils.escapeHtml(r.kontragent || '')}</td>
                <td>${Utils.escapeHtml(r.inn || '')}</td>
                <td>${Utils.escapeHtml(r.firmName || "Topilmadi")}</td>
              </tr>
            `).join('')}
          </tbody>
        </table>
      </body>
      </html>
    `;

    const win = window.open('', '_blank');
    if (!win) return;
    win.document.open();
    win.document.write(html);
    win.document.close();
    win.focus();
    win.print();
  },

  async showJournalMatches(id) {
    try {
      const res = await API.get('/api/bank/' + id + '/journal');
      if (!res.ok) {
        alert(res.error || "Ma'lumot topilmadi");
        return;
      }

      const data = res.data || {};
      const entry = data.entry || this.getEntryById(id);
      const firm = data.firm;
      const journal = data.journal || [];

      this.closeJournalModal();

      let bodyHtml = '';
      if (!firm) {
        bodyHtml = `
          <div class="empty-state" style="padding:24px 0 8px">
            <div class="empty-state-icon">🔎</div>
            <div class="empty-state-text">Bu bank yozuvi uchun INN bo'yicha firma topilmadi.</div>
          </div>
        `;
      } else if (!journal.length) {
        bodyHtml = `
          <div class="empty-state" style="padding:24px 0 8px">
            <div class="empty-state-icon">📭</div>
            <div class="empty-state-text">${this.escHtml(firm.name)} firmasi bo'yicha jurnal yozuvi topilmadi.</div>
          </div>
        `;
      } else {
        bodyHtml = `
          <div style="margin-bottom:12px;color:var(--text-secondary);font-size:13px">
            <strong>${journal.length}</strong> ta jurnal yozuvi topildi
          </div>
          <div style="overflow:auto;max-height:50vh;border:1px solid var(--border);border-radius:12px">
            <table class="data-table" style="min-width:760px">
              <thead>
                <tr>
                  <th>Sana</th>
                  <th>Tur</th>
                  <th>Obyekt</th>
                  <th>Mahsulot</th>
                  <th>Miqdor</th>
                  <th>Summa</th>
                  <th>Operator</th>
                </tr>
              </thead>
              <tbody>
                ${journal.map(item => `
                  <tr>
                    <td class="mono" style="font-size:11px">${this.escHtml(item.sana || '—')}</td>
                    <td>${this.escHtml(item.tur || '—')}</td>
                    <td>${this.escHtml(item.obyekt || '—')}</td>
                    <td>${this.escHtml(item.mahsulot || '—')}</td>
                    <td class="mono">${Utils.formatNumber(item.miqdor || 0)}</td>
                    <td class="mono" style="color:${item.tur === 'Kirim' ? 'var(--green)' : 'var(--red)'}">${Utils.formatSum(item.summa || 0)}</td>
                    <td>${this.escHtml(item.operator || '—')}</td>
                  </tr>
                `).join('')}
              </tbody>
            </table>
          </div>
        `;
      }

      const html = `
        <div id="bank-journal-modal" onclick="Bank.onBackdropClose(event, 'bank-journal-modal')" style="position:fixed;inset:0;background:rgba(0,0,0,0.72);z-index:10020;display:flex;align-items:center;justify-content:center;padding:20px">
          <div class="modal-content" style="background:var(--bg-card);border-radius:var(--radius-lg);width:min(1100px,96vw);max-height:92vh;overflow:auto;border:1px solid var(--border);padding:24px">
            <div style="display:flex;align-items:flex-start;justify-content:space-between;gap:16px;margin-bottom:18px">
              <div>
                <div style="font-size:20px;font-weight:700;color:var(--text);margin-bottom:6px">Aks Sverka Jurnali</div>
                <div style="font-size:13px;color:var(--text-secondary)">Sanani yoki summani ikki marta bosib ochilgan bog'langan yozuvlar</div>
              </div>
              <button class="btn btn-outline btn-sm" onclick="Bank.closeJournalModal()">✕</button>
            </div>
            <div class="card" style="padding:16px;margin-bottom:18px;background:rgba(99,102,241,0.06)">
              <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(160px,1fr));gap:12px">
                <div><div style="font-size:11px;color:var(--text-muted)">Sana</div><div class="mono">${this.escHtml(entry?.sana || '—')}</div></div>
                <div><div style="font-size:11px;color:var(--text-muted)">Summa</div><div class="mono" style="color:var(--red);font-weight:700">${Utils.formatSum(entry?.summa || 0)}</div></div>
                <div><div style="font-size:11px;color:var(--text-muted)">INN</div><div class="mono">${this.escHtml(entry?.inn || '—')}</div></div>
                <div><div style="font-size:11px;color:var(--text-muted)">Mos firma</div><div>${this.escHtml(firm?.name || 'Topilmadi')}</div></div>
              </div>
              <div style="margin-top:12px;font-size:13px;color:var(--text-secondary)">
                <strong>Kontragent:</strong> ${this.escHtml(entry?.kontragent || '—')}
              </div>
            </div>
            ${bodyHtml}
          </div>
        </div>
      `;

      document.body.insertAdjacentHTML('beforeend', html);
    } catch (e) {
      alert('Xato: ' + e.message);
    }
  },

  openEditModal(id) {
    const entry = this.getEntryById(id) || this.sverkaData.find(item => item.id === id);
    if (!entry) return;

    this.closeEditModal();
    const html = `
      <div id="bank-edit-modal" onclick="Bank.onBackdropClose(event, 'bank-edit-modal')" style="position:fixed;inset:0;background:rgba(0,0,0,0.72);z-index:10021;display:flex;align-items:center;justify-content:center;padding:20px">
        <div class="modal-content" style="background:var(--bg-card);border-radius:var(--radius-lg);width:min(760px,96vw);max-height:92vh;overflow:auto;border:1px solid var(--border);padding:24px">
          <div style="display:flex;align-items:center;justify-content:space-between;gap:12px;margin-bottom:20px">
            <div>
              <div style="font-size:20px;font-weight:700">Bank yozuvini tahrirlash</div>
              <div style="font-size:13px;color:var(--text-secondary)">Aks sverka va jurnal uchun yozuv ma'lumotlarini yangilang</div>
            </div>
            <button class="btn btn-outline btn-sm" onclick="Bank.closeEditModal()">✕</button>
          </div>
          <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:14px">
            <div>
              <label style="display:block;font-size:12px;color:var(--text-secondary);margin-bottom:6px">Sana</label>
              <input id="bank-edit-sana" class="f-input" value="${this.escAttr(entry.sana || '')}" />
            </div>
            <div>
              <label style="display:block;font-size:12px;color:var(--text-secondary);margin-bottom:6px">Dok raqam</label>
              <input id="bank-edit-doc" class="f-input" value="${this.escAttr(entry.doc_number || '')}" />
            </div>
            <div>
              <label style="display:block;font-size:12px;color:var(--text-secondary);margin-bottom:6px">Summa</label>
              <input id="bank-edit-summa" class="f-input" inputmode="decimal" value="${this.escAttr(String(entry.summa || 0))}" />
            </div>
            <div>
              <label style="display:block;font-size:12px;color:var(--text-secondary);margin-bottom:6px">INN</label>
              <input id="bank-edit-inn" class="f-input mono" value="${this.escAttr(entry.inn || '')}" />
            </div>
            <div style="grid-column:1 / -1">
              <label style="display:block;font-size:12px;color:var(--text-secondary);margin-bottom:6px">Kontragent</label>
              <input id="bank-edit-kontragent" class="f-input" value="${this.escAttr(entry.kontragent || '')}" />
            </div>
            <div style="grid-column:1 / -1">
              <label style="display:block;font-size:12px;color:var(--text-secondary);margin-bottom:6px">Ma'lumot</label>
              <textarea id="bank-edit-info" class="f-input" style="min-height:110px;resize:vertical">${this.escHtml(entry.info || '')}</textarea>
            </div>
          </div>
          <div style="display:flex;justify-content:flex-end;gap:10px;margin-top:20px">
            <button class="btn btn-outline" onclick="Bank.closeEditModal()">Bekor qilish</button>
            <button class="btn btn-primary" onclick="Bank.saveEdit('${entry.id}')">Saqlash</button>
          </div>
        </div>
      </div>
    `;

    document.body.insertAdjacentHTML('beforeend', html);
  },

  async saveEdit(id) {
    const payload = {
      sana: document.getElementById('bank-edit-sana')?.value.trim() || '',
      doc_number: document.getElementById('bank-edit-doc')?.value.trim() || '',
      summa: this.parseSum(document.getElementById('bank-edit-summa')?.value || '0'),
      inn: document.getElementById('bank-edit-inn')?.value.trim() || '',
      kontragent: document.getElementById('bank-edit-kontragent')?.value.trim() || '',
      info: document.getElementById('bank-edit-info')?.value.trim() || ''
    };

    try {
      const res = await API.put('/api/bank/' + id, payload);
      if (!res.ok) {
        alert(res.error || "Saqlab bo'lmadi");
        return;
      }

      this.closeEditModal();
      await this.loadData();
      if (document.getElementById('bank-view-sverka')?.style.display !== 'none') {
        await this.loadSverka();
      }
    } catch (e) {
      alert('Xato: ' + e.message);
    }
  },

  closeEditModal() {
    document.getElementById('bank-edit-modal')?.remove();
  },

  closeJournalModal() {
    document.getElementById('bank-journal-modal')?.remove();
  },

  onBackdropClose(event, id) {
    if (event.target?.id === id) {
      document.getElementById(id)?.remove();
    }
  },

  getEntryById(id) {
    return this.entries.find(e => e.id === id);
  },

  escHtml(str) {
    if (str === null || str === undefined) return '';
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  },

  escAttr(str) {
    return this.escHtml(str);
  }
};
