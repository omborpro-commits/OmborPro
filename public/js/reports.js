/**
 * Reports - Hisobot moduli (Pro)
 */
const Reports = {
  lastReport: [],
  _lastParams: {},

  init() {
    this.populateObyekt();
  },

  // Kategoriya (ikkinchi tur) — Jurnal._kategoriya bilan bir xil qoida
  _kategoriya(r) {
    if (typeof Jurnal !== 'undefined' && Jurnal._kategoriya) return Jurnal._kategoriya(r);
    if (!r) return '—';
    if (r.abyom_id) return 'Abyom';
    const tomon = String(r.tomon || ''), izoh = String(r.izoh || '');
    if (/^Transfer/i.test(tomon) || /^Transfer:/i.test(izoh)) return 'Transfer';
    if (tomon === 'Inventarizatsiya') return 'Inventarizatsiya';
    if (r.tur === 'Vozvrat') return 'Vozvrat';
    if (r.tur === 'Kirim') return 'Firmadan';
    return 'Rasxot';
  },

  populateObyekt() {
    const el = document.getElementById('report-obyekt');
    if (!el) return;

    let obyektlar = App.data.obyektlar || ['Barchasi'];
    if (typeof obyektlar === 'string') obyektlar = obyektlar.split(',').map(o => o.trim());
    if (Array.isArray(obyektlar)) {
      obyektlar = obyektlar.flatMap(o => typeof o === 'string' && o.includes(',') ? o.split(',').map(x => x.trim()) : [o]);
    }
    obyektlar = Array.from(new Set(obyektlar.filter(Boolean)));

    let allowed = App.currentUser?.obyekt || ['Barchasi'];
    if (typeof allowed === 'string') allowed = allowed.includes(',') ? allowed.split(',').map(o => o.trim()) : [allowed];
    if (Array.isArray(allowed)) {
      allowed = allowed.flatMap(o => typeof o === 'string' && o.includes(',') ? o.split(',').map(x => x.trim()) : [o]);
    }
    allowed = Array.from(new Set(allowed.filter(Boolean)));

    const isAdmin = App.getUserRole() === 'admin' || App.getUserRole() === 'owner';
    let opts = '';
    if (!isAdmin && !allowed.includes('Barchasi')) {
      opts = obyektlar.filter(o => allowed.includes(o)).map(o => `<option value="${o}">${o}</option>`).join('');
    } else {
      opts = '<option value="Barchasi">Barchasi</option>' + obyektlar.filter(o => o !== 'Barchasi').map(o => `<option value="${o}">${o}</option>`).join('');
    }
    el.innerHTML = opts;
  },

  async generate() {
    const params = {
      from: document.getElementById('report-from')?.value || '',
      to: document.getElementById('report-to')?.value || '',
      type: document.getElementById('report-type')?.value || 'all',
      obyekt: document.getElementById('report-obyekt')?.value || 'Barchasi',
      firma: document.getElementById('report-firma')?.value || ''
    };
    this._lastParams = params;

    const res = await API.getFilteredReport(params);
    if (!res.ok) {
      alert(res.error || 'Xato!');
      return;
    }

    let list = res.data || [];
    // Kategoriya filtri (client tomonda — kategoriya yozuvdan hisoblanadi)
    const katFilter = document.getElementById('report-kat')?.value || 'Barchasi';
    if (katFilter !== 'Barchasi') list = list.filter(r => this._kategoriya(r) === katFilter);
    this.lastReport = list;

    // Yig'indilarni ko'rinayotgan ro'yxatdan qayta hisoblash (Vozvrat = chiqim)
    let tKirim = 0, tChiqim = 0;
    list.forEach(r => { const s = Number(r.summa) || 0; if (r.tur === 'Kirim') tKirim += s; else tChiqim += s; });

    document.getElementById('report-summary').style.display = 'block';
    document.getElementById('report-summary-cards').innerHTML = `
      <div class="quick-item"><div class="quick-item-val" style="color:var(--green)">${Utils.formatCompact(tKirim)}</div><div class="quick-item-label">Jami Kirim</div></div>
      <div class="quick-item"><div class="quick-item-val" style="color:var(--red)">${Utils.formatCompact(tChiqim)}</div><div class="quick-item-label">Jami Chiqim</div></div>
      <div class="quick-item"><div class="quick-item-val" style="color:var(--accent-light)">${list.length}</div><div class="quick-item-label">Yozuvlar</div></div>
    `;

    document.getElementById('report-rows').innerHTML = this.lastReport.length ? this.lastReport.map((r, i) => {
      const fotoMatch = (r.izoh || '').match(/\[Foto:\s*(https?:\/\/[^\]]+)\]/);
      const _imgSrc = r.nakladnoy_img || (fotoMatch && fotoMatch[1]) || '';
      const fotoBadge = _imgSrc ? `<span onclick="Reports._openImg(${i})" title="Nakladnoy rasmi ko'rish" style="cursor:pointer;text-decoration:none;margin-left:4px;user-select:none">📷</span>` : '';
      const katalogItem = (App.data.katalog || []).find(k => k.nom === r.mahsulot);
      const imgBadge = katalogItem?.images?.length ? Utils.renderImageBtn(katalogItem.images) : '';
      return `
        <tr ondblclick="Reports.gotoJurnal('${r.id || ''}')" style="cursor:pointer" title="Jurnalda ko'rsatish uchun 2 marta bosing">
          <td class="mono" style="color:var(--text-muted)">${i + 1}</td>
          <td class="mono" style="font-size:11px">${r.sana || '—'}</td>
          <td>${r.tur === 'Kirim' ? '<span class="badge badge-kirim">KIRIM</span>' : '<span class="badge badge-chiqim">CHIQIM</span>'}</td>
          <td><span class="badge" style="background:var(--bg-secondary);color:var(--text-secondary);font-size:10px">${this._kategoriya(r)}</span></td>
          <td style="font-weight:500">${r.mahsulot || '—'}${imgBadge}</td>
          <td class="mono">${Utils.formatNumber(r.miqdor)}</td>
          <td class="mono" style="color:${r.tur === 'Kirim' ? 'var(--green)' : 'var(--red)'}">${Utils.formatSum(r.summa)}</td>
          <td style="color:var(--text-secondary);font-size:12px">${r.tomon || '—'}${fotoBadge}</td>
          <td style="color:var(--accent-light);font-size:11px">${r.obyekt || '—'}</td>
        </tr>
      `;
    }).join('') : '<tr><td colspan="9" class="empty-state">Natija topilmadi</td></tr>';
  },

  // Hisobot qatoriga 2 marta bosilganda — jurnalga o'tib, mos yozuvni topib "yondiradi"
  gotoJurnal(id) {
    if (!id) return;
    const entry = (App.data.jurnal || []).find(r => String(r.id) === String(id));
    if (!entry) { alert('Bu yozuv jurnalda topilmadi (o\'chirilgan bo\'lishi mumkin).'); return; }

    // Jurnal tabiga o'tish
    const navBtn = document.getElementById('nav-jurnal');
    App.switchTab('jurnal', navBtn);

    // Filtrlarni tozalaymiz — yozuv ko'rinib turishi uchun
    ['jurnal-obyekt-filter', 'jurnal-type-filter', 'jurnal-kat-filter'].forEach(f => {
      const el = document.getElementById(f); if (el) el.value = 'Barchasi';
    });
    const se = document.getElementById('jurnal-search'); if (se) se.value = '';

    // Yozuv guruhini ochamiz (Jurnal.render dagi kalit formulasi bilan bir xil)
    Jurnal.expandedGroup = `${entry.sana || ''}-${entry.operator || ''}-${entry.obyekt || ''}-${entry.tomon || ''}-${entry.tur}`;
    Jurnal.render();

    // DOM yangilanganidan keyin — qatorni topib, unga o'tib, yondiramiz
    setTimeout(() => {
      const rowEl = document.getElementById('jrn-row-' + id);
      if (!rowEl) return;
      rowEl.scrollIntoView({ behavior: 'smooth', block: 'center' });
      rowEl.classList.remove('jrn-flash');
      void rowEl.offsetWidth; // animatsiyani qayta ishga tushirish
      rowEl.classList.add('jrn-flash');
      setTimeout(() => rowEl.classList.remove('jrn-flash'), 1700);
    }, 150);
  },

  export(format) {
    if (!this.lastReport.length) {
      alert('Avval hisobot yarating!');
      return;
    }

    if (format === 'xlsx') {
      if (typeof XLSX === 'undefined') { alert('Excel kutubxonasi yuklanmadi. Sahifani yangilang.'); return; }

      const rows = this.lastReport.map((r, i) => ({
        '#': i + 1,
        Sana: r.sana || '',
        Tur: r.tur === 'Kirim' ? 'Kirim' : 'Chiqim',
        Kategoriya: this._kategoriya(r),
        Mahsulot: r.mahsulot || '',
        Miqdor: Number(r.miqdor) || 0,
        Narx: Number(r.narx) || 0,
        Summa: Number(r.summa) || 0,
        Tomon: r.tomon || '',
        Obyekt: r.obyekt || '',
        'Nakladnoy Raqam': r.nakladnoy_no || ''
      }));

      const ws = XLSX.utils.json_to_sheet(rows);

      // Ustun kengliklarini sozlash
      ws['!cols'] = [
        { wch: 4 }, { wch: 12 }, { wch: 8 }, { wch: 24 },
        { wch: 10 }, { wch: 14 }, { wch: 14 }, { wch: 20 },
        { wch: 16 }, { wch: 16 }
      ];

      const wb = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(wb, ws, 'Hisobot');

      const p = this._lastParams;
      const dateTag = (p.from || p.to) ? `_${(p.from || '').replace(/\//g, '-')}_${(p.to || '').replace(/\//g, '-')}` : '';
      const fileName = `hisobot${dateTag}_${new Date().toISOString().slice(0, 10)}.xlsx`;
      XLSX.writeFile(wb, fileName);

      // Nakladnoy rasmlari mavjud bolsa, yuklab olishni taklif qilish
      const withNkl = this.lastReport
        .map((r, i) => ({ ...r, _row: i + 1 }))
        .filter(r => r.nakladnoy_img);

      if (withNkl.length > 0) {
        const yes = confirm(
          `${withNkl.length} ta yozuvda nakladnoy rasmi bor.\n` +
          `Rasmlarni ham yuklab olasizmi?\n` +
          `(Excel dagi tartib raqamlari bilan nomlanadi)`
        );
        if (yes) this._downloadNakladnoyImages(withNkl);
      }
      return;
    }

    this.print();
  },

  _openImg(i) {
    const r = this.lastReport[i];
    if (!r) return;
    const fotoMatch = (r.izoh || '').match(/\[Foto:\s*(https?:\/\/[^\]]+)\]/);
    const src = r.nakladnoy_img || (fotoMatch && fotoMatch[1]) || '';
    if (!src) return;
    // /storage/ yoki http: oddiy yangi tab
    if (src.startsWith('/storage/') || src.startsWith('http')) {
      window.open(src, '_blank', 'noopener');
      return;
    }
    // data: base64 — yangi tab ochib rasm ko'rsatish
    const win = window.open('', '_blank');
    if (win) {
      win.document.write(`<!DOCTYPE html><html><head><title>Nakladnoy rasmi</title>
        <style>body{margin:0;background:#111;display:flex;align-items:center;justify-content:center;min-height:100vh}
        img{max-width:100vw;max-height:100vh;object-fit:contain}</style></head>
        <body><img src="${src}"></body></html>`);
      win.document.close();
    }
  },

  async _downloadNakladnoyImages(rows) {
    const token = (typeof API !== 'undefined' ? API.token : null) || localStorage.getItem('token') || '';

    const zipRows = rows.map(r => {
      const urlClean = (r.nakladnoy_img || '').split('?')[0];
      const extMatch = urlClean.match(/\.([a-zA-Z0-9]{2,5})$/);
      const ext = extMatch ? extMatch[1].toLowerCase() : 'jpg';
      const noTag = r.nakladnoy_no ? `_${String(r.nakladnoy_no).replace(/[^a-zA-Z0-9._\-]/g, '-')}` : '';
      const sana = (r.sana || '').replace(/\//g, '-');
      const filename = `${String(r._row).padStart(3, '0')}${noTag}_${sana}.${ext}`;
      return { url: r.nakladnoy_img, filename };
    });

    try {
      const fetchRes = await fetch('/api/nakladnoy-zip', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { 'Authorization': 'Bearer ' + token } : {})
        },
        body: JSON.stringify({ rows: zipRows })
      });

      if (!fetchRes.ok) {
        const errData = await fetchRes.json().catch(() => ({}));
        throw new Error(errData.error || 'Server xatosi ' + fetchRes.status);
      }

      const blob = await fetchRes.blob();
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = 'nakladnoylar.zip';
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(a.href);
      alert(`${rows.length} ta nakladnoy rasmi ZIP ga joylandi va yuklab olindi.`);
    } catch (e) {
      alert('Nakladnoy yuklashda xato: ' + e.message);
    }
  },

  print() {
    if (!this.lastReport.length) {
      alert('Avval hisobot yarating!');
      return;
    }

    const html = `
      <html>
      <head>
        <title>Hisobot</title>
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
        <h1>Hisobot</h1>
        <p>Sana: ${new Date().toLocaleString('uz-UZ')}</p>
        <table>
          <thead>
            <tr><th>#</th><th>Sana</th><th>Tur</th><th>Kategoriya</th><th>Mahsulot</th><th>Miqdor</th><th>Summa</th><th>Tomon</th><th>Obyekt</th><th>Nakladnoy</th></tr>
          </thead>
          <tbody>
            ${this.lastReport.map((r, i) => `
              <tr>
                <td>${i + 1}</td>
                <td>${Utils.escapeHtml(r.sana || '')}</td>
                <td>${Utils.escapeHtml(r.tur === 'Kirim' ? 'Kirim' : 'Chiqim')}</td>
                <td>${Utils.escapeHtml(this._kategoriya(r))}</td>
                <td>${Utils.escapeHtml(r.mahsulot || '')}</td>
                <td>${Utils.formatNumber(r.miqdor || 0)}</td>
                <td>${Utils.formatSum(r.summa || 0)}</td>
                <td>${Utils.escapeHtml(r.tomon || '')}</td>
                <td>${Utils.escapeHtml(r.obyekt || '')}</td>
                <td>${Utils.escapeHtml(r.nakladnoy_no || '')}</td>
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
  }
};
