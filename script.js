/* ============================================================
   GESTOR DE AHORRO V6
   ============================================================ */
const STORAGE_KEY_PREFIX = 'ahorro_data_v2_';
const PROFILES_KEY = 'ahorro_profiles_v2';
const ACTIVE_PROFILE_KEY = 'ahorro_active_profile_v2';
const THEME_KEY = 'ahorro_theme_v2';
const ENCRYPTED_KEY = 'ahorro_encrypted_v2';
const NOTIFY_KEY = 'ahorro_notify_v2';
const SOUND_KEY = 'ahorro_sound_v1';
const VOICE_KEY = 'ahorro_voice_v1';
const DISCREET_KEY = 'ahorro_discreet_v1';
const AUTOLOCK_KEY = 'ahorro_autolock_v1';
const PANIC_PIN_KEY = 'ahorro_panic_pin_v1';
const ACH_SEEN_KEY = 'ahorro_ach_seen_v1';
const RATES_KEY = 'ahorro_rates_v1';
const FONT_KEY = 'ahorro_large_font_v1';
const CONTRAST_KEY = 'ahorro_contrast_v1';

let state = { deposits: [], trash: [], goal: 0, categories: ['General'], debts: [] };
let profiles = {};
let activeProfileId = 'principal';
let currentPin = '9811';
let modalType = 'deposit';
let pinBuffer = '';
let pinAttempts = 0;
let chartInstance = null;
let typeChartInstance = null;
let sobresChartInstance = null;
let currentFilter = { search: '', type: 'all', year: 'all' };
let audioCtx = null;
let compareYear = false;
let panicMode = false;
let autoLockTimer = null;
let pendingAction = null;

const MONTHS = ['Enero','Febrero','Marzo','Abril','Mayo','Junio',
  'Julio','Agosto','Septiembre','Octubre','Noviembre','Diciembre'];

/* ============ SONIDO Y VOZ ============ */
function getAudioCtx() {
  if (!audioCtx) {
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (Ctx) audioCtx = new Ctx();
  }
  if (audioCtx && audioCtx.state === 'suspended') audioCtx.resume();
  return audioCtx;
}
function playTone(freq, offset, dur, type = 'sine', vol = 0.12) {
  const ctx = getAudioCtx(); if (!ctx) return;
  const osc = ctx.createOscillator(), gain = ctx.createGain();
  osc.type = type; osc.frequency.value = freq;
  const now = ctx.currentTime + offset;
  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.exponentialRampToValueAtTime(vol, now + 0.015);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + dur);
  osc.connect(gain); gain.connect(ctx.destination);
  osc.start(now); osc.stop(now + dur + 0.02);
}
function isSoundEnabled() { return localStorage.getItem(SOUND_KEY) !== 'false'; }
function isVoiceEnabled() { return localStorage.getItem(VOICE_KEY) !== 'false'; }
function playButtonSound() { if (isSoundEnabled()) playTone(680, 0, 0.06, 'triangle', 0.08); }
function playDepositSound() {
  if (!isSoundEnabled()) return;
  playTone(523.25, 0, 0.12); playTone(659.25, 0.1, 0.12);
  playTone(783.99, 0.2, 0.18); playTone(1046.5, 0.3, 0.3);
}
function playWithdrawSound() {
  if (!isSoundEnabled()) return;
  playTone(659.25, 0, 0.12, 'triangle'); playTone(523.25, 0.11, 0.14, 'triangle'); playTone(392, 0.23, 0.25, 'triangle');
}
function speakText(text) {
  if (!isVoiceEnabled()) return;
  if (!('speechSynthesis' in window)) return;
  try {
    window.speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(text);
    u.lang = 'es-ES'; u.rate = 1; u.pitch = 1;
    const voices = window.speechSynthesis.getVoices();
    const es = voices.find(v => v.lang.toLowerCase().startsWith('es-cu')) || voices.find(v => v.lang.toLowerCase().startsWith('es'));
    if (es) u.voice = es;
    window.speechSynthesis.speak(u);
  } catch (e) {}
}
function updateSoundButtonsUI() {
  const s = document.getElementById('btnSoundToggle'); if (s) s.textContent = isSoundEnabled() ? 'Activado' : 'Desactivado';
  const v = document.getElementById('btnVoiceToggle'); if (v) v.textContent = isVoiceEnabled() ? 'Activado' : 'Desactivado';
  const d = document.getElementById('btnDiscreetToggle'); if (d) d.textContent = document.body.classList.contains('discreet') ? 'Activado' : 'Desactivado';
  const lf = document.getElementById('btnLargeFont'); if (lf) lf.textContent = document.body.classList.contains('large-font') ? 'Activado' : 'Desactivado';
  const hc = document.getElementById('btnHighContrast'); if (hc) hc.textContent = document.body.classList.contains('high-contrast') ? 'Activado' : 'Desactivado';
}

/* ============ CONFETI ============ */
function launchConfetti() {
  const c = document.getElementById('confettiContainer'); if (!c) return;
  const colors = ['#f8a5d6', '#d946a8', '#8b2fc9', '#4ade80', '#ffd166', '#60a5fa'];
  for (let i = 0; i < 70; i++) {
    const el = document.createElement('div');
    el.className = 'confetti';
    el.style.left = Math.random() * 100 + 'vw';
    el.style.background = colors[Math.floor(Math.random() * colors.length)];
    el.style.animationDelay = (Math.random() * 0.5) + 's';
    el.style.width = (6 + Math.random() * 8) + 'px';
    el.style.height = (6 + Math.random() * 8) + 'px';
    el.style.borderRadius = Math.random() > 0.5 ? '50%' : '2px';
    c.appendChild(el);
    setTimeout(() => el.remove(), 3600);
  }
}

/* ============ UTILIDADES ============ */
function formatMoney(n) { return n.toLocaleString('es-CU') + ' CUP'; }
function formatMoneyShort(n) { return n.toLocaleString('es-CU'); }
function formatDate(iso) {
  const d = new Date(iso + 'T00:00:00');
  return d.toLocaleDateString('es-ES', { day: '2-digit', month: 'short', year: 'numeric' });
}
function getWeekRange(date) {
  const d = new Date(date), day = d.getDay() || 7;
  const start = new Date(d); start.setDate(d.getDate() - day + 1);
  const end = new Date(start); end.setDate(start.getDate() + 6);
  return { start, end };
}
function isEncrypted() { return localStorage.getItem(ENCRYPTED_KEY) === 'true'; }
function encryptData(data, pin) { return (typeof CryptoJS === 'undefined') ? JSON.stringify(data) : CryptoJS.AES.encrypt(JSON.stringify(data), pin).toString(); }
function decryptData(c, pin) {
  if (typeof CryptoJS === 'undefined') { try { return JSON.parse(c); } catch { return null; } }
  try { return JSON.parse(CryptoJS.AES.decrypt(c, pin).toString(CryptoJS.enc.Utf8)); } catch { return null; }
}

/* ============ PERFILES Y ESTADO ============ */
function loadProfiles() {
  try {
    const raw = localStorage.getItem(PROFILES_KEY);
    if (raw) profiles = JSON.parse(raw);
    else { profiles = { principal: { name: 'Principal', pin: '9811' } }; saveProfiles(); }
    activeProfileId = localStorage.getItem(ACTIVE_PROFILE_KEY) || 'principal';
    if (!profiles[activeProfileId]) activeProfileId = 'principal';
  } catch { profiles = { principal: { name: 'Principal', pin: '9811' } }; activeProfileId = 'principal'; }
}
function saveProfiles() { localStorage.setItem(PROFILES_KEY, JSON.stringify(profiles)); }

function loadState() {
  const key = STORAGE_KEY_PREFIX + activeProfileId;
  try {
    const raw = localStorage.getItem(key);
    if (raw) {
      let parsed = null;
      if (isEncrypted()) parsed = decryptData(raw, profiles[activeProfileId]?.pin || currentPin);
      else { try { parsed = JSON.parse(raw); } catch {} }
      if (parsed) {
        state.deposits = parsed.deposits || [];
        state.trash = parsed.trash || [];
        state.goal = parsed.goal || 0;
        state.categories = parsed.categories || ['General'];
        state.debts = parsed.debts || [];
      }
      // Migración: categorías por defecto en depósitos viejos
      state.deposits.forEach(d => { if (!d.category) d.category = 'General'; });
    } else {
      state = { deposits: [], trash: [], goal: 0, categories: ['General'], debts: [] };
    }
    currentPin = profiles[activeProfileId]?.pin || '9811';
  } catch { state = { deposits: [], trash: [], goal: 0, categories: ['General'], debts: [] }; }
}
function saveState() {
  if (panicMode) return;
  const key = STORAGE_KEY_PREFIX + activeProfileId;
  const data = { deposits: state.deposits, trash: state.trash, goal: state.goal, categories: state.categories, debts: state.debts };
  try {
    if (isEncrypted()) {
      localStorage.setItem(key, encryptData(data, profiles[activeProfileId]?.pin || currentPin));
    } else {
      localStorage.setItem(key, JSON.stringify(data));
    }
  } catch (e) {}
}

/* ============ TOASTS ============ */
function showToast(msg, type = 'success') {
  const c = document.getElementById('toastContainer'); if (!c) return;
  const t = document.createElement('div');
  t.className = `toast ${type}`;
  const icon = type === 'success' ? '✅' : type === 'error' ? '❌' : 'ℹ️';
  t.innerHTML = `<span>${icon}</span><span>${msg}</span>`;
  c.appendChild(t);
  setTimeout(() => { t.classList.add('out'); setTimeout(() => t.remove(), 300); }, 2600);
}

/* ============ BILLETES ============ */
const DENOMS = [20000, 10000, 5000, 2000, 1000, 500, 200, 100, 50, 20, 10, 5, 1];
function computeBills(total) {
  let rem = Math.max(0, Math.floor(total));
  const r = {};
  for (const d of DENOMS) { const c = Math.floor(rem / d); if (c > 0) { r[d] = c; rem -= c * d; } }
  return r;
}

/* ============ CÁLCULOS ============ */
function getBalance() { return state.deposits.reduce((a, d) => a + (d.type === 'deposit' ? d.amount : -d.amount), 0); }
function getFilteredDeposits() {
  return state.deposits.filter(d => {
    if (currentFilter.type !== 'all' && d.type !== currentFilter.type) return false;
    if (currentFilter.search) {
      const s = currentFilter.search.toLowerCase();
      if (!((d.note || '').toLowerCase().includes(s) || String(d.amount).includes(s) || d.date.includes(s))) return false;
    }
    if (currentFilter.year !== 'all') {
      if (new Date(d.date + 'T00:00:00').getFullYear() !== Number(currentFilter.year)) return false;
    }
    return true;
  });
}
function getMaxStreak() {
  const dates = [...new Set(state.deposits.filter(d => d.type === 'deposit').map(d => d.date))].sort();
  let max = 0, cur = 0, prev = null;
  dates.forEach(d => {
    const dt = new Date(d + 'T00:00:00');
    if (prev && Math.round((dt - prev) / 86400000) === 1) cur++;
    else cur = 1;
    prev = dt; if (cur > max) max = cur;
  });
  return max;
}
function getCurrentStreak() {
  const dates = [...new Set(state.deposits.filter(d => d.type === 'deposit').map(d => d.date))].sort().reverse();
  if (!dates.length) return 0;
  const today = new Date(); today.setHours(0, 0, 0, 0);
  const last = new Date(dates[0] + 'T00:00:00');
  const diff = Math.floor((today - last) / 86400000);
  if (diff > 1) return 0;
  let streak = 1;
  for (let i = 1; i < dates.length; i++) {
    const d1 = new Date(dates[i - 1] + 'T00:00:00'), d2 = new Date(dates[i] + 'T00:00:00');
    if (Math.round((d1 - d2) / 86400000) === 1) streak++; else break;
  }
  return streak;
}

/* ============ LOGROS ============ */
function computeAchievements() {
  const totalDepositado = state.deposits.filter(d => d.type === 'deposit').reduce((a, d) => a + d.amount, 0);
  const numDepositos = state.deposits.filter(d => d.type === 'deposit').length;
  const balance = getBalance();
  const maxStreak = getMaxStreak();
  const groups = {};
  state.deposits.forEach(d => {
    const dt = new Date(d.date + 'T00:00:00');
    const k = `${dt.getFullYear()}-${dt.getMonth()}`;
    if (!groups[k]) groups[k] = 0;
    groups[k] += d.type === 'deposit' ? d.amount : -d.amount;
  });
  const bestMonth = Math.max(0, ...Object.values(groups));
  const catsUsadas = new Set(state.deposits.map(d => d.category || 'General')).size;

  return [
    { id: 'first_deposit', icon: '💵', title: 'Primer ahorro', desc: 'Hiciste tu primer depósito', ok: numDepositos >= 1 },
    { id: 'ten_deposits', icon: '🔟', title: '10 depósitos', desc: '10 depósitos registrados', ok: numDepositos >= 10 },
    { id: 'fifty_deposits', icon: '5️⃣0️⃣', title: '50 depósitos', desc: '50 depósitos registrados', ok: numDepositos >= 50 },
    { id: 'streak_7', icon: '🔥', title: 'Racha de 7 días', desc: 'Ahorraste 7 días seguidos', ok: maxStreak >= 7 },
    { id: 'streak_30', icon: '🔥🔥', title: 'Racha de 30 días', desc: 'Ahorraste un mes seguido', ok: maxStreak >= 30 },
    { id: 'streak_100', icon: '🏆', title: 'Racha de 100 días', desc: '¡Impresionante constancia!', ok: maxStreak >= 100 },
    { id: 'total_1000', icon: '💰', title: '1,000 CUP', desc: 'Ahorraste 1,000 CUP en total', ok: totalDepositado >= 1000 },
    { id: 'total_5000', icon: '💰💰', title: '5,000 CUP', desc: 'Ahorraste 5,000 CUP en total', ok: totalDepositado >= 5000 },
    { id: 'total_10000', icon: '💎', title: '10,000 CUP', desc: 'Ahorraste 10,000 CUP en total', ok: totalDepositado >= 10000 },
    { id: 'total_50000', icon: '👑', title: '50,000 CUP', desc: '¡Nivel Leyenda!', ok: totalDepositado >= 50000 },
    { id: 'goal_done', icon: '🎯', title: 'Meta cumplida', desc: 'Alcanzaste tu meta de ahorro', ok: state.goal > 0 && balance >= state.goal },
    { id: 'best_month_1000', icon: '🌟', title: 'Mes de 1,000+', desc: 'Mejor mes con 1,000+ CUP', ok: bestMonth >= 1000 },
    { id: 'categories_3', icon: '🗂️', title: 'Organizador', desc: 'Usaste 3+ sobres', ok: catsUsadas >= 3 }
  ];
}
function renderAchievements() {
  const grid = document.getElementById('achievementsGrid'); if (!grid) return;
  const list = computeAchievements();
  const seenKey = ACH_SEEN_KEY + '_' + activeProfileId;
  let seen = [];
  try { seen = JSON.parse(localStorage.getItem(seenKey) || '[]'); } catch {}
  let newOnes = [];
  grid.innerHTML = '';
  list.forEach(a => {
    const card = document.createElement('div');
    card.className = 'achievement' + (a.ok ? '' : ' locked');
    card.innerHTML = `<div class="ach-icon">${a.ok ? a.icon : '🔒'}</div><div class="ach-title">${a.title}</div><div class="ach-desc">${a.desc}</div>`;
    grid.appendChild(card);
    if (a.ok && !seen.includes(a.id)) newOnes.push(a);
  });
  if (newOnes.length) {
    newOnes.forEach(a => seen.push(a.id));
    localStorage.setItem(seenKey, JSON.stringify(seen));
    launchConfetti();
    showToast(`🏅 ¡Nuevo logro desbloqueado: ${newOnes[0].title}!`, 'success');
  }
}

/* ============ CALENDARIO HEATMAP ============ */
function renderHeatmap() {
  const el = document.getElementById('heatmap'); if (!el) return;
  el.innerHTML = '';
  const byDate = {};
  state.deposits.forEach(d => {
    if (d.type === 'deposit') byDate[d.date] = (byDate[d.date] || 0) + d.amount;
  });
  const maxDay = Math.max(1, ...Object.values(byDate));
  const today = new Date(); today.setHours(0, 0, 0, 0);
  // Iniciar 364 días atrás ajustado al domingo
  const start = new Date(today); start.setDate(start.getDate() - 364);
  const startDay = start.getDay();
  start.setDate(start.getDate() - startDay);
  const cells = [];
  for (let i = 0; i < 371; i++) {
    const d = new Date(start); d.setDate(d.getDate() + i);
    const iso = d.toISOString().slice(0, 10);
    const amt = byDate[iso] || 0;
    let lvl = 0;
    if (amt > 0) {
      const ratio = amt / maxDay;
      lvl = ratio > 0.75 ? 4 : ratio > 0.5 ? 3 : ratio > 0.25 ? 2 : 1;
    }
    cells.push({ iso, amt, lvl, future: d > today });
  }
  cells.forEach(c => {
    const cell = document.createElement('div');
    cell.className = 'heatmap-cell' + (c.lvl ? ' l' + c.lvl : '');
    if (c.future) cell.style.opacity = '0.2';
    cell.title = c.amt > 0 ? `${c.iso}: ${formatMoney(c.amt)}` : c.iso;
    el.appendChild(cell);
  });
}

/* ============ SOBRES ============ */
function getSobreTotal(cat) {
  return state.deposits.filter(d => (d.category || 'General') === cat)
    .reduce((a, d) => a + (d.type === 'deposit' ? d.amount : -d.amount), 0);
}
function renderSobres() {
  const grid = document.getElementById('sobresGrid'); if (!grid) return;
  grid.innerHTML = '';
  state.categories.forEach(cat => {
    const total = getSobreTotal(cat);
    const card = document.createElement('div');
    card.className = 'sobre-card';
    card.innerHTML = `
      <div class="sobre-name">📁 ${cat}</div>
      <div class="sobre-total">${formatMoney(total)}</div>
      ${cat !== 'General' ? `<button class="sobre-del" data-cat="${cat}">✕</button>` : ''}
    `;
    grid.appendChild(card);
  });
  grid.querySelectorAll('.sobre-del').forEach(b => {
    b.addEventListener('click', (e) => {
      e.stopPropagation();
      const cat = b.dataset.cat;
      if (!confirm(`¿Eliminar el sobre "${cat}"? Los movimientos pasarán a "General".`)) return;
      state.deposits.forEach(d => { if ((d.category || 'General') === cat) d.category = 'General'; });
      state.categories = state.categories.filter(c => c !== cat);
      saveState(); render();
      showToast('Sobre eliminado', 'success');
    });
  });
  // Gráfico dona
  const canvas = document.getElementById('sobresChart');
  if (!canvas || typeof Chart === 'undefined') return;
  const labels = state.categories;
  const data = labels.map(c => Math.max(0, getSobreTotal(c)));
  const total = data.reduce((a, b) => a + b, 0);
  if (sobresChartInstance) sobresChartInstance.destroy();
  if (total === 0) { sobresChartInstance = null; return; }
  const palette = ['#f8a5d6', '#d946a8', '#8b2fc9', '#c084fc', '#4ade80', '#60a5fa', '#ffd166', '#ff6b6b'];
  sobresChartInstance = new Chart(canvas, {
    type: 'doughnut',
    data: { labels, datasets: [{ data, backgroundColor: palette.slice(0, labels.length), borderColor: '#2d0a4e', borderWidth: 2 }] },
    options: {
      responsive: true, maintainAspectRatio: false,
      plugins: {
        legend: { position: 'bottom', labels: { color: document.body.classList.contains('light-theme') ? '#2d0a4e' : '#fff', font: { family: 'Poppins', size: 11 } } },
        tooltip: { callbacks: { label: (ctx) => `${ctx.label}: ${formatMoney(ctx.parsed)}` } }
      }
    }
  });
}

/* ============ DEUDAS ============ */
function renderDebts() {
  const list = document.getElementById('debtsList'); if (!list) return;
  if (!state.debts.length) { list.innerHTML = '<div class="empty-msg">Sin deudas registradas</div>'; return; }
  list.innerHTML = '';
  state.debts.forEach(d => {
    const pagado = (d.payments || []).reduce((a, p) => a + p, 0);
    const restante = Math.max(0, d.amount - pagado);
    const item = document.createElement('div');
    item.className = 'debt-item' + (d.type === 'medeben' ? ' medeben' : '');
    item.innerHTML = `
      <div class="debt-info">
        <div class="debt-name">${d.type === 'medeben' ? '🟢' : '🔴'} ${d.name}</div>
        <div class="debt-sub">Original: ${formatMoney(d.amount)} · Pagado: ${formatMoney(pagado)}</div>
      </div>
      <div class="debt-amount">${restante > 0 ? formatMoney(restante) : '✅ Saldada'}</div>
      <div class="debt-actions">
        ${restante > 0 ? `<button class="btn tiny" data-pay="${d.id}">💵 Abonar</button>` : ''}
        <button class="btn tiny secondary" data-del="${d.id}">🗑️</button>
      </div>
    `;
    list.appendChild(item);
  });
  list.querySelectorAll('[data-pay]').forEach(b => {
    b.addEventListener('click', () => {
      const d = state.debts.find(x => x.id === b.dataset.pay); if (!d) return;
      const pagado = (d.payments || []).reduce((a, p) => a + p, 0);
      const restante = d.amount - pagado;
      const s = prompt(`¿Cuánto vas a abonar? (restante: ${formatMoney(restante)})`, restante);
      const amt = Number(s);
      if (!amt || amt <= 0) return;
      d.payments = d.payments || [];
      d.payments.push(Math.min(amt, restante));
      saveState(); render();
      showToast('Abono registrado', 'success');
    });
  });
  list.querySelectorAll('[data-del]').forEach(b => {
    b.addEventListener('click', () => {
      if (!confirm('¿Eliminar esta deuda?')) return;
      state.debts = state.debts.filter(x => x.id !== b.dataset.del);
      saveState(); render();
      showToast('Deuda eliminada', 'success');
    });
  });
}

/* ============ RENDER GENERAL ============ */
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
  renderAchievements();
  renderHeatmap();
  renderSobres();
  renderDebts();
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
  // Conversión de moneda
  const sub = document.getElementById('balanceSub');
  if (sub) {
    let rates = {};
    try { rates = JSON.parse(localStorage.getItem(RATES_KEY) || '{}'); } catch {}
    const parts = [];
    if (rates.usd > 0) parts.push(`≈ $${(total / rates.usd).toFixed(2)} USD`);
    if (rates.eur > 0) parts.push(`≈ €${(total / rates.eur).toFixed(2)} EUR`);
    sub.textContent = parts.join(' · ');
  }
}
function renderGoal() {
  const total = getBalance(), goal = state.goal;
  const info = document.getElementById('goalInfo'), fill = document.getElementById('goalProgressFill'), percent = document.getElementById('goalPercent');
  if (!info || !fill || !percent) return;
  if (!goal || goal <= 0) { info.textContent = 'Sin meta definida. ¡Establece una meta para motivarte!'; fill.style.width = '0%'; percent.textContent = '0%'; return; }
  const pct = Math.min(100, (total / goal) * 100);
  info.textContent = `Has ahorrado ${formatMoney(total)} de ${formatMoney(goal)}`;
  fill.style.width = pct + '%'; percent.textContent = pct.toFixed(1) + '%';
  if (pct >= 100) info.textContent = `🎉 ¡Felicidades! Has alcanzado tu meta de ${formatMoney(goal)}`;
}
function renderStats() {
  const groups = {};
  state.deposits.forEach(d => {
    const dt = new Date(d.date + 'T00:00:00');
    const k = `${dt.getFullYear()}-${dt.getMonth()}`;
    if (!groups[k]) groups[k] = 0;
    groups[k] += d.type === 'deposit' ? d.amount : -d.amount;
  });
  const vals = Object.values(groups);
  const avg = vals.length ? vals.reduce((a, b) => a + b, 0) / vals.length : 0;
  const elAvg = document.getElementById('statAvgMonth'); if (elAvg) elAvg.textContent = '$' + formatMoneyShort(Math.round(avg));
  let best = 0, bestKey = null;
  Object.entries(groups).forEach(([k, v]) => { if (v > best) { best = v; bestKey = k; } });
  const elBest = document.getElementById('statBestMonth');
  if (elBest) {
    if (bestKey) { const [y, m] = bestKey.split('-'); elBest.textContent = `${MONTHS[Number(m)]} ${y}`; }
    else elBest.textContent = '—';
  }
  const elStreak = document.getElementById('statStreak'); if (elStreak) elStreak.textContent = `${getCurrentStreak()} día${getCurrentStreak() === 1 ? '' : 's'}`;
  const year = new Date().getFullYear();
  const yearTotal = state.deposits.filter(d => new Date(d.date + 'T00:00:00').getFullYear() === year).reduce((a, d) => a + (d.type === 'deposit' ? d.amount : -d.amount), 0);
  const monthsElapsed = new Date().getMonth() + 1;
  const proj = (yearTotal / monthsElapsed) * 12;
  const elProj = document.getElementById('statProjection'); if (elProj) elProj.textContent = '$' + formatMoneyShort(Math.round(proj));
}
function renderWeekTotal() {
  const { start, end } = getWeekRange(new Date());
  let total = 0;
  state.deposits.forEach(d => {
    const dd = new Date(d.date + 'T00:00:00');
    if (dd >= start && dd <= end) total += d.type === 'deposit' ? d.amount : -d.amount;
  });
  const el = document.getElementById('weekTotal'); if (el) el.textContent = formatMoney(total);
}

/* ============ GRÁFICAS ============ */
function renderChart() {
  const canvas = document.getElementById('evolChart');
  if (!canvas || typeof Chart === 'undefined') return;
  const groups = {};
  state.deposits.forEach(d => {
    const dt = new Date(d.date + 'T00:00:00');
    const k = `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}`;
    if (!groups[k]) groups[k] = 0;
    groups[k] += d.type === 'deposit' ? d.amount : -d.amount;
  });
  let keys = Object.keys(groups).sort();
  if (currentFilter.year !== 'all') keys = keys.filter(k => k.startsWith(currentFilter.year));
  const labels = keys.map(k => { const [y, m] = k.split('-'); return `${MONTHS[Number(m) - 1].slice(0, 3)} ${y.slice(2)}`; });
  const data = keys.map(k => groups[k]);
  const datasets = [{
    label: 'Ahorro mensual (CUP)', data, borderColor: '#f8a5d6', backgroundColor: 'rgba(248,165,214,0.2)',
    tension: 0.35, fill: true, pointBackgroundColor: '#d946a8', pointBorderColor: '#fff',
    pointRadius: 4, pointHoverRadius: 6, borderWidth: 2.5
  }];
  if (compareYear) {
    let prevKeys = Object.keys(groups).sort();
    const year = currentFilter.year === 'all' ? new Date().getFullYear() : Number(currentFilter.year);
    prevKeys = prevKeys.filter(k => k.startsWith(String(year - 1)));
    const prevData = prevKeys.map(k => groups[k]);
    datasets.push({
      label: `Año ${year - 1}`, data: prevData, borderColor: '#60a5fa', backgroundColor: 'rgba(96,165,250,0.1)',
      tension: 0.35, fill: false, pointBackgroundColor: '#60a5fa', pointRadius: 3, borderWidth: 2, borderDash: [5, 5]
    });
  }
  if (chartInstance) chartInstance.destroy();
  const isLight = document.body.classList.contains('light-theme');
  const textColor = isLight ? '#2d0a4e' : '#fff';
  const gridColor = isLight ? 'rgba(139,47,201,0.15)' : 'rgba(255,255,255,0.1)';
  chartInstance = new Chart(canvas, {
    type: 'line',
    data: { labels, datasets },
    options: {
      responsive: true, maintainAspectRatio: false,
      layout: { padding: { top: 8, right: 12, bottom: 4, left: 4 } },
      plugins: {
        legend: { labels: { color: textColor, font: { family: 'Poppins', size: 12 }, boxWidth: 12 } },
        tooltip: { backgroundColor: 'rgba(45,10,78,0.95)', titleColor: '#f8a5d6', bodyColor: '#fff', borderColor: '#f8a5d6', borderWidth: 1, padding: 10, callbacks: { label: (ctx) => formatMoney(ctx.parsed.y) } }
      },
      scales: {
        x: { ticks: { color: textColor, font: { family: 'Poppins', size: 10 }, maxRotation: 45 }, grid: { color: gridColor, drawBorder: false } },
        y: { ticks: { color: textColor, font: { family: 'Poppins', size: 10 }, callback: (v) => v.toLocaleString('es-CU') }, grid: { color: gridColor, drawBorder: false } }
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
    const k = `${dt.getFullYear()}-${dt.getMonth()}`;
    if (!groups[k]) groups[k] = { deposit: 0, withdraw: 0 };
    groups[k][d.type] += d.amount;
  });
  const keys = Object.keys(groups).sort();
  const labels = keys.map(k => { const [y, m] = k.split('-'); return `${MONTHS[Number(m)].slice(0, 3)} ${y.slice(2)}`; });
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
      responsive: true, maintainAspectRatio: false,
      layout: { padding: { top: 8, right: 12, bottom: 4, left: 4 } },
      plugins: {
        legend: { labels: { color: textColor, font: { family: 'Poppins', size: 12 }, boxWidth: 12 } },
        tooltip: { backgroundColor: 'rgba(45,10,78,0.95)', titleColor: '#f8a5d6', bodyColor: '#fff', borderColor: '#f8a5d6', borderWidth: 1, padding: 10, callbacks: { label: (ctx) => `${ctx.dataset.label}: ${formatMoney(ctx.parsed.y)}` } }
      },
      scales: {
        x: { ticks: { color: textColor, font: { family: 'Poppins', size: 10 }, maxRotation: 45 }, grid: { color: gridColor, drawBorder: false } },
        y: { ticks: { color: textColor, font: { family: 'Poppins', size: 10 }, callback: (v) => v.toLocaleString('es-CU') }, grid: { color: gridColor, drawBorder: false } }
      }
    }
  });
}

/* ============ MESES ============ */
function renderMonths() {
  const grid = document.getElementById('monthsGrid'); if (!grid) return;
  grid.innerHTML = '';
  const filtered = getFilteredDeposits();
  const groups = {};
  filtered.forEach(d => {
    const dt = new Date(d.date + 'T00:00:00');
    const k = `${dt.getFullYear()}-${dt.getMonth()}`;
    if (!groups[k]) groups[k] = { year: dt.getFullYear(), month: dt.getMonth(), items: [] };
    groups[k].items.push(d);
  });
  let years = new Set(filtered.map(d => new Date(d.date + 'T00:00:00').getFullYear()));
  if (currentFilter.year !== 'all') years = new Set([Number(currentFilter.year)]);
  if (years.size === 0) years.add(new Date().getFullYear());
  [...years].sort().forEach(y => {
    for (let m = 0; m < 12; m++) {
      const key = `${y}-${m}`;
      const items = groups[key]?.items || [];
      items.sort((a, b) => a.date.localeCompare(b.date));
      const total = items.reduce((a, d) => a + (d.type === 'deposit' ? d.amount : -d.amount), 0);
      renderMonthCard(grid, y, m, items, total);
    }
  });
}
function renderMonthCard(grid, year, month, items, total) {
  const card = document.createElement('div'); card.className = 'month-card';
  const header = document.createElement('div'); header.className = 'month-header';
  header.innerHTML = `<div class="month-name">${MONTHS[month]} ${year}</div><div class="month-total">${formatMoney(total)}</div>`;
  card.appendChild(header);
  const dd = document.createElement('div'); dd.className = 'month-deposits';
  if (!items.length) dd.innerHTML = '<div class="empty-msg">Sin movimientos</div>';
  else items.forEach(it => {
    const row = document.createElement('div'); row.className = `deposit-item ${it.type}`;
    const icon = it.type === 'deposit' ? '✅' : '❌';
    row.innerHTML = `
      <div class="info"><span class="icon">${icon}</span>
        <div>
          <div class="amount">${it.type === 'deposit' ? '+' : '-'}${formatMoney(it.amount)}</div>
          <div class="date">${formatDate(it.date)}${it.note ? ' · ' + it.note : ''}${it.category && it.category !== 'General' ? ' · 📁 ' + it.category : ''}</div>
        </div>
      </div>
      <button class="del-btn" data-id="${it.id}" title="Mover a papelera">✕</button>`;
    dd.appendChild(row);
  });
  card.appendChild(dd); grid.appendChild(card);
}

/* ============ BILLETES ============ */
function renderCurrentBills() {
  const grid = document.getElementById('currentBillsGrid'); if (!grid) return;
  grid.innerHTML = '';
  const bills = computeBills(getBalance());
  [20000, 10000, 5000, 2000, 1000, 500, 200, 100].forEach(d => {
    const count = bills[d] || 0;
    const item = document.createElement('div');
    item.className = 'bill-item' + (count > 0 ? ' active' : '');
    item.innerHTML = `<span class="denom">$${d.toLocaleString('es-CU')}</span><span class="count">×${count}</span>`;
    grid.appendChild(item);
  });
  [50, 20, 10, 5, 1].forEach(d => {
    const count = bills[d] || 0;
    if (count > 0) {
      const item = document.createElement('div'); item.className = 'bill-item active';
      item.innerHTML = `<span class="denom">$${d}</span><span class="count">×${count}</span>`;
      grid.appendChild(item);
    }
  });
}
function renderEditableBills() {
  const grid = document.getElementById('billsGrid'); if (!grid) return;
  grid.innerHTML = '';
  [20000, 10000, 5000, 2000, 1000, 500, 200, 100].forEach(d => {
    const item = document.createElement('div'); item.className = 'bill-item';
    item.innerHTML = `<span class="denom">$${d.toLocaleString('es-CU')}</span><input type="number" class="bill-input" data-denom="${d}" value="0" min="0" step="1" placeholder="0">`;
    grid.appendChild(item);
  });
  updateBillTotal(); attachBillInputEvents();
}
function updateBillTotal() {
  const grid = document.getElementById('billsGrid'), valEl = document.getElementById('billTotalValue');
  if (!grid || !valEl) return;
  let sum = 0;
  grid.querySelectorAll('.bill-input').forEach(i => sum += Number(i.value || 0) * Number(i.dataset.denom));
  valEl.textContent = formatMoney(sum);
  grid.querySelectorAll('.bill-item').forEach(it => {
    const i = it.querySelector('.bill-input');
    if (i) it.classList.toggle('active', Number(i.value || 0) > 0);
  });
}
function attachBillInputEvents() {
  const grid = document.getElementById('billsGrid'); if (!grid) return;
  grid.querySelectorAll('.bill-input').forEach(i => {
    if (i.dataset.bound === 'true') return;
    i.dataset.bound = 'true';
    i.addEventListener('input', updateBillTotal);
  });
}
function getBillsTotal() {
  const grid = document.getElementById('billsGrid'); if (!grid) return 0;
  let s = 0; grid.querySelectorAll('.bill-input').forEach(i => s += Number(i.value || 0) * Number(i.dataset.denom));
  return s;
}
function quickDeposit() {
  const btn = document.getElementById('btnQuickDeposit');
  const total = getBillsTotal();
  if (total < 300) { showToast('El total en billetes debe ser al menos 300 CUP', 'error'); return; }
  withLoading(btn, () => {
    state.deposits.push({ id: Date.now() + '-' + Math.random().toString(36).slice(2, 7), type: 'deposit', amount: Math.round(total), date: new Date().toISOString().slice(0, 10), note: 'Depósito rápido por billetes', category: 'General' });
    saveState(); render();
    const grid = document.getElementById('billsGrid'); if (grid) grid.querySelectorAll('.bill-input').forEach(i => i.value = 0);
    updateBillTotal();
    playDepositSound(); speakText('Su depósito ha llegado con éxito');
    showToast(`¡Depósito de ${formatMoney(total)} realizado con éxito!`, 'success');
    launchConfetti();
  });
}

/* ============ PAPELERA ============ */
function renderTrash() {
  const s = document.getElementById('trashSection'), l = document.getElementById('trashList'), c = document.getElementById('trashCount');
  if (!s || !l || !c) return;
  c.textContent = state.trash.length;
  if (!state.trash.length) { s.style.display = 'none'; return; }
  s.style.display = 'block'; l.innerHTML = '';
  state.trash.slice().reverse().forEach(t => {
    const row = document.createElement('div'); row.className = 'trash-item';
    const icon = t.type === 'deposit' ? '✅' : '❌';
    row.innerHTML = `<div>${icon} ${t.type === 'deposit' ? '+' : '-'}${formatMoney(t.amount)} <span style="color:rgba(255,255,255,0.5);font-size:11px;margin-left:6px;">${formatDate(t.date)}</span></div>
      <button class="restore-btn" data-id="${t.id}">↩️ Restaurar</button>`;
    l.appendChild(row);
  });
}
function updateYearFilter() {
  const sel = document.getElementById('yearFilter'); if (!sel) return;
  const cur = sel.value;
  const years = [...new Set(state.deposits.map(d => new Date(d.date + 'T00:00:00').getFullYear()))].sort();
  sel.innerHTML = '<option value="all">Todos los años</option>';
  years.forEach(y => { const o = document.createElement('option'); o.value = y; o.textContent = y; sel.appendChild(o); });
  if ([...sel.options].some(o => o.value === cur)) sel.value = cur;
}

/* ============ MODALES ============ */
function openModal(type) {
  modalType = type;
  const title = document.getElementById('modalTitle'), sub = document.getElementById('modalSub');
  if (type === 'deposit') { title.textContent = '➕ Nuevo Depósito'; sub.textContent = 'Ingresa el monto y la fecha (mínimo 300 CUP)'; }
  else { title.textContent = '➖ Nueva Extracción'; sub.textContent = 'Ingresa el monto y la fecha (mínimo 300 CUP)'; }
  document.getElementById('inputAmount').value = '';
  document.getElementById('inputDate').value = new Date().toISOString().slice(0, 10);
  document.getElementById('inputNote').value = '';
  // Poblar categorías
  const sel = document.getElementById('inputCategory');
  if (sel) {
    sel.innerHTML = '';
    state.categories.forEach(c => { const o = document.createElement('option'); o.value = c; o.textContent = c; sel.appendChild(o); });
  }
  const rg = document.getElementById('roundGroup');
  if (rg) rg.style.display = (type === 'deposit') ? 'block' : 'none';
  const roundCb = document.getElementById('inputRound'); if (roundCb) roundCb.checked = false;
  document.getElementById('modalOverlay').classList.add('active');
}
function closeModal() { const e = document.getElementById('modalOverlay'); if (e) e.classList.remove('active'); }
function withLoading(btn, cb) {
  if (!btn || btn.classList.contains('loading')) return;
  btn.classList.add('loading');
  const bar = btn.querySelector('.progress-bar'); if (bar) bar.style.width = '100%';
  setTimeout(() => { btn.classList.remove('loading'); if (bar) bar.style.width = '0%'; cb(); }, 1000);
}
function confirmModal() {
  const btn = document.getElementById('btnConfirmModal');
  let amount = Number(document.getElementById('inputAmount').value.trim());
  const dateStr = document.getElementById('inputDate').value;
  const note = document.getElementById('inputNote').value.trim();
  const category = document.getElementById('inputCategory')?.value || 'General';
  const round = document.getElementById('inputRound')?.checked && modalType === 'deposit';
  if (!amount || amount < 300) { showToast('El monto mínimo es 300 CUP', 'error'); return; }
  if (!dateStr) { showToast('Selecciona una fecha válida', 'error'); return; }
  let finalNote = note || '';
  if (round) {
    const rounded = Math.ceil(amount / 100) * 100;
    const diff = rounded - amount;
    finalNote = (finalNote ? finalNote + ' · ' : '') + `redondeo +${diff}`;
    amount = rounded;
  }
  withLoading(btn, () => {
    state.deposits.push({ id: Date.now() + '-' + Math.random().toString(36).slice(2, 7), type: modalType, amount: Math.round(amount), date: dateStr, note: finalNote, category });
    saveState(); render(); closeModal();
    if (modalType === 'deposit') {
      playDepositSound(); speakText('Su depósito ha llegado con éxito');
      showToast('¡Su depósito ha llegado con éxito!', 'success');
      launchConfetti();
    } else {
      playWithdrawSound(); speakText('Su extracción se ha realizado con éxito');
      showToast('¡Su extracción se ha realizado con éxito!', 'success');
    }
  });
}

/* ============ PANEL CONFIGURACIÓN ============ */
function openSettingsModal() {
  updateSoundButtonsUI(); updateThemeUI();
  const encBtn = document.getElementById('btnEncrypt'); if (encBtn) encBtn.textContent = isEncrypted() ? 'Desactivar' : 'Activar';
  const sel = document.getElementById('autolockSelect'); if (sel) sel.value = localStorage.getItem(AUTOLOCK_KEY) || '0';
  let rates = {}; try { rates = JSON.parse(localStorage.getItem(RATES_KEY) || '{}'); } catch {}
  const ru = document.getElementById('rateUsd'); if (ru) ru.value = rates.usd || '';
  const re = document.getElementById('rateEur'); if (re) re.value = rates.eur || '';
  document.getElementById('settingsModalOverlay').classList.add('active');
}
function closeSettingsModal() { const e = document.getElementById('settingsModalOverlay'); if (e) e.classList.remove('active'); }

/* ============ PIN ============ */
function renderPinDots() {
  document.querySelectorAll('#pinDisplay .pin-dot').forEach((d, i) => d.classList.toggle('filled', i < pinBuffer.length));
}
function updatePinError(m) { const e = document.getElementById('pinError'); if (e) e.textContent = m || ''; }
function handlePinKey(key) {
  if (key === 'clear') { pinBuffer = ''; renderPinDots(); updatePinError(''); return; }
  if (key === 'del') { pinBuffer = pinBuffer.slice(0, -1); renderPinDots(); return; }
  if (pinBuffer.length >= 4) return;
  pinBuffer += key; renderPinDots();
  if (pinBuffer.length === 4) {
    setTimeout(() => {
      const panicPin = localStorage.getItem(PANIC_PIN_KEY);
      const isPanic = panicPin && pinBuffer === panicPin && panicPin !== currentPin;
      if (pinBuffer === currentPin || isPanic) {
        if (isPanic) {
          panicMode = true;
          state = { deposits: [], trash: [], goal: 0, categories: ['General'], debts: [] };
        } else {
          panicMode = false;
        }
        document.getElementById('pinScreen').style.display = 'none';
        document.getElementById('app').style.display = 'block';
        pinBuffer = ''; renderPinDots(); updatePinError('');
        render();
        setupAutoLock();
        if (pendingAction) { const a = pendingAction; pendingAction = null; setTimeout(() => openModal(a), 400); }
      } else {
        pinAttempts++; updatePinError('PIN incorrecto. Intenta de nuevo.');
        pinBuffer = ''; renderPinDots();
        if (pinAttempts >= 5) {
          updatePinError('Demasiados intentos. Espera un momento...');
          document.querySelectorAll('.pin-key').forEach(b => b.disabled = true);
          setTimeout(() => { pinAttempts = 0; updatePinError(''); document.querySelectorAll('.pin-key').forEach(b => b.disabled = false); }, 3000);
        }
      }
    }, 250);
  }
}
function initPinKeypad() {
  const k = document.getElementById('pinKeypad'); if (!k) return;
  if (k.dataset.bound === 'true') return; k.dataset.bound = 'true';
  k.addEventListener('click', (e) => {
    const b = e.target.closest('.pin-key'); if (!b || b.disabled) return;
    playButtonSound();
    if (b.dataset.num !== undefined) handlePinKey(b.dataset.num);
    else if (b.dataset.action) handlePinKey(b.dataset.action);
  });
}
function openPinModal() { document.getElementById('oldPin').value = ''; document.getElementById('newPin').value = ''; document.getElementById('confirmPin').value = ''; document.getElementById('pinModalOverlay').classList.add('active'); }
function closePinModal() { const e = document.getElementById('pinModalOverlay'); if (e) e.classList.remove('active'); }
function confirmPinChange() {
  const btn = document.getElementById('btnConfirmPinModal');
  const o = document.getElementById('oldPin').value.trim(), n = document.getElementById('newPin').value.trim(), c = document.getElementById('confirmPin').value.trim();
  if (o !== currentPin) { showToast('PIN actual incorrecto', 'error'); return; }
  if (!/^\d{4}$/.test(n)) { showToast('El nuevo PIN debe tener 4 dígitos', 'error'); return; }
  if (n !== c) { showToast('Los PIN no coinciden', 'error'); return; }
  withLoading(btn, () => { currentPin = n; profiles[activeProfileId].pin = n; saveProfiles(); closePinModal(); showToast('PIN cambiado con éxito', 'success'); });
}

/* ============ META ============ */
function openGoalModal() { document.getElementById('goalInput').value = state.goal || ''; document.getElementById('goalModalOverlay').classList.add('active'); }
function closeGoalModal() { const e = document.getElementById('goalModalOverlay'); if (e) e.classList.remove('active'); }
function confirmGoal() {
  const btn = document.getElementById('btnConfirmGoalModal');
  const v = Number(document.getElementById('goalInput').value);
  if (!v || v <= 0) { showToast('Ingresa un monto válido', 'error'); return; }
  withLoading(btn, () => { state.goal = Math.round(v); saveState(); render(); closeGoalModal(); showToast('Meta guardada con éxito', 'success'); });
}

/* ============ PERFILES ============ */
function openProfilesModal() { renderProfilesList(); document.getElementById('profilesModalOverlay').classList.add('active'); }
function closeProfilesModal() { const e = document.getElementById('profilesModalOverlay'); if (e) e.classList.remove('active'); }
function renderProfilesList() {
  const list = document.getElementById('profilesList'); if (!list) return;
  list.innerHTML = '';
  Object.entries(profiles).forEach(([id, p]) => {
    const row = document.createElement('div');
    row.className = 'profile-item' + (id === activeProfileId ? ' active' : '');
    row.innerHTML = `<div class="profile-name">${p.name}${id === activeProfileId ? ' ✓' : ''}</div>
      <div class="profile-actions">
        ${id !== activeProfileId ? `<button class="btn tiny secondary" data-switch="${id}">Cambiar</button>` : ''}
        ${id !== 'principal' ? `<button class="btn tiny danger" data-delete="${id}">🗑️</button>` : ''}
      </div>`;
    list.appendChild(row);
  });
  list.querySelectorAll('[data-switch]').forEach(b => b.addEventListener('click', () => {
    activeProfileId = b.dataset.switch; localStorage.setItem(ACTIVE_PROFILE_KEY, activeProfileId);
    loadState(); closeProfilesModal(); render(); showToast(`Perfil cambiado a ${profiles[activeProfileId].name}`, 'success');
  }));
  list.querySelectorAll('[data-delete]').forEach(b => b.addEventListener('click', () => {
    if (!confirm(`¿Eliminar perfil "${profiles[b.dataset.delete].name}"?`)) return;
    delete profiles[b.dataset.delete]; localStorage.removeItem(STORAGE_KEY_PREFIX + b.dataset.delete);
    saveProfiles(); renderProfilesList(); showToast('Perfil eliminado', 'success');
  }));
}
function addProfile() {
  const btn = document.getElementById('btnAddProfile');
  const name = document.getElementById('newProfileName').value.trim();
  const pin = document.getElementById('newProfilePin').value.trim();
  if (!name) { showToast('Ingresa un nombre', 'error'); return; }
  if (!/^\d{4}$/.test(pin)) { showToast('El PIN debe tener 4 dígitos', 'error'); return; }
  withLoading(btn, () => {
    const id = 'p_' + Date.now();
    profiles[id] = { name, pin }; saveProfiles();
    document.getElementById('newProfileName').value = ''; document.getElementById('newProfilePin').value = '';
    renderProfilesList(); showToast(`Perfil "${name}" creado`, 'success');
  });
}

/* ============ EXPORTAR / IMPORTAR ============ */
function exportData() {
  const data = { version: 3, exportDate: new Date().toISOString(), deposits: state.deposits, trash: state.trash, goal: state.goal, categories: state.categories, debts: state.debts };
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a'); a.href = url;
  a.download = `ahorro-respaldo-${new Date().toISOString().slice(0, 10)}.json`;
  a.click(); URL.revokeObjectURL(url); showToast('Respaldo descargado', 'success');
}
function importData(file) {
  const r = new FileReader();
  r.onload = (e) => {
    try {
      const data = JSON.parse(e.target.result);
      if (!data || !Array.isArray(data.deposits)) { showToast('Archivo inválido', 'error'); return; }
      if (!confirm('¿Reemplazar todos los datos actuales con el respaldo?')) return;
      state.deposits = data.deposits;
      state.trash = data.trash || [];
      state.goal = data.goal || 0;
      state.categories = data.categories || ['General'];
      state.debts = data.debts || [];
      saveState(); render(); showToast('Respaldo importado con éxito', 'success');
    } catch { showToast('Error al leer el archivo', 'error'); }
  };
  r.readAsText(file);
}
function exportPDF() {
  const total = getBalance();
  let html = `<html><head><title>Reporte de Ahorro</title><style>body{font-family:Arial;padding:30px;color:#2d0a4e;}h1{color:#8b2fc9;}h2{color:#d946a8;margin-top:24px;}table{width:100%;border-collapse:collapse;margin-top:12px;}th,td{padding:8px;border-bottom:1px solid #ddd;font-size:13px;}th{background:#f5e6ff;color:#5b1a8a;}.total{font-size:20px;font-weight:bold;color:#d946a8;margin-top:16px;}.deposit{color:#22a06b;}.withdraw{color:#e53e3e;}</style></head><body><h1>💰 Reporte de Ahorro</h1><p>Generado: ${new Date().toLocaleString('es-ES')}</p><p class="total">Balance total: ${formatMoney(total)}</p>${state.goal ? `<p>Meta: ${formatMoney(state.goal)}</p>` : ''}<h2>Movimientos</h2><table><tr><th>Fecha</th><th>Tipo</th><th>Categoría</th><th>Monto</th><th>Nota</th></tr>`;
  state.deposits.slice().sort((a, b) => a.date.localeCompare(b.date)).forEach(d => {
    html += `<tr><td>${formatDate(d.date)}</td><td class="${d.type}">${d.type === 'deposit' ? '✅ Depósito' : '❌ Extracción'}</td><td>${d.category || 'General'}</td><td class="${d.type}">${d.type === 'deposit' ? '+' : '-'}${formatMoney(d.amount)}</td><td>${d.note || '—'}</td></tr>`;
  });
  html += `</table></body></html>`;
  const blob = new Blob([html], { type: 'text/html' }); const url = URL.createObjectURL(blob);
  const a = document.createElement('a'); a.href = url;
  a.download = `reporte-ahorro-${new Date().toISOString().slice(0, 10)}.html`;
  a.click(); URL.revokeObjectURL(url); showToast('Reporte descargado', 'success');
}
function exportExcel() {
  let csv = 'Fecha,Tipo,Categoría,Monto (CUP),Nota\n';
  state.deposits.slice().sort((a, b) => a.date.localeCompare(b.date)).forEach(d => {
    const note = (d.note || '').replace(/"/g, '""');
    csv += `${d.date},${d.type === 'deposit' ? 'Depósito' : 'Extracción'},${d.category || 'General'},${d.type === 'deposit' ? '' : '-'}${d.amount},"${note}"\n`;
  });
  const blob = new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a'); a.href = url; a.download = `ahorro-${new Date().toISOString().slice(0, 10)}.csv`;
  a.click(); URL.revokeObjectURL(url); showToast('Archivo Excel/CSV descargado', 'success');
}

/* ============ SIMULADOR ============ */
function simulate() {
  const btn = document.getElementById('btnSimulate');
  const initial = Number(document.getElementById('simInitial').value) || 0;
  const monthly = Number(document.getElementById('simMonthly').value) || 0;
  const rate = Number(document.getElementById('simRate').value) || 0;
  const years = Number(document.getElementById('simYears').value) || 1;
  if (initial <= 0 && monthly <= 0) { showToast('Ingresa un monto inicial o aporte mensual', 'error'); return; }
  withLoading(btn, () => {
    const months = years * 12, mr = rate / 100 / 12;
    let total = initial; for (let i = 0; i < months; i++) total = (total + monthly) * (1 + mr);
    const invested = initial + (monthly * months), interest = total - invested;
    const r = document.getElementById('simResult'); r.classList.add('show');
    r.innerHTML = `<div>💰 <strong>Monto final: ${formatMoney(Math.round(total))}</strong></div>
      <div style="margin-top:8px;">📊 Total invertido: ${formatMoney(invested)}</div>
      <div>✨ Intereses ganados: <strong style="color:#4ade80;">+${formatMoney(Math.round(interest))}</strong></div>
      <div style="margin-top:8px;font-size:12px;color:rgba(255,255,255,0.6);">Plazo: ${years} año${years === 1 ? '' : 's'} (${months} meses) · Tasa: ${rate}% anual</div>`;
  });
}

/* ============ TEMA / DISCREET / FONT / CONTRAST ============ */
function applyTheme() {
  const t = localStorage.getItem(THEME_KEY) || 'dark';
  document.body.classList.toggle('light-theme', t === 'light');
  updateThemeUI();
  document.body.classList.toggle('discreet', localStorage.getItem(DISCREET_KEY) === 'true');
  document.body.classList.toggle('large-font', localStorage.getItem(FONT_KEY) === 'true');
  document.body.classList.toggle('high-contrast', localStorage.getItem(CONTRAST_KEY) === 'true');
}
function updateThemeUI() {
  const t = localStorage.getItem(THEME_KEY) || 'dark';
  const d = document.getElementById('themeStatusDesc');
  if (d) d.textContent = `Tema actual: ${t === 'light' ? 'Claro ☀️' : 'Oscuro 🌙'}`;
}
function toggleTheme() {
  const c = localStorage.getItem(THEME_KEY) || 'dark';
  localStorage.setItem(THEME_KEY, c === 'dark' ? 'light' : 'dark');
  applyTheme(); renderChart(); renderTypeChart(); renderSobres(); updateSoundButtonsUI();
}

/* ============ AUTO-BLOQUEO ============ */
function setupAutoLock() {
  const mins = Number(localStorage.getItem(AUTOLOCK_KEY) || '0');
  if (autoLockTimer) clearTimeout(autoLockTimer);
  if (!mins) return;
  const reset = () => {
    if (autoLockTimer) clearTimeout(autoLockTimer);
    autoLockTimer = setTimeout(() => {
      document.getElementById('app').style.display = 'none';
      document.getElementById('pinScreen').style.display = 'flex';
      pinBuffer = ''; renderPinDots();
      closeSettingsModal(); closeModal();
    }, mins * 60 * 1000);
  };
  ['click','keydown','mousemove','touchstart'].forEach(ev => document.addEventListener(ev, reset, { passive: true }));
  reset();
}

/* ============ NOTIFICACIONES ============ */
async function setupNotifications() {
  if (!('Notification' in window)) { showToast('Tu navegador no soporta notificaciones', 'error'); return; }
  const p = await Notification.requestPermission();
  if (p === 'granted') {
    localStorage.setItem(NOTIFY_KEY, 'true'); showToast('Notificaciones activadas', 'success');
    new Notification('💰 Gestor de Ahorro', { body: '¡Notificaciones activadas!' });
    scheduleDailyReminder();
  } else showToast('Permiso denegado', 'error');
}
function scheduleDailyReminder() {
  setInterval(() => {
    if (localStorage.getItem(NOTIFY_KEY) !== 'true') return;
    if (Notification.permission !== 'granted') return;
    const today = new Date().toISOString().slice(0, 10);
    const savedToday = state.deposits.some(d => d.date === today && d.type === 'deposit');
    const hour = new Date().getHours();
    if (!savedToday && hour >= 20) {
      const streak = getCurrentStreak();
      if (streak > 0) new Notification('🔥 Racha en peligro', { body: `¡Te quedan horas para no perder tu racha de ${streak} días!` });
      else new Notification('💰 Recordatorio', { body: '¡Hoy aún no has ahorrado!' });
    }
  }, 60 * 60 * 1000);
}

/* ============ CIFRADO ============ */
function toggleEncryption() {
  const btn = document.getElementById('btnEncrypt');
  if (isEncrypted()) {
    if (!confirm('¿Desactivar el cifrado?')) return;
    withLoading(btn, () => { localStorage.setItem(ENCRYPTED_KEY, 'false'); saveState(); btn.textContent = 'Activar'; showToast('Cifrado desactivado', 'success'); });
  } else {
    if (!confirm('¿Activar el cifrado AES-256 con tu PIN?')) return;
    withLoading(btn, () => { localStorage.setItem(ENCRYPTED_KEY, 'true'); saveState(); btn.textContent = 'Desactivar'; showToast('Cifrado activado', 'success'); });
  }
}

/* ============ CLOUD (resumen) ============ */
function openCloudModal() {
  document.getElementById('googleClientId').value = localStorage.getItem('cloud_google_id') || '';
  document.getElementById('dropboxToken').value = localStorage.getItem('cloud_dropbox_token') || '';
  document.getElementById('onedriveClientId').value = localStorage.getItem('cloud_onedrive_id') || '';
  document.getElementById('webdavUrl').value = localStorage.getItem('cloud_webdav_url') || '';
  document.getElementById('webdavUser').value = localStorage.getItem('cloud_webdav_user') || '';
  document.getElementById('webdavPass').value = localStorage.getItem('cloud_webdav_pass') || '';
  document.getElementById('gistToken').value = localStorage.getItem('cloud_gist_token') || '';
  document.getElementById('gistId').value = localStorage.getItem('cloud_gist_id') || '';
  document.getElementById('customUrl').value = localStorage.getItem('cloud_custom_url') || '';
  document.getElementById('customToken').value = localStorage.getItem('cloud_custom_token') || '';
  const sp = localStorage.getItem('cloud_provider') || 'google_drive';
  const sel = document.getElementById('cloudProvider'); if (sel) sel.value = sp;
  updateCloudFieldsVisibility();
  document.getElementById('cloudModalOverlay').classList.add('active');
}
function closeCloudModal() { const e = document.getElementById('cloudModalOverlay'); if (e) e.classList.remove('active'); }
function updateCloudFieldsVisibility() {
  const v = document.getElementById('cloudProvider')?.value || 'google_drive';
  const map = { google_drive: 'cloudFieldsGoogle', dropbox: 'cloudFieldsDropbox', onedrive: 'cloudFieldsOneDrive', webdav: 'cloudFieldsWebdav', github_gist: 'cloudFieldsGist', custom_url: 'cloudFieldsCustom' };
  Object.values(map).forEach(id => { const el = document.getElementById(id); if (el) el.style.display = 'none'; });
  const act = document.getElementById(map[v]); if (act) act.style.display = 'block';
}
function saveCloudConfig() {
  const p = document.getElementById('cloudProvider').value;
  localStorage.setItem('cloud_provider', p);
  localStorage.setItem('cloud_google_id', document.getElementById('googleClientId').value.trim());
  localStorage.setItem('cloud_dropbox_token', document.getElementById('dropboxToken').value.trim());
  localStorage.setItem('cloud_onedrive_id', document.getElementById('onedriveClientId').value.trim());
  localStorage.setItem('cloud_webdav_url', document.getElementById('webdavUrl').value.trim());
  localStorage.setItem('cloud_webdav_user', document.getElementById('webdavUser').value.trim());
  localStorage.setItem('cloud_webdav_pass', document.getElementById('webdavPass').value);
  localStorage.setItem('cloud_gist_token', document.getElementById('gistToken').value.trim());
  localStorage.setItem('cloud_gist_id', document.getElementById('gistId').value.trim());
  localStorage.setItem('cloud_custom_url', document.getElementById('customUrl').value.trim());
  localStorage.setItem('cloud_custom_token', document.getElementById('customToken').value.trim());
  return p;
}
async function cloudBackup() {
  const btn = document.getElementById('btnCloudBackup');
  const provider = saveCloudConfig();
  const payload = JSON.stringify({ version: 3, exportDate: new Date().toISOString(), deposits: state.deposits, trash: state.trash, goal: state.goal, categories: state.categories, debts: state.debts }, null, 2);
  withLoading(btn, async () => {
    try {
      if (provider === 'github_gist') {
        const token = document.getElementById('gistToken').value.trim();
        const gistId = document.getElementById('gistId').value.trim();
        if (!token) { showToast('Ingresa tu token de GitHub Gist', 'error'); return; }
        const filename = `ahorro-respaldo-${activeProfileId}.json`;
        let res;
        if (gistId) {
          res = await fetch(`https://api.github.com/gists/${gistId}`, { method: 'PATCH', headers: { 'Authorization': `Bearer ${token}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ files: { [filename]: { content: payload } } }) });
        } else {
          res = await fetch('https://api.github.com/gists', { method: 'POST', headers: { 'Authorization': `Bearer ${token}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ description: 'Respaldo Gestor de Ahorro', public: false, files: { [filename]: { content: payload } } }) });
        }
        if (!res.ok) throw new Error('Error GitHub Gist: ' + res.status);
        const data = await res.json();
        document.getElementById('gistId').value = data.id;
        localStorage.setItem('cloud_gist_id', data.id);
        showToast(`Respaldo subido a GitHub Gist (${data.id})`, 'success');
      } else if (provider === 'webdav') {
        const url = document.getElementById('webdavUrl').value.trim();
        const user = document.getElementById('webdavUser').value.trim();
        const pass = document.getElementById('webdavPass').value;
        if (!url) { showToast('Ingresa la URL WebDAV', 'error'); return; }
        const headers = { 'Content-Type': 'application/json' }; if (user) headers['Authorization'] = 'Basic ' + btoa(`${user}:${pass}`);
        const res = await fetch(url, { method: 'PUT', headers, body: payload });
        if (!res.ok) throw new Error('Error WebDAV: ' + res.status);
        showToast('Respaldo subido a WebDAV', 'success');
      } else if (provider === 'custom_url') {
        const url = document.getElementById('customUrl').value.trim(); const token = document.getElementById('customToken').value.trim();
        if (!url) { showToast('Ingresa la URL', 'error'); return; }
        const headers = { 'Content-Type': 'application/json' }; if (token) headers['Authorization'] = token;
        const res = await fetch(url, { method: 'POST', headers, body: payload });
        if (!res.ok) throw new Error('Error servidor: ' + res.status);
        showToast('Respaldo subido a tu servidor', 'success');
      } else if (provider === 'dropbox') {
        const token = document.getElementById('dropboxToken').value.trim();
        if (!token) { showToast('Ingresa token de Dropbox', 'error'); return; }
        const res = await fetch('https://content.dropboxapi.com/2/files/upload', {
          method: 'POST', headers: { 'Authorization': `Bearer ${token}`, 'Dropbox-API-Arg': JSON.stringify({ path: `/ahorro-respaldo-${activeProfileId}.json`, mode: 'overwrite', autorename: true, mute: false }), 'Content-Type': 'application/octet-stream' }, body: payload
        });
        if (!res.ok) throw new Error('Error Dropbox: ' + res.status);
        showToast('Respaldo subido a Dropbox', 'success');
      } else { showToast('Configuración guardada. Usa Gist/WebDAV/URL para subida directa.', 'info'); }
    } catch (err) { showToast(err.message || 'Error al subir', 'error'); }
  });
}
async function cloudDownload() {
  const btn = document.getElementById('btnCloudDownload');
  const provider = saveCloudConfig();
  withLoading(btn, async () => {
    try {
      let text = null;
      if (provider === 'webdav') {
        const url = document.getElementById('webdavUrl').value.trim(); const user = document.getElementById('webdavUser').value.trim(); const pass = document.getElementById('webdavPass').value;
        if (!url) { showToast('Ingresa la URL WebDAV', 'error'); return; }
        const headers = {}; if (user) headers['Authorization'] = 'Basic ' + btoa(`${user}:${pass}`);
        const res = await fetch(url, { headers }); if (!res.ok) throw new Error('Error WebDAV: ' + res.status);
        text = await res.text();
      } else if (provider === 'custom_url') {
        const url = document.getElementById('customUrl').value.trim(); const token = document.getElementById('customToken').value.trim();
        if (!url) { showToast('Ingresa la URL', 'error'); return; }
        const headers = {}; if (token) headers['Authorization'] = token;
        const res = await fetch(url, { headers }); if (!res.ok) throw new Error('Error servidor: ' + res.status);
        text = await res.text();
      } else if (provider === 'github_gist') {
        const token = document.getElementById('gistToken').value.trim(); const gistId = document.getElementById('gistId').value.trim();
        if (!token || !gistId) { showToast('Ingresa token e ID del Gist', 'error'); return; }
        const res = await fetch(`https://api.github.com/gists/${gistId}`, { headers: { 'Authorization': `Bearer ${token}` } });
        if (!res.ok) throw new Error('Error Gist: ' + res.status);
        const data = await res.json(); const files = Object.values(data.files || {}); if (files.length) text = files[0].content;
      } else if (provider === 'dropbox') {
        const token = document.getElementById('dropboxToken').value.trim();
        if (!token) { showToast('Ingresa token de Dropbox', 'error'); return; }
        const res = await fetch('https://content.dropboxapi.com/2/files/download', { method: 'POST', headers: { 'Authorization': `Bearer ${token}`, 'Dropbox-API-Arg': JSON.stringify({ path: `/ahorro-respaldo-${activeProfileId}.json` }) } });
        if (!res.ok) throw new Error('Error Dropbox: ' + res.status);
        text = await res.text();
      } else { showToast('Este proveedor requiere OAuth o usar Exportar/Importar JSON', 'info'); return; }
      if (!text) throw new Error('No se encontró respaldo');
      const data = JSON.parse(text);
      if (!data || !Array.isArray(data.deposits)) throw new Error('Respaldo inválido');
      if (!confirm('¿Reemplazar los datos actuales con el respaldo de la nube?')) return;
      state.deposits = data.deposits; state.trash = data.trash || []; state.goal = data.goal || 0;
      state.categories = data.categories || ['General']; state.debts = data.debts || [];
      saveState(); render(); closeCloudModal(); showToast('Respaldo importado con éxito', 'success');
    } catch (err) { showToast(err.message || 'Error al descargar', 'error'); }
  });
}

/* ============ SOBRES / DEUDAS MODALES ============ */
function openSobreModal() { document.getElementById('newSobreName').value = ''; document.getElementById('sobreModalOverlay').classList.add('active'); }
function closeSobreModal() { const e = document.getElementById('sobreModalOverlay'); if (e) e.classList.remove('active'); }
function saveSobre() {
  const btn = document.getElementById('btnSaveSobre');
  const name = document.getElementById('newSobreName').value.trim();
  if (!name) { showToast('Ingresa un nombre', 'error'); return; }
  if (state.categories.includes(name)) { showToast('Ese sobre ya existe', 'error'); return; }
  withLoading(btn, () => { state.categories.push(name); saveState(); render(); closeSobreModal(); showToast(`Sobre "${name}" creado`, 'success'); });
}
function openDebtModal() { document.getElementById('debtName').value = ''; document.getElementById('debtAmount').value = ''; document.getElementById('debtType').value = 'debo'; document.getElementById('debtModalOverlay').classList.add('active'); }
function closeDebtModal() { const e = document.getElementById('debtModalOverlay'); if (e) e.classList.remove('active'); }
function saveDebt() {
  const btn = document.getElementById('btnSaveDebt');
  const name = document.getElementById('debtName').value.trim();
  const amount = Number(document.getElementById('debtAmount').value);
  const type = document.getElementById('debtType').value;
  if (!name) { showToast('Ingresa un nombre', 'error'); return; }
  if (!amount || amount <= 0) { showToast('Ingresa un monto válido', 'error'); return; }
  withLoading(btn, () => {
    state.debts.push({ id: 'd_' + Date.now(), name, amount: Math.round(amount), type, payments: [] });
    saveState(); render(); closeDebtModal(); showToast('Deuda registrada', 'success');
  });
}

/* ============ WRAPPED ============ */
function openWrapped() {
  const year = new Date().getFullYear();
  const yearDeposits = state.deposits.filter(d => new Date(d.date + 'T00:00:00').getFullYear() === year);
  const totalDep = yearDeposits.filter(d => d.type === 'deposit').reduce((a, d) => a + d.amount, 0);
  const totalWith = yearDeposits.filter(d => d.type === 'withdraw').reduce((a, d) => a + d.amount, 0);
  const countDep = yearDeposits.filter(d => d.type === 'deposit').length;
  const maxStreak = getMaxStreak();
  const groups = {};
  yearDeposits.forEach(d => {
    const dt = new Date(d.date + 'T00:00:00');
    const k = dt.getMonth();
    if (!groups[k]) groups[k] = 0;
    groups[k] += d.type === 'deposit' ? d.amount : -d.amount;
  });
  let bestM = 0, bestKey = null;
  Object.entries(groups).forEach(([k, v]) => { if (v > bestM) { bestM = v; bestKey = k; } });
  const bestMonthName = bestKey !== null ? MONTHS[Number(bestKey)] : '—';
  const cats = {};
  yearDeposits.forEach(d => { const c = d.category || 'General'; cats[c] = (cats[c] || 0) + (d.type === 'deposit' ? d.amount : 0); });
  let topCat = '—', topCatVal = 0;
  Object.entries(cats).forEach(([c, v]) => { if (v > topCatVal) { topCatVal = v; topCat = c; } });

  document.getElementById('wrappedYearLabel').textContent = `Resumen del año ${year}`;
  document.getElementById('wrappedStats').innerHTML = `
    <div class="config-item"><span>💰 Total ahorrado</span><strong>${formatMoney(totalDep)}</strong></div>
    <div class="config-item"><span>➖ Total extraído</span><strong>${formatMoney(totalWith)}</strong></div>
    <div class="config-item"><span>🔥 Mejor racha</span><strong>${maxStreak} días</strong></div>
    <div class="config-item"><span>🏆 Mejor mes</span><strong>${bestMonthName} (${formatMoney(bestM)})</strong></div>
    <div class="config-item"><span>📁 Sobre top</span><strong>${topCat}</strong></div>
  `;

  // Dibujar imagen
  const canvas = document.getElementById('wrappedCanvas');
  const ctx = canvas.getContext('2d');
  const W = canvas.width, H = canvas.height;
  const grad = ctx.createLinearGradient(0, 0, W, H);
  grad.addColorStop(0, '#2d0a4e'); grad.addColorStop(0.5, '#5b1a8a'); grad.addColorStop(1, '#d946a8');
  ctx.fillStyle = grad; ctx.fillRect(0, 0, W, H);

  ctx.fillStyle = '#fff'; ctx.textAlign = 'center'; ctx.font = 'bold 44px Poppins, sans-serif';
  ctx.fillText('🎁 Mi Wrapped', W / 2, 90);
  ctx.font = 'bold 32px Poppins, sans-serif'; ctx.fillStyle = '#f8a5d6';
  ctx.fillText(String(year), W / 2, 140);

  const lines = [
    ['💰 Total ahorrado', formatMoney(totalDep)],
    ['➖ Total extraído', formatMoney(totalWith)],
    ['🔥 Mejor racha', maxStreak + ' días'],
    ['🏆 Mejor mes', bestMonthName],
    ['📁 Sobre top', topCat],
    ['📅 Depósitos', countDep + ' veces']
  ];
  ctx.font = 'bold 26px Poppins, sans-serif';
  let y = 220;
  lines.forEach(([label, val]) => {
    ctx.fillStyle = '#f8a5d6'; ctx.textAlign = 'left';
    ctx.fillText(label, 60, y);
    ctx.fillStyle = '#fff'; ctx.textAlign = 'right';
    ctx.fillText(String(val), W - 60, y);
    y += 75;
  });
  ctx.fillStyle = 'rgba(255,255,255,0.6)'; ctx.font = '18px Poppins, sans-serif'; ctx.textAlign = 'center';
  ctx.fillText('Generado por Gestor de Ahorro', W / 2, H - 40);

  document.getElementById('wrappedModalOverlay').classList.add('active');
}
function closeWrapped() { const e = document.getElementById('wrappedModalOverlay'); if (e) e.classList.remove('active'); }
function downloadWrapped() {
  const c = document.getElementById('wrappedCanvas');
  const url = c.toDataURL('image/png');
  const a = document.createElement('a'); a.href = url; a.download = `wrapped-ahorro-${new Date().getFullYear()}.png`;
  a.click(); showToast('Imagen descargada', 'success');
}

/* ============ DICTADO POR VOZ ============ */
function startVoiceInput() {
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!SR) { showToast('Tu navegador no soporta dictado por voz', 'error'); return; }
  const r = new SR();
  r.lang = 'es-ES'; r.interimResults = false; r.maxAlternatives = 1;
  showToast('🎤 Escuchando... di un número', 'info');
  r.onresult = (e) => {
    const txt = e.results[0][0].transcript;
    const n = parseSpanishNumber(txt);
    if (n > 0) {
      const inp = document.getElementById('inputAmount'); if (inp) inp.value = n;
      showToast(`Monto: ${n} CUP`, 'success');
    } else showToast('No entendí el número', 'error');
  };
  r.onerror = () => showToast('Error al escuchar', 'error');
  r.start();
}
function parseSpanishNumber(text) {
  text = text.toLowerCase();
  const digits = text.replace(/[^0-9]/g, '');
  if (digits) return parseInt(digits, 10);
  const map = { cero: 0, uno: 1, un: 1, dos: 2, tres: 3, cuatro: 4, cinco: 5, seis: 6, siete: 7, ocho: 8, nueve: 9, diez: 10, once: 11, doce: 12, trece: 13, catorce: 14, quince: 15, dieciseis: 16, diecisiete: 17, dieciocho: 18, diecinueve: 19, veinte: 20, treinta: 30, cuarenta: 40, cincuenta: 50, sesenta: 60, setenta: 70, ochenta: 80, noventa: 90, cien: 100, ciento: 100, doscientos: 200, trescientos: 300, cuatrocientos: 400, quinientos: 500, seiscientos: 600, setecientos: 700, ochocientos: 800, novecientos: 900, mil: 1000 };
  let total = 0, cur = 0;
  text.split(/\s+/).forEach(w => {
    if (map[w] !== undefined) {
      if (w === 'mil') { total += (cur || 1) * 1000; cur = 0; }
      else if (map[w] >= 100) { total += map[w]; }
      else cur += map[w];
    }
  });
  return total + cur;
}

/* ============ SERVICE WORKER ============ */
function registerServiceWorker() {
  if (!('serviceWorker' in navigator)) return;
  let hadController = !!navigator.serviceWorker.controller;
  navigator.serviceWorker.addEventListener('controllerchange', () => { if (hadController) window.location.reload(); });
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js', { updateViaCache: 'none' })
      .then(reg => { reg.update(); })
      .catch(err => console.warn('Error SW:', err));
  });
}

/* ============ INICIALIZACIÓN ============ */
function initApp() {
  loadProfiles();
  loadState();
  applyTheme();
  renderPinDots();
  initPinKeypad();
  registerServiceWorker();
  updateSoundButtonsUI();
  setupAutoLock();

  // Atajo PWA desde URL
  const params = new URLSearchParams(window.location.search);
  const action = params.get('action');
  if (action === 'deposit' || action === 'withdraw') pendingAction = action;

  // Sonido global
  document.addEventListener('click', (e) => {
    const b = e.target.closest('button, .btn, .pin-key');
    if (b && !b.disabled) playButtonSound();
  });

  document.getElementById('btnDeposit')?.addEventListener('click', () => openModal('deposit'));
  document.getElementById('btnWithdraw')?.addEventListener('click', () => openModal('withdraw'));

  document.getElementById('btnCancelModal')?.addEventListener('click', () => withLoading(document.getElementById('btnCancelModal'), closeModal));
  document.getElementById('btnConfirmModal')?.addEventListener('click', confirmModal);
  document.getElementById('modalOverlay')?.addEventListener('click', (e) => { if (e.target === e.currentTarget) closeModal(); });
  document.getElementById('btnVoiceInput')?.addEventListener('click', startVoiceInput);

  // Engranaje
  document.getElementById('settingsBtn')?.addEventListener('click', openSettingsModal);
  document.getElementById('btnCloseSettings')?.addEventListener('click', () => withLoading(document.getElementById('btnCloseSettings'), closeSettingsModal));
  document.getElementById('settingsModalOverlay')?.addEventListener('click', (e) => { if (e.target === e.currentTarget) closeSettingsModal(); });

  // Tema, sonido, voz, discreet, font, contrast
  document.getElementById('btnThemeToggleModal')?.addEventListener('click', toggleTheme);
  document.getElementById('btnSoundToggle')?.addEventListener('click', () => { const c = isSoundEnabled(); localStorage.setItem(SOUND_KEY, c ? 'false' : 'true'); updateSoundButtonsUI(); });
  document.getElementById('btnVoiceToggle')?.addEventListener('click', () => { const c = isVoiceEnabled(); localStorage.setItem(VOICE_KEY, c ? 'false' : 'true'); updateSoundButtonsUI(); });
  document.getElementById('btnDiscreetToggle')?.addEventListener('click', () => { const c = localStorage.getItem(DISCREET_KEY) === 'true'; localStorage.setItem(DISCREET_KEY, c ? 'false' : 'true'); applyTheme(); updateSoundButtonsUI(); });
  document.getElementById('btnDiscreet')?.addEventListener('click', () => { const c = localStorage.getItem(DISCREET_KEY) === 'true'; localStorage.setItem(DISCREET_KEY, c ? 'false' : 'true'); applyTheme(); updateSoundButtonsUI(); showToast(c ? 'Modo discreto desactivado' : 'Modo discreto activado 👁️', 'info'); });
  document.getElementById('btnLargeFont')?.addEventListener('click', () => { const c = localStorage.getItem(FONT_KEY) === 'true'; localStorage.setItem(FONT_KEY, c ? 'false' : 'true'); applyTheme(); updateSoundButtonsUI(); });
  document.getElementById('btnHighContrast')?.addEventListener('click', () => { const c = localStorage.getItem(CONTRAST_KEY) === 'true'; localStorage.setItem(CONTRAST_KEY, c ? 'false' : 'true'); applyTheme(); updateSoundButtonsUI(); });

  // Tasas
  document.getElementById('btnSaveRates')?.addEventListener('click', () => {
    const usd = Number(document.getElementById('rateUsd').value) || 0;
    const eur = Number(document.getElementById('rateEur').value) || 0;
    localStorage.setItem(RATES_KEY, JSON.stringify({ usd, eur }));
    render(); showToast('Tasas guardadas', 'success');
  });

  // Auto-bloqueo
  document.getElementById('autolockSelect')?.addEventListener('change', (e) => {
    localStorage.setItem(AUTOLOCK_KEY, e.target.value);
    setupAutoLock(); showToast('Auto-bloqueo actualizado', 'success');
  });

  // PIN de pánico
  document.getElementById('btnPanicPin')?.addEventListener('click', () => {
    const cur = localStorage.getItem(PANIC_PIN_KEY) || '';
    const v = prompt('Ingresa un PIN de pánico (4 dígitos). Deja vacío para desactivar.', cur);
    if (v === null) return;
    if (v === '') { localStorage.removeItem(PANIC_PIN_KEY); showToast('PIN de pánico desactivado', 'success'); return; }
    if (!/^\d{4}$/.test(v)) { showToast('Debe tener 4 dígitos', 'error'); return; }
    if (v === currentPin) { showToast('No puede ser igual al PIN normal', 'error'); return; }
    localStorage.setItem(PANIC_PIN_KEY, v);
    showToast('PIN de pánico guardado 🆘', 'success');
  });

  // Cambiar PIN
  document.getElementById('btnOpenPinFromSettings')?.addEventListener('click', () => { closeSettingsModal(); openPinModal(); });
  document.getElementById('btnCancelPinModal')?.addEventListener('click', () => withLoading(document.getElementById('btnCancelPinModal'), closePinModal));
  document.getElementById('btnConfirmPinModal')?.addEventListener('click', confirmPinChange);
  document.getElementById('pinModalOverlay')?.addEventListener('click', (e) => { if (e.target === e.currentTarget) closePinModal(); });

  // Meta
  document.getElementById('btnEditGoal')?.addEventListener('click', openGoalModal);
  document.getElementById('btnCancelGoalModal')?.addEventListener('click', () => withLoading(document.getElementById('btnCancelGoalModal'), closeGoalModal));
  document.getElementById('btnConfirmGoalModal')?.addEventListener('click', confirmGoal);
  document.getElementById('goalModalOverlay')?.addEventListener('click', (e) => { if (e.target === e.currentTarget) closeGoalModal(); });

  // Papelera / eliminar
  document.getElementById('monthsGrid')?.addEventListener('click', (e) => {
    const b = e.target.closest('.del-btn'); if (!b) return;
    const idx = state.deposits.findIndex(d => d.id === b.dataset.id); if (idx === -1) return;
    const [removed] = state.deposits.splice(idx, 1); state.trash.push(removed);
    saveState(); render(); showToast('Movimiento movido a papelera', 'info');
  });
  document.getElementById('trashList')?.addEventListener('click', (e) => {
    const b = e.target.closest('.restore-btn'); if (!b) return;
    const idx = state.trash.findIndex(t => t.id === b.dataset.id); if (idx === -1) return;
    const [rest] = state.trash.splice(idx, 1); state.deposits.push(rest);
    saveState(); render(); showToast('Movimiento restaurado', 'success');
  });
  document.getElementById('btnEmptyTrash')?.addEventListener('click', () => {
    if (!confirm('¿Vaciar la papelera?')) return;
    withLoading(document.getElementById('btnEmptyTrash'), () => { state.trash = []; saveState(); render(); showToast('Papelera vaciada', 'success'); });
  });

  // Respaldo
  document.getElementById('btnExport')?.addEventListener('click', () => withLoading(document.getElementById('btnExport'), exportData));
  document.getElementById('btnImport')?.addEventListener('click', () => document.getElementById('fileInput').click());
  document.getElementById('fileInput')?.addEventListener('change', (e) => { if (e.target.files[0]) importData(e.target.files[0]); e.target.value = ''; });
  document.getElementById('btnExportPDF')?.addEventListener('click', () => withLoading(document.getElementById('btnExportPDF'), exportPDF));
  document.getElementById('btnExportExcel')?.addEventListener('click', () => withLoading(document.getElementById('btnExportExcel'), exportExcel));

  // Filtros
  document.getElementById('searchInput')?.addEventListener('input', (e) => { currentFilter.search = e.target.value; renderMonths(); });
  document.getElementById('typeFilter')?.addEventListener('change', (e) => { currentFilter.type = e.target.value; renderMonths(); });
  document.getElementById('yearFilter')?.addEventListener('change', (e) => { currentFilter.year = e.target.value; renderMonths(); renderChart(); });

  // Comparar años
  document.getElementById('btnCompareYear')?.addEventListener('click', () => { compareYear = !compareYear; renderChart(); showToast(compareYear ? 'Comparando con año anterior' : 'Comparación desactivada', 'info'); });

  // Simulador, quick deposit
  document.getElementById('btnSimulate')?.addEventListener('click', simulate);
  document.getElementById('btnQuickDeposit')?.addEventListener('click', quickDeposit);

  // Sobres
  document.getElementById('btnNewSobre')?.addEventListener('click', openSobreModal);
  document.getElementById('btnCancelSobre')?.addEventListener('click', () => withLoading(document.getElementById('btnCancelSobre'), closeSobreModal));
  document.getElementById('btnSaveSobre')?.addEventListener('click', saveSobre);
  document.getElementById('sobreModalOverlay')?.addEventListener('click', (e) => { if (e.target === e.currentTarget) closeSobreModal(); });

  // Deudas
  document.getElementById('btnNewDebt')?.addEventListener('click', openDebtModal);
  document.getElementById('btnCancelDebt')?.addEventListener('click', () => withLoading(document.getElementById('btnCancelDebt'), closeDebtModal));
  document.getElementById('btnSaveDebt')?.addEventListener('click', saveDebt);
  document.getElementById('debtModalOverlay')?.addEventListener('click', (e) => { if (e.target === e.currentTarget) closeDebtModal(); });

  // Wrapped
  document.getElementById('btnWrapped')?.addEventListener('click', openWrapped);
  document.getElementById('btnCloseWrapped')?.addEventListener('click', () => withLoading(document.getElementById('btnCloseWrapped'), closeWrapped));
  document.getElementById('btnDownloadWrapped')?.addEventListener('click', downloadWrapped);
  document.getElementById('wrappedModalOverlay')?.addEventListener('click', (e) => { if (e.target === e.currentTarget) closeWrapped(); });

  // Config general
  document.getElementById('btnNotify')?.addEventListener('click', setupNotifications);
  document.getElementById('btnCloudSync')?.addEventListener('click', openCloudModal);
  document.getElementById('btnCloseCloud')?.addEventListener('click', () => withLoading(document.getElementById('btnCloseCloud'), closeCloudModal));
  document.getElementById('btnCloudBackup')?.addEventListener('click', cloudBackup);
  document.getElementById('btnCloudDownload')?.addEventListener('click', cloudDownload);
  document.getElementById('cloudProvider')?.addEventListener('change', updateCloudFieldsVisibility);
  document.getElementById('cloudModalOverlay')?.addEventListener('click', (e) => { if (e.target === e.currentTarget) closeCloudModal(); });

  document.getElementById('btnProfiles')?.addEventListener('click', openProfilesModal);
  document.getElementById('btnCloseProfiles')?.addEventListener('click', () => withLoading(document.getElementById('btnCloseProfiles'), closeProfilesModal));
  document.getElementById('btnAddProfile')?.addEventListener('click', addProfile);
  document.getElementById('profilesModalOverlay')?.addEventListener('click', (e) => { if (e.target === e.currentTarget) closeProfilesModal(); });

  document.getElementById('btnEncrypt')?.addEventListener('click', toggleEncryption);

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      closeModal(); closePinModal(); closeGoalModal();
      closeProfilesModal(); closeCloudModal(); closeSettingsModal();
      closeSobreModal(); closeDebtModal(); closeWrapped();
    }
  });

  // Verificar racha en peligro al cargar
  setTimeout(() => {
    if (document.getElementById('app').style.display === 'block') {
      const streak = getCurrentStreak();
      const today = new Date().toISOString().slice(0, 10);
      const savedToday = state.deposits.some(d => d.date === today && d.type === 'deposit');
      if (streak > 0 && !savedToday && new Date().getHours() >= 20) {
        showToast(`🔥 ¡Racha de ${streak} días en peligro! Ahorra hoy.`, 'info');
      }
    }
  }, 1500);

  console.log('Gestor de Ahorro V6 inicializado');
}

if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', initApp);
else initApp();
