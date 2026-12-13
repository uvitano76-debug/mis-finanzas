(function () {
  'use strict';

  var KEY = 'mis-finanzas:v1';

  var CATEGORIES = {
    expense: ['Alimentación', 'Vivienda', 'Transporte', 'Servicios', 'Salud', 'Educación', 'Ocio', 'Ropa', 'Otros'],
    income: ['Salario', 'Ventas', 'Inversiones', 'Regalos', 'Otros']
  };

  var $ = function (id) { return document.getElementById(id); };
  var el = {
    month: $('month'), currency: $('currency'),
    income: $('total-income'), expense: $('total-expense'), balance: $('total-balance'),
    form: $('tx-form'), amount: $('amount'), category: $('category'), date: $('date'), note: $('note'),
    error: $('form-error'),
    bars: $('bars'), barsEmpty: $('bars-empty'),
    list: $('tx-list'), listEmpty: $('list-empty'),
    status: $('status')
  };

  /* ---------- Almacenamiento ---------- */
  var state = load();

  function load() {
    var fresh = { currency: 'USD', items: [] };
    try {
      var raw = localStorage.getItem(KEY);
      if (!raw) return fresh;
      var data = JSON.parse(raw);
      return sanitize(data) || fresh;
    } catch (e) {
      return fresh;
    }
  }

  function save() {
    try { localStorage.setItem(KEY, JSON.stringify(state)); }
    catch (e) { say('No se pudo guardar: el navegador bloqueó el almacenamiento.', true); }
  }

  // Valida datos que vienen del almacenamiento o de un archivo importado
  function sanitize(data) {
    if (!data || typeof data !== 'object' || !Array.isArray(data.items)) return null;
    var items = [];
    data.items.forEach(function (it) {
      if (!it || (it.type !== 'income' && it.type !== 'expense')) return;
      var cents = Number(it.cents);
      if (!Number.isInteger(cents) || cents <= 0) return;
      if (typeof it.date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(it.date)) return;
      items.push({
        id: String(it.id || newId()),
        type: it.type,
        cents: cents,
        category: String(it.category || 'Otros').slice(0, 40),
        date: it.date,
        note: String(it.note || '').slice(0, 80)
      });
    });
    var cur = ['USD', 'COP', 'EUR', 'MXN', 'PEN'].indexOf(data.currency) >= 0 ? data.currency : 'USD';
    return { currency: cur, items: items };
  }

  function newId() {
    return (window.crypto && crypto.randomUUID) ? crypto.randomUUID() : 'id' + Date.now() + Math.random().toString(16).slice(2);
  }

  /* ---------- Utilidades ---------- */
  function money(cents) {
    var zeroDecimals = state.currency === 'COP';
    return new Intl.NumberFormat('es', {
      style: 'currency', currency: state.currency,
      minimumFractionDigits: zeroDecimals ? 0 : 2, maximumFractionDigits: zeroDecimals ? 0 : 2
    }).format(cents / 100);
  }

  function todayISO() {
    var d = new Date(), p = function (n) { return String(n).padStart(2, '0'); };
    return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate());
  }

  function fmtDate(iso) {
    var parts = iso.split('-');
    return new Date(+parts[0], +parts[1] - 1, +parts[2]).toLocaleDateString('es', { day: 'numeric', month: 'short' });
  }

  var statusTimer;
  function say(msg, isError) {
    el.status.textContent = msg;
    el.status.style.color = isError ? 'var(--red)' : 'var(--green)';
    clearTimeout(statusTimer);
    statusTimer = setTimeout(function () { el.status.textContent = ''; }, 5000);
  }

  /* ---------- Render ---------- */
  function currentType() { return document.querySelector('input[name="type"]:checked').value; }

  function fillCategories() {
    var type = currentType();
    el.category.innerHTML = '';
    CATEGORIES[type].forEach(function (c) {
      var o = document.createElement('option'); o.value = c; o.textContent = c; el.category.appendChild(o);
    });
  }

  function monthItems() {
    return state.items
      .filter(function (it) { return it.date.slice(0, 7) === el.month.value; })
      .sort(function (a, b) { return a.date < b.date ? 1 : a.date > b.date ? -1 : 0; });
  }

  function render() {
    var items = monthItems();
    var inc = 0, exp = 0, byCat = {};
    items.forEach(function (it) {
      if (it.type === 'income') inc += it.cents;
      else { exp += it.cents; byCat[it.category] = (byCat[it.category] || 0) + it.cents; }
    });

    el.income.textContent = money(inc);
    el.expense.textContent = money(exp);
    el.balance.textContent = money(inc - exp);
    el.balance.classList.toggle('neg', inc - exp < 0);

    // Barras por categoria (solo gastos)
    el.bars.innerHTML = '';
    var cats = Object.keys(byCat).sort(function (a, b) { return byCat[b] - byCat[a]; });
    el.barsEmpty.hidden = cats.length > 0;
    cats.forEach(function (c) {
      var pct = exp ? Math.round(byCat[c] / exp * 100) : 0;
      var li = document.createElement('li');
      var row = document.createElement('div'); row.className = 'row';
      var name = document.createElement('span'); name.textContent = c;
      var val = document.createElement('span'); val.textContent = money(byCat[c]) + ' · ' + pct + '%';
      row.appendChild(name); row.appendChild(val);
      var track = document.createElement('div'); track.className = 'track';
      var fill = document.createElement('div'); fill.className = 'fill'; fill.style.width = pct + '%';
      track.appendChild(fill);
      li.appendChild(row); li.appendChild(track);
      el.bars.appendChild(li);
    });

    // Lista de movimientos
    el.list.innerHTML = '';
    el.listEmpty.hidden = items.length > 0;
    items.forEach(function (it) {
      var li = document.createElement('li');
      var main = document.createElement('div'); main.className = 'tx-main';
      var cat = document.createElement('span'); cat.className = 'tx-cat'; cat.textContent = it.category;
      var meta = document.createElement('span'); meta.className = 'tx-meta';
      meta.textContent = fmtDate(it.date) + (it.note ? ' · ' + it.note : '');
      main.appendChild(cat); main.appendChild(meta);
      var amt = document.createElement('span'); amt.className = 'tx-amount ' + it.type;
      amt.textContent = (it.type === 'income' ? '+' : '−') + money(it.cents);
      var del = document.createElement('button'); del.type = 'button'; del.className = 'del';
      del.setAttribute('aria-label', 'Eliminar ' + it.category + ' ' + money(it.cents));
      del.textContent = '✕';
      del.addEventListener('click', function () { removeItem(it.id); });
      li.appendChild(main); li.appendChild(amt); li.appendChild(del);
      el.list.appendChild(li);
    });
  }

  /* ---------- Acciones ---------- */
  function addItem(e) {
    e.preventDefault();
    el.error.textContent = '';
    var amount = parseFloat(String(el.amount.value).replace(',', '.'));
    var cents = Math.round(amount * 100);
    if (!isFinite(amount) || cents <= 0) { el.error.textContent = 'Escribe un monto mayor que cero.'; el.amount.focus(); return; }
    if (!el.date.value) { el.error.textContent = 'Elige una fecha.'; el.date.focus(); return; }

    state.items.push({
      id: newId(), type: currentType(), cents: cents,
      category: el.category.value, date: el.date.value, note: el.note.value.trim().slice(0, 80)
    });
    save();
    el.month.value = el.date.value.slice(0, 7);   // muestra el mes del movimiento agregado
    el.amount.value = ''; el.note.value = '';
    el.amount.focus();
    render();
    say('Movimiento agregado.');
  }

  function removeItem(id) {
    state.items = state.items.filter(function (it) { return it.id !== id; });
    save(); render(); say('Movimiento eliminado.');
  }

  function exportData() {
    var blob = new Blob([JSON.stringify(state, null, 2)], { type: 'application/json' });
    var a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'mis-finanzas-' + todayISO() + '.json';
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function () { URL.revokeObjectURL(a.href); }, 1000);
    say('Copia descargada.');
  }

  function importData(e) {
    var file = e.target.files[0];
    if (!file) return;
    var reader = new FileReader();
    reader.onload = function () {
      try {
        var data = sanitize(JSON.parse(reader.result));
        if (!data) throw new Error('formato');
        if (!confirm('Esto reemplaza tus ' + state.items.length + ' movimientos actuales por ' + data.items.length + ' del archivo. ¿Continuar?')) return;
        state = data; save(); el.currency.value = state.currency; render();
        say('Copia restaurada: ' + data.items.length + ' movimientos.');
      } catch (err) {
        say('El archivo no es una copia válida de Mis Finanzas.', true);
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  }

  function loadSample() {
    if (state.items.length && !confirm('Se agregarán movimientos de ejemplo (ficticios) a los que ya tienes. ¿Continuar?')) return;
    var ym = el.month.value, d = function (n) { return ym + '-' + String(n).padStart(2, '0'); };
    [
      ['income', 250000, 'Salario', 1, 'Pago mensual'], ['income', 40000, 'Ventas', 12, 'Trabajo extra'],
      ['expense', 90000, 'Vivienda', 2, 'Arriendo'], ['expense', 32000, 'Alimentación', 4, 'Mercado'],
      ['expense', 18500, 'Transporte', 6, ''], ['expense', 24000, 'Servicios', 8, 'Internet'],
      ['expense', 15000, 'Ocio', 14, 'Cine'], ['expense', 21000, 'Alimentación', 18, '']
    ].forEach(function (r) {
      state.items.push({ id: newId(), type: r[0], cents: r[1], category: r[2], date: d(r[3]), note: r[4] });
    });
    save(); render(); say('Datos de ejemplo cargados (ficticios).');
  }

  function wipe() {
    if (!confirm('¿Borrar TODOS tus movimientos? Esta acción no se puede deshacer.')) return;
    state.items = []; save(); render(); say('Datos borrados.');
  }

  /* ---------- Inicio ---------- */
  el.date.value = todayISO();
  el.month.value = todayISO().slice(0, 7);
  el.currency.value = state.currency;
  fillCategories();

  el.form.addEventListener('submit', addItem);
  document.querySelectorAll('input[name="type"]').forEach(function (r) { r.addEventListener('change', fillCategories); });
  el.month.addEventListener('change', function () { if (!el.month.value) el.month.value = todayISO().slice(0, 7); render(); });
  el.currency.addEventListener('change', function () { state.currency = el.currency.value; save(); render(); });
  $('export').addEventListener('click', exportData);
  $('import').addEventListener('change', importData);
  $('sample').addEventListener('click', loadSample);
  $('wipe').addEventListener('click', wipe);

  render();
})();
