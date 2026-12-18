/* ============================================================
   GESTOR DE AHORRO - SCRIPT COMPLETO CON MODO OFFLINE
   ============================================================ */
const STORAGE_KEY_PREFIX = 'ahorro_data_v2_';
const PROFILES_KEY = 'ahorro_profiles_v2';
const ACTIVE_PROFILE_KEY = 'ahorro_active_profile_v2';
const THEME_KEY = 'ahorro_theme_v2';
const ENCRYPTED_KEY = 'ahorro_encrypted_v2';
const NOTIFY_KEY = 'ahorro_notify_v2';

let state = { deposits: [], trash: [], goal: 0 };
let profiles = {};
let activeProfileId = 'principal';
let currentPin = '9811';
let modalType = 'deposit';
let pinBuffer = '';
let pinAttempts = 0;
let chartInstance = null;
let typeChartInstance = null;
let currentFilter = { search: '', type: 'all', year: 'all' };

const MONTHS = ['Enero','Febrero','Marzo','Abril','Mayo','Junio',
  'Julio','Agosto','Septiembre','Octubre','Noviembre','Diciembre'];

/* ============================================================
   UTILIDADES
   ============================================================ */
function formatMoney(n) { return n.toLocaleString('es-CU') + ' CUP'; }
function formatMoneyShort(n) { return n.toLocaleString('es-CU'); }

function formatDate(iso) {
  const d = new Date(iso + 'T00:00:00');
  return d.toLocaleDateString('es-ES', { day: '2-digit', month: 'short', year: 'numeric' });
}

function getWeekRange(date) {
  const d = new Date(date);
  const day = d.getDay() || 7;
  const start = new Date(d);
  start.setDate(d.getDate() - day + 1);
  const end = new Date(start);
  end.setDate(start.getDate() + 6);
  return { start, end };
}

function isEncrypted() { return localStorage.getItem(ENCRYPTED_KEY) === 'true'; }

function encryptData(data, pin) {
  if (typeof CryptoJS === 'undefined') return JSON.stringify(data);
  return CryptoJS.AES.encrypt(JSON.stringify(data), pin).toString();
}

function decryptData(cipherText, pin) {
  if (typeof CryptoJS === 'undefined') {
    try { return JSON.parse(cipherText); } catch { return null; }
  }
  try {
    const bytes = CryptoJS.AES.decrypt(cipherText, pin);
    return JSON.parse(bytes.toString(CryptoJS.enc.Utf8));
  } catch { return null; }
}

/* ============================================================
   PERFILES Y ESTADO
   ============================================================ */
function loadProfiles() {
  try {
    const raw = localStorage.getItem(PROFILES_KEY);
    if (raw) profiles = JSON.parse(raw);
    else { profiles = { principal: { name: 'Principal', pin: '9811' } }; saveProfiles(); }
    activeProfileId = localStorage.getItem(ACTIVE_PROFILE_KEY) || 'principal';
    if (!profiles[activeProfileId]) activeProfileId = 'principal';
  } catch {
    profiles = { principal: { name: 'Principal', pin: '9811' } };
    activeProfileId = 'principal';
  }
}

function saveProfiles() {
  localStorage.setItem(PROFILES_KEY, JSON.stringify(profiles));
}

function loadState() {
  const key = STORAGE_KEY_PREFIX + activeProfileId;
  try {
    const raw = localStorage.getItem(key);
    if (raw) {
      if (isEncrypted()) {
        const pin = profiles[activeProfileId]?.pin || currentPin;
        const decrypted = decryptData(raw, pin);
        if (decrypted) {
          state.deposits = decrypted.deposits || [];
          state.trash = decrypted.trash || [];
          state.goal = decrypted.goal || 0;
        }
      } else {
        const parsed = JSON.parse(raw);
        state.deposits = parsed.deposits || [];
        state.trash = parsed.trash || [];
        state.goal = parsed.goal || 0;
      }
    } else {
      state = { deposits: [], trash: [], goal: 0 };
    }
    currentPin = profiles[activeProfileId]?.pin || '9811';
  } catch {
    state = { deposits: [], trash: [], goal: 0 };
  }
}

function saveState() {
  const key = STORAGE_KEY_PREFIX + activeProfileId;
  const data = { deposits: state.deposits, trash: state.trash, goal: state.goal };
  try {
    if (isEncrypted()) {
      const pin = profiles[activeProfileId]?.pin || currentPin;
      localStorage.setItem(key, encryptData(data, pin));
    } else {
      localStorage.setItem(key, JSON.stringify(data));
    }
  } catch (e) { console.warn('Error guardando estado', e); }
}

/* ============================================================
   TOASTS
   ============================================================ */
function showToast(msg, type = 'success') {
  const container = document.getElementById('toastContainer');
  if (!container) return;
  const toast = document.createElement('div');
  toast.className = `toast ${type}`;
  const icon = type === 'success' ? '✅' : type === 'error' ? '❌' : 'ℹ️';
  toast.innerHTML = `<span>${icon}</span><span>${msg}</span>`;
  container.appendChild(toast);
  setTimeout(() => {
    toast.classList.add('out');
    setTimeout(() => toast.remove(), 300);
  }, 2600);
}

/* ============================================================
   BILLETES
   ============================================================ */
const DENOMS = [20000, 10000, 5000, 2000, 1000, 500, 200, 100, 50, 20, 10, 5, 1];

function computeBills(total) {
  let remaining = Math.max(0, Math.floor(total));
  const result = {};
  for (const d of DENOMS) {
    const count = Math.floor(remaining / d);
    if (count > 0) { result[d] = count; remaining -= count * d; }
  }
  return result;
}

/* ============================================================
   CÁLCULOS
   ============================================================ */
function getBalance() {
  return state.deposits.reduce((acc, d) => acc + (d.type === 'deposit' ? d.amount : -d.amount), 0);
}

function getFilteredDeposits() {
  return state.deposits.filter(d => {
    if (currentFilter.type !== 'all' && d.type !== currentFilter.type) return false;
    if (currentFilter.search) {
      const s = currentFilter.search.toLowerCase();
      const match = (d.note || '').toLowerCase().includes(s) ||
                    String(d.amount).includes(s) || d.date.includes(s);
      if (!match) return false;
    }
    if (currentFilter.year !== 'all') {
      const year = new Date(d.date + 'T00:00:00').getFullYear();
      if (year !== Number(currentFilter.year)) return false;
    }
    return true;
  });
}

/* ============================================================
   RENDER
   ============================================================ */
function render() {
  renderBalance();
  renderGoal();
  renderStats();
  renderWeekTotal();
  renderChart();
  renderTypeChart();
  renderMonths();
  renderCurrentBills();
  renderEditableBills();
  renderTrash();
  renderProfileName();
  updateYearFilter();
}

function renderProfileName() {
  const p = profiles[activeProfileId];
  const el = document.getElementById('profileName');
  if (el) el.textContent = `Perfil: ${p?.name || 'Principal'}`;
}

function renderBalance() {
  const total = getBalance();
  const el = document.getElementById('totalBalance');
  if (el) el.innerHTML = `$${total.toLocaleString('es-CU')} <small>CUP</small>`;
}

function renderGoal() {
  const total = getBalance();
  const goal = state.goal;
  const info = document.getElementById('goalInfo');
  const fill = document.getElementById('goalProgressFill');
  const percent = document.getElementById('goalPercent');
  if (!info || !fill || !percent) return;
  if (!goal || goal <= 0) {
    info.textContent = 'Sin meta definida. ¡Establece una meta para motivarte!';
    fill.style.width = '0%'; percent.textContent = '0%';
    return;
  }
  const pct = Math.min(100, (total / goal) * 100);
  info.textContent = `Has ahorrado ${formatMoney(total)} de ${formatMoney(goal)}`;
  fill.style.width = pct + '%';
  percent.textContent = pct.toFixed(1) + '%';
  if (pct >= 100) info.textContent = `🎉 ¡Felicidades! Has alcanzado tu meta de ${formatMoney(goal)}`;
}

function renderStats() {
  const groups = {};
  state.deposits.forEach(d => {
    const dt = new Date(d.date + 'T00:00:00');
    const key = `${dt.getFullYear()}-${dt.getMonth()}`;
    if (!groups[key]) groups[key] = 0;
    groups[key] += d.type === 'deposit' ? d.amount : -d.amount;
  });
  const monthTotals = Object.values(groups);
  const avg = monthTotals.length ? monthTotals.reduce((a, b) => a + b, 0) / monthTotals.length : 0;
  const elAvg = document.getElementById('statAvgMonth');
  if (elAvg) elAvg.textContent = '$' + formatMoneyShort(Math.round(avg));

  let best = 0, bestKey = null;
  Object.entries(groups).forEach(([k, v]) => { if (v > best) { best = v; bestKey = k; } });
  const elBest = document.getElementById('statBestMonth');
  if (elBest) {
    if (bestKey) {
      const [y, m] = bestKey.split('-');
      elBest.textContent = `${MONTHS[Number(m)]} ${y}`;
    } else elBest.textContent = '—';
  }

  const depositDates = [...new Set(state.deposits.filter(d => d.type === 'deposit').map(d => d.date))].sort().reverse();
  let streak = 0;
  if (depositDates.length) {
    const today = new Date(); today.setHours(0,0,0,0);
    const lastDate = new Date(depositDates[0] + 'T00:00:00');
    const diffDays = Math.floor((today - lastDate) / (1000 * 60 * 60 * 24));
    if (diffDays <= 1) {
      streak = 1;
      for (let i = 1; i < depositDates.length; i++) {
        const d1 = new Date(depositDates[i-1] + 'T00:00:00');
        const d2 = new Date(depositDates[i] + 'T00:00:00');
        if (Math.round((d1 - d2) / (1000 * 60 * 60 * 24)) === 1) streak++;
        else break;
      }
    }
  }
  const elStreak = document.getElementById('statStreak');
  if (elStreak) elStreak.textContent = `${streak} día${streak === 1 ? '' : 's'}`;

  const year = new Date().getFullYear();
  const yearTotal = state.deposits.filter(d => new Date(d.date + 'T00:00:00').getFullYear() === year)
    .reduce((acc, d) => acc + (d.type === 'deposit' ? d.amount : -d.amount), 0);
  const monthsElapsed = new Date().getMonth() + 1;
  const projection = (yearTotal / monthsElapsed) * 12;
  const elProj = document.getElementById('statProjection');
  if (elProj) elProj.textContent = '$' + formatMoneyShort(Math.round(projection));
}

function renderWeekTotal() {
  const now = new Date();
  const { start, end } = getWeekRange(now);
  let total = 0;
  state.deposits.forEach(d => {
    const dd = new Date(d.date + 'T00:00:00');
    if (dd >= start && dd <= end) total += d.type === 'deposit' ? d.amount : -d.amount;
  });
  const el = document.getElementById('weekTotal');
  if (el) el.textContent = formatMoney(total);
}

function renderChart() {
  const canvas = document.getElementById('evolChart');
  if (!canvas || typeof Chart === 'undefined') return;

  const groups = {};
  state.deposits.forEach(d => {
    const dt = new Date(d.date + 'T00:00:00');
    const key = `${dt.getFullYear()}-${String(dt.getMonth()+1).padStart(2,'0')}`;
    if (!groups[key]) groups[key] = 0;
    groups[key] += d.type === 'deposit' ? d.amount : -d.amount;
  });

  let keys = Object.keys(groups).sort();
  if (currentFilter.year !== 'all') keys = keys.filter(k => k.startsWith(currentFilter.year));

  const labels = keys.map(k => {
    const [y, m] = k.split('-');
    return `${MONTHS[Number(m)-1].slice(0,3)} ${y.slice(2)}`;
  });
  const data = keys.map(k => groups[k]);

  if (chartInstance) chartInstance.destroy();

  const isLight = document.body.classList.contains('light-theme');
  const textColor = isLight ? '#2d0a4e' : '#fff';
  const gridColor = isLight ? 'rgba(139,47,201,0.15)' : 'rgba(255,255,255,0.1)';

  chartInstance = new Chart(canvas, {
    type: 'line',
    data: {
      labels,
      datasets: [{
        label: 'Ahorro mensual (CUP)',
        data,
        borderColor: '#f8a5d6',
        backgroundColor: 'rgba(248,165,214,0.2)',
        tension: 0.35,
        fill: true,
        pointBackgroundColor: '#d946a8',
        pointBorderColor: '#fff',
        pointRadius: 4,
        pointHoverRadius: 6,
        borderWidth: 2.5
      }]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      layout: { padding: { top: 8, right: 12, bottom: 4, left: 4 } },
      plugins: {
        legend: { labels: { color: textColor, font: { family: 'Poppins', size: 12 }, boxWidth: 12 } },
        tooltip: {
          backgroundColor: 'rgba(45,10,78,0.95)',
          titleColor: '#f8a5d6',
          bodyColor: '#fff',
          borderColor: '#f8a5d6',
          borderWidth: 1,
          padding: 10,
          callbacks: { label: (ctx) => formatMoney(ctx.parsed.y) }
        }
      },
      scales: {
        x: {
          ticks: { color: textColor, font: { family: 'Poppins', size: 10 }, maxRotation: 45 },
          grid: { color: gridColor, drawBorder: false }
        },
        y: {
          ticks: { color: textColor, font: { family: 'Poppins', size: 10 }, callback: (v) => v.toLocaleString('es-CU') },
          grid: { color: gridColor, drawBorder: false }
        }
      }
    }
  });
}

function renderTypeChart() {
  const canvas = document.getElementById('typeChart');
  if (!canvas || typeof Chart === 'undefined') return;

  const groups = {};
  state.deposits.forEach(d => {
    const dt = new Date(d.date + 'T00:00:00');
    const key = `${dt.getFullYear()}-${dt.getMonth()}`;
    if (!groups[key]) groups[key] = { deposit: 0, withdraw: 0 };
    groups[key][d.type] += d.amount;
  });

  const keys = Object.keys(groups).sort();
  const labels = keys.map(k => {
    const [y, m] = k.split('-');
    return `${MONTHS[Number(m)].slice(0,3)} ${y.slice(2)}`;
  });
  const deposits = keys.map(k => groups[k].deposit);
  const withdraws = keys.map(k => groups[k].withdraw);

  if (typeChartInstance) typeChartInstance.destroy();

  const isLight = document.body.classList.contains('light-theme');
  const textColor = isLight ? '#2d0a4e' : '#fff';
  const gridColor = isLight ? 'rgba(139,47,201,0.15)' : 'rgba(255,255,255,0.1)';

  typeChartInstance = new Chart(canvas, {
    type: 'bar',
    data: {
      labels,
      datasets: [
        { label: 'Depósitos', data: deposits, backgroundColor: 'rgba(74,222,128,0.7)', borderColor: '#4ade80', borderWidth: 1.5, borderRadius: 6 },
        { label: 'Extracciones', data: withdraws, backgroundColor: 'rgba(255,107,107,0.7)', borderColor: '#ff6b6b', borderWidth: 1.5, borderRadius: 6 }
      ]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      layout: { padding: { top: 8, right: 12, bottom: 4, left: 4 } },
      plugins: {
        legend: { labels: { color: textColor, font: { family: 'Poppins', size: 12 }, boxWidth: 12 } },
        tooltip: {
          backgroundColor: 'rgba(45,10,78,0.95)',
          titleColor: '#f8a5d6',
          bodyColor: '#fff',
          borderColor: '#f8a5d6',
          borderWidth: 1,
          padding: 10,
          callbacks: { label: (ctx) => `${ctx.dataset.label}: ${formatMoney(ctx.parsed.y)}` }
        }
      },
      scales: {
        x: {
          ticks: { color: textColor, font: { family: 'Poppins', size: 10 }, maxRotation: 45 },
          grid: { color: gridColor, drawBorder: false }
        },
        y: {
          ticks: { color: textColor, font: { family: 'Poppins', size: 10 }, callback: (v) => v.toLocaleString('es-CU') },
          grid: { color: gridColor, drawBorder: false }
        }
      }
    }
  });
}

/* Muestra TODOS los meses de cada año (con o sin movimientos) */
function renderMonths() {
  const grid = document.getElementById('monthsGrid');
  if (!grid) return;
  grid.innerHTML = '';

  const filtered = getFilteredDeposits();
  const groups = {};
  filtered.forEach(d => {
    const dt = new Date(d.date + 'T00:00:00');
    const key = `${dt.getFullYear()}-${dt.getMonth()}`;
    if (!groups[key]) groups[key] = { year: dt.getFullYear(), month: dt.getMonth(), items: [] };
    groups[key].items.push(d);
  });

  let years = new Set(filtered.map(d => new Date(d.date + 'T00:00:00').getFullYear()));
  if (currentFilter.year !== 'all') years = new Set([Number(currentFilter.year)]);
  if (years.size === 0) years.add(new Date().getFullYear());

  const sortedYears = [...years].sort();
  sortedYears.forEach(y => {
    for (let m = 0; m < 12; m++) {
      const key = `${y}-${m}`;
      const items = groups[key]?.items || [];
      items.sort((a, b) => a.date.localeCompare(b.date));
      const total = items.reduce((acc, d) => acc + (d.type === 'deposit' ? d.amount : -d.amount), 0);
      renderMonthCard(grid, y, m, items, total);
    }
  });
}

function renderMonthCard(grid, year, month, items, total) {
  const card = document.createElement('div');
  card.className = 'month-card';

  const header = document.createElement('div');
  header.className = 'month-header';
  header.innerHTML = `<div class="month-name">${MONTHS[month]} ${year}</div><div class="month-total">${formatMoney(total)}</div>`;
  card.appendChild(header);

  const depositsDiv = document.createElement('div');
  depositsDiv.className = 'month-deposits';

  if (items.length === 0) {
    depositsDiv.innerHTML = '<div class="empty-msg">Sin movimientos</div>';
  } else {
    items.forEach(it => {
      const row = document.createElement('div');
      row.className = `deposit-item ${it.type}`;
      const icon = it.type === 'deposit' ? '✅' : '❌';
      row.innerHTML = `
        <div class="info">
          <span class="icon">${icon}</span>
          <div>
            <div class="amount">${it.type === 'deposit' ? '+' : '-'}${formatMoney(it.amount)}</div>
            <div class="date">${formatDate(it.date)}${it.note ? ' · ' + it.note : ''}</div>
          </div>
        </div>
        <button class="del-btn" data-id="${it.id}" title="Mover a papelera">✕</button>
      `;
      depositsDiv.appendChild(row);
    });
  }
  card.appendChild(depositsDiv);
  grid.appendChild(card);
}

/* Billetes según balance actual (solo lectura) */
function renderCurrentBills() {
  const grid = document.getElementById('currentBillsGrid');
  if (!grid) return;
  grid.innerHTML = '';
  const total = getBalance();
  const bills = computeBills(total);
  const showDenoms = [20000, 10000, 5000, 2000, 1000, 500, 200, 100];

  showDenoms.forEach(d => {
    const count = bills[d] || 0;
    const item = document.createElement('div');
    item.className = 'bill-item' + (count > 0 ? ' active' : '');
    item.innerHTML = `<span class="denom">$${d.toLocaleString('es-CU')}</span><span class="count">×${count}</span>`;
    grid.appendChild(item);
  });

  [50, 20, 10, 5, 1].forEach(d => {
    const count = bills[d] || 0;
    if (count > 0) {
      const item = document.createElement('div');
      item.className = 'bill-item active';
      item.innerHTML = `<span class="denom">$${d}</span><span class="count">×${count}</span>`;
      grid.appendChild(item);
    }
  });
}

/* Billetes editables para depósito rápido */
function renderEditableBills() {
  const grid = document.getElementById('billsGrid');
  if (!grid) return;
  grid.innerHTML = '';

  const editableDenoms = [20000, 10000, 5000, 2000, 1000, 500, 200, 100];
  editableDenoms.forEach(d => {
    const item = document.createElement('div');
    item.className = 'bill-item';
    item.innerHTML = `
      <span class="denom">$${d.toLocaleString('es-CU')}</span>
      <input type="number" class="bill-input" data-denom="${d}"
             value="0" min="0" step="1" placeholder="0">
    `;
    grid.appendChild(item);
  });

  updateBillTotal();
  attachBillInputEvents();
}

function updateBillTotal() {
  const grid = document.getElementById('billsGrid');
  const valEl = document.getElementById('billTotalValue');
  if (!grid || !valEl) return;
  let sum = 0;
  grid.querySelectorAll('.bill-input').forEach(inp => {
    sum += Number(inp.value || 0) * Number(inp.dataset.denom);
  });
  valEl.textContent = formatMoney(sum);
  grid.querySelectorAll('.bill-item').forEach(item => {
    const inp = item.querySelector('.bill-input');
    if (inp) item.classList.toggle('active', Number(inp.value || 0) > 0);
  });
}

function attachBillInputEvents() {
  const grid = document.getElementById('billsGrid');
  if (!grid) return;
  grid.querySelectorAll('.bill-input').forEach(inp => {
    if (inp.dataset.bound === 'true') return;
    inp.dataset.bound = 'true';
    inp.addEventListener('input', updateBillTotal);
  });
}

function getBillsTotal() {
  const grid = document.getElementById('billsGrid');
  if (!grid) return 0;
  let sum = 0;
  grid.querySelectorAll('.bill-input').forEach(inp => {
    sum += Number(inp.value || 0) * Number(inp.dataset.denom);
  });
  return sum;
}

function quickDeposit() {
  const btn = document.getElementById('btnQuickDeposit');
  const total = getBillsTotal();
  if (total < 300) {
    showToast('El total en billetes debe ser al menos 300 CUP', 'error');
    return;
  }
  withLoading(btn, () => {
    state.deposits.push({
      id: Date.now() + '-' + Math.random().toString(36).slice(2, 7),
      type: 'deposit',
      amount: Math.round(total),
      date: new Date().toISOString().slice(0, 10),
      note: 'Depósito rápido por billetes'
    });
    saveState();
    render();
    const grid = document.getElementById('billsGrid');
    if (grid) grid.querySelectorAll('.bill-input').forEach(i => i.value = 0);
    updateBillTotal();
    showToast(`¡Depósito de ${formatMoney(total)} realizado con éxito!`, 'success');
  });
}

function renderTrash() {
  const section = document.getElementById('trashSection');
  const list = document.getElementById('trashList');
  const countEl = document.getElementById('trashCount');
  if (!section || !list || !countEl) return;
  countEl.textContent = state.trash.length;
  if (state.trash.length === 0) { section.style.display = 'none'; return; }
  section.style.display = 'block';
  list.innerHTML = '';
  state.trash.slice().reverse().forEach(t => {
    const row = document.createElement('div');
    row.className = 'trash-item';
    const icon = t.type === 'deposit' ? '✅' : '❌';
    row.innerHTML = `
      <div>${icon} ${t.type === 'deposit' ? '+' : '-'}${formatMoney(t.amount)} <span style="color:rgba(255,255,255,0.5); font-size:11px; margin-left:6px;">${formatDate(t.date)}</span></div>
      <button class="restore-btn" data-id="${t.id}">↩️ Restaurar</button>
    `;
    list.appendChild(row);
  });
}

function updateYearFilter() {
  const sel = document.getElementById('yearFilter');
  if (!sel) return;
  const currentValue = sel.value;
  const years = [...new Set(state.deposits.map(d => new Date(d.date + 'T00:00:00').getFullYear()))].sort();
  sel.innerHTML = '<option value="all">Todos los años</option>';
  years.forEach(y => {
    const opt = document.createElement('option');
    opt.value = y; opt.textContent = y;
    sel.appendChild(opt);
  });
  if ([...sel.options].some(o => o.value === currentValue)) sel.value = currentValue;
}

/* ============================================================
   MODALES
   ============================================================ */
function openModal(type) {
  modalType = type;
  const title = document.getElementById('modalTitle');
  const sub = document.getElementById('modalSub');
  if (type === 'deposit') {
    title.textContent = '➕ Nuevo Depósito';
    sub.textContent = 'Ingresa el monto y la fecha (mínimo 300 CUP)';
  } else {
    title.textContent = '➖ Nueva Extracción';
    sub.textContent = 'Ingresa el monto y la fecha (mínimo 300 CUP)';
  }
  document.getElementById('inputAmount').value = '';
  document.getElementById('inputDate').value = new Date().toISOString().slice(0, 10);
  document.getElementById('inputNote').value = '';
  document.getElementById('modalOverlay').classList.add('active');
}

function closeModal() {
  const el = document.getElementById('modalOverlay');
  if (el) el.classList.remove('active');
}

function withLoading(btn, callback) {
  if (!btn || btn.classList.contains('loading')) return;
  btn.classList.add('loading');
  const bar = btn.querySelector('.progress-bar');
  if (bar) bar.style.width = '100%';
  setTimeout(() => {
    btn.classList.remove('loading');
    if (bar) bar.style.width = '0%';
    callback();
  }, 1000);
}

function confirmModal() {
  const btn = document.getElementById('btnConfirmModal');
  const amount = Number(document.getElementById('inputAmount').value.trim());
  const dateStr = document.getElementById('inputDate').value;
  const note = document.getElementById('inputNote').value.trim();
  if (!amount || amount < 300) { showToast('El monto mínimo es 300 CUP', 'error'); return; }
  if (!dateStr) { showToast('Selecciona una fecha válida', 'error'); return; }
  withLoading(btn, () => {
    state.deposits.push({
      id: Date.now() + '-' + Math.random().toString(36).slice(2, 7),
      type: modalType,
      amount: Math.round(amount),
      date: dateStr,
      note: note || ''
    });
    saveState();
    render();
    closeModal();
    showToast('¡Operación realizada con éxito!', 'success');
  });
}

/* ============================================================
   PIN
   ============================================================ */
function renderPinDots() {
  const dots = document.querySelectorAll('#pinDisplay .pin-dot');
  dots.forEach((dot, i) => dot.classList.toggle('filled', i < pinBuffer.length));
}

function updatePinError(msg) {
  const el = document.getElementById('pinError');
  if (el) el.textContent = msg || '';
}

function handlePinKey(key) {
  if (key === 'clear') { pinBuffer = ''; renderPinDots(); updatePinError(''); return; }
  if (key === 'del') { pinBuffer = pinBuffer.slice(0, -1); renderPinDots(); return; }
  if (pinBuffer.length >= 4) return;
  pinBuffer += key;
  renderPinDots();

  if (pinBuffer.length === 4) {
    setTimeout(() => {
      if (pinBuffer === currentPin) {
        const pinScreen = document.getElementById('pinScreen');
        const app = document.getElementById('app');
        if (pinScreen) pinScreen.style.display = 'none';
        if (app) app.style.display = 'block';
        pinBuffer = '';
        renderPinDots();
        updatePinError('');
        render();
      } else {
        pinAttempts++;
        updatePinError('PIN incorrecto. Intenta de nuevo.');
        pinBuffer = '';
        renderPinDots();
        if (pinAttempts >= 5) {
          updatePinError('Demasiados intentos. Espera un momento...');
          document.querySelectorAll('.pin-key').forEach(b => b.disabled = true);
          setTimeout(() => {
            pinAttempts = 0; updatePinError('');
            document.querySelectorAll('.pin-key').forEach(b => b.disabled = false);
          }, 3000);
        }
      }
    }, 250);
  }
}

function initPinKeypad() {
  const keypad = document.getElementById('pinKeypad');
  if (!keypad) { console.warn('No se encontró #pinKeypad'); return; }
  if (keypad.dataset.bound === 'true') return;
  keypad.dataset.bound = 'true';
  keypad.addEventListener('click', (e) => {
    const btn = e.target.closest('.pin-key');
    if (!btn || btn.disabled) return;
    const num = btn.dataset.num;
    const action = btn.dataset.action;
    if (num !== undefined) handlePinKey(num);
    else if (action) handlePinKey(action);
  });
}

function openPinModal() {
  document.getElementById('oldPin').value = '';
  document.getElementById('newPin').value = '';
  document.getElementById('confirmPin').value = '';
  document.getElementById('pinModalOverlay').classList.add('active');
}

function closePinModal() {
  const el = document.getElementById('pinModalOverlay');
  if (el) el.classList.remove('active');
}

function confirmPinChange() {
  const btn = document.getElementById('btnConfirmPinModal');
  const oldP = document.getElementById('oldPin').value.trim();
  const newP = document.getElementById('newPin').value.trim();
  const confP = document.getElementById('confirmPin').value.trim();
  if (oldP !== currentPin) { showToast('PIN actual incorrecto', 'error'); return; }
  if (!/^\d{4}$/.test(newP)) { showToast('El nuevo PIN debe tener 4 dígitos', 'error'); return; }
  if (newP !== confP) { showToast('Los PIN no coinciden', 'error'); return; }
  withLoading(btn, () => {
    currentPin = newP;
    profiles[activeProfileId].pin = newP;
    saveProfiles();
    closePinModal();
    showToast('PIN cambiado con éxito', 'success');
  });
}

/* ============================================================
   META
   ============================================================ */
function openGoalModal() {
  document.getElementById('goalInput').value = state.goal || '';
  document.getElementById('goalModalOverlay').classList.add('active');
}

function closeGoalModal() {
  const el = document.getElementById('goalModalOverlay');
  if (el) el.classList.remove('active');
}

function confirmGoal() {
  const btn = document.getElementById('btnConfirmGoalModal');
  const v = Number(document.getElementById('goalInput').value);
  if (!v || v <= 0) { showToast('Ingresa un monto válido', 'error'); return; }
  withLoading(btn, () => {
    state.goal = Math.round(v);
    saveState();
    render();
    closeGoalModal();
    showToast('Meta guardada con éxito', 'success');
  });
}

/* ============================================================
   PERFILES
   ============================================================ */
function openProfilesModal() {
  renderProfilesList();
  document.getElementById('profilesModalOverlay').classList.add('active');
}

function closeProfilesModal() {
  const el = document.getElementById('profilesModalOverlay');
  if (el) el.classList.remove('active');
}

function renderProfilesList() {
  const list = document.getElementById('profilesList');
  if (!list) return;
  list.innerHTML = '';
  Object.entries(profiles).forEach(([id, p]) => {
    const row = document.createElement('div');
    row.className = 'profile-item' + (id === activeProfileId ? ' active' : '');
    row.innerHTML = `
      <div class="profile-name">${p.name}${id === activeProfileId ? ' ✓' : ''}</div>
      <div class="profile-actions">
        ${id !== activeProfileId ? `<button class="btn tiny secondary" data-switch="${id}">Cambiar</button>` : ''}
        ${id !== 'principal' ? `<button class="btn tiny danger" data-delete="${id}">🗑️</button>` : ''}
      </div>
    `;
    list.appendChild(row);
  });
  list.querySelectorAll('[data-switch]').forEach(b => {
    b.addEventListener('click', () => {
      activeProfileId = b.dataset.switch;
      localStorage.setItem(ACTIVE_PROFILE_KEY, activeProfileId);
      loadState();
      closeProfilesModal();
      render();
      showToast(`Perfil cambiado a ${profiles[activeProfileId].name}`, 'success');
    });
  });
  list.querySelectorAll('[data-delete]').forEach(b => {
    b.addEventListener('click', () => {
      if (!confirm(`¿Eliminar perfil "${profiles[b.dataset.delete].name}"? Se perderán sus datos.`)) return;
      delete profiles[b.dataset.delete];
      localStorage.removeItem(STORAGE_KEY_PREFIX + b.dataset.delete);
      saveProfiles();
      renderProfilesList();
      showToast('Perfil eliminado', 'success');
    });
  });
}

function addProfile() {
  const btn = document.getElementById('btnAddProfile');
  const name = document.getElementById('newProfileName').value.trim();
  const pin = document.getElementById('newProfilePin').value.trim();
  if (!name) { showToast('Ingresa un nombre', 'error'); return; }
  if (!/^\d{4}$/.test(pin)) { showToast('El PIN debe tener 4 dígitos', 'error'); return; }
  withLoading(btn, () => {
    const id = 'p_' + Date.now();
    profiles[id] = { name, pin };
    saveProfiles();
    document.getElementById('newProfileName').value = '';
    document.getElementById('newProfilePin').value = '';
    renderProfilesList();
    showToast(`Perfil "${name}" creado`, 'success');
  });
}

/* ============================================================
   EXPORTAR / IMPORTAR
   ============================================================ */
function exportData() {
  const data = { version: 2, exportDate: new Date().toISOString(), deposits: state.deposits, trash: state.trash, goal: state.goal };
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `ahorro-respaldo-${new Date().toISOString().slice(0, 10)}.json`;
  a.click();
  URL.revokeObjectURL(url);
  showToast('Respaldo descargado', 'success');
}

function importData(file) {
  const reader = new FileReader();
  reader.onload = (e) => {
    try {
      const data = JSON.parse(e.target.result);
      if (!data || !Array.isArray(data.deposits)) { showToast('Archivo inválido', 'error'); return; }
      if (!confirm('¿Reemplazar todos los datos actuales con el respaldo?')) return;
      state.deposits = data.deposits;
      state.trash = data.trash || [];
      state.goal = data.goal || 0;
      saveState();
      render();
      showToast('Respaldo importado con éxito', 'success');
    } catch { showToast('Error al leer el archivo', 'error'); }
  };
  reader.readAsText(file);
}

function exportPDF() {
  const total = getBalance();
  let html = `<html><head><title>Reporte de Ahorro</title><style>body{font-family:Arial;padding:30px;color:#2d0a4e;}h1{color:#8b2fc9;}h2{color:#d946a8;margin-top:24px;}table{width:100%;border-collapse:collapse;margin-top:12px;}th,td{padding:8px;border-bottom:1px solid #ddd;font-size:13px;}th{background:#f5e6ff;color:#5b1a8a;}.total{font-size:20px;font-weight:bold;color:#d946a8;margin-top:16px;}.deposit{color:#22a06b;}.withdraw{color:#e53e3e;}</style></head><body><h1>💰 Reporte de Ahorro</h1><p>Generado: ${new Date().toLocaleString('es-ES')}</p><p class="total">Balance total: ${formatMoney(total)}</p>${state.goal ? `<p>Meta: ${formatMoney(state.goal)}</p>` : ''}<h2>Movimientos</h2><table><tr><th>Fecha</th><th>Tipo</th><th>Monto</th><th>Nota</th></tr>`;
  state.deposits.slice().sort((a,b) => a.date.localeCompare(b.date)).forEach(d => {
    html += `<tr><td>${formatDate(d.date)}</td><td class="${d.type}">${d.type === 'deposit' ? '✅ Depósito' : '❌ Extracción'}</td><td class="${d.type}">${d.type === 'deposit' ? '+' : '-'}${formatMoney(d.amount)}</td><td>${d.note || '—'}</td></tr>`;
  });
  html += `</table></body></html>`;
  const blob = new Blob([html], { type: 'text/html' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `reporte-ahorro-${new Date().toISOString().slice(0, 10)}.html`;
  a.click();
  URL.revokeObjectURL(url);
  showToast('Reporte descargado (abrir e imprimir a PDF)', 'success');
}

function exportExcel() {
  let csv = 'Fecha,Tipo,Monto (CUP),Nota\n';
  state.deposits.slice().sort((a,b) => a.date.localeCompare(b.date)).forEach(d => {
    const note = (d.note || '').replace(/"/g, '""');
    csv += `${d.date},${d.type === 'deposit' ? 'Depósito' : 'Extracción'},${d.type === 'deposit' ? '' : '-'}${d.amount},"${note}"\n`;
  });
  const blob = new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `ahorro-${new Date().toISOString().slice(0, 10)}.csv`;
  a.click();
  URL.revokeObjectURL(url);
  showToast('Archivo Excel/CSV descargado', 'success');
}

/* ============================================================
   SIMULADOR
   ============================================================ */
function simulate() {
  const btn = document.getElementById('btnSimulate');
  const initial = Number(document.getElementById('simInitial').value) || 0;
  const monthly = Number(document.getElementById('simMonthly').value) || 0;
  const rate = Number(document.getElementById('simRate').value) || 0;
  const years = Number(document.getElementById('simYears').value) || 1;
  if (initial <= 0 && monthly <= 0) { showToast('Ingresa al menos un monto inicial o aporte mensual', 'error'); return; }
  withLoading(btn, () => {
    const months = years * 12;
    const monthlyRate = rate / 100 / 12;
    let total = initial;
    for (let i = 0; i < months; i++) total = (total + monthly) * (1 + monthlyRate);
    const invested = initial + (monthly * months);
    const interest = total - invested;
    const result = document.getElementById('simResult');
    result.classList.add('show');
    result.innerHTML = `
      <div>💰 <strong>Monto final: ${formatMoney(Math.round(total))}</strong></div>
      <div style="margin-top:8px;">📊 Total invertido: ${formatMoney(invested)}</div>
      <div>✨ Intereses ganados: <strong style="color:#4ade80;">+${formatMoney(Math.round(interest))}</strong></div>
      <div style="margin-top:8px; font-size:12px; color:rgba(255,255,255,0.6);">Plazo: ${years} año${years === 1 ? '' : 's'} (${months} meses) · Tasa: ${rate}% anual</div>
    `;
  });
}

/* ============================================================
   TEMA
   ============================================================ */
function applyTheme() {
  const theme = localStorage.getItem(THEME_KEY) || 'dark';
  document.body.classList.toggle('light-theme', theme === 'light');
  const btn = document.getElementById('themeBtn');
  if (btn) btn.textContent = theme === 'light' ? '☀️' : '🌙';
}

function toggleTheme() {
  const current = localStorage.getItem(THEME_KEY) || 'dark';
  const next = current === 'dark' ? 'light' : 'dark';
  localStorage.setItem(THEME_KEY, next);
  applyTheme();
  renderChart();
  renderTypeChart();
}

/* ============================================================
   NOTIFICACIONES
   ============================================================ */
async function setupNotifications() {
  if (!('Notification' in window)) { showToast('Tu navegador no soporta notificaciones', 'error'); return; }
  const perm = await Notification.requestPermission();
  if (perm === 'granted') {
    localStorage.setItem(NOTIFY_KEY, 'true');
    showToast('Notificaciones activadas', 'success');
    new Notification('💰 Gestor de Ahorro', { body: '¡Notificaciones activadas! Recuerda ahorrar cada día.' });
    scheduleDailyReminder();
  } else showToast('Permiso denegado', 'error');
}

function scheduleDailyReminder() {
  setInterval(() => {
    if (localStorage.getItem(NOTIFY_KEY) !== 'true') return;
    const today = new Date().toISOString().slice(0, 10);
    const savedToday = state.deposits.some(d => d.date === today && d.type === 'deposit');
    if (!savedToday && Notification.permission === 'granted') {
      new Notification('💰 Recordatorio de ahorro', { body: '¡Hoy aún no has ahorrado! Agrega un depósito para mantener tu racha.' });
    }
  }, 60 * 60 * 1000);
}

/* ============================================================
   CIFRADO
   ============================================================ */
function toggleEncryption() {
  const btn = document.getElementById('btnEncrypt');
  if (isEncrypted()) {
    if (!confirm('¿Desactivar el cifrado?')) return;
    withLoading(btn, () => {
      localStorage.setItem(ENCRYPTED_KEY, 'false');
      saveState();
      showToast('Cifrado desactivado', 'success');
    });
  } else {
    if (!confirm('¿Activar el cifrado AES-256 con tu PIN?')) return;
    withLoading(btn, () => {
      localStorage.setItem(ENCRYPTED_KEY, 'true');
      saveState();
      showToast('Cifrado activado. Tus datos están protegidos.', 'success');
    });
  }
}

/* ============================================================
   CLOUD SYNC
   ============================================================ */
function openCloudModal() {
  const input = document.getElementById('googleClientId');
  if (input) input.value = localStorage.getItem('google_client_id') || '';
  document.getElementById('cloudModalOverlay').classList.add('active');
}

function closeCloudModal() {
  const el = document.getElementById('cloudModalOverlay');
  if (el) el.classList.remove('active');
}

async function cloudBackup() {
  const clientId = document.getElementById('googleClientId').value.trim();
  if (!clientId) { showToast('Debes configurar un Client ID de Google primero', 'error'); return; }
  localStorage.setItem('google_client_id', clientId);
  showToast('Configuración guardada', 'info');
  closeCloudModal();
}

/* ============================================================
   SERVICE WORKER (MODO OFFLINE)
   ============================================================ */
function registerServiceWorker() {
  if (!('serviceWorker' in navigator)) return;
  let hadController = !!navigator.serviceWorker.controller;

  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (hadController) {
      // Nueva versión del SW activa -> recargar una vez para aplicar caché nueva
      window.location.reload();
    }
  });

  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js', { updateViaCache: 'none' })
      .then(reg => {
        console.log('Service Worker registrado correctamente');
        reg.update();
      })
      .catch(err => console.warn('Error SW:', err));
  });
}

/* ============================================================
   INICIALIZACIÓN Y EVENTOS
   ============================================================ */
function initApp() {
  loadProfiles();
  loadState();
  applyTheme();
  renderPinDots();
  initPinKeypad();
  registerServiceWorker();

  document.getElementById('btnDeposit')?.addEventListener('click', () => openModal('deposit'));
  document.getElementById('btnWithdraw')?.addEventListener('click', () => openModal('withdraw'));

  document.getElementById('btnCancelModal')?.addEventListener('click', () => {
    withLoading(document.getElementById('btnCancelModal'), closeModal);
  });
  document.getElementById('btnConfirmModal')?.addEventListener('click', confirmModal);
  document.getElementById('modalOverlay')?.addEventListener('click', (e) => {
    if (e.target === e.currentTarget) closeModal();
  });

  document.getElementById('settingsBtn')?.addEventListener('click', openPinModal);
  document.getElementById('btnCancelPinModal')?.addEventListener('click', () => {
    withLoading(document.getElementById('btnCancelPinModal'), closePinModal);
  });
  document.getElementById('btnConfirmPinModal')?.addEventListener('click', confirmPinChange);
  document.getElementById('pinModalOverlay')?.addEventListener('click', (e) => {
    if (e.target === e.currentTarget) closePinModal();
  });

  document.getElementById('btnEditGoal')?.addEventListener('click', openGoalModal);
  document.getElementById('btnCancelGoalModal')?.addEventListener('click', () => {
    withLoading(document.getElementById('btnCancelGoalModal'), closeGoalModal);
  });
  document.getElementById('btnConfirmGoalModal')?.addEventListener('click', confirmGoal);
  document.getElementById('goalModalOverlay')?.addEventListener('click', (e) => {
    if (e.target === e.currentTarget) closeGoalModal();
  });

  document.getElementById('monthsGrid')?.addEventListener('click', (e) => {
    const btn = e.target.closest('.del-btn');
    if (!btn) return;
    const idx = state.deposits.findIndex(d => d.id === btn.dataset.id);
    if (idx === -1) return;
    const [removed] = state.deposits.splice(idx, 1);
    state.trash.push(removed);
    saveState();
    render();
    showToast('Movimiento movido a papelera', 'info');
  });

  document.getElementById('trashList')?.addEventListener('click', (e) => {
    const btn = e.target.closest('.restore-btn');
    if (!btn) return;
    const idx = state.trash.findIndex(t => t.id === btn.dataset.id);
    if (idx === -1) return;
    const [restored] = state.trash.splice(idx, 1);
    state.deposits.push(restored);
    saveState();
    render();
    showToast('Movimiento restaurado', 'success');
  });

  document.getElementById('btnEmptyTrash')?.addEventListener('click', () => {
    if (!confirm('¿Vaciar la papelera? Esto no se puede deshacer.')) return;
    withLoading(document.getElementById('btnEmptyTrash'), () => {
      state.trash = [];
      saveState();
      render();
      showToast('Papelera vaciada', 'success');
    });
  });

  document.getElementById('btnExport')?.addEventListener('click', () => withLoading(document.getElementById('btnExport'), exportData));
  document.getElementById('btnImport')?.addEventListener('click', () => document.getElementById('fileInput').click());
  document.getElementById('fileInput')?.addEventListener('change', (e) => {
    if (e.target.files[0]) importData(e.target.files[0]);
    e.target.value = '';
  });
  document.getElementById('btnExportPDF')?.addEventListener('click', () => withLoading(document.getElementById('btnExportPDF'), exportPDF));
  document.getElementById('btnExportExcel')?.addEventListener('click', () => withLoading(document.getElementById('btnExportExcel'), exportExcel));

  document.getElementById('searchInput')?.addEventListener('input', (e) => {
    currentFilter.search = e.target.value;
    renderMonths();
  });
  document.getElementById('typeFilter')?.addEventListener('change', (e) => {
    currentFilter.type = e.target.value;
    renderMonths();
  });
  document.getElementById('yearFilter')?.addEventListener('change', (e) => {
    currentFilter.year = e.target.value;
    renderMonths();
    renderChart();
  });

  document.getElementById('themeBtn')?.addEventListener('click', toggleTheme);
  document.getElementById('btnSimulate')?.addEventListener('click', simulate);
  document.getElementById('btnQuickDeposit')?.addEventListener('click', quickDeposit);

  document.getElementById('btnNotify')?.addEventListener('click', setupNotifications);
  document.getElementById('btnCloudSync')?.addEventListener('click', openCloudModal);
  document.getElementById('btnCloseCloud')?.addEventListener('click', () => {
    withLoading(document.getElementById('btnCloseCloud'), closeCloudModal);
  });
  document.getElementById('btnCloudBackup')?.addEventListener('click', cloudBackup);
  document.getElementById('cloudModalOverlay')?.addEventListener('click', (e) => {
    if (e.target === e.currentTarget) closeCloudModal();
  });

  document.getElementById('btnProfiles')?.addEventListener('click', openProfilesModal);
  document.getElementById('btnCloseProfiles')?.addEventListener('click', () => {
    withLoading(document.getElementById('btnCloseProfiles'), closeProfilesModal);
  });
  document.getElementById('btnAddProfile')?.addEventListener('click', addProfile);
  document.getElementById('profilesModalOverlay')?.addEventListener('click', (e) => {
    if (e.target === e.currentTarget) closeProfilesModal();
  });

  document.getElementById('btnEncrypt')?.addEventListener('click', toggleEncryption);

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      closeModal(); closePinModal(); closeGoalModal();
      closeProfilesModal(); closeCloudModal();
    }
  });

  console.log('Gestor de Ahorro inicializado correctamente');
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', initApp);
} else {
  initApp();
}
