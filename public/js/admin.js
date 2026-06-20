/**
 * Admin — Foydalanuvchilarni boshqarish
 */
console.log('Admin.js loaded v2026-04-24');

const Admin = {
  pendingChanges: {}, // O'zgarishlarni vaqtinchalik saqlash

  render() {
    const users = App.data.users || {};
    // Userlarni alfavit tartibida sort qilish
    const usersArr = Object.entries(users).sort((a, b) => a[0].localeCompare(b[0]));
    const grid = document.getElementById('admin-users-grid');
    const roleColors = { owner:'linear-gradient(135deg,#8b5cf6,#6366f1)', admin:'var(--accent-gradient)', snabjenec:'linear-gradient(135deg,#10b981,#34d399)', user:'linear-gradient(135deg,#475569,#64748b)' };
    const tarifColors = { 'pro+':'linear-gradient(135deg,#ec4899,#f472b6)', pro:'linear-gradient(135deg,#f59e0b,#fbbf24)', free:'linear-gradient(135deg,#475569,#64748b)' };
    const obyektlar = App.data.obyektlar || ['Barchasi'];
    const omborlar = App.data.omborlar || ['Barchasi'];

    try {
      grid.innerHTML = usersArr.length ? usersArr.map(([name, data]) => {
        const pending = Admin.pendingChanges[name] || {};
        const dataTarif = pending.tarif !== undefined ? pending.tarif : (data.tarif || 'free');
        const dataRole = pending.role !== undefined ? pending.role : (data.role || 'user');
        // Eski permission flaglar endi Settings → Obyektlar ⚙️ orqali boshqariladi

        let userObyektlar = [];
        if (pending.obyekt !== undefined) {
          userObyektlar = pending.obyekt;
        } else {
          try {
            if (Array.isArray(data.obyekt)) {
              userObyektlar = data.obyekt;
            } else if (typeof data.obyekt === 'string') {
              userObyektlar = [data.obyekt];
            } else if (data.obyekt) {
              userObyektlar = [data.obyekt];
            }
          } catch (e) {
            console.error('Obyekt parse xatosi:', name, data.obyekt, e);
            userObyektlar = ['Barchasi'];
          }
        }

        const roleLabel = ({owner:'🔐 Owner',admin:'👑 Admin',snabjenec:'🚚 Snabjenec',skladchi:'📦 Skladchi',prorab:'✅ Prorab',kassir:'💰 Kassir',boshliq:'🏛 Boshliq',buxgalter:'💸 Buxgalter'})[dataRole] || '👤 Oddiy';

        return `
        <div class="user-card" data-login="${name}">
          <div class="user-card-header" onclick="Admin.toggleCard('${name}')" style="cursor:pointer;display:flex;align-items:center;gap:10px">
            <div class="user-card-avatar" style="background:${roleColors[dataRole] || tarifColors[dataTarif] || tarifColors.free}">${name.slice(0,2).toUpperCase()}</div>
            <div style="flex:1;min-width:0">
              <div class="user-card-name">${name}</div>
              <div class="user-card-id">
                <span style="cursor:pointer;text-decoration:underline dotted" title="Telegram ID ni tahrirlash" onclick="event.stopPropagation(); Admin.editTgId('${name}')">
                  ${data.telegramId?'TG:'+data.telegramId:'TG:— ✏️'}
                </span>
                • ${data.active?'✅ Aktiv':'🔴 Blok'}
              </div>
            </div>
            <span style="font-size:10px;padding:2px 8px;border-radius:10px;white-space:nowrap;background:var(--bg-secondary);color:var(--text-secondary)">${roleLabel}</span>
            <span class="uc-chevron" style="font-size:11px;color:var(--text-muted);transition:transform .15s">▶</span>
          </div>
          <div class="user-card-body" data-login="${name}" style="display:none">
          <div class="user-card-actions">
            ${App.isOwner() && name !== App.currentUser?.login ? `
            <div style="display:flex;gap:6px;width:100%;margin-bottom:6px;">
              <div style="flex:1">
                <div style="font-size:9px;color:var(--text-muted);margin-bottom:2px;">💰 Tarif</div>
                <select class="user-role-select" data-login="${name}" data-field="tarif" style="width:100%;font-size:11px;">
                  <option value="free" ${dataTarif==='free'?'selected':''}>Free</option>
                  <option value="pro" ${dataTarif==='pro'?'selected':''}>⭐ Pro</option>
                  <option value="pro+" ${dataTarif==='pro+'?'selected':''}>💎 Pro+</option>
                </select>
              </div>
              <div style="flex:1">
                <div style="font-size:9px;color:var(--text-muted);margin-bottom:2px;">👤 Rol</div>
                <select class="user-role-select" data-login="${name}" data-field="role" style="width:100%;font-size:11px;">
                  <option value="user" ${(!dataRole||dataRole==='free'||dataRole==='pro'||dataRole==='pro+'||dataRole==='user')?'selected':''}>👤 Oddiy</option>
                  <option value="skladchi" ${dataRole==='skladchi'?'selected':''}>📦 Skladchi</option>
                  <option value="prorab" ${dataRole==='prorab'?'selected':''}>✅ Prorab</option>
                  <option value="snabjenec" ${dataRole==='snabjenec'?'selected':''}>🚚 Snabjenec</option>
                  <option value="kassir" ${dataRole==='kassir'?'selected':''}>💰 Kassir</option>
                  <option value="pto" ${dataRole==='pto'?'selected':''}>🔬 PTO (texnik nazorat)</option>
                  <option value="boshliq" ${dataRole==='boshliq'?'selected':''}>🏛 Boshliq</option>
                  <option value="buxgalter" ${dataRole==='buxgalter'?'selected':''}>💸 Buxgalter</option>
                  <option value="admin" ${dataRole==='admin'?'selected':''}>👑 Admin</option>
                  <option value="owner" ${dataRole==='owner'?'selected':''}>🔐 Owner</option>
                </select>
              </div>
            </div>
            ` : `
            <div style="display:flex;gap:4px;width:100%;margin-bottom:6px;">
              <div style="flex:1;background:var(--bg-secondary);padding:6px;border-radius:4px;font-size:11px;text-align:center;color:var(--text-muted)">
                ${dataTarif==='pro+'?'💎 Pro+':dataTarif==='pro'?'⭐ Pro':'Free'}
              </div>
              <div style="flex:1;background:var(--bg-secondary);padding:6px;border-radius:4px;font-size:11px;text-align:center;color:var(--text-muted)">
                ${ {owner:'🔐 Owner',admin:'👑 Admin',snabjenec:'🚚 Snabjenec',skladchi:'📦 Skladchi',prorab:'✅ Prorab',kassir:'💰 Kassir',boshliq:'🏛 Boshliq',buxgalter:'💸 Buxgalter'}[dataRole] || '👤 Oddiy'}
              </div>
            </div>
            `}
            <div style="flex:1 1 40%; display:flex; flex-direction:column; gap:4px; margin-top:4px;">
              <div style="font-size:10px; color:var(--text-secondary);">Obyektlar:</div>
              <div style="display:flex; flex-wrap:wrap; gap:4px; max-height:60px; overflow-y:auto;">
                ${obyektlar.map(o => `
                  <label style="display:flex; align-items:center; gap:4px; font-size:10px; background:var(--bg-secondary); padding:2px 6px; border-radius:4px; cursor:pointer;">
                    <input type="checkbox" data-login="${name}" data-obyekt="${o}" class="obyekt-checkbox" ${userObyektlar.includes(o)?'checked':''}> ${o}
                  </label>
                `).join('')}
              </div>
            </div>
            <div style="font-size:9px;color:var(--text-muted);padding:6px 0;border-top:1px dashed var(--border);margin-top:6px;width:100%;text-align:center">
              ⚙️ Ruxsatlar: Sozlamalar → Obyektlar ⚙️
            </div>
            ${name !== App.currentUser?.login ? `
            <button class="btn btn-sm ${data.active?'btn-red':'btn-green'}" data-action="toggleBlock" data-login="${name}" style="padding:8px;font-size:10px">${data.active?'BLOK':'AKTIV'}</button>
            ` : ''}
            ${name !== App.currentUser?.login && (App.isOwner() || (App.isAdmin() && data.role !== 'admin' && data.role !== 'owner')) ? `
            <button class="btn btn-sm btn-outline" data-action="deleteUser" data-login="${name}" style="padding:8px;font-size:10px;color:var(--red);border-color:var(--red)">O'CHIRISH</button>
            ` : ''}
            ${App.isOwner() ? `
            <button class="btn btn-sm btn-outline" data-action="changePass" data-login="${name}" style="padding:8px;font-size:10px">PAROL</button>
            ` : ''}
          </div>
          ${['snabjenec','skladchi','prorab','kassir','boshliq','buxgalter'].includes(data.role) ? `
          <div style="margin-top:10px;padding-top:10px;border-top:1px solid var(--border);font-size:11px">
            <div style="display:flex;align-items:center;gap:6px;margin-bottom:4px">
              <span style="color:var(--text-secondary)">🔗 ${({snabjenec:'Snabjenec',skladchi:'Skladchi',prorab:'Prorab',kassir:'Kassir',boshliq:'Boshliq',buxgalter:'Buxgalter'})[data.role]} URL:</span>
              ${data.workerToken ? `
                <button class="btn btn-sm btn-outline" onclick="Admin.copyWorkerUrl('${data.role}/${data.workerToken}')" style="padding:2px 8px;font-size:10px">📋 Nusxa</button>
                <button class="btn btn-sm btn-outline" onclick="Admin.regenToken('${name}')" style="padding:2px 8px;font-size:10px">🔄 Yangilash</button>
              ` : `<button class="btn btn-sm btn-primary" onclick="Admin.regenToken('${name}')" style="padding:2px 8px;font-size:10px">⚡ Token yaratish</button>`}
            </div>
            ${data.workerToken ? `<div style="font-family:monospace;font-size:10px;color:var(--text-muted);word-break:break-all;background:var(--bg-secondary);padding:4px 6px;border-radius:4px">/${data.role}/${data.workerToken.slice(0,16)}...</div>` : ''}
          </div>
          ` : ''}
          ${dataTarif !== 'free' || ['admin','owner','snabjenec','skladchi','prorab','boshliq'].includes(dataRole) ? `
          <div style="margin-top:6px;padding-top:6px;border-top:1px dashed var(--border);font-size:10px;color:var(--text-muted);display:flex;gap:4px;flex-wrap:wrap;">
            ${dataTarif === 'pro+' ? '<span style="background:#ec489922;color:#ec4899;padding:1px 6px;border-radius:3px;">💎 PRO+</span>' : dataTarif === 'pro' ? '<span style="background:#f59e0b22;color:#f59e0b;padding:1px 6px;border-radius:3px;">⭐ PRO</span>' : ''}
            ${dataRole === 'owner' ? '<span style="background:#8b5cf622;color:#8b5cf6;padding:1px 6px;border-radius:3px;">🔐 OWNER</span>' : dataRole === 'admin' ? '<span style="background:#6366f122;color:#6366f1;padding:1px 6px;border-radius:3px;">👑 ADMIN</span>' : dataRole === 'snabjenec' ? '<span style="background:#10b98122;color:#10b981;padding:1px 6px;border-radius:3px;">🚚 SNABJENEC</span>' : dataRole === 'skladchi' ? '<span style="background:#3b82f622;color:#3b82f6;padding:1px 6px;border-radius:3px;">📦 SKLADCHI</span>' : dataRole === 'prorab' ? '<span style="background:#f59e0b22;color:#f59e0b;padding:1px 6px;border-radius:3px;">✅ PRORAB</span>' : dataRole === 'boshliq' ? '<span style="background:#0ea5e922;color:#0ea5e9;padding:1px 6px;border-radius:3px;">🏛 BOSHLIQ</span>' : ''}
          </div>
          ` : ''}
          </div>
        </div>
      `;
      }).join('') : '<div class="empty-state">Foydalanuvchilar yo\'q</div>';
    } catch (e) {
      console.error('Admin render xatosi:', e);
      grid.innerHTML = '<div class="empty-state" style="color:var(--red)">Xatolik yuz berdi: ' + e.message + '</div>';
    }

    this.bindGridHandlers();

    document.getElementById('admin-total-users').textContent = usersArr.length;
    document.getElementById('admin-active-users').textContent = usersArr.filter(([,d])=>d.active).length;
    document.getElementById('admin-paid-users').textContent = usersArr.filter(([,d])=>(d.tarif||d.role)==='pro'||(d.tarif||d.role)==='pro+').length;
    document.getElementById('admin-total-records').textContent = (App.data.jurnal||[]).length;

    // Botlarni yuklash (admin/owner)
    if (App.isAdmin() || App.isOwner()) {
      this.loadBots();
    }
  },

  // Foydalanuvchi kartasini ochish/yopish (kichik box → batafsil)
  toggleCard(login) {
    const card = document.querySelector(`.user-card[data-login="${login}"]`);
    if (!card) return;
    const body = card.querySelector('.user-card-body');
    const chev = card.querySelector('.uc-chevron');
    if (!body) return;
    const willOpen = body.style.display === 'none';
    body.style.display = willOpen ? '' : 'none';
    if (chev) chev.style.transform = willOpen ? 'rotate(90deg)' : '';
  },

  bindGridHandlers() {
    const grid = document.getElementById('admin-users-grid');
    if (!grid || grid.dataset.bound === '1') return;
    grid.dataset.bound = '1';

    grid.addEventListener('change', (e) => {
      const t = e.target;
      const login = t?.dataset?.login;

      // Obyekt checkboxlarini qo'llash
      if (t.classList.contains('obyekt-checkbox')) {
        const obyekt = t?.dataset?.obyekt;
        if (!login || !obyekt) return;

        if (!this.pendingChanges[login]) {
          this.pendingChanges[login] = {};
        }

        // Barcha obyekt checkboxlarini tekshirib, obyekt arrayini yaratish
        const allObyektCheckboxes = document.querySelectorAll(`.obyekt-checkbox[data-login="${login}"]`);
        const selectedObyektlar = [];
        allObyektCheckboxes.forEach(cb => {
          if (cb.checked) {
            selectedObyektlar.push(cb.dataset.obyekt);
          }
        });

        // Hech narsa tanlanmasa — obyekt yo'qolib qolmasligi uchun 'Barchasi'ni default qilamiz
        if (selectedObyektlar.length === 0) {
          selectedObyektlar.push('Barchasi');
          allObyektCheckboxes.forEach(cb => {
            if (cb.dataset.obyekt === 'Barchasi') cb.checked = true;
          });
        }

        this.pendingChanges[login].obyekt = selectedObyektlar;
        this.markUserCardAsChanged(login);
        return;
      }

      const field = t?.dataset?.field;
      if (!login || !field) return;

      // O'zgarishni pendingChanges ga saqlash, darhol yubormaslik
      if (!this.pendingChanges[login]) {
        this.pendingChanges[login] = {};
      }

      if (t.tagName === 'SELECT') {
        this.pendingChanges[login][field] = t.value;
        this.markUserCardAsChanged(login);
      }

      if (t.tagName === 'INPUT' && t.type === 'checkbox' && !t.classList.contains('obyekt-checkbox')) {
        this.pendingChanges[login][field] = !!t.checked;
        this.markUserCardAsChanged(login);
      }
    });

    grid.addEventListener('click', (e) => {
      const btn = e.target?.closest?.('button[data-action]');
      if (!btn) return;
      const action = btn.dataset.action;
      const login = btn.dataset.login;
      if (!action || !login) return;

      // Bu tugmalar darhol ishlashi kerak (saqlash tugmasini kutmaslik)
      if (action === 'toggleBlock') this.toggleBlock(login);
      if (action === 'deleteUser') this.deleteUser(login);
      if (action === 'changePass') this.changePass(login);
    });
  },

  markUserCardAsChanged(login) {
    const card = document.querySelector(`.user-card[data-login="${login}"]`);
    if (card) {
      card.style.border = '2px solid var(--accent)';
      card.style.boxShadow = '0 0 10px var(--accent-glow)';
    }
  },

  async saveAllChanges() {
    if (Object.keys(this.pendingChanges).length === 0) {
      alert('Saqlash uchun o\'zgarishlar yo\'q!');
      return;
    }

    let successCount = 0;
    let errorCount = 0;

    for (const [login, changes] of Object.entries(this.pendingChanges)) {
      try {
        // Field mapping: frontend -> backend
        const mappedChanges = {};
        const keyMap = {
          canEditJurnal: 'can_edit_jurnal',
          canDeleteJurnal: 'can_delete_jurnal',
          canAssignZayavka: 'can_assign_zayavka',
          canAccessKirimChiqim: 'can_access_kirim_chiqim',
          canCreateRasxot: 'can_create_rasxot',
          canApproveRasxot: 'can_approve_rasxot'
        };

        for (const [key, value] of Object.entries(changes)) {
          mappedChanges[keyMap[key] || key] = value;
        }

        console.log(`💾 Saqlash ${login}:`, mappedChanges);
        const res = await API.updateUser(login, mappedChanges);
        if (res.ok) {
          successCount++;
        } else {
          errorCount++;
          console.error(`${login} uchun xato:`, res.error);
        }
      } catch (e) {
        errorCount++;
        console.error(`${login} uchun xato:`, e);
      }
    }

    this.pendingChanges = {};
    await App.loadData();
    this.render();

    if (errorCount > 0) {
      alert(`${successCount} ta muvaffaqiyatli, ${errorCount} ta xato bilan saqlandi!`);
    } else {
      alert(`${successCount} ta foydalanuvchi muvaffaqiyatli saqlandi!`);
    }
  },

  showAddUser() { 
    if (!App.isOwner()) {
      alert('Faqat Owner yangi foydalanuvchi qo\'sha oladi!');
      return;
    }
    document.getElementById('add-user-card').style.display = 'block'; 
  },

  async addUser() {
    if (!App.isOwner()) {
      alert('Faqat Owner yangi foydalanuvchi qo\'sha oladi!');
      return;
    }
    const login = document.getElementById('new-user-login').value.trim().toLowerCase();
    const password = document.getElementById('new-user-pass').value;
    const telegramId = document.getElementById('new-user-tgid').value.trim();
    const tarif = document.getElementById('new-user-tarif').value;
    const role = document.getElementById('new-user-role').value;
    const canAssignZayavka = document.getElementById('new-user-can-assign')?.checked || false;
    const canAccessKirimChiqim = document.getElementById('new-user-can-kirim')?.checked || false;
    if (!login || !password) { Utils.showMsg('add-user-msg', 'Login va parol kiriting!', 'err'); return; }
    try {
      const res = await API.addUser({ login, password, role, tarif, telegramId, canAssignZayavka, canAccessKirimChiqim });
      if (res.ok) {
        Utils.showMsg('add-user-msg', 'Qo\'shildi!', 'ok');
        document.getElementById('add-user-card').style.display = 'none';
        document.getElementById('new-user-login').value = '';
        document.getElementById('new-user-pass').value = '';
        document.getElementById('new-user-tgid').value = '';
        await App.loadData();
        this.render();
      } else {
        Utils.showMsg('add-user-msg', res.error || 'Xato!', 'err');
        alert(res.error || 'Xato!');
      }
    } catch (e) {
      console.error('Admin.addUser xato:', e);
      Utils.showMsg('add-user-msg', 'Server bilan ulanishda xato!', 'err');
    }
  },

  async changeRole(login, role) {
    try {
      const res = await API.updateUser(login, { role });
      if (!res.ok) {
        alert(res.error || 'Role o\'zgartirishda xato!');
        return;
      }
      await App.loadData();
      this.render();
    } catch (e) {
      console.error('Admin.changeRole xato:', e);
      alert('Server bilan ulanishda xato!');
    }
  },

  async changeObyekt(login, obyekt) {
    try {
      const res = await API.updateUser(login, { obyekt });
      if (!res.ok) {
        alert(res.error || 'Obyekt o\'zgartirishda xato!');
        return;
      }
      await App.loadData();
      this.render();
    } catch (e) {
      console.error('Admin.changeObyekt xato:', e);
      alert('Server bilan ulanishda xato!');
    }
  },

  async editTgId(login) {
    if (!App.isAdmin() && !App.isOwner()) { alert('Faqat admin/owner!'); return; }
    const users = App.data.users || {};
    const user = users[login];
    if (!user) return;
    const current = user.telegramId || '';
    const next = prompt(`Telegram ID — ${login}\n\n(Masalan: 123456789. Bo'shatish uchun bo'sh qoldiring)`, current);
    if (next === null) return; // bekor qilindi
    const trimmed = (next || '').trim();
    if (trimmed && !/^-?\d{5,15}$/.test(trimmed)) {
      alert('Telegram ID raqam bo\'lishi kerak (5-15 ta raqam)');
      return;
    }
    if (trimmed === current) return;
    try {
      const res = await API.updateUser(login, { telegramId: trimmed });
      if (!res.ok) { alert(res.error || 'Xato!'); return; }
      await App.loadData();
      this.render();
    } catch (e) {
      console.error('editTgId xato:', e);
      alert('Server bilan ulanishda xato!');
    }
  },

  async changePerm(login, field, value) {
    const keyMap = {
      canEditJurnal: 'can_edit_jurnal',
      canDeleteJurnal: 'can_delete_jurnal',
      canAssignZayavka: 'can_assign_zayavka',
      canAccessKirimChiqim: 'can_access_kirim_chiqim'
    };
    const apiKey = keyMap[field] || field;
    try {
      const res = await API.updateUser(login, { [apiKey]: value });
      if (!res.ok) {
        alert(res.error || 'Huquqni o\'zgartirishda xato!');
        return;
      }
      await App.loadData();
      this.render();
    } catch (e) {
      console.error('Admin.changePerm xato:', e);
      alert('Server bilan ulanishda xato!');
    }
  },

  async toggleBlock(login) {
    if (login === App.currentUser?.login) { alert('O\'zingizni bloklash mumkin emas!'); return; }
    const user = App.data.users[login];
    try {
      const res = await API.updateUser(login, { active: !user.active });
      if (!res.ok) {
        alert(res.error || 'Aktiv/BLOK qilishda xato!');
        return;
      }
      await App.loadData();
      this.render();
    } catch (e) {
      console.error('Admin.toggleBlock xato:', e);
      alert('Server bilan ulanishda xato!');
    }
  },

  async deleteUser(login) {
    if (login === App.currentUser?.login) { alert('O\'zingizni o\'chirish mumkin emas!'); return; }
    if (!confirm('O\'chirishni tasdiqlaysizmi?')) return;
    try {
      const res = await API.deleteUser(login);
      if (!res.ok) {
        alert(res.error || 'O\'chirishda xato!');
        return;
      }
      await App.loadData();
      this.render();
    } catch (e) {
      console.error('Admin.deleteUser xato:', e);
      alert('Server bilan ulanishda xato!');
    }
  },

  async changePass(login) {
    const newPass = prompt('Yangi parol kiriting:');
    if (!newPass || newPass.length < 3) { alert('Parol kamida 3 belgidan iborat bo\'lishi kerak!'); return; }
    try {
      const res = await API.updateUser(login, { password: newPass });
      if (!res.ok) { alert(res.error || 'Parol o\'zgartirishda xato!'); return; }
      alert('Parol muvaffaqiyatli o\'zgartirildi!');
    } catch (e) {
      alert('Server bilan ulanishda xato!');
    }
  },

  // ─── TELEGRAM BOTLAR ───
  bots: [],

  showAddBot() {
    if (!App.isAdmin() && !App.isOwner()) { alert('Faqat admin/owner uchun!'); return; }
    document.getElementById('add-bot-card').style.display = 'block';
  },

  async loadBots() {
    try {
      const res = await API.getBots();
      if (!res.ok) { console.error('loadBots:', res.error); return; }
      this.bots = res.data || [];
      this.renderBots();
    } catch (e) {
      console.error('loadBots xato:', e);
    }
  },

  renderBots() {
    const grid = document.getElementById('admin-bots-grid');
    if (!grid) return;
    if (!this.bots.length) {
      grid.innerHTML = '<div class="empty-state" style="grid-column:1/-1">🤖 Hozircha botlar yo\'q. "+ Yangi Bot" tugmasini bosing.</div>';
      return;
    }
    const esc = (s) => String(s || '').replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
    grid.innerHTML = this.bots.map(b => `
      <div class="user-card" data-bot-id="${b.id}">
        <div class="user-card-header">
          <div class="user-card-avatar" style="background:linear-gradient(135deg,#0088cc,#229ED9)">🤖</div>
          <div>
            <div class="user-card-name">${b.name || 'Bot'}</div>
            <div class="user-card-id">${b.running ? '🟢 Ishlayapti' : (b.active ? '🟡 Faol (kutmoqda)' : '🔴 O\'chiq')}</div>
          </div>
        </div>
        <div style="font-size:11px;color:var(--text-muted);margin:6px 0">Token: <code>${b.tokenMasked}</code></div>
        <div style="font-size:11px;color:var(--text-secondary);margin:6px 0">🔑 Kirish kodi: <b>${b.accessCode}</b></div>
        <div style="font-size:11px;color:var(--text-secondary);margin:6px 0">🧠 AI: ${b.aiKeySet ? `✅ <b>${esc(b.aiModel) || 'model?'}</b>` : '— sozlanmagan (.env ishlatiladi)'}</div>
        <div style="display:flex;flex-wrap:wrap;gap:6px;margin-top:8px">
          <button class="btn btn-sm ${b.active?'btn-red':'btn-green'}" onclick="Admin.toggleBot('${b.id}', ${!b.active})">${b.active?'🔴 O\'chirish':'🟢 Yoqish'}</button>
          <button class="btn btn-sm btn-outline" onclick="Admin.changeBotCode('${b.id}')">🔑 Kod</button>
          <button class="btn btn-sm btn-outline" onclick="Admin.toggleBotAi('${b.id}')">⚙️ AI</button>
          <button class="btn btn-sm btn-outline" style="color:var(--red);border-color:var(--red)" onclick="Admin.deleteBot('${b.id}')">🗑 O'chirish</button>
        </div>
        <div id="bot-ai-${b.id}" style="display:none;margin-top:10px;padding:10px;background:var(--bg-secondary);border-radius:8px">
          <div style="font-size:12px;font-weight:600;margin-bottom:8px">🧠 Ovozli buyruq — AI sozlamalari</div>
          <div class="f-label">AI Base URL (OpenAI-compatible)</div>
          <input class="f-input" id="bot-ai-url-${b.id}" placeholder="https://api.bluesminds.com/v1" value="${esc(b.aiBaseUrl)}">
          <div class="f-label">Model ID</div>
          <input class="f-input" id="bot-ai-model-${b.id}" placeholder="gpt-4o-mini" value="${esc(b.aiModel)}">
          <div class="f-label">API kalit ${b.aiKeySet ? '<span style="color:var(--green)">(saqlangan ✅)</span>' : '(kiritilmagan)'}</div>
          <input class="f-input" id="bot-ai-key-${b.id}" type="password" style="font-family:monospace"
                 placeholder="${b.aiKeySet ? 'O\'zgartirish uchun yangisini yozing' : 'sk-...'}">
          <div style="display:flex;gap:6px;margin-top:8px">
            <button class="btn btn-sm btn-primary" onclick="Admin.saveBotAi('${b.id}')">💾 Saqlash</button>
            ${b.aiKeySet ? `<button class="btn btn-sm btn-outline" style="color:var(--red);border-color:var(--red)" onclick="Admin.clearBotAi('${b.id}')">✖ Kalitni o'chirish</button>` : ''}
          </div>
          <div style="margin-top:8px;font-size:11px;color:var(--text-muted)">
            Ovozli xabar matnga aylantirilib, shu AI ga yuboriladi — qaysi funksiya so'ralganini aniqlaydi.
            Bo'sh qoldirilsa serverdagi .env sozlamalari ishlatiladi.
          </div>
          <div class="success-msg" id="bot-ai-msg-${b.id}"></div>
        </div>
      </div>
    `).join('');
  },

  toggleBotAi(id) {
    const el = document.getElementById('bot-ai-' + id);
    if (el) el.style.display = el.style.display === 'none' ? 'block' : 'none';
  },

  async saveBotAi(id) {
    const url = (document.getElementById('bot-ai-url-' + id)?.value || '').trim();
    const model = (document.getElementById('bot-ai-model-' + id)?.value || '').trim();
    const key = (document.getElementById('bot-ai-key-' + id)?.value || '').trim();
    const body = { aiBaseUrl: url, aiModel: model };
    if (key) body.aiApiKey = key; // bo'sh bo'lsa eski kalit saqlanib qoladi
    try {
      const res = await API.updateBot(id, body);
      if (!res.ok) { Utils.showMsg('bot-ai-msg-' + id, res.error || 'Xato!', 'err'); return; }
      Utils.showMsg('bot-ai-msg-' + id, '✅ AI sozlamalari saqlandi!', 'ok');
      setTimeout(() => this.loadBots(), 900);
    } catch (e) {
      Utils.showMsg('bot-ai-msg-' + id, 'Server xato: ' + e.message, 'err');
    }
  },

  async clearBotAi(id) {
    if (!confirm('AI API kalitini o\'chirishni tasdiqlaysizmi? (Bot .env sozlamalariga qaytadi)')) return;
    try {
      const res = await API.updateBot(id, { aiApiKey: '' });
      if (!res.ok) { alert(res.error || 'Xato!'); return; }
      this.loadBots();
    } catch (e) { alert('Server xato: ' + e.message); }
  },

  copyWorkerUrl(path) {
    const url = window.location.origin + '/' + path;
    // navigator.clipboard faqat HTTPS/localhost da mavjud — LAN IP (http) uchun fallback
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(url)
        .then(() => alert('✅ Nusxalandi:\n' + url))
        .catch(() => Admin._copyFallback(url));
    } else {
      Admin._copyFallback(url);
    }
  },

  _copyFallback(url) {
    try {
      const ta = document.createElement('textarea');
      ta.value = url;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.focus();
      ta.select();
      const ok = document.execCommand('copy');
      document.body.removeChild(ta);
      if (ok) { alert('✅ Nusxalandi:\n' + url); return; }
    } catch (e) { /* fall through */ }
    prompt('Nusxalang (Ctrl+C):', url);
  },

  async regenToken(login) {
    if (!confirm("Yangi URL token yaratilsin? (Eski link ishlamay qoladi)")) return;
    try {
      const res = await API.post('/api/users/' + encodeURIComponent(login) + '/regen-token', {});
      if (!res.ok) { alert(res.error || 'Xato!'); return; }
      await App.loadData();
      this.render();
      const role = this.pendingChanges?.[login]?.role || App.data.users?.[login]?.role || 'snabjenec';
      const url = window.location.origin + '/' + role + '/' + res.token;
      if (confirm('✅ Token yaratildi!\n\n' + url + '\n\nNusxa olamizmi?')) {
        Admin._copyFallback(url);
      }
    } catch (e) { alert('Server xato: ' + e.message); }
  },

  async addBot() {
    const name = document.getElementById('new-bot-name').value.trim() || 'OmborPro Bot';
    const token = document.getElementById('new-bot-token').value.trim();
    const accessCode = document.getElementById('new-bot-code').value.trim();
    if (!token || !accessCode) {
      Utils.showMsg('add-bot-msg', 'Token va kod kiriting!', 'err');
      return;
    }
    try {
      const res = await API.addBot({ name, token, accessCode });
      if (!res.ok) { Utils.showMsg('add-bot-msg', res.error || 'Xato!', 'err'); return; }
      Utils.showMsg('add-bot-msg', res.warning ? 'Saqlandi (ogohlantirish: ' + res.warning + ')' : 'Bot qo\'shildi va ishga tushdi!', 'ok');
      document.getElementById('new-bot-name').value = '';
      document.getElementById('new-bot-token').value = '';
      document.getElementById('new-bot-code').value = '';
      setTimeout(() => {
        document.getElementById('add-bot-card').style.display = 'none';
        this.loadBots();
      }, 800);
    } catch (e) {
      console.error('addBot xato:', e);
      Utils.showMsg('add-bot-msg', 'Server xato: ' + e.message, 'err');
    }
  },

  async toggleBot(id, active) {
    try {
      const res = await API.updateBot(id, { active });
      if (!res.ok) { alert(res.error || 'Xato!'); return; }
      this.loadBots();
    } catch (e) { alert('Server xato!'); }
  },

  async changeBotCode(id) {
    const code = prompt('Yangi kirish kodi:');
    if (!code) return;
    try {
      const res = await API.updateBot(id, { accessCode: code });
      if (!res.ok) { alert(res.error || 'Xato!'); return; }
      alert('Kod yangilandi!');
      this.loadBots();
    } catch (e) { alert('Server xato!'); }
  },

  async deleteBot(id) {
    if (!confirm('Bu botni o\'chirishni tasdiqlaysizmi?')) return;
    try {
      const res = await API.deleteBot(id);
      if (!res.ok) { alert(res.error || 'Xato!'); return; }
      this.loadBots();
    } catch (e) { alert('Server xato!'); }
  }
};