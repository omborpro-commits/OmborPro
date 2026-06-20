/**
 * App — Asosiy SPA Controller
 */
const App = {
  currentUser: null,
  data: { users:{}, jurnal:[], history:[], katalog:[], obyektlar:['Barchasi'], omborlar:['Barchasi'], firms:[], schotlar:[], obyektSchotMap:{}, obyektImageMap:{}, obyektLocMap:{}, transfers:[], inventarizatsiya:[], debtors:[], creditors:[], payments:[], minStock:{}, units:[], nakladnoylar:[] },
  _errorNotified: false,
  build: 'v2026-04-21-2',

  async init() {
    // Agar biror JS xato bo'lsa, console ochilmagan bo'lsa ham ko'rinsin
    if (!this._errorNotified) {
      window.addEventListener('error', (e) => {
        console.error('JS xato:', e?.error || e?.message || e);
        try { this.showToast('Xatolik yuz berdi: ' + (e?.message || 'noma\'lum'), 'error'); } catch (_) {}
      });
      window.addEventListener('unhandledrejection', (e) => {
        console.error('Promise xato:', e?.reason || e);
        try { this.showToast('Xatolik yuz berdi: ' + (e?.reason?.message || e?.reason || 'noma\'lum'), 'error'); } catch (_) {}
      });
      this._errorNotified = true; // listenerlar bir marta ro'yxatdan o'tsin
    }

    // Serverdan tarjimalarni yuklash
    await this.loadTranslations(this.getLang());

    // Tilni qo'llash
    this.applyTranslations();
    this.updateLangButtons();

    const path = window.location.pathname;

    // Token bor bo'lsa, bootstrap qilamiz
    if (API.token) {
      try {
        const result = await API.bootstrap();
        if (result.ok) {
          this.applyData(result);
          const me = await API.get('/api/auth/me');
          if (me.ok) {
            this.currentUser = me.user;
            document.getElementById('loader').style.display = 'none';
            // /login sahifasida token to'g'ri bo'lsa — /app ga yo'naltirish
            if (path === '/login') {
              window.location.replace('/app');
              return;
            }
            this.showDashboard();
            this.initSidebarPin();
            this.loadUnitsData();
            return;
          }
        }
        // Token yaroqsiz yoki muddati tugagan — tozalaymiz
        API.clearToken();
      } catch(e) { console.error('Bootstrap xato:', e); API.clearToken(); }
    }

    // Token yo'q — /app ga kirishga urinsa /login ga yo'naltirish
    if (path.startsWith('/app')) {
      window.location.replace('/login');
      return;
    }

    // Login ko'rsatish
    document.getElementById('loader').style.display = 'none';
    document.getElementById('login-page').style.display = 'flex';
  },

  applyData(d) {
    if (d.users) this.data.users = d.users;
    if (d.jurnal) this.data.jurnal = d.jurnal;
    if (d.history) this.data.history = d.history;
    if (d.katalog) this.data.katalog = d.katalog;
    if (d.obyektlar) this.data.obyektlar = d.obyektlar;
    if (d.allObyektlar) this.data.allObyektlar = d.allObyektlar;
    if (d.omborlar) this.data.omborlar = d.omborlar;
    if (d.firms) this.data.firms = d.firms;
    if (d.schotlar) this.data.schotlar = d.schotlar;
    if (d.obyektSchotMap) this.data.obyektSchotMap = d.obyektSchotMap;
    if (d.obyektImageMap) this.data.obyektImageMap = d.obyektImageMap;
    if (d.obyektLocMap) this.data.obyektLocMap = d.obyektLocMap;
    if (d.transfers) this.data.transfers = d.transfers;
    if (d.inventarizatsiya) this.data.inventarizatsiya = d.inventarizatsiya;
    if (d.debtors) this.data.debtors = d.debtors;
    if (d.creditors) this.data.creditors = d.creditors;
    if (d.payments) this.data.payments = d.payments;
    if (d.minStock) this.data.minStock = d.minStock;
    if (d.nakladnoylar) this.data.nakladnoylar = d.nakladnoylar;
  },

  async doLogin() {
    const u = document.getElementById('login-user').value.trim().toLowerCase();
    const p = document.getElementById('login-pass').value;
    if (!u || !p) { this.showLoginError(__('Login va parol kiriting!')); return; }

    try {
      const res = await API.login(u, p);
      if (res.ok) {
        API.setToken(res.token);
        this.currentUser = res.user;
        document.getElementById('login-error').style.display = 'none';
        // Muvaffaqiyatli login — /app ga yo'naltirish
        window.location.replace('/app');
      } else {
        this.showLoginError(res.error || __('Login yoki parol noto\'g\'ri!'));
      }
    } catch(e) {
      this.showLoginError(__('Server bilan ulanib bo\'lmadi!'));
    }
  },

  showLoginError(msg) {
    const el = document.getElementById('login-error');
    el.textContent = msg;
    el.style.display = 'block';
  },

  doLogout() {
    API.clearToken();
    this.currentUser = null;
    window.location.replace('/login');
  },

  // ── Sidebar pin/unpin ──
  _sidebarPinKey: 'sidebar_pinned',
  initSidebarPin() {
    const sidebar = document.querySelector('.sidebar');
    const btn = document.getElementById('sidebar-pin-btn');
    if (!sidebar || !btn) return;
    const pinned = localStorage.getItem(this._sidebarPinKey) === '1';
    if (pinned) { sidebar.classList.add('pinned'); btn.style.opacity = '1'; }
  },
  toggleSidebarPin() {
    const sidebar = document.querySelector('.sidebar');
    const btn = document.getElementById('sidebar-pin-btn');
    if (!sidebar) return;
    const isPinned = sidebar.classList.toggle('pinned');
    localStorage.setItem(this._sidebarPinKey, isPinned ? '1' : '0');
    if (btn) btn.style.opacity = isPinned ? '1' : '';
  },

  // Legacy ↔ granular ekvivalentlar (backend ruxsat.js bilan mos)
  _permCandidates(action) {
    const L2G = {
      kirim:['kirim_create','kirim_view'], chiqim:['chiqim_create','chiqim_view'],
      ostatok:['qoldiq_view'], dashboard:['dashboard_view'], zayavka:['zayavka_view','zayavka_create'],
      transfer:['transfer_create','transfer_view'], inventarizatsiya:['inventar_view','inventar_create'],
      hisobot:['hisobot_view'], moliya:['moliya_view'],
      jurnal_view:['jurnal_view'], jurnal_edit:['jurnal_edit'], jurnal_delete:['jurnal_delete'],
      rasxot_create:['rasxot_create'], rasxot_approve:['rasxot_approve']
    };
    const G2L = {
      kirim_view:'kirim', kirim_create:'kirim', kirim_edit:'kirim', kirim_delete:'kirim',
      chiqim_view:'chiqim', chiqim_create:'chiqim', chiqim_edit:'chiqim', chiqim_delete:'chiqim',
      qoldiq_view:'ostatok', dashboard_view:'dashboard', hisobot_view:'hisobot',
      zayavka_view:'zayavka', zayavka_create:'zayavka', zayavka_assign:'zayavka',
      transfer_view:'transfer', transfer_create:'transfer',
      inventar_view:'inventarizatsiya', inventar_create:'inventarizatsiya',
      moliya_view:'moliya', moliya_edit:'moliya'
    };
    const set = new Set([action]);
    (L2G[action]||[]).forEach(k=>set.add(k));
    if (G2L[action]) set.add(G2L[action]);
    return [...set];
  },

  _roleDefaults(role) {
    return ({
      skladchi:  ['kirim','kirim_view','kirim_create','kirim_edit','kirim_delete',
                  'chiqim','chiqim_view','chiqim_create','chiqim_edit','chiqim_delete',
                  'transfer','transfer_view','transfer_create',
                  'inventar_view','inventar_create',
                  'katalog_view','katalog_create','firma_view','firma_create',
                  'abyomchi_view','abyomchi_create',
                  'rasxot_create','zayavka','dashboard','ostatok','jurnal_view','zadanya_view'],
      prorab:    ['rasxot_approve','abyom_approve','abyomchi_view','dashboard','ostatok','jurnal_view',
                  'zadanya_view','zadanya_create','zadanya_edit','zadanya_delete','zadanya_comment'],
      snabjenec: ['dashboard','ostatok','jurnal_view','zayavka','zadanya_view','tolov_view','tolov_plan'],
      kassir:    ['dashboard','dashboard_view'],
      // Boshliq (direktor) — faqat ko'rish: barcha bo'limlarning _view kalitlari
      boshliq:   ['dashboard','dashboard_view','ostatok','hisobot',
                  'kirim_view','chiqim_view','transfer_view','rasxot_view','abyom_view',
                  'kassa_view','ishhaqi_view','jurnal_view','qoldiq_view','hisobot_view',
                  'charts_view','zayavka_view','sotuv_view','inventar_view','bank_view',
                  'moliya_view','katalog_view','firma_view','abyomchi_view','pto_view',
                  'zadanya_view','zadanya_comment'],
      // PTO — normalar, limitlar, M-29, tasdiqlash. Kirim/chiqim yaratmaydi.
      pto:       ['dashboard','dashboard_view','ostatok','hisobot',
                  'pto_view','pto_create','pto_edit','pto_delete','pto_approve',
                  'kirim_view','chiqim_view','transfer_view','rasxot_view','abyom_view',
                  'kassa_view','ishhaqi_view','jurnal_view','qoldiq_view','hisobot_view',
                  'charts_view','zayavka_view','sotuv_view','inventar_view','bank_view',
                  'moliya_view','katalog_view','firma_view','abyomchi_view',
                  'zadanya_view','zadanya_comment'],
      buxgalter: ['dashboard','dashboard_view','ostatok','hisobot',
                  'tolov_view','tolov_pay','tolov_edit',
                  'bank_view','bank_edit','moliya_view','moliya_edit',
                  'firma_view','zadanya_view'],
    })[role] || [];
  },

  canDoAction(action, obyekt) {
    const u = this.currentUser;
    if (!u) return false;
    if (['admin','owner'].includes(u.role)) return true;
    const cands = this._permCandidates(action);
    // Boshliq (direktor) — faqat ko'rish (backend ruxsat.js hasPerm bilan bir xil)
    if (u.role === 'boshliq') {
      return cands.some(c => /_view$/.test(c) || ['dashboard','ostatok','hisobot','qoldiq'].includes(c));
    }
    const perms = u.obyekt_permissions || {};
    // Backend ruxsat.js hasPerm bilan bir xil mantiq:
    //  - aniq obyekt: o'sha obyekt uchun aniq sozlangan ruxsat HOKIM (standartlar bekor)
    //  - broad/'Barchasi': qo'shimcha (additive) — standartlar saqlanadi
    const isConfigured = (sc) => !!sc && (sc.__configured === true
      || Object.keys(sc).some(k => k !== '__configured' && sc[k] === true));
    const grantedIn = (sc) => !!sc && cands.some(c => sc[c] === true);
    const defs = this._roleDefaults(u.role);
    const legacy = {
      kirim: u.canAccessKirimChiqim, chiqim: u.canAccessKirimChiqim, zayavka: u.canAccessKirimChiqim,
      rasxot_create: u.can_create_rasxot, rasxot_approve: u.can_approve_rasxot,
      jurnal_edit: u.canEditJurnal, jurnal_delete: u.canDeleteJurnal
    };
    const defaultGrant = () => defs.some(d => cands.includes(d)) || cands.some(c => legacy[c] === true);

    if (obyekt && obyekt !== 'Barchasi') {
      const scopes = [perms[obyekt], perms['Barchasi']];
      let configuredSeen = false;
      for (const sc of scopes) {
        if (isConfigured(sc)) { configuredSeen = true; if (grantedIn(sc)) return true; }
      }
      if (configuredSeen) return false;
      return defaultGrant();
    }
    // Broad/'Barchasi'/bo'sh: additive
    for (const key of Object.keys(perms)) { if (grantedIn(perms[key])) return true; }
    return defaultGrant();
  },

  hasAnyPerm(actions) {
    if (!Array.isArray(actions)) actions = [actions];
    return actions.some(a => this.canDoAction(a));
  },

  showDashboard() {
    const user = this.currentUser;
    if (!user) return;
    const role = user.role || 'user';
    const tarif = user.tarif || 'free';

    document.getElementById('dashboard-page').style.display = 'block';
    // Quick build marker (helps detect stale cache / wrong server)
    document.title = `OmborPro ${this.build}`;

    // Sidebar
    const initials = user.login.slice(0,2).toUpperCase();
    document.getElementById('sidebar-avatar').textContent = initials;
    document.getElementById('sidebar-username').textContent = user.login;
    const roleEl = document.getElementById('sidebar-role');
    // Sidebar-da eng muhim darajani ko'rsatish
    if (role === 'owner') { roleEl.textContent = 'OWNER'; roleEl.className = 'sidebar-user-role role-owner'; }
    else if (role === 'admin') { roleEl.textContent = 'ADMIN'; roleEl.className = 'sidebar-user-role role-admin'; }
    else if (role === 'snabjenec') { roleEl.textContent = 'SNABJENEC'; roleEl.className = 'sidebar-user-role role-snabjenec'; }
    else if (role === 'buxgalter') { roleEl.textContent = 'BUXGALTER'; roleEl.className = 'sidebar-user-role role-buxgalter'; }
    else if (tarif === 'pro+') { roleEl.textContent = 'PRO+'; roleEl.className = 'sidebar-user-role role-pro+'; }
    else if (tarif === 'pro') { roleEl.textContent = 'PRO'; roleEl.className = 'sidebar-user-role role-pro'; }
    else { roleEl.textContent = 'FREE'; roleEl.className = 'sidebar-user-role role-free'; }

    // Header
    this.updateHeaderBadge(role, tarif);
    const now = new Date();
    document.getElementById('current-date').textContent = now.toLocaleDateString('uz-UZ', { weekday:'long', year:'numeric', month:'long', day:'numeric' });

    // Admin-only menus
    // isSuperAdmin = jamoliddin kabi public schema foydalanuvchi (orgSchema yo'q)
    // Free tarif orglar faqat Sozlamalar ni ko'radi (nav-admin/tarix/orders yashiriladi)
    const isSuperAdmin = !user.orgSchema;
    // Super admin uchun "Tekin foydalanuvchilar" bo'limi ko'rinsin
    const freeUsersSection = document.getElementById('free-users-section');
    if (freeUsersSection) freeUsersSection.style.display = isSuperAdmin ? 'block' : 'none';
    const isAdmOwn2 = (role === 'admin' || role === 'owner');
    const canManageBoshqaruv = isAdmOwn2 && (isSuperAdmin || tarif !== 'free');
    document.getElementById('nav-admin').style.display = canManageBoshqaruv ? 'flex' : 'none';
    document.getElementById('nav-tarix').style.display = canManageBoshqaruv ? 'flex' : 'none';
    document.getElementById('nav-orders').style.display = canManageBoshqaruv ? 'flex' : 'none';

    // Kirim/Chiqim — admin/owner/skladchi doim, boshqalar ruxsat bilan
    const isAdmOwn = (role === 'admin' || role === 'owner');
    const canKirim = isAdmOwn || role === 'skladchi' || !!user.canAccessKirimChiqim ||
                     App.hasAnyPerm(['kirim_view','kirim_create','chiqim_view','chiqim_create',
                                     'ombor_view','ombor_create']);
    const navKirim = document.getElementById('nav-kirim');
    if (navKirim) navKirim.style.display = canKirim ? 'flex' : 'none';

    // Zayavka — admin/owner doim, yoki zayavka ruxsati (rol standarti/obyekt sozlamasi), yoki eski bayroqlar
    const canZayavka = isAdmOwn || !!user.canAccessKirimChiqim || !!user.canAssignZayavka ||
                       App.hasAnyPerm(['zayavka_view','zayavka_create','zayavka_assign']);
    const navZayavka = document.getElementById('nav-zayavka');
    if (navZayavka) navZayavka.style.display = canZayavka ? 'flex' : 'none';

    // Rasxot — faqat admin/owner/prorab (skladchi Chiqim orqali rasxot qiladi)
    const canRasxot = isAdmOwn || role === 'prorab' ||
                      !!user.can_approve_rasxot || App.hasAnyPerm(['rasxot_approve']);
    const navRasxot = document.getElementById('nav-rasxot');
    if (navRasxot) navRasxot.style.display = canRasxot ? 'flex' : 'none';

    // PTO — ishlab chiqarish-texnik bo'limi
    const canPto = isAdmOwn || role === 'pto' || App.hasAnyPerm(['pto_view','pto_create','pto_approve']);
    const navPto = document.getElementById('nav-pto');
    if (navPto) navPto.style.display = canPto ? 'flex' : 'none';

    // Prorab jurnali — chiqimlarni ishga yo'naltirish
    const canProrabJurnal = isAdmOwn || role === 'prorab' || role === 'pto' || App.hasAnyPerm(['prorab_jurnal']);
    const navProrab = document.getElementById('nav-prorab');
    if (navProrab) navProrab.style.display = canProrabJurnal ? 'flex' : 'none';

    // Zadanyalar — obyekt bo'yicha sanali topshiriqlar
    const canZadanya = isAdmOwn || ['prorab', 'pto', 'boshliq', 'skladchi', 'snabjenec'].includes(role)
                       || App.hasAnyPerm(['zadanya_view']);
    const navZadanya = document.getElementById('nav-zadanya');
    if (navZadanya) navZadanya.style.display = canZadanya ? 'flex' : 'none';

    // To'lov rejasi
    const canTolov = isAdmOwn || ['snabjenec', 'buxgalter', 'boshliq'].includes(role) || App.hasAnyPerm(['tolov_view', 'tolov_plan', 'tolov_pay']);
    const navTolov = document.getElementById('nav-tolov');
    if (navTolov) navTolov.style.display = canTolov ? 'flex' : 'none';

    // Admin-only settings sections
    document.getElementById('admin-obyekt-section').style.display = (role === 'admin' || role === 'owner') ? 'block' : 'none';
    document.getElementById('admin-ombor-section').style.display = (role === 'admin' || role === 'owner') ? 'block' : 'none';
    // Admin-only hub cards
    const hubObyektlar = document.getElementById('hub-obyektlar');
    if (hubObyektlar) hubObyektlar.style.display = isAdmOwn ? '' : 'none';
    const hubTgUpload = document.getElementById('hub-telegram-upload');
    if (hubTgUpload) hubTgUpload.style.display = isAdmOwn ? '' : 'none';
    const hubStorage = document.getElementById('hub-storage');
    if (hubStorage) hubStorage.style.display = isAdmOwn ? '' : 'none';
    // Omborlarni Boshqarish hub-i olib tashlangan — transferlar uchun backend jadval saqlanadi
    // Danger zone — faqat owner
    const dangerZone = document.getElementById('settings-danger-zone');
    if (dangerZone) dangerZone.style.display = (role === 'owner') ? 'block' : 'none';

    // Hide new firm button for non-admins in Kirim form
    const newFirmBtns = document.querySelectorAll('.new-firm-btn');
    newFirmBtns.forEach(btn => {
      btn.style.display = (role === 'admin' || role === 'owner') ? 'block' : 'none';
    });

    // Settings
    document.getElementById('settings-user').textContent = user.login.toUpperCase();
    const ps = document.getElementById('premium-status');
    // Ko'rsatish: birinchi rol, keyin tarif
    let statusParts = [];
    if (role === 'owner') statusParts.push('👑 OWNER');
    else if (role === 'admin') statusParts.push('👑 ADMIN');
    else if (role === 'snabjenec') statusParts.push('🚚 SNABJENEC');
    if (tarif === 'pro+') statusParts.push('💎 PRO+');
    else if (tarif === 'pro') statusParts.push('⭐ PRO');
    else if (statusParts.length === 0) statusParts.push('FREE');
    ps.textContent = statusParts.join(' • ');
    if (role === 'owner' || role === 'admin') ps.style.color = 'var(--accent-light)';
    else if (tarif === 'pro+') ps.style.color = 'var(--pink)';
    else if (tarif === 'pro') ps.style.color = 'var(--orange)';
    else if (role === 'snabjenec') ps.style.color = 'var(--green, #10b981)';
    else ps.style.color = 'var(--text-muted)';

    // Theme
    this.setTheme(localStorage.getItem('theme') || 'light');

    this.loadData();
    this._setupMutationObserver();
  },

  _setupMutationObserver() {
    if (this._mo) return;
    let timer;
    this._mo = new MutationObserver(() => {
      clearTimeout(timer);
      timer = setTimeout(() => {
        if (this.getLang() !== 'uz') this.translateAllText();
      }, 400);
    });
    const target = document.getElementById('app-content') || document.body;
    this._mo.observe(target, { childList: true, subtree: true, characterData: true });
  },

  updateHeaderBadge(role, tarif) {
    const el = document.getElementById('header-tier-badge');
    el.className = 'header-premium-badge';
    el.style.background = '';
    el.style.color = '';
    // Eng yuqori darajani ko'rsatish
    if (role === 'owner') { el.classList.add('badge-admin-tag'); el.textContent = '👑 OWNER'; }
    else if (role === 'admin') { el.classList.add('badge-admin-tag'); el.textContent = '👑 ADMIN'; }
    else if (role === 'snabjenec' && tarif === 'pro+') { el.classList.add('badge-proplus-tag'); el.textContent = '🚚💎 SNAB+PRO+'; }
    else if (role === 'snabjenec') { el.classList.add('badge-pro'); el.style.background = '#10b98122'; el.style.color = '#10b981'; el.textContent = '🚚 SNABJENEC'; }
    else if (tarif === 'pro+') { el.classList.add('badge-proplus-tag'); el.textContent = '💎 PRO+'; }
    else if (tarif === 'pro') { el.classList.add('badge-pro'); el.textContent = '⭐ PRO'; }
    else { el.classList.add('badge-free'); el.textContent = 'FREE'; }
  },

  async loadData() {
    try {
      const result = await API.bootstrap();
      if (result.ok) this.applyData(result);
    } catch(e) { console.error('Load xato:', e); }
    this.loadUnitsData();
    this.renderAll();
  },

  async loadUnitsData() {
    try {
      const res = await API.get('/api/settings');
      const raw = res?.data?.olchov_birliklar;
      const custom = raw ? JSON.parse(raw) : [];
      const defaults = ['dona', 'kg', 'metr', 'qop', 'litr', 'quti', 'm²', 'm³'];
      this.data.units = Array.from(new Set([...defaults, ...custom]));
    } catch(e) {
      if (!this.data.units.length) this.data.units = ['dona', 'kg', 'metr', 'qop', 'litr', 'quti', 'm²', 'm³'];
    }
    this._populateUnitsDatalist();
  },

  _populateUnitsDatalist() {
    const units = this.data.units || [];
    const html = units.map(u => `<option value="${u}">`).join('');
    let listEl = document.getElementById('olv-global-list');
    if (!listEl) { listEl = document.createElement('datalist'); listEl.id = 'olv-global-list'; document.body.appendChild(listEl); }
    listEl.innerHTML = html;
    const npList = document.getElementById('np-olv-list');
    if (npList) npList.innerHTML = html;
  },

  renderAll() {
    const jurnal = this.data.jurnal || [];
    const qoldiqObj = Utils.computeQoldiq(jurnal);

    // Stats
    const totalKirim = jurnal.filter(r => r.tur === 'Kirim').reduce((s,r) => s + (Number(r.summa)||0), 0);
    const totalChiqim = jurnal.filter(r => r.tur === 'Chiqim').reduce((s,r) => s + (Number(r.summa)||0), 0);
    document.getElementById('stat-kirim').textContent = Utils.formatCompact(totalKirim);
    document.getElementById('stat-chiqim').textContent = Utils.formatCompact(totalChiqim);
    document.getElementById('stat-qoldiq').textContent = Utils.formatCompact(totalKirim - totalChiqim);
    document.getElementById('stat-products').textContent = Object.keys(qoldiqObj).length;
    document.getElementById('dash-jurnal-count').textContent = jurnal.length + ' yozuv';

    // Last 10
    const last10 = [...jurnal].reverse().slice(0,10);
    document.getElementById('last-rows').innerHTML = last10.length ? last10.map(r => `
      <tr ondblclick="Dashboard.gotoJurnal('${r.id||''}')" style="cursor:pointer" title="Jurnalda ko'rsatish — 2 marta bosing">
        <td class="mono" style="color:var(--text-muted);font-size:11px">${r.sana||'—'}</td>
        <td>${r.tur==='Kirim'?'<span class="badge badge-kirim">KIRIM</span>':'<span class="badge badge-chiqim">CHIQIM</span>'}</td>
        <td>${r.mahsulot||'—'}</td>
        <td class="mono">${Utils.formatNumber(r.miqdor)}</td>
        <td class="mono" style="color:${r.tur==='Kirim'?'var(--green)':'var(--red)'}">${Utils.formatSum(r.summa)}</td>
      </tr>
    `).join('') : '<tr><td colspan="5" class="empty-state"><div class="empty-state-icon">📭</div><div class="empty-state-text">Yozuvlar yo\'q</div></td></tr>';

    // Timeline
    this.renderTimeline(last10);

    // Populate filters
    this.populateObyektFilters();

    // Other modules
    Qoldiq.render();
    Jurnal.render();
    Jurnal.renderArchive();
    Charts.renderDashboard();
    if (window.Dashboard) Dashboard.render();
  },

  renderTimeline(items) {
    const el = document.getElementById('activity-timeline');
    if (!items.length) { el.innerHTML = '<div class="empty-state"><div class="empty-state-text">Hali faoliyat yo\'q</div></div>'; return; }
    el.innerHTML = items.slice(0,8).map(r => `
      <div class="timeline-item">
        <div class="timeline-dot ${r.tur==='Kirim'?'kirim-dot':'chiqim-dot'}"></div>
        <div class="timeline-content"><strong>${r.tur==='Kirim'?'📥':'📤'} ${r.mahsulot||'—'}</strong> — ${Utils.formatNumber(r.miqdor)} dona</div>
        <div class="timeline-time">${r.sana||'—'} • ${Utils.formatSum(r.summa)}</div>
      </div>
    `).join('');
  },

  populateObyektFilters() {
    let obyektlar = this.data.obyektlar || ['Barchasi'];

    // Obyektlarni arrayga aylantirish (agar string bo'lsa)
    if (typeof obyektlar === 'string') {
      obyektlar = obyektlar.split(',').map(o => o.trim());
    }
    // Array bo'lsa, lekin ichida string bo'lsa
    if (Array.isArray(obyektlar)) {
      obyektlar = obyektlar.flatMap(o => {
        if (typeof o === 'string' && o.includes(',')) {
          return o.split(',').map(x => x.trim());
        }
        return o;
      });
    }
    obyektlar = Array.from(new Set(obyektlar)); // Dublikatlarni olib tashlash

    let allowed = this.currentUser?.obyekt || 'Barchasi';

    // Allowed obyektni ham arrayga aylantirish
    if (typeof allowed === 'string') {
      if (allowed.includes(',')) {
        allowed = allowed.split(',').map(o => o.trim());
      } else {
        allowed = [allowed];
      }
    }
    if (Array.isArray(allowed)) {
      allowed = allowed.flatMap(o => {
        if (typeof o === 'string' && o.includes(',')) {
          return o.split(',').map(x => x.trim());
        }
        return o;
      });
    }
    allowed = Array.from(new Set(allowed));

    let isAdmin = this.isAdmin();

    // Qat'iy filtrlash: Agar admin bo'lmasa va maxsus obyekt berilgan bo'lsa
    if (!isAdmin && !allowed.includes('Barchasi')) {
      obyektlar = obyektlar.filter(o => allowed.includes(o)); // faqat ruxsat etilgan obyektlar
    } else {
      // Agar "Barchasi" bo'lsa, barcha obyektlarni qoldiramiz
      // Lekin 'Barchasi' degan so'zning o'zini dublikat qilmaslik uchun tozalaymiz
      obyektlar = Array.from(new Set(obyektlar));
    }

    const opts = obyektlar.map(o => `<option value="${o}">${o}</option>`).join('');
    const noBarchasiOpts = obyektlar.filter(o => o !== 'Barchasi').map(o => `<option value="${o}">${o}</option>`).join('');
    const allOpts = (!isAdmin && allowed !== 'Barchasi') 
      ? opts // faqat qat'iy 1 ta opts
      : '<option value="Barchasi">Barchasi</option>' + noBarchasiOpts;

    ['qoldiq-obyekt-filter', 'jurnal-obyekt-filter'].forEach(id => {
      const el = document.getElementById(id);
      if (el) el.innerHTML = allOpts;
    });
    ['k-obyekt', 'c-oluvchi', 'v-obyekt', 'trf-from', 'inv-obyekt'].forEach(id => {
      const el = document.getElementById(id);
      if (el) el.innerHTML = noBarchasiOpts;
    });

    // trf-to hamma obektlarni o'z ichiga oladi
    let allObyektlarArray = this.data.allObyektlar || obyektlar;
    // allObyektlarni ham parse qilish
    if (typeof allObyektlarArray === 'string') {
      allObyektlarArray = allObyektlarArray.split(',').map(o => o.trim());
    }
    if (Array.isArray(allObyektlarArray)) {
      allObyektlarArray = allObyektlarArray.flatMap(o => {
        if (typeof o === 'string' && o.includes(',')) {
          return o.split(',').map(x => x.trim());
        }
        return o;
      });
    }
    allObyektlarArray = Array.from(new Set(allObyektlarArray));

    const trfToOpts = allObyektlarArray.filter(o=>o!=='Barchasi').map(o => `<option value="${o}">${o}</option>`).join('');
    const trfToEl = document.getElementById('trf-to');
    if (trfToEl) trfToEl.innerHTML = trfToOpts;
    // "Qayerga" — "Qayerdan"da tanlanganni chiqarib tashlaymiz (boshqa obyektlar ko'rinsin)
    if (window.Warehouse && Warehouse.refreshTransferTo) Warehouse.refreshTransferTo();

    // Firmalar ro'yxatini datalist'ga joylash
    const firms = this.data.firms || [];
    const firmOpts = firms.map(f => `<option value="${f.name}">`).join('');
    let firmListEl = document.getElementById('firms-list');
    if (!firmListEl) { firmListEl = document.createElement('datalist'); firmListEl.id = 'firms-list'; document.body.appendChild(firmListEl); }
    firmListEl.innerHTML = firmOpts;

    // Kirim formasidagi firma (endi autocomplete input, SELECT bo'lsa ham ishlaydi)
    const kFirmaEl = document.getElementById('k-yetkazuvchi');
    if (kFirmaEl && kFirmaEl.tagName === 'SELECT') {
      const curVal = kFirmaEl.value;
      kFirmaEl.innerHTML = '<option value="">— Firma tanlang —</option>' +
        firms.map(f => `<option value="${f.name}">${f.name}${f.phone ? ' (' + f.phone + ')' : ''}</option>`).join('');
      if (curVal) kFirmaEl.value = curVal;
    }

    // Mahsulotlar ro'yxatini datalist'ga joylash
    const katalog = this.data.katalog || [];
    const prodOpts = katalog.map(k => `<option value="${k.nom}"></option>`).join('');
    let prodListEl = document.getElementById('products-list');
    if (!prodListEl) { prodListEl = document.createElement('datalist'); prodListEl.id = 'products-list'; document.body.appendChild(prodListEl); }
    prodListEl.innerHTML = prodOpts;
  },

  getUserRole() {
    return this.currentUser?.role || 'user';
  },

  getUserTarif() {
    return this.currentUser?.tarif || 'free';
  },

  hasAccess(minTarif) {
    // Tarif bo'yicha tekshirish (free < pro < pro+)
    // Admin va Owner BARCHA tarif imkoniyatlariga ega
    const role = this.getUserRole();
    if (role === 'admin' || role === 'owner') return true;
    const h = { free:0, pro:1, 'pro+':2 };
    return (h[this.getUserTarif()]||0) >= (h[minTarif]||0);
  },

  isOwner() {
    return this.getUserRole() === 'owner';
  },

  isAdmin() {
    return this.getUserRole() === 'admin' || this.getUserRole() === 'owner';
  },

  switchTab(name, btn) {
    const role = this.getUserRole();
    const isAdmOwn = (role === 'admin' || role === 'owner');
    // Kirim/Chiqim — skladchi/admin/owner doim, boshqalar granular yoki legacy ruxsat bilan
    if (name === 'kirim') {
      const canK = isAdmOwn || role === 'skladchi' || !!this.currentUser?.canAccessKirimChiqim ||
                   App.hasAnyPerm(['kirim_view','kirim_create','chiqim_view','chiqim_create','ombor_view','ombor_create']);
      if (!canK) {
        alert(__("Bu bo'limga kirish uchun ruxsat yo'q. Admin bilan bog'laning."));
        return;
      }
    }
    // Zayavka — zayavka ruxsati (rol standarti/obyekt sozlamasi) YOKI eski bayroqlar
    if (name === 'zayavka') {
      if (!isAdmOwn && !this.currentUser?.canAccessKirimChiqim && !this.currentUser?.canAssignZayavka &&
          !App.hasAnyPerm(['zayavka_view','zayavka_create','zayavka_assign'])) {
        alert(__("Bu bo'limga kirish uchun ruxsat yo'q. Admin bilan bog'laning."));
        return;
      }
    }
    if (name === 'pto') {
      const canPto = isAdmOwn || role === 'pto' || App.hasAnyPerm(['pto_view','pto_create','pto_approve']);
      if (!canPto) { alert(__("Bu bo'limga kirish uchun ruxsat yo'q. Admin bilan bog'laning.")); return; }
    }
    if (name === 'hisobot' && !this.hasAccess('pro')) { alert(__('Bu bo\'lim faqat PRO tarif uchun!')); return; }
    if (name === 'inventar' && !this.hasAccess('pro+')) { alert(__('Bu bo\'lim faqat PRO+ tarif uchun!')); return; }
    if (name === 'charts' && !this.hasAccess('pro+')) { alert(__('Bu bo\'lim faqat PRO+ tarif uchun!')); return; }
    if (name === 'moliya' && !this.hasAccess('pro+')) { alert(__('Bu bo\'lim faqat PRO+ tarif uchun!')); return; }
    if (name === 'bank' && !this.hasAccess('pro+')) { alert(__('Bu bo\'lim faqat PRO+ tarif uchun!')); return; }
    // Zayavka bo'limi tarif bilan emas, ruxsat (canAccessKirimChiqim) bilan boshqariladi
    // Boshqaruv bo'limlari — free tarif org foydalanuvchilariga yopiq
    const _isSuperAdmin = !this.currentUser?.orgSchema;
    const _canManage = isAdmOwn && (_isSuperAdmin || this.getUserTarif() !== 'free');
    if (name === 'admin' && !_canManage) { alert(__('Bu bo\'lim faqat ADMIN/OWNER uchun!')); return; }
    if (name === 'tarix' && !_canManage) { alert(__('Bu bo\'lim faqat ADMIN/OWNER uchun!')); return; }
    if (name === 'orders' && !_canManage) { alert(__('Bu bo\'lim faqat ADMIN/OWNER uchun!')); return; }

    this.currentTab = name;
    document.querySelectorAll('.tab-panel').forEach(p => p.classList.remove('active'));
    document.querySelectorAll('.nav-item').forEach(b => b.classList.remove('active'));
    document.getElementById('tab-' + name)?.classList.add('active');
    if (btn) btn.classList.add('active');

    // Update admin-only element visibility
    document.querySelectorAll('.admin-only').forEach(el => el.style.display = isAdmOwn ? '' : 'none');
    document.querySelectorAll('.owner-only').forEach(el => el.style.display = role === 'owner' ? '' : 'none');

    const titles = {
      dashboard:'Dashboard', kirim:'Kirim / Chiqim', qoldiq:'Qoldiq', jurnal:'Jurnal', tarix:'Tarix',
      transfer:'Transfer', inventar:'Inventarizatsiya',
      hisobot:'Hisobotlar', charts:'Chartlar & Analitika',
      moliya:'Moliya & Buxgalteriya', bank:'Bank', rasxot:'Rasxot', admin:'Admin Panel', settings:'Sozlamalar', minqoldiq:'Min Qoldiq Limit',
      orders:'Buyurtmalar', pto:'PTO — Texnik Nazorat', prorab:'Prorab jurnali — Ishga yo\'naltirish',
      tolov: "To'lov rejasi"
    };
    document.getElementById('header-title').textContent = titles[name] || name;

    // Tab-specific init
    if (name === 'dashboard') { Charts.renderDashboard(); if (window.Dashboard) Dashboard.render(); }
    if (name === 'charts') { Charts.renderAdvanced(); Charts.renderPrediction(); }
    if (name === 'admin') { Admin.render(); FreeUsers.onAdminTabOpen(); }
    if (name === 'settings') { Settings.showHub(); Settings.renderObyektlar(); Settings.renderOmborlar(); Settings.renderMinStock(); }
    if (name === 'minqoldiq') { MinQoldiq.populateObyektFilter(); MinQoldiq.render(); }
    if (name === 'kirim') KirimChiqim.init();
    if (name === 'qoldiq') Qoldiq.render();
    if (name === 'jurnal' || name === 'tarix') { Jurnal.render(); Jurnal.renderArchive(); }
    if (name === 'transfer') {
      Warehouse.renderTransfers(); Warehouse.renderTransferQoldiq();
      if (document.getElementById('trf-rows')?.children.length === 0) Warehouse.addTransferRow();
    }
    if (name === 'inventar') { 
      Warehouse.loadInventarItems(); 
      Warehouse.loadInvLinks(); 
      Warehouse.refreshLinksStatus();
    }
    if (name === 'moliya') Moliya.render();
    if (name === 'bank') Bank.init();
    if (name === 'orders') Orders.load();
    if (name === 'rasxot') Rasxot.init();
    if (name === 'pto') PTO.init();
    if (name === 'prorab') ProrabJurnal.init();
    if (name === 'zadanya') { if (window.Zadanya) Zadanya.init(); }
    if (name === 'tolov') { if (window.TolovBoard) TolovBoard.init(); }
    if (name === 'sotuv') { if (window.Sotuv) Sotuv.init(); }
    if (name === 'hisobot') Reports.init();
    if (name === 'zayavka') Zayavka.init();
    if (this.getLang() !== 'uz') {
      setTimeout(() => this.translateAllText(), 50);
      setTimeout(() => this.translateAllText(), 300);
    }
  },

  setTheme(theme) {
    localStorage.setItem('theme', theme);
    document.documentElement.setAttribute('data-theme', theme);
    const db = document.getElementById('btn-theme-dark');
    const lb = document.getElementById('btn-theme-light');
    if (db) { db.style.background = theme==='dark'?'var(--accent-dim)':'rgba(255,255,255,0.03)'; db.style.color = theme==='dark'?'var(--accent-light)':'var(--text-secondary)'; }
    if (lb) { lb.style.background = theme==='light'?'var(--accent-dim)':'rgba(255,255,255,0.03)'; lb.style.color = theme==='light'?'var(--accent-light)':'var(--text-secondary)'; }
  },

  translations: {
    uz: {
      dashboard: 'Dashboard', kirimChiqim: 'Kirim / Chiqim', qoldiq: 'Qoldiq', jurnal: 'Jurnal',
      tarix: 'Tarix', transfer: 'Transfer', inventarizatsiya: 'Inventarizatsiya',
      hisobotlar: 'Hisobotlar', chartlar: 'Chartlar', moliya: 'Moliya',
      adminPanel: 'Admin Panel', sozlamalar: 'Sozlamalar', minQoldiq: 'Min Qoldiq',
      tema: 'Tema', til: 'Til', qora: 'Qora', oq: 'Oq',
      kirim: 'Kirim', chiqim: 'Chiqim', kirimCap: 'KIRIM', chiqimCap: 'CHIQIM', prixod: 'Prixod',
      mahsulot: 'Mahsulot', miqdor: 'Miqdor', narx: 'Narx', summa: 'Summa', olchov: 'O\'lchov',
      sana: 'Sana', vaqt: 'Vaqt', obyekt: 'Obyekt', operator: 'Operator',
      tasdiqlash: 'Tasdiqlash', bekorQilish: 'Bekor qilish', saqlash: 'Saqlash',
      yangilash: 'Yangilash', yangilashBtn: '↻ Yangilash', qoshish: "Qo'shish", ochirish: "O'chirish", yangilashCap: 'YANGILASH',
      jami: 'Jami', farq: 'Farq', tizimda: 'Tizimda', haqiqiy: 'Haqiqiy',
      barchasi: 'Barchasi', faqatKirim: 'Faqat Kirim', faqatChiqim: 'Faqat Chiqim',
      qidirish: 'Qidirish...', ixtiyoriy: 'Ixtiyoriy...',
      omborQoldiq: 'Ombor qoldig\'i', omborQoldiqHint: '2 marta bosing - Formaga qo\'shiladi',
      mahsulotQoldiqlari: 'Mahsulot Qoldiqlari', jamiSumma: 'Jami Summa',
      toliqJurnal: 'To\'liq Jurnal', kategoriya: 'Kategoriya', ochirilganYozuvlar: 'O\'chirilgan yozuvlar tarixi',
      yozuvlarYoq: 'Yozuvlar yo\'q', yuklanmoqda: 'Yuklanmoqda...',
      tizimgaKirish: 'TIZIMGA KIRISH', foydalanuvchiNomi: 'Foydalanuvchi nomi', parol: 'Parol',
      omborPro: 'OmborPro', boshqaruvTizimi: 'Boshqaruv Tizimi',
      jamiKirim: 'Jami Kirim', jamiChiqim: 'Jami Chiqim', hozirgiQoldiq: 'Hozirgi Qoldiq',
      mahsulotlarSon: 'Mahsulotlar', kamQolgan: 'Kam Qolgan Mahsulotlar',
      kirimChiqimTrend: 'Kirim / Chiqim Trendi', oxirgi7kun: 'Oxirgi 7 kun',
      mahsulotTaqsimot: 'Mahsulot Taqsimoti', qoldiqBoyicha: 'Qoldiq bo\'yicha',
      oxirgiAmallar: 'Oxirgi Amallar', faoliyat: 'Faoliyat', oxirgiHarakatlar: 'Oxirgi harakatlar',
      haliFaoliyatYoq: 'Hali faoliyat yo\'q', malumotYuklanmoqda: 'Ma\'lumot yuklanmoqda...',
      qaysiFirmadan: '1. Qaysi firmadan (Yetkazib beruvchi)', yangiFirma: 'Yangi firma qo\'shish',
      qaysiObyektga: 'Qaysi Obyektga kirim qilinmoqda', yangiQator: 'Mahsulot qatorini qo\'shish',
      kirimQoshish: 'KIRIM QO\'SHISH', chiqimQoshish: 'CHIQIM QO\'SHISH',
      qaysiObyektdan: 'Qaysi Obyektdan Chiqim qilinmoqda',
      obyektFiltrlash: 'Obyekt:', hisobotYaratish: 'HISOBOT YARATISH',
      firma: 'Firma', izoh: 'Izoh', narxSum: 'so\'m',
      exportCsv: 'CSV yuklab olish', chopEtish: 'Chop etish',
      tizim: 'Tizim', versiya: 'Versiya', backend: 'Backend', foydalanuvchi: 'Foydalanuvchi', daraja: 'Daraja',
      omborlar: 'Omborlar', omborBoshqarish: 'Omborlarni Boshqarish', yangiOmbor: 'Yangi ombor nomi...',
      obyektBoshqarish: 'Obyektlarni Boshqarish', yangiObyekt: 'Yangi obyekt nomi...',
      katalogBoshqarish: 'Katalog Boshqaruvi', mahsulotQidirish: 'Mahsulot nomini qidiring (tahrirlash yoki o\'chirish uchun)...',
      yangiMahsulot: 'Yangi', nomi: 'Nomi',
      firmalarBoshqarish: 'Firmalar Boshqaruvi', firmaQidirish: 'Firma nomini qidiring...',
      teleron: 'Teleron', manzil: 'Manzil', inn: 'INN',
      csvImport: 'CSV Import', csvFormat: 'Format: nom;teleron;manzil;inn',
      minQoldiqLimit: 'Minimum Qoldiq Limitlari', minQoldiqSubtitle: 'Mahsulot qoldig\'i bu limitdan pastga tushganda ogohlantirish beradi',
      hammaTzalash: 'Hammasini tozalash', qoshishBtn: 'QO\'SHISH',
      kirimText: 'Kirim', chiqimText: 'Chiqim', omborQoldiqText: 'Qoldiq',
      kompaniyaNomi: 'Kompaniya nomi', amallar: 'Amallar', holat: 'Holat', tur: 'Tur',
      kompaniyaNomiIxtiyoriy: 'Kompaniya nomi (ixtiyoriy)', tomonYetkazib: 'Tomon / Yetkazib beruvchi (ixtiyoriy)', obyektIxtiyoriy: 'Obyekt (ixtiyoriy)', umumiyIzoh: 'Umumiy izoh',
      zayavkaBerish: 'Yangi zayavka berish', zayavkaStatusi: 'Zayavka statusi', berilganBuyurtmalar: 'Berilgan buyurtmalar holati',
      kutilmoqda: 'Kutilmoqda', keldi: 'Keldi', kelmadi: 'Kelmadi',
      korish: "KO'RISH", prixodQilish: 'PRIXOD QILISH',
      yangiRasxot: 'Yangi Rasxot', brigadaMaterial: 'Brigadaga material berish so\'rovi',
      yaratish: 'YARATISH', tasdiqlashKutilmoqda: 'Tasdiqlash kutilmoqda',
      prorabTekshirish: 'Prorab tekshirishi kerak', barchaRasxotlar: 'Barcha rasxotlar',
      brigadalarHisoboti: 'Brigadalar hisoboti', tarixVaHolat: 'Tarix va holat',
      ta: 'ta', brigada: 'brigada', brigadalar: 'Brigadalar', yangiBrigada: 'Yangi brigada',
      boshqarish: 'BOSHQARISH',
      yangiBot: '+ Yangi Bot', hozirchaBotlarYoq: 'Hozircha botlar yo\'q',
      barchaMalumot: 'Barcha ma\'lumotlarni tozalash',
      saqlanadi: 'Saqlanadi:', xavfliZona: 'Xavfli zona',
      boshqaruvBolimlari: "Boshqaruv bo'limlari",
      hubDescObyekt: "Obyektlar ro'yxati, qo'shish va o'chirish",
      hubDescOmbor: 'Ombor lokatsiyalari va boshqaruv',
      hubDescKatalog: "Tovarlar, o'lchov birliklari, import/export",
      hubDescFirmalar: 'Firmalar bazasi, INN, telefon, manzil',
      qidirish: 'Qidirish...', yangilash: 'Yangilash',
      nusxa: 'Nusxa', parol: 'PAROL', blok: 'BLOK', ochirish: "O'CHIRISH",
      snabjenecKeltirgan: 'Snabjenec keltirgan, omborga prixod kutilmoqda',
      prixodKutilmoqda: 'Prixod kutilmoqda', kimQancha: 'Kim qancha material oldi',
      rasxotlarYoq: "Rasxotlar yo'q", yokiYangiNom: 'Yoki yangi nom...',
      linklarYoq: "Linklar yo'q", inventarTarixiBosh: "Inventarizatsiya tarixi bo'sh",
      saqlashBtn: 'SAQLASH', yaratishBtn: 'Yaratish', amal: 'Amal',
      faqatKamayganlar: 'Faqat kamayganlar', status: 'Status',
      debitorlarYoq: "Debitorlar yo'q", kreditorlarYoq: "Kreditorlar yo'q",
      firmaVaSummaKerak: 'Firma va summa kerak!', xato: 'Xato!',
      debitorQoshildi: 'Debitor qo\'shildi! ✅', kreditorQoshildi: 'Kreditor qo\'shildi! ✅',
      qanchaToloved: 'Qancha to\'lov olindi?', qanchaToloveq: 'Qancha to\'lov qilindi?',
      ruxsatYoq: "Bu bo'limga kirish uchun ruxsat yo'q. Admin bilan bog'laning.",
      faqatPro: 'Bu bo\'lim faqat PRO tarif uchun!',
      faqatProPlus: 'Bu bo\'lim faqat PRO+ tarif uchun!',
      faqatAdminOwner: 'Bu bo\'lim faqat ADMIN/OWNER uchun!',
      loginParolKerak: 'Login va parol kiriting!',
      loginYokiParolNotogri: "Login yoki parol noto'g'ri!",
      serverUlanibBolmadi: "Server bilan ulanib bo'lmadi!",
      rasxotniTasdiqlash: "Rasxotni tasdiqlaysizmi? Jurnal'ga Chiqim yoziladi.",
      radEtishSababi: 'Rad etish sababini kiriting:',
      rasxotRadEtildi: '❌ Rasxot rad etildi.',
      nomKerak: 'Nom kerak!',
      tasdiqlandi: '✅ Tasdiqlandi! Jurnal\'ga yozildi.',
      zayavkaYoq: "Yuboriladigan zayavka yo'q",
      zawykaOchirish: "Zayavkani o'chirishni tasdiqlaysizmi?",
      linkniBekorQilish: 'Linkni bekor qilishni tasdiqlaysizmi?',
      inventarniOchirish: 'Bu inventarizatsiyani o\'chirishni tasdiqlaysizmi?',
      zayavkaSubtitle: 'Buyurtma tayyorlash — bir nechta mahsulot',
      berish: 'BERISH', orqaga: 'Orqaga',
      zayavkalar: 'Zayavkalar', tanlangan: 'Tanlangan', tanlang: 'tanlang',
      biriktirish: 'biriktirish', tozalash: 'Tozalash', yuborish: 'yuborish',
      snabjenec: 'Snabjenec', biriktirilgan: 'Biriktirilgan', tomon: 'Tomon',
      ochish: 'Ochish',
      zayavkalarYoq: "Zayavkalar yo'q",
      telegramgaYuborish: "Telegram'ga yuborish",
      tanlanganniBiriktirish: 'Tanlanganni biriktirish',
      snabjenecTanlang: 'Snabjenec tanlang', kamidaBirTa: "Kamida 1 ta mahsulot tanlang",
      biriktiribBolmadi: "Biriktirib bo'lmadi: ",
      mahsulotlar: 'Mahsulotlar', mahsulot: 'Mahsulot', qabulQilindi: 'Qabul qilindi',
      yopish: 'Yopish', ochish: 'Ochish', nomaLum: "Noma'lum",
      mahsulotTanla: 'Avval mahsulotlarni tanlang!',
      mahsulotYoq: "Mahsulot yo'q", mahsulotYoq2: "Mahsulot yo'q!",
      narxNotogri: "Narx noto'g'ri: ", prixodChiqarish: "prixod ro'yxatidan olib tashlansinmi?",
      tortish: 'Tortish', olibTashlash: 'Olib tashlash'
    },
    ru: {
      dashboard: 'Панель', kirimChiqim: 'Приход / Расход', qoldiq: 'Остатки', jurnal: 'Журнал',
      tarix: 'История', transfer: 'Трансфер', inventarizatsiya: 'Инвентаризация',
      hisobotlar: 'Отчёты', chartlar: 'Графики', moliya: 'Финансы',
      adminPanel: 'Админ Панель', sozlamalar: 'Настройки', minQoldiq: 'Мин Остаток',
      tema: 'Тема', til: 'Язык', qora: 'Тёмная', oq: 'Светлая',
      kirim: 'Приход', chiqim: 'Расход', kirimCap: 'ПРИХОД', chiqimCap: 'РАСХОД', prixod: 'Приход',
      mahsulot: 'Товар', miqdor: 'Количество', narx: 'Цена', summa: 'Сумма', olchov: 'Единица',
      sana: 'Дата', vaqt: 'Время', obyekt: 'Объект', operator: 'Оператор',
      tasdiqlash: 'Подтвердить', bekorQilish: 'Отмена', saqlash: 'Сохранить',
      yangilash: 'Обновить', yangilashBtn: '↻ Обновить', qoshish: 'Добавить', ochirish: 'Удалить', yangilashCap: 'ОБНОВИТЬ',
      jami: 'Всего', farq: 'Разница', tizimda: 'В системе', haqiqiy: 'Фактически',
      barchasi: 'Все', faqatKirim: 'Только Приход', faqatChiqim: 'Только Расход',
      qidirish: 'Поиск...', ixtiyoriy: 'Необязательно...',
      omborQoldiq: 'Остаток на складе', omborQoldiqHint: '2 клика - добавить в форму',
      mahsulotQoldiqlari: 'Остатки товаров', jamiSumma: 'Общая сумма',
      toliqJurnal: 'Полный Журнал', kategoriya: 'Категория', ochirilganYozuvlar: 'История удалённых записей',
      yozuvlarYoq: 'Записей нет', yuklanmoqda: 'Загрузка...',
      tizimgaKirish: 'ВОЙТИ', foydalanuvchiNomi: 'Имя пользователя', parol: 'Пароль',
      omborPro: 'OmborPro', boshqaruvTizimi: 'Система управления',
      jamiKirim: 'Всего Приход', jamiChiqim: 'Всего Расход', hozirgiQoldiq: 'Текущий Остаток',
      mahsulotlarSon: 'Товаров', kamQolgan: 'Мало осталось',
      kirimChiqimTrend: 'Тренд Приход/Расход', oxirgi7kun: 'Последние 7 дней',
      mahsulotTaqsimot: 'Распределение товаров', qoldiqBoyicha: 'По остаткам',
      oxirgiAmallar: 'Последние операции', faoliyat: 'Активность', oxirgiHarakatlar: 'Последние действия',
      haliFaoliyatYoq: 'Пока нет активности', malumotYuklanmoqda: 'Загрузка данных...',
      qaysiFirmadan: '1. От какой фирмы (Поставщик)', yangiFirma: 'Добавить фирму',
      qaysiObyektga: 'На какой Объект приход', yangiQator: 'Добавить строку товара',
      kirimQoshish: 'ДОБАВИТЬ ПРИХОД', chiqimQoshish: 'ДОБАВИТЬ РАСХОД',
      qaysiObyektdan: 'С какого Объекта расход',
      obyektFiltrlash: 'Объект:', hisobotYaratish: 'СОЗДАТЬ ОТЧЁТ',
      firma: 'Фирма', izoh: 'Примечание', narxSum: 'сум',
      exportCsv: 'Скачать CSV', chopEtish: 'Печать',
      tizim: 'Система', versiya: 'Версия', backend: 'Бэкенд', foydalanuvchi: 'Пользователь', daraja: 'Уровень',
      omborlar: 'Склады', omborBoshqarish: 'Управление складами', yangiOmbor: 'Название нового склада...',
      obyektBoshqarish: 'Управление объектами', yangiObyekt: 'Название нового объекта...',
      katalogBoshqarish: 'Управление каталогом', mahsulotQidirish: 'Поиск товара (для редактирования или удаления)...',
      yangiMahsulot: 'Новый', nomi: 'Название',
      firmalarBoshqarish: 'Управление фирмами', firmaQidirish: 'Поиск фирмы...',
      teleron: 'Телефон', manzil: 'Адрес', inn: 'ИНН',
      csvImport: 'CSV Импорт', csvFormat: 'Формат: название;телефон;адрес;инн',
      minQoldiqLimit: 'Минимальные лимиты остатков', minQoldiqSubtitle: 'Предупреждение когда остаток товара упадёт ниже лимита',
      hammaTzalash: 'Очистить всё', qoshishBtn: 'ДОБАВИТЬ',
      kirimText: 'Приход', chiqimText: 'Расход', omborQoldiqText: 'Остаток',
      kompaniyaNomi: 'Название компании', amallar: 'Действия', holat: 'Статус', tur: 'Тип',
      kompaniyaNomiIxtiyoriy: 'Название компании (необязательно)', tomonYetkazib: 'Сторона / Поставщик (необязательно)', obyektIxtiyoriy: 'Объект (необязательно)', umumiyIzoh: 'Общая заметка',
      zayavkaBerish: 'Новая заявка', zayavkaStatusi: 'Статус заявки', berilganBuyurtmalar: 'Статус заказов',
      kutilmoqda: 'Ожидается', keldi: 'Поступило', kelmadi: 'Не поступило',
      korish: 'ПОСМОТРЕТЬ', prixodQilish: 'ОПРИХОДОВАТЬ',
      yangiRasxot: 'Новый Расход', brigadaMaterial: 'Запрос на выдачу материалов',
      yaratish: 'СОЗДАТЬ', tasdiqlashKutilmoqda: 'Ожидает подтверждения',
      prorabTekshirish: 'Нужна проверка прораба', barchaRasxotlar: 'Все расходы',
      brigadalarHisoboti: 'Отчёт по бригадам', tarixVaHolat: 'История и статус',
      ta: 'шт', brigada: 'бригада', brigadalar: 'Бригады', yangiBrigada: 'Новая бригада',
      boshqarish: 'УПРАВЛЕНИЕ',
      yangiBot: '+ Новый Бот', hozirchaBotlarYoq: 'Пока ботов нет',
      barchaMalumot: 'Очистить все данные',
      saqlanadi: 'Сохраняется:', xavfliZona: 'Опасная зона',
      boshqaruvBolimlari: 'Разделы управления',
      hubDescObyekt: 'Список объектов, добавление и удаление',
      hubDescOmbor: 'Местоположение и управление складом',
      hubDescKatalog: 'Товары, единицы измерения, импорт/экспорт',
      hubDescFirmalar: 'База фирм, ИНН, телефон, адрес',
      yangiFirma: 'Добавить фирму',
      firmaNomi: 'Название фирмы', firmaQidirish: 'Поиск фирмы...',
      nusxa: 'Копия', parol: 'ПАРОЛЬ', blok: 'БЛОКИРОВАТЬ', ochirish: 'УДАЛИТЬ',
      snabjenecKeltirgan: 'Снабженец привёз, ожидается приход на склад',
      prixodKutilmoqda: 'Ожидается приход', kimQancha: 'Кто сколько материалов получил',
      debitorlarYoq: 'Должников нет', kreditorlarYoq: 'Кредиторов нет',
      firmaVaSummaKerak: 'Компания и сумма необходимы!', xato: 'Ошибка!',
      debitorQoshildi: 'Должник добавлен! ✅', kreditorQoshildi: 'Кредитор добавлен! ✅',
      qanchaToloved: 'Сколько было получено?', qanchaToloveq: 'Сколько было выплачено?',
      ruxsatYoq: 'Нет доступа к этому разделу. Свяжитесь с администратором.',
      faqatPro: 'Этот раздел только для PRO тарифа!',
      faqatProPlus: 'Этот раздел только для PRO+ тарифа!',
      faqatAdminOwner: 'Этот раздел только для ADMIN/OWNER!',
      loginParolKerak: 'Введите логин и пароль!',
      loginYokiParolNotogri: 'Неверный логин или пароль!',
      serverUlanibBolmadi: 'Не удалось подключиться к серверу!',
      rasxotniTasdiqlash: 'Подтвердить расход? Будет записан в журнал как Расход.',
      radEtishSababi: 'Введите причину отклонения:',
      rasxotRadEtildi: '❌ Расход отклонён.',
      nomKerak: 'Нужно название!',
      tasdiqlandi: '✅ Подтверждено! Записано в журнал.',
      zayavkaYoq: 'Нет заявок для отправки',
      zawykaOchirish: 'Подтверждаете удаление заявки?',
      linkniBekorQilish: 'Подтверждаете отмену ссылки?',
      inventarniOchirish: 'Подтверждаете удаление инвентаризации?',
      zayavkaSubtitle: 'Подготовка заказа — несколько товаров',
      berish: 'ВЫДАТЬ', orqaga: 'Назад',
      zayavkalar: 'Заявки', tanlangan: 'Выбрано', tanlang: 'выберите',
      biriktirish: 'назначить', tozalash: 'Очистить', yuborish: 'отправить',
      snabjenec: 'Снабженец', biriktirilgan: 'Назначен', tomon: 'Сторона',
      ochish: 'Открыть', amal: 'Действие',
      zayavkalarYoq: 'Заявок нет', telegramgaYuborish: 'Отправить в Telegram',
      tanlanganniBiriktirish: 'Назначить выбранные',
      snabjenecTanlang: 'Выберите снабженца', kamidaBirTa: 'Выберите хотя бы 1 товар',
      biriktiribBolmadi: 'Не удалось назначить: ',
      mahsulotlar: 'Товары', mahsulot: 'Товар', qabulQilindi: 'Принято',
      yopish: 'Закрыть', ochish: 'Открыть', nomaLum: 'Неизвестно',
      mahsulotTanla: 'Выберите товары!',
      mahsulotYoq: 'Нет товара', mahsulotYoq2: 'Нет товаров!',
      narxNotogri: 'Неверная цена: ', prixodChiqarish: 'убрать из списка прихода?',
      tortish: 'Перетащить', olibTashlash: 'Удалить'
    },
    en: {
      dashboard: 'Dashboard', kirimChiqim: 'Income / Expense', qoldiq: 'Stock', jurnal: 'Journal',
      tarix: 'History', transfer: 'Transfer', inventarizatsiya: 'Inventory',
      hisobotlar: 'Reports', chartlar: 'Charts', moliya: 'Finance',
      adminPanel: 'Admin Panel', sozlamalar: 'Settings', minQoldiq: 'Min Stock',
      tema: 'Theme', til: 'Language', qora: 'Dark', oq: 'Light',
      kirim: 'Income', chiqim: 'Expense', kirimCap: 'INCOME', chiqimCap: 'EXPENSE', prixod: 'Income',
      mahsulot: 'Product', miqdor: 'Quantity', narx: 'Price', summa: 'Amount', olchov: 'Unit',
      sana: 'Date', vaqt: 'Time', obyekt: 'Object', operator: 'Operator',
      tasdiqlash: 'Confirm', bekorQilish: 'Cancel', saqlash: 'Save',
      yangilash: 'Refresh', yangilashBtn: '↻ Refresh', qoshish: 'Add', ochirish: 'Delete', yangilashCap: 'REFRESH',
      jami: 'Total', farq: 'Difference', tizimda: 'In System', haqiqiy: 'Actual',
      barchasi: 'All', faqatKirim: 'Income Only', faqatChiqim: 'Expense Only',
      qidirish: 'Search...', ixtiyoriy: 'Optional...',
      omborQoldiq: 'Warehouse Stock', omborQoldiqHint: 'Double-click to add to form',
      mahsulotQoldiqlari: 'Product Stock', jamiSumma: 'Total Amount',
      toliqJurnal: 'Full Journal', kategoriya: 'Category', ochirilganYozuvlar: 'Deleted Records History',
      yozuvlarYoq: 'No records', yuklanmoqda: 'Loading...',
      tizimgaKirish: 'LOGIN', foydalanuvchiNomi: 'Username', parol: 'Password',
      omborPro: 'OmborPro', boshqaruvTizimi: 'Management System',
      jamiKirim: 'Total Income', jamiChiqim: 'Total Expense', hozirgiQoldiq: 'Current Stock',
      mahsulotlarSon: 'Products', kamQolgan: 'Low Stock Items',
      kirimChiqimTrend: 'Income / Expense Trend', oxirgi7kun: 'Last 7 days',
      mahsulotTaqsimot: 'Product Distribution', qoldiqBoyicha: 'By stock',
      oxirgiAmallar: 'Recent Actions', faoliyat: 'Activity', oxirgiHarakatlar: 'Recent activity',
      haliFaoliyatYoq: 'No activity yet', malumotYuklanmoqda: 'Loading data...',
      qaysiFirmadan: '1. From which firm (Supplier)', yangiFirma: 'Add new firm',
      qaysiObyektga: 'To which Object (Income)', yangiQator: 'Add product row',
      kirimQoshish: 'ADD INCOME', chiqimQoshish: 'ADD EXPENSE',
      qaysiObyektdan: 'From which Object (Expense)',
      obyektFiltrlash: 'Object:', hisobotYaratish: 'GENERATE REPORT',
      firma: 'Firm', izoh: 'Note', narxSum: '',
      exportCsv: 'Download CSV', chopEtish: 'Print',
      tizim: 'System', versiya: 'Version', backend: 'Backend', foydalanuvchi: 'User', daraja: 'Level',
      omborlar: 'Warehouses', omborBoshqarish: 'Warehouse Management', yangiOmbor: 'New warehouse name...',
      obyektBoshqarish: 'Object Management', yangiObyekt: 'New object name...',
      katalogBoshqarish: 'Catalog Management', mahsulotQidirish: 'Search product name (for editing or deleting)...',
      yangiMahsulot: 'New', nomi: 'Name',
      firmalarBoshqarish: 'Firms Management', firmaQidirish: 'Search firm name...',
      teleron: 'Phone', manzil: 'Address', inn: 'INN',
      csvImport: 'CSV Import', csvFormat: 'Format: name;phone;address;inn',
      minQoldiqLimit: 'Min Stock Limits', minQoldiqSubtitle: 'Warning when product stock falls below limit',
      hammaTzalash: 'Clear all', qoshishBtn: 'ADD',
      kirimText: 'Income', chiqimText: 'Expense', omborQoldiqText: 'Stock',
      kompaniyaNomi: 'Company name', amallar: 'Actions', holat: 'Status', tur: 'Type',
      kompaniyaNomiIxtiyoriy: 'Company name (optional)', tomonYetkazib: 'Party / Supplier (optional)', obyektIxtiyoriy: 'Object (optional)', umumiyIzoh: 'General note',
      zayavkaBerish: 'New zayavka', zayavkaStatusi: 'Zayavka Status', berilganBuyurtmalar: 'Orders Status',
      kutilmoqda: 'Pending', keldi: 'Arrived', kelmadi: 'Not Arrived',
      korish: 'VIEW', prixodQilish: 'ADD INCOME',
      yangiRasxot: 'New Expense', brigadaMaterial: 'Material request to brigade',
      yaratish: 'CREATE', tasdiqlashKutilmoqda: 'Pending approval',
      prorabTekshirish: 'Needs prorab review', barchaRasxotlar: 'All expenses',
      brigadalarHisoboti: 'Brigade report', tarixVaHolat: 'History and status',
      ta: 'pcs', brigada: 'brigade', brigadalar: 'Brigades', yangiBrigada: 'New brigade',
      boshqarish: 'MANAGE',
      yangiBot: '+ New Bot', hozirchaBotlarYoq: 'No bots yet',
      barchaMalumot: 'Clear all data',
      saqlanadi: 'Saved:', xavfliZona: 'Danger zone',
      boshqaruvBolimlari: 'Management sections',
      hubDescObyekt: 'List of objects, add and delete',
      hubDescOmbor: 'Warehouse locations and management',
      hubDescKatalog: 'Products, units of measurement, import/export',
      hubDescFirmalar: 'Firms database, INN, phone, address',
      yangiFirma: 'Add firm',
      firmaNomi: 'Firm name', firmaQidirish: 'Search firm...',
      nusxa: 'Copy', parol: 'PASSWORD', blok: 'BLOCK', ochirish: 'DELETE',
      snabjenecKeltirgan: 'Supplier delivered, pending warehouse receipt',
      prixodKutilmoqda: 'Income pending', kimQancha: 'Who got how much material',
      debitorlarYoq: 'No debtors', kreditorlarYoq: 'No creditors',
      firmaVaSummaKerak: 'Firm and amount required!', xato: 'Error!',
      debitorQoshildi: 'Debtor added! ✅', kreditorQoshildi: 'Creditor added! ✅',
      qanchaToloved: 'How much was received?', qanchaToloveq: 'How much was paid?',
      ruxsatYoq: 'No access to this section. Contact admin.',
      faqatPro: 'This section is for PRO tariff only!',
      faqatProPlus: 'This section is for PRO+ tariff only!',
      faqatAdminOwner: 'This section is for ADMIN/OWNER only!',
      loginParolKerak: 'Enter login and password!',
      loginYokiParolNotogri: 'Invalid login or password!',
      serverUlanibBolmadi: 'Cannot connect to server!',
      rasxotniTasdiqlash: 'Confirm expense? It will be recorded in Journal.',
      radEtishSababi: 'Enter reason for rejection:',
      rasxotRadEtildi: '❌ Expense rejected.',
      nomKerak: 'Name required!',
      tasdiqlandi: '✅ Confirmed! Recorded to journal.',
      zayavkaYoq: 'No zayavka to send',
      zawykaOchirish: 'Confirm deleting zayavka?',
      linkniBekorQilish: 'Confirm cancelling link?',
      inventarniOchirish: 'Confirm deleting this inventory?',
      zayavkaSubtitle: 'Prepare order — multiple products',
      berish: 'GIVE', orqaga: 'Back',
      zayavkalar: 'Zayavkas', tanlangan: 'Selected', tanlang: 'select',
      biriktirish: 'assign', tozalash: 'Clear', yuborish: 'send',
      snabjenec: 'Supplier', biriktirilgan: 'Assigned', tomon: 'Party',
      ochish: 'Open', amal: 'Action',
      zayavkalarYoq: 'No zayavkas', telegramgaYuborish: 'Send to Telegram',
      tanlanganniBiriktirish: 'Assign selected',
      snabjenecTanlang: 'Select supplier', kamidaBirTa: 'Select at least 1 item',
      biriktiribBolmadi: 'Failed to assign: ',
      mahsulotlar: 'Products', mahsulot: 'Product', qabulQilindi: 'Accepted',
      yopish: 'Close', ochish: 'Open', nomaLum: 'Unknown',
      mahsulotTanla: 'Select products first!',
      mahsulotYoq: 'No products', mahsulotYoq2: 'No products!',
      narxNotogri: 'Invalid price: ', prixodChiqarish: 'remove from receipt list?',
      tortish: 'Drag', olibTashlash: 'Remove'
    }
  },

  _serverTranslations: null,

  async loadTranslations(lang) {
    try {
      const res = await fetch(`/api/translations/${lang}`);
      const json = await res.json();
      if (json.ok) this._serverTranslations = json.data;
    } catch (e) {
      console.warn('loadTranslations failed, using built-in:', e.message);
    }
  },

  t(key) {
    const lang = this.getLang();
    // Prefer server-loaded translations
    if (this._serverTranslations) {
      for (const ns of Object.values(this._serverTranslations)) {
        if (ns[key] !== undefined) return ns[key];
      }
    }
    return this.translations[lang]?.[key] || key;
  },

  applyTranslations() {
    document.querySelectorAll('[data-i18n]').forEach(el => {
      const key = el.getAttribute('data-i18n');
      el.textContent = this.t(key);
    });
    document.querySelectorAll('[data-i18n-ph]').forEach(el => {
      const key = el.getAttribute('data-i18n-ph');
      el.placeholder = this.t(key);
    });
    this.translateAllText();
  },

  translateAllText() {
    const lang = this.getLang();
    if (lang === 'uz') return;
    const uzMap = this.translations.uz;
    const target = lang === 'ru' ? this.translations.ru : this.translations.en;
    const rev = {};
    for (const key of Object.keys(target)) {
      const uzbekText = uzMap[key];
      if (uzbekText && target[key]) rev[uzbekText] = key;
    }
    const sorted = Object.entries(rev).sort((a, b) => b[0].length - a[0].length);
    const emojiRx = /[\u{1F000}-\u{1FFFF}\u{2000}-\u{2FFF}\u{2600}-\u{27BF}\u{2700}-\u{27BF}\u{FE00}-\u{FE0F}\u{1F900}-\u{1F9FF}\u{1FA00}-\u{1FA6F}\u{1FA70}-\u{1FAFF}\u{2300}-\u{23FF}\u{2500}-\u{25FF}\u{2B00}-\u{2BFF}\u{2934}-\u{2935}\u{2194}-\u{21FF}\u{2B05}-\u{2B07}\u{2B1B}-\u{2B1C}\u{25AA}-\u{25AB}]+/gu;
    const stripEmoji = s => s.replace(emojiRx, '').trim();
    const escRegex = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const wordReplace = (text, search, replace) => {
      const re = new RegExp('(^|[^a-zA-Z])' + escRegex(search) + '($|[^a-zA-Z])', 'g');
      return text.replace(re, (match, before, after) => before + replace + after);
    };

    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT, null, false);
    const nodes = [];
    while (walker.nextNode()) nodes.push(walker.currentNode);
    for (const node of nodes) {
      if (!node.parentElement || node.parentElement.closest('[data-i18n]')) continue;
      if (node.parentElement.tagName === 'SCRIPT' || node.parentElement.tagName === 'STYLE') continue;
      let text = node.textContent;
      if (!text || !text.trim()) continue;
      const clean = stripEmoji(text);
      if (clean !== text) {
        let changed = false;
        let result = text;
        for (const [uzText, key] of sorted) {
          const newResult = wordReplace(result, uzText, target[key]);
          if (newResult !== result) { result = newResult; changed = true; }
        }
        if (changed) node.textContent = result;
      } else {
        let changed = false;
        for (const [uzText, key] of sorted) {
          const newText = wordReplace(text, uzText, target[key]);
          if (newText !== text) { text = newText; changed = true; }
        }
        if (changed) node.textContent = text;
      }
    }
    document.querySelectorAll('input[placeholder], textarea[placeholder]').forEach(el => {
      if (el.hasAttribute('data-i18n-ph')) return;
      let ph = el.placeholder;
      if (!ph) return;
      for (const [uzText, key] of sorted) {
        const newPh = wordReplace(ph, uzText, target[key]);
        if (newPh !== ph) ph = newPh;
      }
      el.placeholder = ph;
    });
  },

  async setLang(lang) {
    localStorage.setItem('lang', lang);
    await this.loadTranslations(lang);
    this.applyTranslations();
    this.updateLangButtons();
    this.retranslateDynamicContent();
    if (lang !== 'uz') {
      [200, 600, 1500].forEach(t => setTimeout(() => this.translateAllText(), t));
    }
  },

  currentTab: 'dashboard',

  retranslateDynamicContent() {
    switch(this.currentTab) {
      case 'dashboard': this.renderAll(); break;
      case 'kirim': KirimChiqim.init(); break;
      case 'transfer': if (window.Warehouse) Warehouse.renderTransferQoldiq(); break;
      case 'qoldiq': Qoldiq.render(); break;
      case 'jurnal': Jurnal.render(); break;
      case 'tarix': Jurnal.renderArchive(); break;
      case 'minqoldiq': if (window.MinQoldiq) MinQoldiq.render(); break;
      case 'zayavka': Zayavka.init(); break;
      case 'rasxot': if (window.Rasxot) Rasxot.load().then(() => Rasxot.render()); break;
      case 'inventar': if (window.Warehouse) Warehouse.loadInventarItems(); break;
      case 'hisobot': if (window.Reports) Reports.generate(); break;
      case 'charts': if (window.Charts) Charts.init(); break;
      case 'moliya': if (window.Moliya) Moliya.init(); break;
      case 'bank': if (window.Bank) Bank.init(); break;
      case 'orders': if (window.Orders) Orders.load(); break;
      case 'admin': if (window.Admin) Admin.init(); break;
      case 'settings': 
        Settings.renderObyektlar(); 
        Settings.renderOmborlar(); 
        Settings.renderMinStock(); 
        Settings.renderKatalogSearchResults(); 
        Settings.renderFirmalarSearchResults(); 
        break;
    }
  },

  updateLangButtons() {
    const lang = this.getLang();
    ['uz', 'ru', 'en'].forEach(l => {
      const btn = document.getElementById('btn-lang-' + l);
      if (btn) {
        btn.style.background = lang === l ? 'var(--accent-dim)' : 'transparent';
        btn.style.color = lang === l ? 'var(--accent-light)' : 'var(--text-secondary)';
        btn.style.border = lang === l ? '1px solid var(--accent)' : '1px solid var(--border)';
      }
    });
  },

  getLang() {
    return localStorage.getItem('lang') || 'uz';
  },

  async promptNewFirm(targetId) {
    const name = prompt("Yangi firma nomi:");
    if (!name) return;
    const telegram = prompt("Telegram raqami / nomeri:");
    const address = prompt("Firma manzili (Address):");
    const inn = prompt("INN:");
    
    const res = await API.post('/api/settings/firms', { name, telegram, address, inn });
    if (res.ok) {
      if (!this.data.firms) this.data.firms = [];
      this.data.firms.push(res.data);
      this.populateObyektFilters(); // Datelistni yangilaymiz
      const input = document.getElementById(targetId);
      if (input) input.value = name;
    } else {
      alert("Xatolik: " + res.error);
    }
  },

  showToast(msg, type = 'info') {
    let container = document.getElementById('toast-container');
    if (!container) {
      container = document.createElement('div');
      container.id = 'toast-container';
      container.style.cssText = 'position:fixed;top:20px;right:20px;z-index:9999;display:flex;flex-direction:column;gap:10px;pointer-events:none;';
      document.body.appendChild(container);
    }
    const el = document.createElement('div');
    el.className = `toast toast-${type}`;
    el.style.cssText = 'padding:12px 20px;border-radius:8px;background:var(--bg-secondary, #fff);color:var(--text-main, #333);box-shadow:0 10px 15px -3px rgba(0,0,0,0.1);border-left:4px solid var(--accent, #3b82f6);pointer-events:auto;animation:fadeInUp 0.3s ease forwards;font-size:14px;min-width:280px;display:flex;align-items:center;justify-content:space-between;';
    
    if (type === 'success') el.style.borderLeftColor = 'var(--green, #10b981)';
    if (type === 'error') el.style.borderLeftColor = 'var(--red, #ef4444)';
    if (type === 'warning') el.style.borderLeftColor = 'var(--orange, #f59e0b)';

    el.innerHTML = `<span>${msg}</span><button style="background:none;border:none;color:inherit;cursor:pointer;opacity:0.5;margin-left:10px;">✕</button>`;
    el.querySelector('button').onclick = () => el.remove();
    
    container.appendChild(el);

    setTimeout(() => {
      if (el.parentElement) {
        el.style.animation = 'fadeOut 0.3s ease forwards';
        setTimeout(() => el.remove(), 300);
      }
    }, 4000);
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
  }
};

// Global translate helper for rendering functions
function __(text) {
  if (!text || App.getLang() === 'uz') return text;
  const lang = App.getLang();
  const svr = App._serverTranslations;
  const mergeNs = (base) => {
    if (!svr) return base;
    const flat = {};
    Object.values(svr).forEach(ns => Object.assign(flat, ns));
    return Object.assign({}, base, flat);
  };
  const target = mergeNs(App.translations[lang]);
  const uzMap = mergeNs(App.translations.uz);
  const entries = Object.entries(uzMap).sort((a, b) => b[1].length - a[1].length);
  const escRegex = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  for (const [key, uzVal] of entries) {
    if (target[key]) {
      const re = new RegExp('(^|[^a-zA-Z])' + escRegex(uzVal) + '($|[^a-zA-Z])', 'g');
      const newText = text.replace(re, (match, before, after) => before + target[key] + after);
      if (newText !== text) text = newText;
    }
  }
  return text;
}

// Enter to login — FAQAT login sahifasi ko'rinib turganda va tizimga kirilmagan bo'lsa.
// Aks holda /app ichida har Enter bosilganda qayta login bo'lib sayt reload bo'lib ketardi.
document.addEventListener('keydown', e => {
  if (e.key !== 'Enter') return;
  const lp = document.getElementById('login-page');
  if (!lp || App.currentUser) return;
  if (getComputedStyle(lp).display === 'none' || !lp.contains(e.target)) return;
  App.doLogin();
});

// Init
window.addEventListener('load', () => {
  setTimeout(() => App.init(), 1500);
});
