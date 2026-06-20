/**
 * Orders — Landing sahifadan kelgan obuna so'rovlarini boshqarish
 */
const Orders = {
  list: [],
  activeOrderId: null,

  statusLabel(s) {
    const map = {
      new:       '<span style="color:#f59e0b;font-weight:600">🟡 Yangi</span>',
      contacted: '<span style="color:#06b6d4;font-weight:600">🔵 Bog\'lanildi</span>',
      paid:      '<span style="color:#10b981;font-weight:600">🟢 To\'langan</span>',
      activated: '<span style="color:#6366f1;font-weight:600">✅ Faollashtirildi</span>',
      cancelled: '<span style="color:#ef4444;font-weight:600">❌ Bekor qilindi</span>',
    };
    return map[s] || s;
  },

  tarifLabel(t) {
    const map = { free: 'Free', pro: '⭐ Pro', proplus: '💎 Pro+', 'pro+': '💎 Pro+' };
    return map[t] || t;
  },

  async load() {
    const status = document.getElementById('orders-status-filter')?.value || '';
    const url = '/api/orders' + (status ? '?status=' + encodeURIComponent(status) : '');
    try {
      const res = await API.get(url);
      if (!res.ok) { console.error('Orders load failed:', res.error); return; }
      this.list = res.data || [];
      this.render();
    } catch (e) {
      console.error('Orders.load error:', e);
    }
  },

  render() {
    const tbody = document.getElementById('orders-tbody');
    const empty = document.getElementById('orders-empty');
    const wrap  = document.getElementById('orders-list-wrap');
    if (!tbody) return;

    if (!this.list.length) {
      tbody.innerHTML = '';
      if (empty) empty.style.display = 'block';
      if (wrap)  wrap.style.display  = 'none';
      return;
    }
    if (empty) empty.style.display = 'none';
    if (wrap)  wrap.style.display  = '';

    tbody.innerHTML = this.list.map(o => {
      const d = new Date(o.created_at);
      const sana = d.toLocaleDateString('uz-UZ') + ' ' + d.toLocaleTimeString('uz-UZ', { hour:'2-digit', minute:'2-digit' });
      const canActivate = o.status !== 'activated' && o.status !== 'cancelled';
      return `<tr>
        <td style="font-size:12px;white-space:nowrap">${sana}</td>
        <td style="font-weight:600">${this.esc(o.name)}</td>
        <td style="font-size:13px">${this.esc(o.email)}</td>
        <td style="font-size:13px">${this.esc(o.phone || '—')}</td>
        <td style="font-size:13px;color:var(--text-secondary)">${this.esc(o.company || '—')}</td>
        <td>${this.tarifLabel(o.tarif)}</td>
        <td>${this.statusLabel(o.status)}</td>
        <td>
          <div style="display:flex;gap:6px;flex-wrap:wrap">
            ${canActivate
              ? `<button class="btn btn-primary btn-sm" onclick="Orders.openActivate('${o.id}')">✅ Faollashtirish</button>`
              : ''}
            <select class="f-select" onchange="Orders.changeStatus('${o.id}', this.value)" style="font-size:11px;padding:4px 8px;margin:0;height:auto;width:auto">
              <option value="">Holat o'zgartirish</option>
              <option value="new">Yangi</option>
              <option value="contacted">Bog'lanildi</option>
              <option value="paid">To'langan</option>
              <option value="cancelled">Bekor qilindi</option>
            </select>
          </div>
        </td>
      </tr>`;
    }).join('');
  },

  async changeStatus(id, status) {
    if (!status) return;
    if (!confirm(`Holatni "${status}" ga o'zgartirasizmi?`)) return;
    const res = await API.put('/api/orders/' + id + '/status', { status });
    if (res.ok) { this.load(); }
    else alert('Xato: ' + res.error);
  },

  openActivate(id) {
    const order = this.list.find(o => o.id === id);
    if (!order) return;
    this.activeOrderId = id;

    const info = document.getElementById('order-activate-info');
    if (info) {
      info.innerHTML = `<strong>${this.esc(order.name)}</strong> &nbsp;·&nbsp; ${this.esc(order.email)}
        &nbsp;·&nbsp; Tarif: <strong>${this.tarifLabel(order.tarif)}</strong>`;
    }

    // Suggest login from name
    const suggested = order.email.split('@')[0].replace(/[^a-zA-Z0-9_]/g, '_').toLowerCase();
    const loginEl = document.getElementById('activate-login');
    if (loginEl) loginEl.value = suggested;

    const passEl = document.getElementById('activate-password');
    if (passEl) passEl.value = this.genPassword();

    const obiektEl = document.getElementById('activate-obyekt');
    if (obiektEl) obiektEl.value = '';

    const msg = document.getElementById('activate-msg');
    if (msg) msg.textContent = '';

    const card = document.getElementById('order-activate-card');
    if (card) { card.style.display = 'block'; card.scrollIntoView({ behavior: 'smooth', block: 'nearest' }); }
  },

  closeActivate() {
    this.activeOrderId = null;
    const card = document.getElementById('order-activate-card');
    if (card) card.style.display = 'none';
  },

  async activate() {
    if (!this.activeOrderId) return;
    const login    = document.getElementById('activate-login')?.value.trim();
    const password = document.getElementById('activate-password')?.value.trim();
    const obyekt   = document.getElementById('activate-obyekt')?.value.trim();
    const msgEl    = document.getElementById('activate-msg');

    if (!login || !password) { if (msgEl) { msgEl.style.color = 'var(--red)'; msgEl.textContent = 'Login va parol kiritilishi shart!'; } return; }

    if (msgEl) { msgEl.style.color = 'var(--text-secondary)'; msgEl.textContent = 'Faollashtirmoqda...'; }

    const res = await API.post('/api/orders/' + this.activeOrderId + '/activate', { login, password, obyekt });
    if (res.ok) {
      const emailNote = res.emailSent ? ' Email yuborildi.' : (res.emailError ? ` Email yuborilmadi: ${res.emailError}` : '');
      if (msgEl) { msgEl.style.color = 'var(--green)'; msgEl.textContent = `✅ Foydalanuvchi "${login}" yaratildi.${emailNote}`; }
      setTimeout(() => { this.closeActivate(); this.load(); }, 2500);
    } else {
      if (msgEl) { msgEl.style.color = 'var(--red)'; msgEl.textContent = 'Xato: ' + (res.error || 'noma\'lum'); }
    }
  },

  genPassword() {
    const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghjkmnpqrstuvwxyz23456789!@#';
    let p = '';
    for (let i = 0; i < 10; i++) p += chars[Math.floor(Math.random() * chars.length)];
    return p;
  },

  esc(s) {
    return String(s ?? '').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
  }
};
