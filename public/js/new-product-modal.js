/**
 * NewProductModal — yangi mahsulot qo'shish uchun global modal
 * Foydalanish:
 *   NewProductModal.open(prefilledName, (product) => { ... });
 */
const NewProductModal = {
  callback: null,

  open(prefilledName, callback) {
    this.callback = callback || null;
    document.getElementById('np-nom').value = prefilledName || '';
    document.getElementById('np-kategoriya').value = '';
    document.getElementById('np-min').value = '';
    document.getElementById('np-narx').value = '';
    document.getElementById('np-msg').innerHTML = '';

    // SELECT ni App.data.units bilan yangilaymiz
    const olvSel = document.getElementById('np-olv');
    if (olvSel && olvSel.tagName === 'SELECT') {
      const units = (window.App && App.data.units && App.data.units.length)
        ? App.data.units
        : ['dona', 'kg', 'metr', 'tonna', 'qop', 'litr', 'quti', 'm²', 'm³'];
      olvSel.innerHTML = '<option value="">— Tanlang —</option>' + units.map(u => `<option value="${u}">${u}</option>`).join('');
      olvSel.value = 'dona';
    }

    const modal = document.getElementById('np-modal');
    modal.style.display = 'flex';
    setTimeout(() => document.getElementById('np-nom').focus(), 50);
  },

  close() {
    document.getElementById('np-modal').style.display = 'none';
    this.callback = null;
  },

  async save() {
    const nom = document.getElementById('np-nom').value.trim();
    const olv = document.getElementById('np-olv').value.trim();
    const kategoriya = document.getElementById('np-kategoriya').value.trim();
    const min = Utils.numParse(document.getElementById('np-min').value);
    const narx = Utils.numParse(document.getElementById('np-narx').value);

    if (!nom) { Utils.showMsg('np-msg', 'Mahsulot nomini kiriting!', 'err'); return; }
    if (!olv) { Utils.showMsg('np-msg', "O'lchovni kiriting!", 'err'); return; }

    // Mavjud mahsulot bormi?
    const exists = (App.data.katalog || []).find(p => (p.nom || '').toLowerCase() === nom.toLowerCase());
    if (exists) {
      Utils.showMsg('np-msg', `"${nom}" allaqachon mavjud!`, 'err');
      return;
    }

    try {
      const res = await API.post('/api/settings/products', {
        nom, olv, kategoriya, min, narx
      });
      if (!res.ok) {
        Utils.showMsg('np-msg', res.error || 'Saqlashda xato!', 'err');
        return;
      }
      // Front cache'ga qo'shish
      const newProduct = { nom, olv, kategoriya, min, narx };
      if (!App.data.katalog) App.data.katalog = [];
      App.data.katalog.push(newProduct);

      Utils.showMsg('np-msg', '✅ Saqlandi!', 'ok');
      const cb = this.callback;
      this.close();
      if (cb) cb(newProduct);
      // Settings ochiq bo'lsa qayta render
      if (App.currentTab === 'settings' && window.Settings && Settings.renderKatalogSearchResults) {
        Settings.renderKatalogSearchResults();
      }
    } catch (e) {
      Utils.showMsg('np-msg', 'Server xato: ' + e.message, 'err');
    }
  }
};
