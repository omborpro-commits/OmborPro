/**
 * Jurnal — Jurnal va Tarix tab
 */
const Jurnal = {
  expandedGroup: null,

  // Asosiy tur — DOIM faqat Kirim yoki Chiqim. Vozvrat/boshqalar Chiqim hisoblanadi
  // (obyektdan chiqadi); haqiqiy sabab 2-ustun (kategoriya) da ko'rsatiladi.
  _asosiyTur(r) {
    return (r && r.tur === 'Kirim') ? 'Kirim' : 'Chiqim';
  },

  // Yozuvning "ikkinchi turi" (kategoriya) — mavjud maydonlardan avtomatik aniqlanadi.
  // Backend bilan bir xil qoida: bot/hisobot.js dagi kategoriya() bilan mos bo'lishi kerak.
  _kategoriya(r) {
    if (!r) return '—';
    if (r.abyom_id) return 'Abyom';
    const tomon = String(r.tomon || '');
    const izoh = String(r.izoh || '');
    if (/^Transfer/i.test(tomon) || /^Transfer:/i.test(izoh)) return 'Transfer';
    if (tomon === 'Inventarizatsiya') return 'Inventarizatsiya';
    if (r.tur === 'Vozvrat') return 'Vozvrat';
    if (r.tur === 'Kirim') return 'Firmadan';
    return 'Rasxot';
  },

  render() {
    const jurnal = App.data.jurnal || [];
    const obyekt = document.getElementById('jurnal-obyekt-filter')?.value || 'Barchasi';
    const turFilter = document.getElementById('jurnal-type-filter')?.value || 'Barchasi';
    const katFilter = document.getElementById('jurnal-kat-filter')?.value || 'Barchasi';
    const search = (document.getElementById('jurnal-search')?.value || '').toLowerCase().trim();

    let filtered = [...jurnal];
    if (obyekt !== 'Barchasi') filtered = filtered.filter(r => r.obyekt === obyekt);
    if (turFilter !== 'Barchasi') filtered = filtered.filter(r => this._asosiyTur(r) === turFilter);
    if (katFilter !== 'Barchasi') filtered = filtered.filter(r => this._kategoriya(r) === katFilter);
    if (search) filtered = filtered.filter(r =>
      (r.mahsulot || '').toLowerCase().includes(search) ||
      (r.tomon || '').toLowerCase().includes(search) ||
      (r.sana || '').toLowerCase().includes(search)
    );

    // Group
    const groups = new Map();
    filtered.forEach(r => {
      const key = `${r.sana || ''}-${r.operator || ''}-${r.obyekt || ''}-${r.tomon || ''}-${r.tur}`;
      if (!groups.has(key)) groups.set(key, { key, sana: r.sana, tur: r.tur, obyekt: r.obyekt, tomon: r.tomon, items: [], totalSum: 0, totalMiqdor: 0 });
      const g = groups.get(key);
      g.items.push(r);
      g.totalSum += Number(r.summa) || 0;
      g.totalMiqdor += Number(r.miqdor) || 0;
    });

    const groupList = Array.from(groups.values());

    // Har bir guruh uchun minCreatedAt ni aniqlaymiz (raqamlash barqaror bo'lishi uchun)
    groupList.forEach(g => {
      g.minCreatedAt = g.items.reduce((min, it) => {
        const t = it.created_at ? new Date(it.created_at).getTime() : (Utils.parseDate(it.sana)?.getTime() || 0);
        return min == null ? t : Math.min(min, t);
      }, null);
    });

    // Barqaror raqamlash: eng eski guruh 1, yangi guruh oxiriga qo'shiladi (eski raqamlar o'zgarmaydi)
    const asc = [...groupList].sort((a, b) => (a.minCreatedAt || 0) - (b.minCreatedAt || 0));
    const seqByKey = new Map();
    asc.forEach((g, idx) => seqByKey.set(g.key, idx + 1));

    // Ko'rinish: odatdagidek eng yangilar yuqorida qolsin
    groupList.sort((a, b) => (b.minCreatedAt || 0) - (a.minCreatedAt || 0));

    document.getElementById('jurnal-count2').textContent = groupList.length + ' guruh';

    if (!groupList.length) {
      document.getElementById('jurnal-rows').innerHTML = '<tr><td colspan="9" class="empty-state"><div class="empty-state-icon">📜</div><div class="empty-state-text">Topilmadi</div></td></tr>';
      this.renderOverview([]);
      return;
    }

    let html = '';
    groupList.forEach((g, gi) => {
      const exp = this.expandedGroup === g.key;
      const safeKey = g.key.replace(/'/g, "\\'").replace(/"/g, '&quot;');
      const seq = seqByKey.get(g.key) || (gi + 1);
      const nklBtn = g.tur === 'Kirim' ? this._nklBtn(g.items[0]) : '';
      const tomonCell = (g.tomon || '—') + nklBtn;
      // Tahrirlash/o'chirish ruxsati — guruh obyekti bo'yicha (obyekt sozlamasiga mos)
      const canEdit = App.canDoAction('jurnal_edit', g.obyekt);
      const canDelete = App.canDoAction('jurnal_delete', g.obyekt);
      const kat = this._kategoriya(g.items[0]);
      const asosiy = this._asosiyTur({ tur: g.tur });
      const turBadge = asosiy === 'Kirim'
        ? '<span class="badge badge-kirim">KIRIM</span>'
        : '<span class="badge badge-chiqim">CHIQIM</span>';
      html += `<tr class="jurnal-group ${exp ? 'expanded' : ''}" onclick="Jurnal.toggle('${safeKey}')" style="cursor:pointer">
        <td class="mono" style="color:var(--text-muted)">${String(seq).padStart(3, '0')}</td>
        <td class="mono" style="font-size:11px;color:var(--text-muted)">${g.sana || '—'}</td>
        <td>${turBadge}</td>
        <td><span class="badge" style="background:var(--bg-secondary);color:var(--text-secondary);font-size:10px">${kat}</span></td>
        <td style="font-size:11px;color:var(--text-secondary)">${g.obyekt || '—'}</td>
        <td class="mono" style="font-size:12px;color:var(--text-secondary)">${g.items.length} mahsulot</td>
        <td class="mono" style="color:${g.tur === 'Kirim' ? 'var(--green)' : 'var(--red)'}">${Utils.formatSum(g.totalSum)}</td>
        <td style="color:var(--text-secondary)">${tomonCell}</td>
        <td onclick="event.stopPropagation()"><span class="toggle-icon ${exp ? 'open' : ''}"><img src="/icons/${exp ? 'arrow-down' : 'arrow-right'}.png" alt=""></span></td>
      </tr>`;
      if (exp) {
        html += `<tr>
          <td colspan="9" style="padding: 0; border: none;">
            <div style="background: rgba(99, 102, 241, 0.05); border: 1px solid rgba(99, 102, 241, 0.2); border-radius: 8px; margin: 8px 16px; padding: 16px; box-shadow: inset 0 2px 4px rgba(0,0,0,0.1);">
              <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 12px; border-bottom: 1px dashed rgba(255,255,255,0.1); padding-bottom: 12px;">
                <div style="font-size: 13px; color: var(--text-secondary);">
                  <strong>${g.tomon || '—'}</strong> - ${g.items.length} ta mahsulot
                  ${(() => { const fotoMatch = (g.items[0]?.izoh || '').match(/\[Foto:\s*(https?:\/\/[^\]]+)\]/); return fotoMatch ? `<a href="${fotoMatch[1]}" target="_blank" rel="noopener" title="Nakladnoy rasmi" style="margin-left:8px;text-decoration:none;font-size:16px">📷</a>` : ''; })()}
                  ${g.tur === 'Kirim' ? this._nklBtn(g.items[0], true) : ''}
                  ${g.tur === 'Kirim' ? this._qrBtn(safeKey) : ''}
                </div>
                <div style="display: flex; gap: 8px;">
                  ${canEdit ? `<button class="btn btn-sm btn-primary" onclick="Jurnal.editGroup('${safeKey}')" style="padding: 6px 12px; font-size: 11px;">Tahrirlash</button>` : ''}
                  ${canDelete ? `<button class="btn btn-sm btn-outline" onclick="Jurnal.deleteGroup('${safeKey}')" style="padding: 6px 12px; font-size: 11px; color: var(--red); border-color: var(--red);">O'chirish</button>` : ''}
                </div>
              </div>
              <table style="width: 100%; border-collapse: collapse; margin-top: 8px;">
                <thead>
                  <tr>
                    <th style="padding: 6px 8px; font-size: 11px; color: var(--text-muted); border-bottom: 1px solid rgba(255,255,255,0.05); text-align: left;">#</th>
                    <th style="padding: 6px 8px; font-size: 11px; color: var(--text-muted); border-bottom: 1px solid rgba(255,255,255,0.05); text-align: left;">Mahsulot</th>
                    <th style="padding: 6px 8px; font-size: 11px; color: var(--text-muted); border-bottom: 1px solid rgba(255,255,255,0.05); text-align: left;">Blok/Qavat</th>
                    <th style="padding: 6px 8px; font-size: 11px; color: var(--text-muted); border-bottom: 1px solid rgba(255,255,255,0.05); text-align: left;">Miqdor</th>
                    <th style="padding: 6px 8px; font-size: 11px; color: var(--text-muted); border-bottom: 1px solid rgba(255,255,255,0.05); text-align: left;">Narx</th>
                    <th style="padding: 6px 8px; font-size: 11px; color: var(--text-muted); border-bottom: 1px solid rgba(255,255,255,0.05); text-align: left;">Summa</th>
                  </tr>
                </thead>
                <tbody>
`;
        g.items.forEach((item, index) => {
          // blok/qavat avval ustundan, bo'lmasa izohdan
          let itemLoc = [item.blok, item.qavat].filter(Boolean).join('/');
          if (!itemLoc) {
            const itemLocM = (item.izoh || '').match(/Rasxot \S+ \| (.+)$/);
            itemLoc = itemLocM ? itemLocM[1] : '';
          }
          html += `<tr class="jurnal-detail" id="jrn-row-${item.id}" style="border-bottom: 1px solid rgba(255,255,255,0.02);">
            <td class="mono" style="padding: 8px; color: var(--text-muted); font-size: 12px;">${index + 1}</td>
            <td style="padding: 8px; font-weight: 500; font-size: 13px;" class="edit-mahsulot">${item.mahsulot || '—'}</td>
            <td style="padding: 8px; font-size: 12px;">${itemLoc ? `<span style="background:var(--bg-secondary);color:var(--accent);padding:2px 7px;border-radius:5px;font-weight:600;white-space:nowrap">📁 ${itemLoc}</span>` : '<span style="color:var(--text-muted)">—</span>'}</td>
            <td class="mono edit-miqdor" style="padding: 8px; font-size: 13px;">${Utils.formatNumber(item.miqdor)}</td>
            <td class="mono edit-narx" style="padding: 8px; font-size: 13px;">${item.narx ? Utils.formatSum(item.narx) : '—'}</td>
            <td class="mono edit-summa" style="padding: 8px; font-size: 13px; color:${item.tur === 'Kirim' ? 'var(--green)' : 'var(--red)'}">${Utils.formatSum(item.summa)}</td>
          </tr>`;
        });
        html += `
                </tbody>
              </table>
            </div>
          </td>
        </tr>`;
      }
    });
    document.getElementById('jurnal-rows').innerHTML = html;
    this.renderOverview(filtered);
  },

  // jurnal.webp uslubidagi o'ng panel — umumiy ko'rinish
  renderOverview(filtered) {
    const set = (id, v) => { const el = document.getElementById(id); if (el) el.textContent = v; };
    const rows = filtered || [];
    let kirim = 0, chiqim = 0;
    const katMap = {}, obyMap = {};
    rows.forEach(r => {
      const s = Number(r.summa) || 0;
      if (this._asosiyTur(r) === 'Kirim') kirim += s; else chiqim += s;
      const k = this._kategoriya(r);
      katMap[k] = (katMap[k] || 0) + s;
      const o = r.obyekt || '—';
      obyMap[o] = (obyMap[o] || 0) + s;
    });
    set('jrn-ov-count', Utils.formatNumber(rows.length));
    set('jrn-ov-kirim', Utils.formatCompact(kirim));
    set('jrn-ov-chiqim', Utils.formatCompact(chiqim));

    const katEl = document.getElementById('jrn-ov-kat');
    if (katEl) {
      const ent = Object.entries(katMap).sort((a, b) => b[1] - a[1]);
      const max = ent.length ? Math.max(...ent.map(e => e[1])) : 0;
      katEl.innerHTML = ent.length ? ent.map(([k, v]) => `
        <div class="jrn-ov-bar-row">
          <div class="jrn-ov-bar-head"><span>${Utils.escapeHtml(k)}</span><span class="mono">${Utils.formatCompact(v)}</span></div>
          <div class="jrn-ov-bar"><div class="jrn-ov-bar-fill" style="width:${max ? Math.max(4, v / max * 100) : 0}%"></div></div>
        </div>`).join('') : '<div class="jrn-ov-empty">Maʼlumot yo\'q</div>';
    }

    const obyEl = document.getElementById('jrn-ov-obyekt');
    if (obyEl) {
      const ent = Object.entries(obyMap).sort((a, b) => b[1] - a[1]).slice(0, 5);
      obyEl.innerHTML = ent.length ? ent.map(([o, v]) => `
        <div class="jrn-ov-obj-row">
          <span class="jrn-ov-obj-name" title="${Utils.escapeHtml(o)}">${Utils.obyektIco(o)} ${Utils.escapeHtml(o)}</span>
          <span class="mono jrn-ov-obj-val">${Utils.formatCompact(v)}</span>
        </div>`).join('') : '<div class="jrn-ov-empty">Maʼlumot yo\'q</div>';
    }
  },

  toggle(key) {
    this.expandedGroup = this.expandedGroup === key ? null : key;
    this.render();
  },

  // Yozuvdan nakladnoy ma'lumotini ajratadi (ustunlardan yoki eski izoh matnidan)
  _nakladnoyInfo(item) {
    if (!item) return null;
    let no = item.nakladnoy_no || '';
    let img = item.nakladnoy_img || '';
    let id = item.nakladnoy_id || '';
    const izoh = item.izoh || '';
    if (!id) { const m = izoh.match(/Nakladnoy:\s*(\S+)/); if (m) id = m[1]; }
    if (!img) { const m = izoh.match(/nkl:(\S+)/); if (m) img = m[1]; }
    if (!img) { const m = izoh.match(/\[Foto:\s*(https?:\/\/[^\]]+)\]/); if (m) img = m[1]; }
    return (no || img || id) ? { no, img, id } : null;
  },

  _nklBtn(item, big) {
    const info = this._nakladnoyInfo(item);
    if (!info) return '';
    const e = s => String(s || '').replace(/'/g, "\\'").replace(/"/g, '&quot;');
    const sz = big ? 'padding:4px 10px;font-size:12px' : 'padding:2px 7px;font-size:11px';
    return `<button onclick="event.stopPropagation();Jurnal.showNakladnoy('${e(info.no)}','${e(info.img)}','${e(info.id)}')" title="Nakladnoyni ko'rish" style="margin-left:6px;background:var(--accent-dim);color:var(--accent-light);border:1px solid var(--accent);border-radius:5px;${sz};cursor:pointer">📄</button>`;
  },

  // Kirim guruhi uchun "Mahsulot QR kodlari" tugmasi
  _qrBtn(safeKey) {
    return `<button onclick="event.stopPropagation();Jurnal.openQrSelect('${safeKey}')" title="Mahsulot QR kodlari" style="margin-left:6px;background:rgba(16,185,129,0.12);color:#10b981;border:1px solid #10b981;border-radius:5px;padding:4px 10px;font-size:12px;cursor:pointer">🏷️ QR kodlar</button>`;
  },

  // Guruhdagi mahsulotlarni tanlab QR yaratish/ulashish modali
  openQrSelect(key) {
    const jurnal = App.data.jurnal || [];
    const items = jurnal.filter(item => {
      const itemKey = `${item.sana || ''}-${item.operator || ''}-${item.obyekt || ''}-${item.tomon || ''}-${item.tur}`;
      return itemKey === key;
    });
    if (!items.length) { alert('Mahsulotlar topilmadi'); return; }
    // Nom bo'yicha takrorlanmas ro'yxat + katalogdan id (QR uchun)
    const katalog = App.data.katalog || [];
    const seen = new Set();
    const prods = [];
    items.forEach(it => {
      const nom = (it.mahsulot || '').trim();
      if (!nom || seen.has(nom.toLowerCase())) return;
      seen.add(nom.toLowerCase());
      const cat = katalog.find(k => (k.nom || '').toLowerCase() === nom.toLowerCase());
      prods.push({ nom, id: cat ? cat.id : '', olv: cat ? cat.olv : (it.olv || '') });
    });
    this._qrModalProds = prods;
    const rows = prods.map((p, i) => `
      <label style="display:flex;align-items:center;gap:10px;padding:9px 4px;border-bottom:1px solid var(--border);cursor:pointer">
        <input type="checkbox" class="qr-sel-cb" data-i="${i}" checked style="width:17px;height:17px;accent-color:#10b981">
        <span style="flex:1;font-size:13px">${this._esc(p.nom)}</span>
        ${p.id ? '' : '<span style="font-size:10px;color:var(--text-muted)">katalogda yo\'q — nom bo\'yicha</span>'}
      </label>`).join('');
    const html = `
      <div id="qr-sel-modal" style="position:fixed;inset:0;background:rgba(0,0,0,0.75);z-index:10002;display:flex;align-items:center;justify-content:center;padding:20px" onclick="if(event.target===this)this.remove()">
        <div style="background:var(--bg-card);border:1px solid var(--border);border-radius:14px;max-width:480px;width:100%;max-height:90vh;display:flex;flex-direction:column;overflow:hidden">
          <div style="display:flex;justify-content:space-between;align-items:center;padding:20px 22px 10px">
            <h3 style="font-size:17px;font-weight:700">🏷️ Mahsulot QR kodlari</h3>
            <button onclick="document.getElementById('qr-sel-modal').remove()" style="background:transparent;border:none;color:var(--text-muted);font-size:22px;cursor:pointer">✕</button>
          </div>
          <div style="padding:0 22px 8px;display:flex;gap:8px">
            <button class="btn btn-sm btn-outline" onclick="Jurnal._qrToggleAll(true)" style="padding:4px 10px;font-size:12px">Hammasi</button>
            <button class="btn btn-sm btn-outline" onclick="Jurnal._qrToggleAll(false)" style="padding:4px 10px;font-size:12px">Hech biri</button>
          </div>
          <div style="flex:1;overflow-y:auto;padding:0 22px">${rows}</div>
          <div style="display:flex;gap:8px;padding:16px 22px;border-top:1px solid var(--border)">
            <button class="btn btn-outline" style="flex:1" onclick="Jurnal.qrSelectShare(this)">📤 Ulashish</button>
            <button class="btn btn-green" style="flex:1" onclick="Jurnal.qrSelectPrint()">🖨️ Chop etish</button>
          </div>
        </div>
      </div>`;
    document.body.insertAdjacentHTML('beforeend', html);
  },

  _qrToggleAll(v) {
    document.querySelectorAll('#qr-sel-modal .qr-sel-cb').forEach(cb => { cb.checked = v; });
  },

  _qrSelected() {
    const prods = this._qrModalProds || [];
    const sel = [];
    document.querySelectorAll('#qr-sel-modal .qr-sel-cb:checked').forEach(cb => {
      const p = prods[Number(cb.dataset.i)];
      if (p) sel.push(p);
    });
    return sel;
  },

  qrSelectPrint() {
    const sel = this._qrSelected();
    if (!sel.length) { alert('Kamida bitta mahsulot tanlang'); return; }
    Settings._qrPrintLabels(sel);
  },

  async qrSelectShare(btn) {
    const sel = this._qrSelected();
    if (!sel.length) { alert('Kamida bitta mahsulot tanlang'); return; }
    if (btn) { btn.disabled = true; const t = btn.textContent; btn.textContent = '⏳...';
      try { await Settings._qrShareLabels(sel, 'Mahsulot QR kodlari'); }
      finally { btn.disabled = false; btn.textContent = t; }
    } else {
      await Settings._qrShareLabels(sel, 'Mahsulot QR kodlari');
    }
  },

  showNakladnoy(no, img, id) {
    const html = `
      <div id="nkl-view-modal" style="position:fixed;inset:0;background:rgba(0,0,0,0.75);z-index:10002;display:flex;align-items:center;justify-content:center;padding:20px" onclick="if(event.target===this)this.remove()">
        <div style="background:var(--bg-card);border:1px solid var(--border);border-radius:14px;max-width:540px;width:100%;max-height:90vh;overflow:auto;padding:24px">
          <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:16px">
            <h3 style="font-size:18px;font-weight:700">📄 Nakladnoy</h3>
            <button onclick="document.getElementById('nkl-view-modal').remove()" style="background:transparent;border:none;color:var(--text-muted);font-size:22px;cursor:pointer">✕</button>
          </div>
          ${no ? `<div style="margin-bottom:10px"><span style="color:var(--text-muted)">Raqam:</span> <b>${this._esc(no)}</b></div>` : ''}
          ${id ? `<div style="margin-bottom:10px"><span style="color:var(--text-muted)">Nakladnoy ID:</span> <b>${this._esc(id)}</b></div>` : ''}
          ${img ? (/\.pdf($|\?)/i.test(img)
                ? `<div style="text-align:center;padding:20px;background:var(--bg-input);border-radius:10px;border:1px solid var(--border)">
                     <div style="font-size:40px">📄</div>
                     <div style="font-size:13px;color:var(--text-muted);margin:6px 0 12px">Transfer nakladnoy (PDF)</div>
                     <div style="display:flex;gap:8px;justify-content:center;flex-wrap:wrap">
                       <a href="${img}" target="_blank" rel="noopener" class="btn btn-outline btn-sm">🔍 Ochish</a>
                       <button class="btn btn-outline btn-sm" onclick="Jurnal.downloadNakladnoy('${img.replace(/'/g,"\\'")}')" style="color:var(--green);border-color:var(--green)">⬇️ Yuklab olish</button>
                       <button class="btn btn-outline btn-sm" onclick="Jurnal.shareNakladnoy('${img.replace(/'/g,"\\'")}','nakladnoy.pdf')" style="color:#6366f1;border-color:#6366f1">📤 Ulashish</button>
                     </div>
                   </div>`
                : `<img src="${img}" style="max-width:100%;border-radius:10px;border:1px solid var(--border)" alt="Nakladnoy">
                   <div style="display:flex;gap:8px;margin-top:12px;flex-wrap:wrap">
                     <button class="btn btn-outline btn-sm" onclick="Jurnal.downloadNakladnoy('${img.replace(/'/g,"\\'")}')" style="color:var(--green);border-color:var(--green)">⬇️ Yuklab olish</button>
                     <a href="${img}" target="_blank" rel="noopener" class="btn btn-outline btn-sm">🔍 Yangi oynada</a>
                     <button class="btn btn-outline btn-sm" onclick="Jurnal.shareNakladnoy('${img.replace(/'/g,"\\'")}','')" style="color:#6366f1;border-color:#6366f1">📤 Ulashish</button>
                   </div>`)
                : ((no || id) ? '<div style="color:var(--text-muted);font-size:12px;margin-top:8px">📷 Rasm biriktirilmagan</div>' : '<div style="color:var(--text-muted)">Ma\'lumot yo\'q</div>')}
        </div>
      </div>`;
    document.body.insertAdjacentHTML('beforeend', html);
  },

  async downloadNakladnoy(url) {
    try {
      const res = await fetch(url);
      const blob = await res.blob();
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      const t = blob.type;
      const ext = t.includes('pdf') ? 'pdf' : t.includes('png') ? 'png' : 'jpg';
      a.download = 'nakladnoy.' + ext;
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 5000);
    } catch(e) {
      window.open(url, '_blank');
    }
  },

  async shareNakladnoy(url, filename) {
    try {
      const res = await fetch(url);
      const blob = await res.blob();
      const t = blob.type;
      const ext = t.includes('pdf') ? 'pdf' : t.includes('png') ? 'png' : 'jpg';
      const fname = filename || ('nakladnoy.' + ext);
      const file = new File([blob], fname, { type: t });
      if (navigator.share && navigator.canShare?.({ files: [file] })) {
        await navigator.share({ files: [file], title: fname });
        return;
      }
    } catch(e) { if (e.name === 'AbortError') return; }
    window.open(url, '_blank');
  },

  startEdit(id) {
    const r = (App.data.jurnal || []).find(x => x.id === id);
    if (!r) return;
    const tr = document.getElementById('jrn-row-' + id);
    if (!tr) return;

    const tdSana = tr.querySelector('.edit-sana');
    const tdM = tr.querySelector('.edit-mahsulot');
    const tdQ = tr.querySelector('.edit-miqdor');
    const tdN = tr.querySelector('.edit-narx');
    const tdS = tr.querySelector('.edit-summa');
    const tdA = tr.querySelector('.edit-actions');

    tdSana.innerHTML = `<input type="text" class="f-input" id="edit-sana-${id}" value="${r.sana || ''}" style="margin:0; width:90px; font-size:11px; padding:4px;" placeholder="__/__/____">`;
    tdM.innerHTML = `<input type="text" class="f-input" id="edit-m-${id}" value="${r.mahsulot || ''}" list="products-list" style="margin:0; width:120px; font-size:12px; padding:4px;">`;
    tdQ.innerHTML = `<input type="text" inputmode="decimal" class="f-input" id="edit-q-${id}" value="${r.miqdor || 0}" style="margin:0; width:80px; font-size:12px; padding:4px;" oninput="Jurnal.onNumberInput(this); Jurnal.calcSum('${id}')">`;
    tdN.innerHTML = `<input type="text" inputmode="decimal" class="f-input" id="edit-n-${id}" value="${r.narx || 0}" style="margin:0; width:100px; font-size:12px; padding:4px;" oninput="Jurnal.onNumberInput(this); Jurnal.calcSum('${id}')">`;
    tdS.innerHTML = `<input type="text" inputmode="numeric" data-num="1" class="f-input" id="edit-s-${id}" value="${Utils.numFmt(r.summa || 0)}" style="margin:0; width:100px; font-size:12px; padding:4px;">`;

    tdA.innerHTML = `
      <button class="btn btn-sm btn-green" onclick="Jurnal.saveEdit('${id}')" style="padding:4px 8px;font-size:10px">💾</button>
      <button class="btn btn-sm btn-outline" onclick="Jurnal.render()" style="padding:4px 8px;font-size:10px">❌</button>
    `;
  },

  calcSum(id) {
    const q = Number(document.getElementById('edit-q-' + id).value) || 0;
    const n = Number(document.getElementById('edit-n-' + id).value) || 0;
    if (q && n) {
      document.getElementById('edit-s-' + id).value = Utils.numFmt(q * n);
    }
  },

  onNumberInput(input) {
    let value = input.value;
    value = value.replace(/,/g, '.');
    value = value.replace(/[^0-9.]/g, '');
    const parts = value.split('.');
    if (parts.length > 2) {
      value = parts[0] + '.' + parts.slice(1).join('');
    }
    input.value = value;
  },

  async saveEdit(id) {
    const newSana = document.getElementById('edit-sana-' + id).value;
    const newM = document.getElementById('edit-m-' + id).value;
    const newQ = document.getElementById('edit-q-' + id).value;
    const newN = document.getElementById('edit-n-' + id).value;
    const newS = document.getElementById('edit-s-' + id).value;

    const res = await API.updateJournal(id, {
      sana: newSana.trim(),
      mahsulot: newM.trim(),
      miqdor: parseFloat(newQ) || 0,
      narx: parseFloat(newN) || 0,
      summa: Utils.numParse(newS)
    });

    if (res.ok) { App.loadData(); }
    else alert(res.error || 'Xato!');
  },

  async del(id) {
    const r = (App.data.jurnal || []).find(x => x.id === id);
    if (!r) return;
    if (!confirm(`"${r.mahsulot}" yozuvini o'chirmoqchimisiz?`)) return;
    const res = await API.deleteJournal(id);
    if (res.ok) { alert('O\'chirildi!'); App.loadData(); }
    else alert(res.error || 'Xato!');
  },

  renderArchive() {
    const history = App.data.history || [];
    document.getElementById('archive-count').textContent = history.length + ' yozuv';
    const isAdmin = App.getUserRole() === 'admin';
    document.getElementById('archive-rows').innerHTML = history.length ? history.map((r, i) => {
      const isEdit = r.action === 'edit';
      const actor = isEdit ? r.editedby || r.editedBy || '—' : r.deletedby || r.deletedBy || '—';
      return `<tr style="background:${isEdit ? 'rgba(16,185,129,0.05)' : 'rgba(239,68,68,0.05)'}">
        <td class="mono" style="font-size:11px">${r.sana || '—'}</td>
        <td>${r.tur === 'Kirim' ? '<span class="badge badge-kirim">KIRIM</span>' : '<span class="badge badge-chiqim">CHIQIM</span>'}</td>
        <td style="font-size:11px">${r.obyekt || '—'}</td>
        <td style="font-weight:500">${r.mahsulot || '—'}</td>
        <td class="mono">${Utils.formatNumber(r.miqdor)}</td>
        <td class="mono">${Utils.formatSum(r.summa)}</td>
        <td style="font-size:11px;color:${isEdit ? 'var(--green)' : 'var(--red)'}">${isEdit ? 'Tahrirladi' : 'O\'chirdi'}: ${actor}</td>
        <td>${!isEdit && isAdmin ? `<button class="btn btn-sm btn-green" onclick="Jurnal.restore(${i})" style="padding:4px 8px;font-size:10px">♻️ TIKLASH</button>` : ''}</td>
      </tr>`;
    }).join('') : '<tr><td colspan="8" class="empty-state"><div class="empty-state-text">Tarix bo\'sh</div></td></tr>';
  },

  async restore(histIdx) {
    if (!confirm('Yozuvni tiklaymi?')) return;
    const res = await API.restoreJournal(histIdx);
    if (res.ok) { alert('Tiklandi!'); App.loadData(); }
    else alert(res.error || 'Xato!');
  },

  async clearArchive() {
    if (!confirm('Barcha tarixni tozalashni tasdiqlaysizmi?')) return;
    // Client-side only clear — backend doesn't have a clear-all
    App.data.history = [];
    this.renderArchive();
  },

  // ── Blok/Qavat yordamchilari (Chiqim tahririda) ──
  _editBlocks: [],

  _esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])); },

  _blokSelectHtml(selected) {
    const opts = ['<option value="">— Blok —</option>'].concat((this._editBlocks || []).map(b =>
      `<option value="${this._esc(b.name)}" ${b.name === selected ? 'selected' : ''}>${this._esc(b.name)}</option>`)).join('');
    return `<select class="edit-product-blok" onchange="Jurnal._onEditBlokChange(this)" style="width:100%;padding:8px;background:var(--bg-input);border:1px solid var(--border);border-radius:6px;color:var(--text);font-size:12px;">${opts}</select>`;
  },

  _qavatSelectHtml(blokName, selected) {
    const blk = (this._editBlocks || []).find(b => b.name === blokName);
    const etajlar = blk ? (blk.etajlar || []) : [];
    const opts = ['<option value="">— Qavat —</option>'].concat(etajlar.map(e =>
      `<option value="${this._esc(e)}" ${e === selected ? 'selected' : ''}>${this._esc(e)}</option>`)).join('');
    return `<select class="edit-product-qavat" style="width:100%;padding:8px;background:var(--bg-input);border:1px solid var(--border);border-radius:6px;color:var(--text);font-size:12px;">${opts}</select>`;
  },

  _autofillEditUnit(input) {
    const row = input.closest('.edit-prod-row');
    if (!row) return;
    const olvInput = row.querySelector('.edit-product-olv');
    if (!olvInput || olvInput.value) return;
    const cat = (App.data.katalog || []).find(k => (k.nom || '').toLowerCase() === input.value.toLowerCase());
    if (cat && cat.olv) olvInput.value = cat.olv;
  },

  _onEditBlokChange(sel) {
    const row = sel.closest('.edit-prod-row');
    const qsel = row && row.querySelector('.edit-product-qavat');
    if (qsel) qsel.outerHTML = this._qavatSelectHtml(sel.value, '');
  },

  _editProductRowHtml(item, showLok) {
    item = item || {};
    // Mahsulot uchun olv ni katalogdan olamiz
    const cat = (App.data.katalog || []).find(k => (k.nom || '').toLowerCase() === (item.mahsulot || '').toLowerCase());
    const olvVal = item.olv || (cat ? cat.olv : '') || '';
    const cols = showLok ? '2fr 0.8fr 1fr 1fr 1.2fr 1.2fr auto' : '2fr 0.8fr 1fr 1fr auto';
    return `
      <div class="edit-prod-row" style="display:grid;grid-template-columns:${cols};gap:8px;margin-bottom:8px;padding:12px;background:rgba(31,41,55,0.3);border-radius:var(--radius-sm);align-items:end;">
        <div>
          <label style="font-size:10px;color:var(--text-muted);">Mahsulot</label>
          <input type="text" class="edit-product-name" value="${this._esc(item.mahsulot || '')}" list="products-list" style="width:100%;padding:8px;background:var(--bg-input);border:1px solid var(--border);border-radius:6px;color:var(--text);font-size:12px;" oninput="Jurnal._autofillEditUnit(this)">
        </div>
        <div>
          <label style="font-size:10px;color:var(--text-muted);">O'lchov</label>
          <input type="text" class="edit-product-olv" value="${this._esc(olvVal)}" list="olv-global-list" placeholder="dona" style="width:100%;padding:8px;background:var(--bg-input);border:1px solid var(--border);border-radius:6px;color:var(--text);font-size:12px;">
        </div>
        <div>
          <label style="font-size:10px;color:var(--text-muted);">Miqdor</label>
          <input type="text" inputmode="decimal" class="edit-product-miqdor" value="${item.miqdor != null ? item.miqdor : 0}" style="width:100%;padding:8px;background:var(--bg-input);border:1px solid var(--border);border-radius:6px;color:var(--text);font-size:12px;" oninput="Jurnal.onNumberInput(this)">
        </div>
        <div>
          <label style="font-size:10px;color:var(--text-muted);">Narx</label>
          <input type="text" inputmode="decimal" class="edit-product-narx" value="${item.narx != null ? item.narx : 0}" style="width:100%;padding:8px;background:var(--bg-input);border:1px solid var(--border);border-radius:6px;color:var(--text);font-size:12px;" oninput="Jurnal.onNumberInput(this)">
        </div>
        ${showLok ? `
        <div>
          <label style="font-size:10px;color:var(--text-muted);">Blok</label>
          ${this._blokSelectHtml(item.blok || '')}
        </div>
        <div>
          <label style="font-size:10px;color:var(--text-muted);">Qavat</label>
          ${this._qavatSelectHtml(item.blok || '', item.qavat || '')}
        </div>` : ''}
        <div style="display:flex;align-items:flex-end;">
          <button onclick="this.closest('.edit-prod-row').remove()" style="padding:8px;background:var(--red-dim);color:var(--red);border:1px solid var(--red);border-radius:6px;cursor:pointer;font-size:12px;">🗑️</button>
        </div>
      </div>`;
  },

  _rebuildEditProductRows() {
    const container = document.getElementById('edit-products-container');
    if (!container) return;
    const showLok = (document.getElementById('edit-tur')?.value) === 'Chiqim';
    const rows = [...container.querySelectorAll('.edit-prod-row')].map(r => ({
      mahsulot: r.querySelector('.edit-product-name')?.value || '',
      miqdor: r.querySelector('.edit-product-miqdor')?.value || 0,
      narx: r.querySelector('.edit-product-narx')?.value || 0,
      blok: r.querySelector('.edit-product-blok')?.value || '',
      qavat: r.querySelector('.edit-product-qavat')?.value || ''
    }));
    container.innerHTML = rows.map(r => this._editProductRowHtml(r, showLok)).join('');
  },

  async _onEditObyektChange() {
    const obyekt = document.getElementById('edit-obyekt')?.value || '';
    try {
      const res = await API.get('/api/settings/obyekt-config/' + encodeURIComponent(obyekt));
      this._editBlocks = (res?.data?.settings?.blocks) || [];
    } catch(e) { this._editBlocks = []; }
    this._rebuildEditProductRows();
  },

  _escAttr(s) { return String(s == null ? '' : s).replace(/"/g, '&quot;'); },

  _obyektlarList() {
    let obyektlar = App.data.obyektlar || [];
    if (typeof obyektlar === 'string') obyektlar = obyektlar.split(',').map(o => o.trim());
    if (Array.isArray(obyektlar)) obyektlar = obyektlar.flatMap(o => (typeof o === 'string' && o.includes(',')) ? o.split(',').map(x => x.trim()) : o);
    return Array.from(new Set(obyektlar)).filter(o => o && o !== 'Barchasi');
  },

  // Tur ga qarab tomon maydoni: Kirim/Vozvrat → Firma, Chiqim → Brigada, Transfer → Obyekt
  _tomonFieldHtml(tur, val) {
    let label, showAdd = false;
    if (tur === 'Chiqim') label = 'Brigada';
    else if (tur === 'Transfer') label = 'Obyekt (qayerga)';
    else if (tur === 'Inventarizatsiya') label = 'Kim (foydalanuvchi)';
    else { label = (tur === 'Vozvrat') ? 'Firma (qaytariladigan)' : 'Firma'; showAdd = true; }

    const options = Array.from(new Set(this._tomonOptions(tur).filter(Boolean)));
    const hasVal = val && options.includes(val);
    const optsHtml = '<option value="">— Tanlang —</option>'
      + options.map(o => `<option value="${this._escAttr(o)}"${o === val ? ' selected' : ''}>${this._escAttr(o)}</option>`).join('')
      + (val && !hasVal ? `<option value="${this._escAttr(val)}" selected>${this._escAttr(val)}</option>` : '');
    return `
      <label style="display:block;font-size:12px;font-weight:600;color:var(--text-secondary);margin-bottom:8px;">${label}</label>
      <div style="display:flex;gap:8px;">
        <select id="edit-tomon" style="flex:1;padding:12px;background:var(--bg-input);border:1px solid var(--border);border-radius:var(--radius-sm);color:var(--text);font-size:14px;">${optsHtml}</select>
        ${showAdd ? `<button onclick="Jurnal.showAddFirmModal()" style="padding:12px 16px;background:var(--accent-dim);color:var(--accent-light);border:1px solid var(--accent);border-radius:var(--radius-sm);cursor:pointer;font-size:12px;white-space:nowrap;">+ Yangi</button>` : ''}
      </div>
    `;
  },

  // Tur bo'yicha tanlov ro'yxati: Kirim/Vozvrat→firmalar, Chiqim→brigadalar, Transfer→obyektlar, Inventarizatsiya→foydalanuvchilar
  _tomonOptions(tur) {
    if (tur === 'Chiqim') {
      const br = (this._brigades && this._brigades.length)
        ? this._brigades
        : ((window.Rasxot && Array.isArray(Rasxot.brigades)) ? Rasxot.brigades : []);
      return br.map(b => b.name);
    }
    if (tur === 'Transfer') return this._obyektlarList();
    if (tur === 'Inventarizatsiya') {
      const users = App.data.users || {};
      const roles = ['skladchi', 'snabjenec', 'prorab'];
      return Object.keys(users).filter(login => roles.includes((users[login] || {}).role));
    }
    return (App.data.firms || []).map(f => f.name); // Kirim, Vozvrat
  },

  _rebuildEditTomonField() {
    const wrap = document.getElementById('edit-tomon-wrap');
    if (!wrap) return;
    const tur = document.getElementById('edit-tur')?.value || 'Kirim';
    const cur = document.getElementById('edit-tomon')?.value || '';
    wrap.innerHTML = this._tomonFieldHtml(tur, cur);
  },

  // Guruh tahrirlash funksiyasi
  async editGroup(key) {
    this.currentEditKey = key; // Keyni saqlash
    const jurnal = App.data.jurnal || [];
    const groupItems = jurnal.filter(item => {
      const itemKey = `${item.sana || ''}-${item.operator || ''}-${item.obyekt || ''}-${item.tomon || ''}-${item.tur}`;
      return itemKey === key;
    });

    if (groupItems.length === 0) {
      alert('Guruh topilmadi!');
      return;
    }

    const firstItem = groupItems[0];
    const katalog = App.data.katalog || [];
    const firms = App.data.firms || [];
    const showLok = firstItem.tur === 'Chiqim';

    // Brigadalar (Chiqim → Brigada tanlovi uchun)
    try {
      const br = await API.get('/api/rasxot/brigades');
      this._brigades = (br && br.ok && Array.isArray(br.data)) ? br.data : (this._brigades || []);
    } catch (e) { this._brigades = this._brigades || []; }

    // Chiqim bo'lsa obyekt bloklarini yuklaymiz
    this._editBlocks = [];
    if (showLok && firstItem.obyekt) {
      try {
        const res = await API.get('/api/settings/obyekt-config/' + encodeURIComponent(firstItem.obyekt));
        this._editBlocks = (res?.data?.settings?.blocks) || [];
      } catch(e) {}
    }

    // Modal yaratish
    const modalHtml = `
      <div id="edit-group-modal" style="position:fixed;inset:0;background:rgba(0,0,0,0.7);z-index:10000;display:flex;align-items:center;justify-content:center;">
        <div style="background:var(--bg-card);border-radius:var(--radius-lg);padding:32px;max-width:600px;width:90%;max-height:90vh;overflow-y:auto;border:1px solid var(--border);">
          <h3 style="font-size:20px;font-weight:700;margin-bottom:24px;color:var(--text);">Guruhni Tahrirlash</h3>
          
          <div style="margin-bottom:16px;">
            <label style="display:block;font-size:12px;font-weight:600;color:var(--text-secondary);margin-bottom:8px;">Sana</label>
            <input type="text" id="edit-sana" value="${firstItem.sana || ''}" style="width:100%;padding:12px;background:var(--bg-input);border:1px solid var(--border);border-radius:var(--radius-sm);color:var(--text);font-size:14px;">
          </div>
          
          <div style="margin-bottom:16px;">
            <label style="display:block;font-size:12px;font-weight:600;color:var(--text-secondary);margin-bottom:8px;">Tur</label>
            <select id="edit-tur" onchange="Jurnal._rebuildEditProductRows(); Jurnal._rebuildEditTomonField();" style="width:100%;padding:12px;background:var(--bg-input);border:1px solid var(--border);border-radius:var(--radius-sm);color:var(--text);font-size:14px;">
              <option value="Kirim" ${firstItem.tur === 'Kirim' ? 'selected' : ''}>Kirim</option>
              <option value="Chiqim" ${firstItem.tur === 'Chiqim' ? 'selected' : ''}>Chiqim</option>
              <option value="Transfer" ${firstItem.tur === 'Transfer' ? 'selected' : ''}>Transfer</option>
              <option value="Vozvrat" ${firstItem.tur === 'Vozvrat' ? 'selected' : ''}>Vozvrat (qaytarish)</option>
              <option value="Inventarizatsiya" ${firstItem.tur === 'Inventarizatsiya' ? 'selected' : ''}>Inventarizatsiya</option>
            </select>
          </div>
          
          <div style="margin-bottom:16px;">
            <label style="display:block;font-size:12px;font-weight:600;color:var(--text-secondary);margin-bottom:8px;">Obyekt</label>
            <select id="edit-obyekt" onchange="Jurnal._onEditObyektChange()" style="width:100%;padding:12px;background:var(--bg-input);border:1px solid var(--border);border-radius:var(--radius-sm);color:var(--text);font-size:14px;">
              ${(() => {
                let obyektlar = App.data.obyektlar || ['Barchasi'];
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
                return obyektlar.map(o => `<option value="${o}" ${firstItem.obyekt === o ? 'selected' : ''}>${o}</option>`).join('');
              })()}
            </select>
          </div>
          
          <div id="edit-tomon-wrap" style="margin-bottom:16px;">
            ${this._tomonFieldHtml(firstItem.tur, firstItem.tomon || '')}
          </div>
          
          <div style="margin-bottom:24px;">
            <label style="display:block;font-size:12px;font-weight:600;color:var(--text-secondary);margin-bottom:12px;">Mahsulotlar (${groupItems.length} ta)</label>
            <div id="edit-products-container" style="max-height:300px;overflow-y:auto;">
              ${groupItems.map(item => this._editProductRowHtml(item, showLok)).join('')}
            </div>
            <datalist id="products-list">
              ${katalog.map(k => `<option value="${k.nom}">${k.nom} (${k.olv || '—'})</option>`).join('')}
            </datalist>
            <div style="display:flex;gap:8px;margin-top:8px;">
              <button onclick="Jurnal.addEditProductRow()" style="padding:8px 16px;background:var(--accent-dim);color:var(--accent-light);border:1px solid var(--accent);border-radius:6px;cursor:pointer;font-size:12px;">+ Mahsulot qo'shish</button>
              <button onclick="Jurnal.showAddProductModal()" style="padding:8px 16px;background:var(--green-dim);color:var(--green);border:1px solid var(--green);border-radius:6px;cursor:pointer;font-size:12px;">+ Yangi mahsulot</button>
            </div>
          </div>
          
          <div style="display:flex;gap:12px;justify-content:flex-end;">
            <button onclick="Jurnal.closeEditGroupModal()" style="padding:12px 24px;background:transparent;color:var(--text-secondary);border:1px solid var(--border);border-radius:var(--radius-sm);cursor:pointer;font-size:14px;">Bekor qilish</button>
            <button onclick="Jurnal.saveGroupEdit('${key}')" style="padding:12px 24px;background:var(--accent-gradient);color:white;border:none;border-radius:var(--radius-sm);cursor:pointer;font-size:14px;font-weight:600;">Saqlash</button>
          </div>
        </div>
      </div>
    `;
    
    document.body.insertAdjacentHTML('beforeend', modalHtml);
  },

  addEditProductRow() {
    const container = document.getElementById('edit-products-container');
    if (!container) return;
    const showLok = (document.getElementById('edit-tur')?.value) === 'Chiqim';
    container.insertAdjacentHTML('beforeend', this._editProductRowHtml({}, showLok));
  },

  closeEditGroupModal() {
    const modal = document.getElementById('edit-group-modal');
    if (modal) modal.remove();
  },

  async saveGroupEdit(key) {
    const jurnal = App.data.jurnal || [];
    const groupItems = jurnal.filter(item => {
      const itemKey = `${item.sana || ''}-${item.operator || ''}-${item.obyekt || ''}-${item.tomon || ''}-${item.tur}`;
      return itemKey === key;
    });

    if (groupItems.length === 0) {
      alert('Guruh topilmadi!');
      return;
    }

    const newSana = document.getElementById('edit-sana').value.trim();
    const newTur = document.getElementById('edit-tur').value;
    const newObyekt = document.getElementById('edit-obyekt').value;
    const newTomon = document.getElementById('edit-tomon').value.trim();

    // Validatsiya: firma katalogda borligini tekshirish (Kirim/Vozvrat uchun; Chiqim=brigada, Transfer=obyekt)
    if (newTomon && (newTur === 'Kirim' || newTur === 'Vozvrat')) {
      const firms = App.data.firms || [];
      const firmExists = firms.some(f => f.name.toLowerCase() === newTomon.toLowerCase());
      if (!firmExists) {
        alert('Firma katalogda topilmadi! Iltimos, mavjud firmalardan tanlang yoki yangi firma qo\'shing.');
        return;
      }
    }

    const productRows = document.querySelectorAll('#edit-products-container > .edit-prod-row');
    const newProducts = [];
    const katalog = App.data.katalog || [];
    
    const parseNum = (v) => {
      v = String(v == null ? '' : v);
      v = v.replace(/,/g, '.');
      v = v.replace(/\s+/g, '');
      v = v.replace(/[^0-9.]/g, '');
      const parts = v.split('.');
      if (parts.length > 2) v = parts[0] + '.' + parts.slice(1).join('');
      const n = Number(v);
      return isFinite(n) ? n : 0;
    };

    let validationError = null;
    productRows.forEach(row => {
      const name = row.querySelector('.edit-product-name').value.trim();
      const olv = row.querySelector('.edit-product-olv')?.value.trim() || '';
      const miqdor = parseNum(row.querySelector('.edit-product-miqdor').value);
      const narx = parseNum(row.querySelector('.edit-product-narx').value);
      const blok = row.querySelector('.edit-product-blok')?.value || '';
      const qavat = row.querySelector('.edit-product-qavat')?.value || '';

      if (name && miqdor > 0) {
        // Validatsiya: mahsulot katalogda borligini tekshirish
        const productExists = katalog.some(k => k.nom.toLowerCase() === name.toLowerCase());
        if (!productExists) {
          validationError = `Mahsulot "${name}" katalogda topilmadi! Iltimos, mavjud mahsulotlardan tanlang yoki yangi mahsulot qo'shing.`;
          return;
        }
        if (newTur === 'Chiqim' && !(narx > 0)) {
          validationError = `Chiqim uchun narx 0 bo'lishi mumkin emas: ${name}`;
          return;
        }
        newProducts.push({ name, olv, miqdor, narx, summa: miqdor * narx, blok, qavat });
      }
    });
    if (validationError) { alert(validationError); return; }

    if (newProducts.length === 0) {
      alert('Kamida bitta mahsulot kiritilishi kerak!');
      return;
    }

    const firstItem = groupItems[0];
    // izohdan eski "| blok/qavat" qo'shimchasini olib tashlaymiz (endi ustunlarda)
    let baseIzoh = firstItem.izoh || '';
    if (newTur === 'Chiqim') baseIzoh = baseIzoh.replace(/^(Rasxot \S+)\s*\|.*/, '$1');
    const common = {
      sana: newSana,
      tur: newTur,
      obyekt: newObyekt,
      tomon: newTomon,
      izoh: baseIzoh
    };

    // Olv o'zgargan mahsulotlar uchun katalogni yangilaymiz
    for (const prod of newProducts) {
      if (prod.olv) {
        const cat = (App.data.katalog || []).find(k => k.nom.toLowerCase() === prod.name.toLowerCase());
        if (cat && cat.olv !== prod.olv) {
          await API.post('/api/settings/products', { nom: prod.name, olv: prod.olv, oldNom: prod.name });
        }
      }
    }

    // 1) Mavjud yozuvlarni joyida update qilamiz (created_at saqlanadi)
    const minLen = Math.min(groupItems.length, newProducts.length);
    for (let i = 0; i < minLen; i++) {
      const oldItem = groupItems[i];
      const prod = newProducts[i];
      const res = await API.updateJournal(oldItem.id, {
        ...common,
        mahsulot: prod.name,
        miqdor: prod.miqdor,
        narx: prod.narx,
        summa: prod.summa,
        blok: prod.blok || null,
        qavat: prod.qavat || null
      });
      if (!res.ok) {
        alert('Xato: ' + (res.error || 'Tahrirlash amalga oshmadi'));
        return;
      }
    }

    // 2) Agar yangi mahsulotlar ko'proq bo'lsa — qo'shamiz
    for (let i = minLen; i < newProducts.length; i++) {
      const prod = newProducts[i];
      const res = await API.addJournal({
        ...common,
        mahsulot: prod.name,
        miqdor: prod.miqdor,
        narx: prod.narx,
        summa: prod.summa,
        blok: prod.blok || null,
        qavat: prod.qavat || null
      });
      if (!res.ok) {
        alert('Xato: ' + (res.error || 'Qo\'shish amalga oshmadi'));
        return;
      }
    }

    // 3) Agar eski yozuvlar ko'proq bo'lsa — ortig'ini o'chiramiz
    for (let i = minLen; i < groupItems.length; i++) {
      const oldItem = groupItems[i];
      const res = await API.deleteJournal(oldItem.id);
      if (!res.ok) {
        alert('Xato: ' + (res.error || 'O\'chirish amalga oshmadi'));
        return;
      }
    }

    this.closeEditGroupModal();
    App.loadData();
  },

  // Guruh o'chirish funksiyasi
  async deleteGroup(key) {
    const jurnal = App.data.jurnal || [];
    const groupItems = jurnal.filter(item => {
      const itemKey = `${item.sana || ''}-${item.operator || ''}-${item.obyekt || ''}-${item.tomon || ''}-${item.tur}`;
      return itemKey === key;
    });

    if (groupItems.length === 0) {
      alert('Guruh topilmadi!');
      return;
    }

    if (!confirm(`Haqiqatan ham bu guruhdagi ${groupItems.length} ta mahsulotni o'chirmoqchimisiz?`)) {
      return;
    }

    // Barcha yozuvlarni o'chirish
    for (const item of groupItems) {
      const res = await API.deleteJournal(item.id);
      if (!res.ok) {
        alert('Xato: ' + (res.error || 'O\'chirish amalga oshmadi'));
        return;
      }
    }

    alert('Guruh muvaffaqiyatli o\'chirildi!');
    App.loadData();
  },

  // Yangi mahsulot qo'shish modal
  showAddProductModal() {
    const modalHtml = `
      <div id="add-product-modal" style="position:fixed;inset:0;background:rgba(0,0,0,0.7);z-index:10001;display:flex;align-items:center;justify-content:center;">
        <div style="background:var(--bg-card);border-radius:var(--radius-lg);padding:32px;max-width:400px;width:90%;border:1px solid var(--border);">
          <h3 style="font-size:18px;font-weight:700;margin-bottom:24px;color:var(--text);">Yangi Mahsulot</h3>
          
          <div style="margin-bottom:16px;">
            <label style="display:block;font-size:12px;font-weight:600;color:var(--text-secondary);margin-bottom:8px;">Mahsulot nomi</label>
            <input type="text" id="new-product-name" style="width:100%;padding:12px;background:var(--bg-input);border:1px solid var(--border);border-radius:var(--radius-sm);color:var(--text);font-size:14px;" placeholder="Mahsulot nomini kiriting...">
          </div>
          
          <div style="margin-bottom:24px;">
            <label style="display:block;font-size:12px;font-weight:600;color:var(--text-secondary);margin-bottom:8px;">O'lchov birligi</label>
            <input type="text" id="new-product-olv" style="width:100%;padding:12px;background:var(--bg-input);border:1px solid var(--border);border-radius:var(--radius-sm);color:var(--text);font-size:14px;" placeholder="Masalan: kg, dona, qop">
          </div>
          
          <div style="display:flex;gap:12px;justify-content:flex-end;">
            <button onclick="Jurnal.closeAddProductModal()" style="padding:12px 24px;background:transparent;color:var(--text-secondary);border:1px solid var(--border);border-radius:var(--radius-sm);cursor:pointer;font-size:14px;">Bekor qilish</button>
            <button onclick="Jurnal.saveNewProduct()" style="padding:12px 24px;background:var(--green);color:white;border:none;border-radius:var(--radius-sm);cursor:pointer;font-size:14px;font-weight:600;">Qo'shish</button>
          </div>
        </div>
      </div>
    `;
    document.body.insertAdjacentHTML('beforeend', modalHtml);
  },

  closeAddProductModal() {
    const modal = document.getElementById('add-product-modal');
    if (modal) modal.remove();
  },

  async saveNewProduct() {
    const name = document.getElementById('new-product-name').value.trim();
    const olv = document.getElementById('new-product-olv').value.trim();

    if (!name) {
      alert('Mahsulot nomi kiritilishi shart!');
      return;
    }

    const res = await API.addProductPublic(name, olv);
    if (res.ok) {
      alert('Mahsulot muvaffaqiyatli qo\'shildi!');
      this.closeAddProductModal();
      App.loadData();
      // Modalni yangilash
      const currentModal = document.getElementById('edit-group-modal');
      if (currentModal) {
        currentModal.remove();
        // Guruhni qayta ochish
        const groupKey = this.currentEditKey;
        if (groupKey) {
          this.editGroup(groupKey);
        }
      }
    } else {
      alert('Xato: ' + (res.error || 'Qo\'shish amalga oshmadi'));
    }
  },

  // Yangi firma qo'shish modal
  showAddFirmModal() {
    const modalHtml = `
      <div id="add-firm-modal" style="position:fixed;inset:0;background:rgba(0,0,0,0.7);z-index:10001;display:flex;align-items:center;justify-content:center;">
        <div style="background:var(--bg-card);border-radius:var(--radius-lg);padding:32px;max-width:400px;width:90%;border:1px solid var(--border);">
          <h3 style="font-size:18px;font-weight:700;margin-bottom:24px;color:var(--text);">Yangi Firma</h3>

          <div style="margin-bottom:16px;">
            <label style="display:block;font-size:12px;font-weight:600;color:var(--text-secondary);margin-bottom:8px;">Firma nomi</label>
            <input type="text" id="new-firm-name" style="width:100%;padding:12px;background:var(--bg-input);border:1px solid var(--border);border-radius:var(--radius-sm);color:var(--text);font-size:14px;" placeholder="Firma nomini kiriting...">
          </div>

          <div style="margin-bottom:16px;">
            <label style="display:block;font-size:12px;font-weight:600;color:var(--text-secondary);margin-bottom:8px;">INN</label>
            <input type="text" id="new-firm-inn" style="width:100%;padding:12px;background:var(--bg-input);border:1px solid var(--border);border-radius:var(--radius-sm);color:var(--text);font-size:14px;" placeholder="INN">
          </div>

          <div style="margin-bottom:16px;">
            <label style="display:block;font-size:12px;font-weight:600;color:var(--text-secondary);margin-bottom:8px;">Telegram ID</label>
            <input type="text" id="new-firm-telegram" style="width:100%;padding:12px;background:var(--bg-input);border:1px solid var(--border);border-radius:var(--radius-sm);color:var(--text);font-size:14px;" placeholder="Telegram ID">
          </div>

          <div style="margin-bottom:16px;">
            <label style="display:block;font-size:12px;font-weight:600;color:var(--text-secondary);margin-bottom:8px;">Telefon</label>
            <input type="text" id="new-firm-phone" style="width:100%;padding:12px;background:var(--bg-input);border:1px solid var(--border);border-radius:var(--radius-sm);color:var(--text);font-size:14px;" placeholder="+998...">
          </div>

          <div style="margin-bottom:24px;">
            <label style="display:block;font-size:12px;font-weight:600;color:var(--text-secondary);margin-bottom:8px;">Manzil</label>
            <input type="text" id="new-firm-address" style="width:100%;padding:12px;background:var(--bg-input);border:1px solid var(--border);border-radius:var(--radius-sm);color:var(--text);font-size:14px;" placeholder="Manzil">
          </div>

          <div style="display:flex;gap:12px;justify-content:flex-end;">
            <button onclick="Jurnal.closeAddFirmModal()" style="padding:12px 24px;background:transparent;color:var(--text-secondary);border:1px solid var(--border);border-radius:var(--radius-sm);cursor:pointer;font-size:14px;">Bekor qilish</button>
            <button onclick="Jurnal.saveNewFirm()" style="padding:12px 24px;background:var(--green);color:white;border:none;border-radius:var(--radius-sm);cursor:pointer;font-size:14px;font-weight:600;">Qo'shish</button>
          </div>
        </div>
      </div>
    `;
    document.body.insertAdjacentHTML('beforeend', modalHtml);
  },

  closeAddFirmModal() {
    const modal = document.getElementById('add-firm-modal');
    if (modal) modal.remove();
  },

  async saveNewFirm() {
    const name = document.getElementById('new-firm-name').value.trim();
    const inn = document.getElementById('new-firm-inn').value.trim();
    const telegram = document.getElementById('new-firm-telegram').value.trim();
    const phone = document.getElementById('new-firm-phone').value.trim();
    const address = document.getElementById('new-firm-address').value.trim();

    if (!name) {
      alert('Firma nomi kiritilishi shart!');
      return;
    }

    const res = await API.addFirmaPublic(name, inn, telegram, phone, address, '');
    if (res.ok) {
      alert('Firma muvaffaqiyatli qo\'shildi!');
      this.closeAddFirmModal();
      App.loadData();
      // Modalni yangilash
      const currentModal = document.getElementById('edit-group-modal');
      if (currentModal) {
        currentModal.remove();
        // Guruhni qayta ochish
        const groupKey = this.currentEditKey;
        if (groupKey) {
          this.editGroup(groupKey);
        }
      }
    } else {
      alert('Xato: ' + (res.error || 'Qo\'shish amalga oshmadi'));
    }
  }
};
