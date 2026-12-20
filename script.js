/* ============================================================
   GESTOR DE AHORRO V9
   ============================================================ */
const STORAGE_KEY_PREFIX = 'ahorro_data_v2_';
const PROFILES_KEY = 'ahorro_profiles_v2';
const ACTIVE_PROFILE_KEY = 'ahorro_active_profile_v2';
const THEME_KEY = 'ahorro_theme_v2';
const ENCRYPTED_KEY = 'ahorro_encrypted_v2';
const NOTIFY_KEY = 'ahorro_notify_v2';
const SOUND_KEY = 'ahorro_sound_v1';
const VOICE_KEY = 'ahorro_voice_v1';
const VOICE_NAME_KEY = 'ahorro_voice_name';
const DISCREET_KEY = 'ahorro_discreet_v1';
const AUTOLOCK_KEY = 'ahorro_autolock_v1';
const PANIC_PIN_KEY = 'ahorro_panic_pin_v1';
const ACH_SEEN_KEY = 'ahorro_ach_seen_v1';
const RATES_KEY = 'ahorro_rates_v1';
const LARGE_KEY = 'ahorro_large_font_v1';
const FAMILY_KEY = 'ahorro_family_v1';
const PALETTE_KEY = 'ahorro_palette_v1';
const CONTRAST_KEY = 'ahorro_contrast_v1';
const BIO_KEY = 'ahorro_bio_v1';
const AUTOSYNC_KEY = 'ahorro_autosync_v1';
const VIBRATION_KEY = 'ahorro_vibration_v1';
const LANG_KEY = 'ahorro_lang_v1';
const SESSION_KEY = 'ahorro_session_v1';
const LOGIN_REMEMBER_KEY = 'ahorro_login_remember_v1';
const AUDIO_UNLOCKED_KEY = 'ahorro_audio_unlocked_v1';

let state = {
  deposits: [], trash: [], goal: 0, goals: [], categories: ['General'], debts: [],
  recurring: { enabled: false, day: 5, amount: 0, category: 'General', lastRun: '' },
  updatedAt: 0
};
let profiles = {};
let activeProfileId = 'principal';
let currentPin = '9811';
let modalType = 'deposit';
let editingId = null;
let pinBuffer = '';
let pinAttempts = 0;
let chartInstance = null;
let typeChartInstance = null;
let sobresChartInstance = null;
let currentFilter = { search: '', type: 'all', year: 'all', sort: 'recent', dateFrom: '', dateTo: '' };
let audioCtx = null;
let compareYear = false;
let panicMode = false;
let autoLockTimer = null;
let pendingAction = null;
let displayedBalance = 0;
let cachedVoices = [];
let syncing = false;
let syncTimer = null;

const MONTHS = ['Enero','Febrero','Marzo','Abril','Mayo','Junio','Julio','Agosto','Septiembre','Octubre','Noviembre','Diciembre'];

const I18N = {
  es: {
    loading: 'Cargando', ready: 'Listo', welcome: '¡Bienvenido de nuevo',
    loginTitle: 'Iniciar sesión', loginSub: 'Ingresa tus credenciales para continuar',
    deposit: 'Depósito', withdraw: 'Extracción', balance: 'Balance Total',
    successDeposit: 'Su depósito ha llegado con éxito', successWithdraw: 'Su extracción se ha realizado con éxito'
  },
  en: {
    loading: 'Loading', ready: 'Ready', welcome: 'Welcome back',
    loginTitle: 'Sign in', loginSub: 'Enter your credentials to continue',
    deposit: 'Deposit', withdrawal: 'Withdrawal', balance: 'Total Balance',
    successDeposit: 'Your deposit has arrived successfully', successWithdraw: 'Your withdrawal was successful'
  }
};
let currentLang = localStorage.getItem(LANG_KEY) || 'es';
function t(key) { return (I18N[currentLang] && I18N[currentLang][key]) || I18N.es[key] || key; }

function formatMoney(n) { return Number(n).toLocaleString('es-CU', { maximumFractionDigits: 2 }) + ' CUP'; }
function formatMoneyShort(n) { return Number(n).toLocaleString('es-CU', { maximumFractionDigits: 2 }); }
function formatDate(iso) { return new Date(iso + 'T00:00:00').toLocaleDateString('es-ES', { day: '2-digit', month: 'short', year: 'numeric' }); }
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
function currentFontFamily() {
  const v = getComputedStyle(document.documentElement).getPropertyValue('--font-main').trim();
  return v || "'Outfit', sans-serif";
}
async function sha256(text) {
  if (!crypto.subtle) return simpleHash(text);
  const buf = new TextEncoder().encode(text);
  const hash = await crypto.subtle.digest('SHA-256', buf);
  return Array.from(new Uint8Array(hash)).map(b => b.toString(16).padStart(2, '0')).join('');
}
function simpleHash(text) {
  let h = 0;
  for (let i = 0; i < text.length; i++) h = ((h << 5) - h + text.charCodeAt(i)) | 0;
  return String(Math.abs(h));
}
function randomSalt() {
  const a = new Uint8Array(16); crypto.getRandomValues(a);
  return Array.from(a).map(b => b.toString(16).padStart(2, '0')).join('');
}
function vibrate(ms = 30) {
  if (localStorage.getItem(VIBRATION_KEY) === 'false') return;
  if (navigator.vibrate) navigator.vibrate(ms);
}

function setLoadingProgress(pct, text) {
  const fill = document.getElementById('loadingBarFill');
  const txt = document.getElementById('loadingText');
  if (fill) fill.style.width = Math.min(100, pct) + '%';
  if (txt && text) txt.innerHTML = text + '<span class="loading-dots"><span>.</span><span>.</span><span>.</span></span>';
}
function hideLoading() {
  const el = document.getElementById('loadingScreen');
  if (!el) return;
  setLoadingProgress(100, t('ready'));
  setTimeout(() => {
    el.classList.add('hidden');
    setTimeout(() => el.remove(), 600);
  }, 350);
}

function getAudioCtx() {
  if (!audioCtx) { const Ctx = window.AudioContext || window.webkitAudioContext; if (Ctx) audioCtx = new Ctx(); }
  if (audioCtx && audioCtx.state === 'suspended') audioCtx.resume();
  return audioCtx;
}
function unlockAudio() {
  if (localStorage.getItem(AUDIO_UNLOCKED_KEY) === 'true') return;
  const ctx = getAudioCtx();
  if (ctx) {
    const osc = ctx.createOscillator(); const gain = ctx.createGain();
    gain.gain.value = 0.0001;
    osc.connect(gain); gain.connect(ctx.destination);
    osc.start(); osc.stop(ctx.currentTime + 0.01);
    localStorage.setItem(AUDIO_UNLOCKED_KEY, 'true');
  }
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
  playTone(523.25, 0, 0.12); playTone(659.25, 0.1, 0.12); playTone(783.99, 0.2, 0.18); playTone(1046.5, 0.3, 0.3);
}
function playWithdrawSound() {
  if (!isSoundEnabled()) return;
  playTone(659.25, 0, 0.12, 'triangle'); playTone(523.25, 0.11, 0.14, 'triangle'); playTone(392, 0.23, 0.25, 'triangle');
}

const FEMALE_NAMES = ['mónica','monica','paulina','helena','laura','sabina','lucía','lucia','carmen','marina','marisol','isabela','ángela','angela','elena','marta','maría','maria','sofía','sofia','lorena','valentina','camila','andrea','claudia','fernanda','ximena','patricia','verónica','veronica','dalia','irene','conchita','esperanza','penélope','penelope','luciana','estela','miriam','cristina','rosa','pilar','catalina','abril','linda','zira','samantha'];
const MALE_NAMES = ['diego','jorge','juan','carlos','pablo','enrique','raul','raúl','miguel','alvaro','álvaro','jose','josé','pedro','luis','mario','francisco','javier','sergio'];

function loadVoices() {
  if (!('speechSynthesis' in window)) return [];
  cachedVoices = window.speechSynthesis.getVoices() || [];
  return cachedVoices;
}
function pickSpanishFemaleVoice() {
  const voices = cachedVoices.length ? cachedVoices : loadVoices();
  const esVoices = voices.filter(v => (v.lang || '').toLowerCase().startsWith('es'));
  if (!esVoices.length) return null;
  const score = (v) => {
    let s = 0;
    const name = (v.name || '').toLowerCase();
    const lang = (v.lang || '').toLowerCase();
    if (lang === 'es-cu') s += 100;
    else if (lang.startsWith('es-419') || lang === 'es-us') s += 85;
    else if (lang.startsWith('es-mx') || lang.startsWith('es-ar') || lang.startsWith('es-co') || lang.startsWith('es-cl') || lang.startsWith('es-ve')) s += 75;
    else if (lang.startsWith('es-es')) s += 60;
    if (FEMALE_NAMES.some(n => name.includes(n))) s += 70;
    if (MALE_NAMES.some(n => name.includes(n))) s -= 120;
    if (v.localService) s += 15;
    return s;
  };
  esVoices.sort((a, b) => score(b) - score(a));
  return esVoices[0];
}
function populateVoiceSelect() {
  const sel = document.getElementById('voiceSelect'); if (!sel) return;
  const voices = cachedVoices.length ? cachedVoices : loadVoices();
  const esVoices = voices.filter(v => (v.lang || '').toLowerCase().startsWith('es'));
  sel.innerHTML = '<option value="">Automática (femenina)</option>';
  esVoices.forEach(v => {
    const opt = document.createElement('option');
    opt.value = v.name; opt.textContent = `${v.name} (${v.lang})`;
    sel.appendChild(opt);
  });
  const saved = localStorage.getItem(VOICE_NAME_KEY) || '';
  if (saved && esVoices.some(v => v.name === saved)) sel.value = saved;
}
function speakText(text, fallbackTone = true) {
  if (!isVoiceEnabled()) return;
  if (!('speechSynthesis' in window)) { if (fallbackTone) playTone(880, 0, 0.3, 'sine', 0.15); return; }
  try {
    window.speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(text);
    u.rate = 0.95; u.pitch = 1.18; u.volume = 1;
    const savedName = localStorage.getItem(VOICE_NAME_KEY) || '';
    let voice = savedName ? cachedVoices.find(v => v.name === savedName) : null;
    if (!voice) voice = pickSpanishFemaleVoice();
    if (voice) { u.voice = voice; u.lang = voice.lang; } else { u.lang = 'es-ES'; }
    let spoke = false;
    u.onstart = () => { spoke = true; };
    u.onerror = () => { if (!spoke && fallbackTone) playTone(880, 0, 0.3, 'sine', 0.15); };
    window.speechSynthesis.speak(u);
    if (!voice && fallbackTone) setTimeout(() => { if (!spoke) playTone(880, 0, 0.3, 'sine', 0.15); }, 800);
  } catch (e) { if (fallbackTone) playTone(880, 0, 0.3, 'sine', 0.15); }
}
if ('speechSynthesis' in window) {
  loadVoices();
  window.speechSynthesis.addEventListener('voiceschanged', () => { loadVoices(); populateVoiceSelect(); });
}

function updateSoundButtonsUI() {
  const s = document.getElementById('btnSoundToggle'); if (s) s.textContent = isSoundEnabled() ? 'Activado' : 'Desactivado';
  const v = document.getElementById('btnVoiceToggle'); if (v) v.textContent = isVoiceEnabled() ? 'Activado' : 'Desactivado';
  const d = document.getElementById('btnDiscreetToggle'); if (d) d.textContent = document.body.classList.contains('discreet') ? 'Activado' : 'Desactivado';
  const lf = document.getElementById('btnLargeFont'); if (lf) lf.textContent = document.body.classList.contains('large-font') ? 'Activado' : 'Desactivado';
  const hc = document.getElementById('btnHighContrast'); if (hc) hc.textContent = document.body.classList.contains('high-contrast') ? 'Activado' : 'Desactivado';
  const rt = document.getElementById('btnRecToggle'); if (rt) rt.textContent = state.recurring?.enabled ? 'Activado' : 'Desactivado';
  const ast = document.getElementById('btnAutoSyncToggle'); if (ast) ast.textContent = localStorage.getItem(AUTOSYNC_KEY) === 'true' ? 'Activado' : 'Desactivado';
  const vib = document.getElementById('btnVibrationToggle'); if (vib) vib.textContent = localStorage.getItem(VIBRATION_KEY) === 'false' ? 'Desactivado' : 'Activado';
  const bt = document.getElementById('btnBiometricToggle');
  if (bt) bt.textContent = localStorage.getItem(BIO_KEY + '_' + activeProfileId) ? 'Desactivar' : 'Activar';
}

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

/* ============ SESIÓN ============ */
function saveSession(days = 0) {
  const data = { profileId: activeProfileId, ts: Date.now(), expires: days > 0 ? Date.now() + days * 86400000 : 0 };
  localStorage.setItem(SESSION_KEY, JSON.stringify(data));
}
function getSession() {
  try {
    const raw = localStorage.getItem(SESSION_KEY);
    if (!raw) return null;
    const s = JSON.parse(raw);
    if (s.expires && s.expires < Date.now()) { localStorage.removeItem(SESSION_KEY); return null; }
    return s;
  } catch { return null; }
}
function clearSession() { localStorage.removeItem(SESSION_KEY); }
function isLoggedIn() { const s = getSession(); return s && s.profileId === activeProfileId; }
function logout() {
  clearSession(); closeSettingsModal();
  document.getElementById('app').style.display = 'none';
  document.getElementById('pinScreen').style.display = 'none';
  showLoginScreen();
  showToast('Sesión cerrada', 'info');
}
function showLoginScreen() {
  const acc = profiles[activeProfileId]?.account;
  const loginScreen = document.getElementById('loginScreen');
  loginScreen.style.display = 'flex';
  document.getElementById('loginForm').style.display = acc ? 'block' : 'none';
  document.getElementById('forgotForm').style.display = 'none';
  document.getElementById('createForm').style.display = acc ? 'none' : 'block';
  document.getElementById('btnCreateAccount').style.display = acc ? 'none' : 'block';
  if (acc) document.getElementById('loginTitle').textContent = 'Iniciar sesión';
  else document.getElementById('loginTitle').textContent = 'Bienvenido';
  document.getElementById('loginSub').textContent = acc ? 'Ingresa tus credenciales para continuar' : 'Crea tu cuenta para proteger tus ahorros';
  document.getElementById('loginError').textContent = '';
  document.getElementById('createError').textContent = '';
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

function defaultState() {
  return { deposits: [], trash: [], goal: 0, goals: [{ id: 'g_main', name: 'Meta Principal', target: 0 }], categories: ['General'], debts: [], recurring: { enabled: false, day: 5, amount: 0, category: 'General', lastRun: '' }, updatedAt: Date.now() };
}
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
        state.goals = parsed.goals || [];
        state.categories = parsed.categories || ['General'];
        state.debts = parsed.debts || [];
        state.recurring = parsed.recurring || { enabled: false, day: 5, amount: 0, category: 'General', lastRun: '' };
        state.updatedAt = parsed.updatedAt || 0;
      }
      state.deposits.forEach(d => { if (!d.category) d.category = 'General'; });
      if (!state.goals.length) state.goals.push({ id: 'g_main', name: 'Meta Principal', target: state.goal || 0 });
    } else state = defaultState();
    currentPin = profiles[activeProfileId]?.pin || '9811';
  } catch { state = defaultState(); }
}
function saveState(skipBump = false) {
  if (panicMode) return;
  if (!skipBump) state.updatedAt = Date.now();
  const key = STORAGE_KEY_PREFIX + activeProfileId;
  const data = {
    deposits: state.deposits, trash: state.trash, goal: state.goal,
    goals: state.goals, categories: state.categories, debts: state.debts,
    recurring: state.recurring, updatedAt: state.updatedAt || Date.now()
  };
  try {
    if (isEncrypted()) localStorage.setItem(key, encryptData(data, profiles[activeProfileId]?.pin || currentPin));
    else localStorage.setItem(key, JSON.stringify(data));
  } catch (e) {}
  if (!skipBump && !panicMode && localStorage.getItem(AUTOSYNC_KEY) === 'true' && navigator.onLine) {
    clearTimeout(syncTimer);
    syncTimer = setTimeout(() => autoSync(), 1500);
  }
}

function showToast(msg, type = 'success', undoFn = null) {
  const c = document.getElementById('toastContainer'); if (!c) return;
  const t = document.createElement('div');
  t.className = `toast ${type}`;
  const icon = type === 'success' ? '✅' : type === 'error' ? '❌' : 'ℹ️';
  t.innerHTML = `<span>${icon}</span><span>${msg}</span>`;
  if (undoFn) {
    const b = document.createElement('button');
    b.className = 'toast-undo'; b.textContent = 'Deshacer';
    b.addEventListener('click', () => { undoFn(); t.remove(); });
    t.appendChild(b);
  }
  c.appendChild(t);
  setTimeout(() => { t.classList.add('out'); setTimeout(() => t.remove(), 300); }, undoFn ? 5000 : 2600);
}

const DENOMS = [20000, 10000, 5000, 2000, 1000, 500, 200, 100, 50, 20, 10, 5, 1];
function computeBills(total) {
  let rem = Math.max(0, Math.floor(total));
  const r = {};
  for (const d of DENOMS) { const c = Math.floor(rem / d); if (c > 0) { r[d] = c; rem -= c * d; } }
  return r;
}

function getBalance() { return state.deposits.reduce((a, d) => a + (d.type === 'deposit' ? d.amount : -d.amount), 0); }
function getFilteredDeposits() {
  let arr = state.deposits.filter(d => {
    if (currentFilter.type !== 'all' && d.type !== currentFilter.type) return false;
    if (currentFilter.search) {
      const s = currentFilter.search.toLowerCase();
      if (!((d.note || '').toLowerCase().includes(s) || String(d.amount).includes(s) || d.date.includes(s) || (d.category || '').toLowerCase().includes(s))) return false;
    }
    if (currentFilter.year !== 'all') { if (new Date(d.date + 'T00:00:00').getFullYear() !== Number(currentFilter.year)) return false; }
    if (currentFilter.dateFrom && d.date < currentFilter.dateFrom) return false;
    if (currentFilter.dateTo && d.date > currentFilter.dateTo) return false;
    return true;
  });
  if (currentFilter.sort === 'recent') arr.sort((a, b) => b.date.localeCompare(a.date));
  else if (currentFilter.sort === 'old') arr.sort((a, b) => a.date.localeCompare(b.date));
  else if (currentFilter.sort === 'high') arr.sort((a, b) => b.amount - a.amount);
  else if (currentFilter.sort === 'low') arr.sort((a, b) => a.amount - b.amount);
  return arr;
}
function getMaxStreak() {
  const dates = [...new Set(state.deposits.filter(d => d.type === 'deposit').map(d => d.date))].sort();
  let max = 0, cur = 0, prev = null;
  dates.forEach(d => { const dt = new Date(d + 'T00:00:00'); if (prev && Math.round((dt - prev) / 86400000) === 1) cur++; else cur = 1; prev = dt; if (cur > max) max = cur; });
  return max;
}
function getCurrentStreak() {
  const dates = [...new Set(state.deposits.filter(d => d.type === 'deposit').map(d => d.date))].sort().reverse();
  if (!dates.length) return 0;
  const today = new Date(); today.setHours(0, 0, 0, 0);
  const last = new Date(dates[0] + 'T00:00:00');
  if (Math.floor((today - last) / 86400000) > 1) return 0;
  let streak = 1;
  for (let i = 1; i < dates.length; i++) {
    const d1 = new Date(dates[i - 1] + 'T00:00:00'), d2 = new Date(dates[i] + 'T00:00:00');
    if (Math.round((d1 - d2) / 86400000) === 1) streak++; else break;
  }
  return streak;
}

function computeAchievements() {
  const totalDep = state.deposits.filter(d => d.type === 'deposit').reduce((a, d) => a + d.amount, 0);
  const numDep = state.deposits.filter(d => d.type === 'deposit').length;
  const balance = getBalance(), maxStreak = getMaxStreak();
  const groups = {};
  state.deposits.forEach(d => { const dt = new Date(d.date + 'T00:00:00'); const k = `${dt.getFullYear()}-${dt.getMonth()}`; if (!groups[k]) groups[k] = 0; groups[k] += d.type === 'deposit' ? d.amount : -d.amount; });
  const bestMonth = Math.max(0, ...Object.values(groups));
  const catsUsadas = new Set(state.deposits.map(d => d.category || 'General')).size;
  const mainTarget = state.goals[0]?.target || 0;
  return [
    { id: 'first_deposit', icon: '💵', title: 'Primer ahorro', desc: 'Hiciste tu primer depósito', ok: numDep >= 1 },
    { id: 'ten_deposits', icon: '🔟', title: '10 depósitos', desc: '10 depósitos registrados', ok: numDep >= 10 },
    { id: 'fifty_deposits', icon: '5️⃣0️⃣', title: '50 depósitos', desc: '50 depósitos registrados', ok: numDep >= 50 },
    { id: 'streak_7', icon: '🔥', title: 'Racha de 7 días', desc: 'Ahorraste 7 días seguidos', ok: maxStreak >= 7 },
    { id: 'streak_30', icon: '🔥🔥', title: 'Racha de 30 días', desc: 'Ahorraste un mes seguido', ok: maxStreak >= 30 },
    { id: 'total_1000', icon: '💰', title: '1,000 CUP', desc: 'Ahorraste 1,000 CUP en total', ok: totalDep >= 1000 },
    { id: 'total_5000', icon: '💰💰', title: '5,000 CUP', desc: 'Ahorraste 5,000 CUP en total', ok: totalDep >= 5000 },
    { id: 'total_10000', icon: '💎', title: '10,000 CUP', desc: 'Ahorraste 10,000 CUP en total', ok: totalDep >= 10000 },
    { id: 'goal_done', icon: '🎯', title: 'Meta cumplida', desc: 'Alcanzaste tu meta principal', ok: mainTarget > 0 && balance >= mainTarget },
    { id: 'categories_3', icon: '🗂️', title: 'Organizador', desc: 'Usaste 3+ sobres', ok: catsUsadas >= 3 }
  ];
}
function renderAchievements() {
  const grid = document.getElementById('achievementsGrid'); if (!grid) return;
  const list = computeAchievements();
  const seenKey = ACH_SEEN_KEY + '_' + activeProfileId;
  let seen = []; try { seen = JSON.parse(localStorage.getItem(seenKey) || '[]'); } catch {}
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
    showToast(`🏅 ¡Nuevo logro: ${newOnes[0].title}!`, 'success');
  }
}

function renderHeatmap() {
  const el = document.getElementById('heatmap'); if (!el) return;
  el.innerHTML = '';
  const byDate = {};
  state.deposits.forEach(d => { if (d.type === 'deposit') byDate[d.date] = (byDate[d.date] || 0) + d.amount; });
  const maxDay = Math.max(1, ...Object.values(byDate));
  const today = new Date(); today.setHours(0, 0, 0, 0);
  const start = new Date(today); start.setDate(start.getDate() - 364);
  start.setDate(start.getDate() - start.getDay());
  for (let i = 0; i < 371; i++) {
    const d = new Date(start); d.setDate(d.getDate() + i);
    const iso = d.toISOString().slice(0, 10);
    const amt = byDate[iso] || 0;
    let lvl = 0;
    if (amt > 0) { const r = amt / maxDay; lvl = r > 0.75 ? 4 : r > 0.5 ? 3 : r > 0.25 ? 2 : 1; }
    const cell = document.createElement('div');
    cell.className = 'heatmap-cell' + (lvl ? ' l' + lvl : '');
    if (d > today) cell.style.opacity = '0.2';
    cell.title = amt > 0 ? `${iso}: ${formatMoney(amt)}` : iso;
    el.appendChild(cell);
  }
}

function getSobreTotal(cat) { return state.deposits.filter(d => (d.category || 'General') === cat).reduce((a, d) => a + (d.type === 'deposit' ? d.amount : -d.amount), 0); }
function getSobreEmoji(cat) { const catObj = state.categories.find(c => (typeof c === 'object' ? c.name : c) === cat); if (typeof catObj === 'object' && catObj.emoji) return catObj.emoji; return '📁'; }
function getCategoryNames() { return state.categories.map(c => typeof c === 'object' ? c.name : c); }
function renderSobres() {
  const grid = document.getElementById('sobresGrid'); if (!grid) return;
  grid.innerHTML = '';
  getCategoryNames().forEach(cat => {
    const total = getSobreTotal(cat);
    const emoji = getSobreEmoji(cat);
    const card = document.createElement('div');
    card.className = 'sobre-card';
    card.innerHTML = `<div class="sobre-name">${emoji} ${cat}</div><div class="sobre-total">${formatMoney(total)}</div>${cat !== 'General' ? `<button class="sobre-del" data-cat="${cat}">✕</button>` : ''}`;
    grid.appendChild(card);
  });
  grid.querySelectorAll('.sobre-del').forEach(b => {
    b.addEventListener('click', (e) => {
      e.stopPropagation();
      const cat = b.dataset.cat;
      if (!confirm(`¿Eliminar el sobre "${cat}"?`)) return;
      state.deposits.forEach(d => { if ((d.category || 'General') === cat) d.category = 'General'; });
      state.categories = state.categories.filter(c => (typeof c === 'object' ? c.name : c) !== cat);
      saveState(); render(); showToast('Sobre eliminado', 'success');
    });
  });
  const canvas = document.getElementById('sobresChart');
  if (!canvas || typeof Chart === 'undefined') return;
  const names = getCategoryNames();
  const data = names.map(c => Math.max(0, getSobreTotal(c)));
  const total = data.reduce((a, b) => a + b, 0);
  if (sobresChartInstance) sobresChartInstance.destroy();
  if (total === 0) { sobresChartInstance = null; return; }
  const palette = ['#f8a5d6', '#d946a8', '#8b2fc9', '#c084fc', '#4ade80', '#60a5fa', '#ffd166', '#ff6b6b'];
  sobresChartInstance = new Chart(canvas, {
    type: 'doughnut',
    data: { labels: names, datasets: [{ data, backgroundColor: palette.slice(0, names.length), borderColor: '#2d0a4e', borderWidth: 2 }] },
    options: {
      responsive: true, maintainAspectRatio: false,
      plugins: {
        legend: { position: 'bottom', labels: { color: document.body.classList.contains('light-theme') ? '#2d0a4e' : '#fff', font: { family: currentFontFamily(), size: 11 } } },
        tooltip: { callbacks: { label: (ctx) => `${ctx.label}: ${formatMoney(ctx.parsed)}` } }
      }
    }
  });
}

function renderDebts() {
  const list = document.getElementById('debtsList'); if (!list) return;
  if (!state.debts.length) { list.innerHTML = '<div class="empty-msg">Sin deudas registradas</div>'; return; }
  list.innerHTML = '';
  state.debts.forEach(d => {
    const pagado = (d.payments || []).reduce((a, p) => a + p, 0);
    const restante = Math.max(0, d.amount - pagado);
    const item = document.createElement('div');
    item.className = 'debt-item' + (d.type === 'medeben' ? ' medeben' : '');
    item.innerHTML = `<div class="debt-info"><div class="debt-name">${d.type === 'medeben' ? '🟢' : '🔴'} ${d.name}</div><div class="debt-sub">Original: ${formatMoney(d.amount)} · Pagado: ${formatMoney(pagado)}</div></div>
      <div class="debt-amount">${restante > 0 ? formatMoney(restante) : '✅ Saldada'}</div>
      <div class="debt-actions">${restante > 0 ? `<button class="btn tiny" data-pay="${d.id}">💵 Abonar</button>` : ''}<button class="btn tiny secondary" data-del="${d.id}">🗑️</button></div>`;
    list.appendChild(item);
  });
  list.querySelectorAll('[data-pay]').forEach(b => b.addEventListener('click', () => {
    const d = state.debts.find(x => x.id === b.dataset.pay); if (!d) return;
    const pagado = (d.payments || []).reduce((a, p) => a + p, 0), restante = d.amount - pagado;
    const s = prompt(`¿Cuánto abonar? (restante: ${formatMoney(restante)})`, restante);
    const amt = Number(s); if (!amt || amt <= 0) return;
    d.payments = d.payments || []; d.payments.push(Math.min(amt, restante));
    saveState(); render(); showToast('Abono registrado', 'success');
  }));
  list.querySelectorAll('[data-del]').forEach(b => b.addEventListener('click', () => {
    if (!confirm('¿Eliminar esta deuda?')) return;
    state.debts = state.debts.filter(x => x.id !== b.dataset.del);
    saveState(); render(); showToast('Deuda eliminada', 'success');
  }));
}

function render() {
  renderBalance(true);
  renderGoals();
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
  checkRecurringBanner();
  updateAccountUI();
}
function renderProfileName() { const p = profiles[activeProfileId]; const el = document.getElementById('profileName'); if (el) el.textContent = `Perfil: ${p?.name || 'Principal'}`; }
function renderBalance(animate = false) {
  const total = getBalance();
  const el = document.getElementById('totalBalance');
  if (el) {
    if (animate && !document.body.classList.contains('discreet') && displayedBalance !== total) {
      const start = displayedBalance, diff = total - start, dur = 550, t0 = performance.now();
      function step(now) {
        const p = Math.min(1, (now - t0) / dur), ease = 1 - Math.pow(1 - p, 3);
        const cur = Math.round(start + diff * ease);
        el.innerHTML = `$${cur.toLocaleString('es-CU')} <small>CUP</small>`;
        if (p < 1) requestAnimationFrame(step); else displayedBalance = total;
      }
      requestAnimationFrame(step);
    } else { el.innerHTML = `$${total.toLocaleString('es-CU')} <small>CUP</small>`; displayedBalance = total; }
  }
  const sub = document.getElementById('balanceSub');
  if (sub) {
    let rates = {}; try { rates = JSON.parse(localStorage.getItem(RATES_KEY) || '{}'); } catch {}
    const parts = [];
    if (rates.usd > 0) parts.push(`≈ $${(total / rates.usd).toFixed(2)} USD`);
    if (rates.eur > 0) parts.push(`≈ €${(total / rates.eur).toFixed(2)} EUR`);
    sub.textContent = parts.join(' · ');
  }
}
function renderGoals() {
  if (!state.goals.length) state.goals.push({ id: 'g_main', name: 'Meta Principal', target: 0 });
  const main = state.goals[0];
  const total = getBalance(), goal = main.target || 0;
  const ring = document.getElementById('goalRingFg');
  const pct = goal > 0 ? Math.min(100, (total / goal) * 100) : 0;
  const circ = 201.06;
  if (ring) ring.style.strokeDashoffset = circ * (1 - pct / 100);
  const nameEl = document.getElementById('goalName');
  const infoEl = document.getElementById('goalInfo');
  const pctEl = document.getElementById('goalPercent');
  const etaEl = document.getElementById('goalEta');
  if (nameEl) nameEl.textContent = `🎯 ${main.name || 'Meta Principal'}`;
  if (infoEl) { if (!goal) infoEl.textContent = 'Sin meta definida. Agrega una meta para motivarte.'; else infoEl.textContent = `${formatMoney(total)} de ${formatMoney(goal)}`; }
  if (pctEl) pctEl.textContent = pct.toFixed(1) + '%';
  if (etaEl) {
    if (!goal || total >= goal) etaEl.textContent = total >= goal && goal > 0 ? '🎉 ¡Meta alcanzada!' : '';
    else {
      const monthsGroups = {};
      state.deposits.forEach(d => { const dt = new Date(d.date + 'T00:00:00'); const k = `${dt.getFullYear()}-${dt.getMonth()}`; if (!monthsGroups[k]) monthsGroups[k] = 0; monthsGroups[k] += d.type === 'deposit' ? d.amount : -d.amount; });
      const vals = Object.values(monthsGroups).filter(v => v > 0);
      const avg = vals.length ? vals.reduce((a, b) => a + b, 0) / vals.length : 0;
      if (avg > 0) {
        const monthsNeeded = (goal - total) / avg;
        const eta = new Date(); eta.setMonth(eta.getMonth() + Math.ceil(monthsNeeded));
        etaEl.textContent = `⏳ A este ritmo: ${eta.toLocaleDateString('es-ES', { month: 'short', year: 'numeric' })}`;
      } else if (main.deadline) {
        const daysLeft = Math.ceil((new Date(main.deadline) - new Date()) / 86400000);
        if (daysLeft > 0) etaEl.textContent = `📅 Faltan ${daysLeft} días para tu fecha límite`;
      }
    }
  }
  const listEl = document.getElementById('goalsList');
  if (listEl) {
    listEl.innerHTML = '';
    if (state.goals.length > 1) {
      state.goals.slice(1).forEach(g => {
        const gp = g.target > 0 ? Math.min(100, (total / g.target) * 100) : 0;
        const row = document.createElement('div');
        row.className = 'goal-mini';
        row.innerHTML = `<span>📌 ${g.name}</span><span>${formatMoney(total)} / ${formatMoney(g.target)} (${gp.toFixed(1)}%)</span>`;
        row.title = 'Toca para convertir en meta principal';
        row.addEventListener('click', () => {
          const idx = state.goals.findIndex(x => x.id === g.id);
          if (idx > 0) { const [item] = state.goals.splice(idx, 1); state.goals.unshift(item); saveState(); render(); }
        });
        listEl.appendChild(row);
      });
    }
  }
}
function renderStats() {
  const groups = {};
  state.deposits.forEach(d => { const dt = new Date(d.date + 'T00:00:00'); const k = `${dt.getFullYear()}-${dt.getMonth()}`; if (!groups[k]) groups[k] = 0; groups[k] += d.type === 'deposit' ? d.amount : -d.amount; });
  const vals = Object.values(groups);
  const avg = vals.length ? vals.reduce((a, b) => a + b, 0) / vals.length : 0;
  const elAvg = document.getElementById('statAvgMonth'); if (elAvg) elAvg.textContent = '$' + formatMoneyShort(Math.round(avg));
  let best = 0, bestKey = null; Object.entries(groups).forEach(([k, v]) => { if (v > best) { best = v; bestKey = k; } });
  const elBest = document.getElementById('statBestMonth');
  if (elBest) { if (bestKey) { const [y, m] = bestKey.split('-'); elBest.textContent = `${MONTHS[Number(m)]} ${y}`; } else elBest.textContent = '—'; }
  const elStreak = document.getElementById('statStreak'); if (elStreak) elStreak.textContent = `${getCurrentStreak()} día${getCurrentStreak() === 1 ? '' : 's'}`;
  const year = new Date().getFullYear();
  const yearTotal = state.deposits.filter(d => new Date(d.date + 'T00:00:00').getFullYear() === year).reduce((a, d) => a + (d.type === 'deposit' ? d.amount : -d.amount), 0);
  const proj = (yearTotal / (new Date().getMonth() + 1)) * 12;
  const elProj = document.getElementById('statProjection'); if (elProj) elProj.textContent = '$' + formatMoneyShort(Math.round(proj));
}
function renderWeekTotal() {
  const { start, end } = getWeekRange(new Date());
  let total = 0;
  state.deposits.forEach(d => { const dd = new Date(d.date + 'T00:00:00'); if (dd >= start && dd <= end) total += d.type === 'deposit' ? d.amount : -d.amount; });
  const el = document.getElementById('weekTotal'); if (el) el.textContent = formatMoney(total);
}
function renderChart() {
  const canvas = document.getElementById('evolChart'); if (!canvas || typeof Chart === 'undefined') return;
  const groups = {};
  state.deposits.forEach(d => { const dt = new Date(d.date + 'T00:00:00'); const k = `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}`; if (!groups[k]) groups[k] = 0; groups[k] += d.type === 'deposit' ? d.amount : -d.amount; });
  let keys = Object.keys(groups).sort();
  if (currentFilter.year !== 'all') keys = keys.filter(k => k.startsWith(currentFilter.year));
  const labels = keys.map(k => { const [y, m] = k.split('-'); return `${MONTHS[Number(m) - 1].slice(0, 3)} ${y.slice(2)}`; });
  const data = keys.map(k => groups[k]);
  const datasets = [{ label: 'Ahorro mensual', data, borderColor: '#f8a5d6', backgroundColor: 'rgba(248,165,214,0.2)', tension: 0.35, fill: true, pointBackgroundColor: '#d946a8', pointBorderColor: '#fff', pointRadius: 4, borderWidth: 2.5 }];
  if (compareYear) {
    const year = currentFilter.year === 'all' ? new Date().getFullYear() : Number(currentFilter.year);
    const prevKeys = Object.keys(groups).sort().filter(k => k.startsWith(String(year - 1)));
    datasets.push({ label: `Año ${year - 1}`, data: prevKeys.map(k => groups[k]), borderColor: '#60a5fa', backgroundColor: 'rgba(96,165,250,0.1)', tension: 0.35, fill: false, pointBackgroundColor: '#60a5fa', pointRadius: 3, borderWidth: 2, borderDash: [5, 5] });
  }
  if (chartInstance) chartInstance.destroy();
  const isLight = document.body.classList.contains('light-theme');
  const textColor = isLight ? '#2d0a4e' : '#fff';
  const gridColor = isLight ? 'rgba(139,47,201,0.15)' : 'rgba(255,255,255,0.1)';
  const ff = currentFontFamily();
  chartInstance = new Chart(canvas, {
    type: 'line', data: { labels, datasets },
    options: {
      responsive: true, maintainAspectRatio: false,
      plugins: {
        legend: { labels: { color: textColor, font: { family: ff, size: 12 } } },
        tooltip: { callbacks: { label: (ctx) => formatMoney(ctx.parsed.y) } }
      },
      scales: {
        x: { ticks: { color: textColor, font: { family: ff, size: 10 }, maxRotation: 45 }, grid: { color: gridColor } },
        y: { ticks: { color: textColor, font: { family: ff, size: 10 }, callback: (v) => v.toLocaleString('es-CU') }, grid: { color: gridColor } }
      }
    }
  });
}
function renderTypeChart() {
  const canvas = document.getElementById('typeChart'); if (!canvas || typeof Chart === 'undefined') return;
  const groups = {};
  state.deposits.forEach(d => { const dt = new Date(d.date + 'T00:00:00'); const k = `${dt.getFullYear()}-${dt.getMonth()}`; if (!groups[k]) groups[k] = { deposit: 0, withdraw: 0 }; groups[k][d.type] += d.amount; });
  const keys = Object.keys(groups).sort();
  const labels = keys.map(k => { const [y, m] = k.split('-'); return `${MONTHS[Number(m)].slice(0, 3)} ${y.slice(2)}`; });
  if (typeChartInstance) typeChartInstance.destroy();
  const isLight = document.body.classList.contains('light-theme');
  const textColor = isLight ? '#2d0a4e' : '#fff';
  const gridColor = isLight ? 'rgba(139,47,201,0.15)' : 'rgba(255,255,255,0.1)';
  const ff = currentFontFamily();
  typeChartInstance = new Chart(canvas, {
    type: 'bar',
    data: {
      labels,
      datasets: [
        { label: 'Depósitos', data: keys.map(k => groups[k].deposit), backgroundColor: 'rgba(74,222,128,0.7)', borderColor: '#4ade80', borderWidth: 1.5, borderRadius: 6 },
        { label: 'Extracciones', data: keys.map(k => groups[k].withdraw), backgroundColor: 'rgba(255,107,107,0.7)', borderColor: '#ff6b6b', borderWidth: 1.5, borderRadius: 6 }
      ]
    },
    options: {
      responsive: true, maintainAspectRatio: false,
      plugins: {
        legend: { labels: { color: textColor, font: { family: ff, size: 12 } } },
        tooltip: { callbacks: { label: (ctx) => `${ctx.dataset.label}: ${formatMoney(ctx.parsed.y)}` } }
      },
      scales: {
        x: { ticks: { color: textColor, font: { family: ff, size: 10 }, maxRotation: 45 }, grid: { color: gridColor } },
        y: { ticks: { color: textColor, font: { family: ff, size: 10 }, callback: (v) => v.toLocaleString('es-CU') }, grid: { color: gridColor } }
      }
    }
  });
}
function renderMonths() {
  const grid = document.getElementById('monthsGrid'); if (!grid) return;
  grid.innerHTML = '';
  const filtered = getFilteredDeposits();
  const groups = {};
  filtered.forEach(d => { const dt = new Date(d.date + 'T00:00:00'); const k = `${dt.getFullYear()}-${dt.getMonth()}`; if (!groups[k]) groups[k] = { year: dt.getFullYear(), month: dt.getMonth(), items: [] }; groups[k].items.push(d); });
  let years = new Set(filtered.map(d => new Date(d.date + 'T00:00:00').getFullYear()));
  if (currentFilter.year !== 'all') years = new Set([Number(currentFilter.year)]);
  if (years.size === 0) years.add(new Date().getFullYear());
  [...years].sort().forEach(y => {
    for (let m = 0; m < 12; m++) {
      const key = `${y}-${m}`;
      const items = groups[key]?.items || [];
      const total = items.reduce((a, d) => a + (d.type === 'deposit' ? d.amount : -d.amount), 0);
      const card = document.createElement('div'); card.className = 'month-card';
      const header = document.createElement('div'); header.className = 'month-header';
      header.innerHTML = `<div class="month-name">${MONTHS[m]} ${y}</div><div class="month-total">${formatMoney(total)}</div>`;
      card.appendChild(header);
      const dd = document.createElement('div'); dd.className = 'month-deposits';
      if (!items.length) dd.innerHTML = '<div class="empty-msg">Sin movimientos</div>';
      else items.forEach(it => {
        const row = document.createElement('div');
        row.className = `deposit-item ${it.type}` + (it.favorite ? ' favorite' : '');
        const icon = it.type === 'deposit' ? '✅' : '❌';
        row.innerHTML = `<div class="info"><span class="icon">${icon}</span><div><div class="amount">${it.type === 'deposit' ? '+' : '-'}${formatMoney(it.amount)}</div><div class="date">${formatDate(it.date)}${it.note ? ' · ' + it.note : ''}${it.category && it.category !== 'General' ? ' · ' + getSobreEmoji(it.category) + ' ' + it.category : ''}</div></div></div>
          <div class="item-actions"><button class="fav-btn${it.favorite ? ' active' : ''}" data-fav="${it.id}" title="Favorito">★</button><button class="edit-btn" data-edit="${it.id}" title="Editar">✏️</button><button class="del-btn" data-id="${it.id}" title="Mover a papelera">✕</button></div>`;
        dd.appendChild(row);
      });
      card.appendChild(dd); grid.appendChild(card);
    }
  });
}
function renderCurrentBills() {
  const grid = document.getElementById('currentBillsGrid'); if (!grid) return;
  grid.innerHTML = '';
  const bills = computeBills(getBalance());
  [20000, 10000, 5000, 2000, 1000, 500, 200, 100].forEach(d => {
    const count = bills[d] || 0;
    const item = document.createElement('div'); item.className = 'bill-item' + (count > 0 ? ' active' : '');
    item.innerHTML = `<span class="denom">$${d.toLocaleString('es-CU')}</span><span class="count">×${count}</span>`;
    grid.appendChild(item);
  });
  [50, 20, 10, 5, 1].forEach(d => {
    const count = bills[d] || 0;
    if (count > 0) { const item = document.createElement('div'); item.className = 'bill-item active'; item.innerHTML = `<span class="denom">$${d}</span><span class="count">×${count}</span>`; grid.appendChild(item); }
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
  updateBillTotal();
  grid.querySelectorAll('.bill-input').forEach(i => i.addEventListener('input', updateBillTotal));
}
function updateBillTotal() {
  const grid = document.getElementById('billsGrid'), valEl = document.getElementById('billTotalValue');
  if (!grid || !valEl) return;
  let sum = 0; grid.querySelectorAll('.bill-input').forEach(i => sum += Number(i.value || 0) * Number(i.dataset.denom));
  valEl.textContent = formatMoney(sum);
  grid.querySelectorAll('.bill-item').forEach(it => { const i = it.querySelector('.bill-input'); if (i) it.classList.toggle('active', Number(i.value || 0) > 0); });
}
function getBillsTotal() { const grid = document.getElementById('billsGrid'); if (!grid) return 0; let s = 0; grid.querySelectorAll('.bill-input').forEach(i => s += Number(i.value || 0) * Number(i.dataset.denom)); return s; }
function quickDeposit() {
  const btn = document.getElementById('btnQuickDeposit');
  const total = getBillsTotal();
  if (total <= 0) { showToast('Debes ingresar al menos un billete', 'error'); return; }
  withLoading(btn, () => {
    state.deposits.push({ id: Date.now() + '-' + Math.random().toString(36).slice(2, 7), type: 'deposit', amount: Math.round(total * 100) / 100, date: new Date().toISOString().slice(0, 10), note: 'Depósito rápido por billetes', category: 'General' });
    saveState(); render();
    const grid = document.getElementById('billsGrid'); if (grid) grid.querySelectorAll('.bill-input').forEach(i => i.value = 0);
    updateBillTotal();
    playDepositSound(); speakText(t('successDeposit'));
    showToast(`¡Depósito de ${formatMoney(total)} realizado con éxito!`, 'success');
    launchConfetti();
  });
}
function renderTrash() {
  const s = document.getElementById('trashSection'), l = document.getElementById('trashList'), c = document.getElementById('trashCount');
  if (!s || !l || !c) return;
  c.textContent = state.trash.length;
  if (!state.trash.length) { s.style.display = 'none'; return; }
  s.style.display = 'block'; l.innerHTML = '';
  state.trash.slice().reverse().forEach(t => {
    const row = document.createElement('div'); row.className = 'trash-item';
    const icon = t.type === 'deposit' ? '✅' : '❌';
    row.innerHTML = `<div>${icon} ${t.type === 'deposit' ? '+' : '-'}${formatMoney(t.amount)} <span style="opacity:0.6;font-size:11px;margin-left:6px;">${formatDate(t.date)}</span></div><button class="restore-btn" data-id="${t.id}">↩️ Restaurar</button>`;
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

function openModal(type) {
  modalType = type;
  const title = document.getElementById('modalTitle'), sub = document.getElementById('modalSub');
  title.textContent = type === 'deposit' ? '➕ Nuevo Depósito' : '➖ Nueva Extracción';
  sub.textContent = 'Ingresa el monto y la fecha (cualquier cantidad > 0 CUP)';
  document.getElementById('inputAmount').value = '';
  document.getElementById('inputDate').value = new Date().toISOString().slice(0, 10);
  document.getElementById('inputNote').value = '';
  const sel = document.getElementById('inputCategory');
  if (sel) { sel.innerHTML = ''; getCategoryNames().forEach(c => { const o = document.createElement('option'); o.value = c; o.textContent = c; sel.appendChild(o); }); }
  const rg = document.getElementById('roundGroup'); if (rg) rg.style.display = (type === 'deposit') ? 'block' : 'none';
  const rc = document.getElementById('inputRound'); if (rc) rc.checked = false;
  document.getElementById('modalOverlay').classList.add('active');
  unlockAudio();
}
function closeModal() { document.getElementById('modalOverlay')?.classList.remove('active'); }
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
  if (!amount || amount <= 0) { showToast('Ingresa un monto mayor que 0', 'error'); return; }
  if (!dateStr) { showToast('Selecciona una fecha válida', 'error'); return; }
  let finalNote = note || '';
  if (round) { const rounded = Math.ceil(amount / 100) * 100; const diff = (rounded - amount).toFixed(2); finalNote = (finalNote ? finalNote + ' · ' : '') + `redondeo +${diff}`; amount = rounded; }
  withLoading(btn, () => {
    state.deposits.push({ id: Date.now() + '-' + Math.random().toString(36).slice(2, 7), type: modalType, amount: Math.round(amount * 100) / 100, date: dateStr, note: finalNote, category });
    saveState(); render(); closeModal();
    if (modalType === 'deposit') { playDepositSound(); speakText(t('successDeposit')); showToast('¡Su depósito ha llegado con éxito!', 'success'); launchConfetti(); vibrate(40); }
    else { playWithdrawSound(); speakText(t('successWithdraw')); showToast('¡Su extracción se ha realizado con éxito!', 'success'); vibrate(40); }
  });
}
function openEditModal(id) {
  const d = state.deposits.find(x => x.id === id); if (!d) return;
  editingId = id;
  document.getElementById('editAmount').value = d.amount;
  document.getElementById('editDate').value = d.date;
  document.getElementById('editNote').value = d.note || '';
  const sel = document.getElementById('editCategory'); sel.innerHTML = '';
  getCategoryNames().forEach(c => { const o = document.createElement('option'); o.value = c; o.textContent = c; sel.appendChild(o); });
  sel.value = d.category || 'General';
  document.getElementById('editModalOverlay').classList.add('active');
}
function closeEditModal() { document.getElementById('editModalOverlay')?.classList.remove('active'); editingId = null; }
function saveEdit() {
  const btn = document.getElementById('btnSaveEdit');
  const amount = Number(document.getElementById('editAmount').value);
  const dateStr = document.getElementById('editDate').value;
  const note = document.getElementById('editNote').value.trim();
  const category = document.getElementById('editCategory').value || 'General';
  if (!amount || amount <= 0) { showToast('Monto inválido', 'error'); return; }
  const d = state.deposits.find(x => x.id === editingId); if (!d) { closeEditModal(); return; }
  withLoading(btn, () => { d.amount = Math.round(amount * 100) / 100; d.date = dateStr; d.note = note; d.category = category; saveState(); render(); closeEditModal(); showToast('Movimiento actualizado', 'success'); });
}

async function createAccount() {
  const user = document.getElementById('createUser').value.trim();
  const email = document.getElementById('createEmail').value.trim();
  const pass = document.getElementById('createPass').value;
  const pass2 = document.getElementById('createPass2').value;
  const secQ = document.getElementById('createSecQ').value;
  const secA = document.getElementById('createSecA').value.trim().toLowerCase();
  const errEl = document.getElementById('createError'); errEl.textContent = '';
  if (!user) { errEl.textContent = 'Ingresa un usuario'; return; }
  if (pass.length < 4) { errEl.textContent = 'Contraseña mínimo 4 caracteres'; return; }
  if (pass !== pass2) { errEl.textContent = 'Las contraseñas no coinciden'; return; }
  if (!secA) { errEl.textContent = 'Ingresa respuesta de seguridad'; return; }
  const salt = randomSalt();
  const passHash = await sha256(pass + salt);
  const secAHash = await sha256(secA + salt);
  profiles[activeProfileId].account = { user, email, passHash, salt, secQ, secAHash, createdAt: Date.now() };
  saveProfiles();
  saveSession(30);
  closeCreateForm();
  enterAppAfterLogin();
  showToast('¡Cuenta creada con éxito!', 'success');
}
function closeCreateForm() { document.getElementById('createForm').style.display = 'none'; document.getElementById('loginScreen').style.display = 'none'; }
async function doLogin() {
  const errEl = document.getElementById('loginError'); errEl.textContent = '';
  const acc = profiles[activeProfileId]?.account;
  if (!acc) { errEl.textContent = 'No hay cuenta configurada'; return; }
  const user = document.getElementById('loginUser').value.trim();
  const pass = document.getElementById('loginPass').value;
  const remember = document.getElementById('loginRemember').checked;
  if (!user || !pass) { errEl.textContent = 'Ingresa usuario y contraseña'; return; }
  const matchUser = user === acc.user || (acc.email && user === acc.email);
  if (!matchUser) { errEl.textContent = 'Usuario no encontrado'; return; }
  const passHash = await sha256(pass + acc.salt);
  if (passHash !== acc.passHash) { errEl.textContent = 'Contraseña incorrecta'; return; }
  saveSession(remember ? 30 : 0);
  document.getElementById('loginScreen').style.display = 'none';
  enterAppAfterLogin();
  showToast(`¡Bienvenido de nuevo, ${acc.user}!`, 'success');
}
function showForgotForm() {
  const acc = profiles[activeProfileId]?.account; if (!acc) return;
  document.getElementById('loginForm').style.display = 'none';
  document.getElementById('forgotForm').style.display = 'block';
  const qMap = { mascota: '¿Cómo se llamaba tu primera mascota?', ciudad: '¿En qué ciudad naciste?', madre: '¿Cuál es el nombre de soltera de tu madre?', escuela: '¿Cómo se llamaba tu primera escuela?', comida: '¿Cuál es tu comida favorita?' };
  document.getElementById('forgotQuestion').textContent = qMap[acc.secQ] || 'Pregunta de seguridad';
}
async function resetPassword() {
  const acc = profiles[activeProfileId]?.account; if (!acc) return;
  const errEl = document.getElementById('forgotError'); errEl.textContent = '';
  const answer = document.getElementById('forgotAnswer').value.trim().toLowerCase();
  const p1 = document.getElementById('forgotNewPass').value;
  const p2 = document.getElementById('forgotNewPass2').value;
  if (p1.length < 4) { errEl.textContent = 'Contraseña mínimo 4 caracteres'; return; }
  if (p1 !== p2) { errEl.textContent = 'Las contraseñas no coinciden'; return; }
  const ansHash = await sha256(answer + acc.salt);
  if (ansHash !== acc.secAHash) { errEl.textContent = 'Respuesta incorrecta'; return; }
  acc.passHash = await sha256(p1 + acc.salt);
  saveProfiles();
  document.getElementById('forgotForm').style.display = 'none';
  document.getElementById('loginForm').style.display = 'block';
  document.getElementById('forgotAnswer').value = ''; document.getElementById('forgotNewPass').value = ''; document.getElementById('forgotNewPass2').value = '';
  showToast('Contraseña cambiada con éxito', 'success');
}
function backToLogin() { document.getElementById('forgotForm').style.display = 'none'; document.getElementById('loginForm').style.display = 'block'; }

function enterAppAfterLogin() {
  const session = getSession();
  if (session && session.profileId === activeProfileId) { enterApp(false); return; }
  document.getElementById('pinScreen').style.display = 'flex';
  document.getElementById('pinSubtitle').textContent = `Ingresa tu PIN de ${profiles[activeProfileId]?.name || 'Principal'}`;
  updateBiometricUI();
}
function enterApp(isPanic = false) {
  panicMode = isPanic;
  if (isPanic) state = defaultState();
  document.getElementById('loadingScreen')?.classList.add('hidden');
  document.getElementById('loginScreen').style.display = 'none';
  document.getElementById('pinScreen').style.display = 'none';
  document.getElementById('app').style.display = 'block';
  pinBuffer = ''; renderPinDots(); updatePinError('');
  render(); setupAutoLock();
  if (pendingAction) { const a = pendingAction; pendingAction = null; setTimeout(() => openModal(a), 400); }
  setTimeout(() => autoSync(), 600);
}

function detectBiometricType() {
  const ua = navigator.userAgent || '';
  const isMobile = /iPhone|iPad|iPod|Android/i.test(ua);
  const isIOS = /iPhone|iPad|iPod/i.test(ua);
  const isMac = /Mac/i.test(ua);
  const isWindows = /Windows/i.test(ua);
  if (isIOS) return { icon: '📸', text: 'Desbloquear con Face ID / Touch ID' };
  if (isMobile) return { icon: '👆', text: 'Desbloquear con huella / rostro' };
  if (isMac) return { icon: '👆', text: 'Desbloquear con Touch ID' };
  if (isWindows) return { icon: '👆', text: 'Desbloquear con Windows Hello' };
  return { icon: '👆', text: 'Desbloquear con biometría' };
}
async function registerBiometric() {
  if (!window.PublicKeyCredential) { showToast('Biometría no soportada en este navegador', 'error'); return; }
  try {
    const available = await PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable();
    if (!available) { showToast('Huella/rostro no disponible en este dispositivo', 'error'); return; }
    const challenge = new Uint8Array(32); crypto.getRandomValues(challenge);
    const userId = new Uint8Array(16); crypto.getRandomValues(userId);
    const cred = await navigator.credentials.create({
      publicKey: { challenge, rp: { name: 'Gestor de Ahorro' }, user: { id: userId, name: 'usuario_' + activeProfileId, displayName: profiles[activeProfileId]?.name || 'Usuario' }, pubKeyCredParams: [{ alg: -7, type: 'public-key' }, { alg: -257, type: 'public-key' }], authenticatorSelection: { authenticatorAttachment: 'platform', userVerification: 'required' }, timeout: 60000 }
    });
    if (cred) { const idStr = btoa(String.fromCharCode(...new Uint8Array(cred.rawId))); localStorage.setItem(BIO_KEY + '_' + activeProfileId, idStr); showToast('Huella/rostro activado ✅', 'success'); updateBiometricUI(); updateSoundButtonsUI(); }
  } catch (e) { showToast('Cancelado o error al activar biometría', 'error'); }
}
function disableBiometric() { localStorage.removeItem(BIO_KEY + '_' + activeProfileId); updateBiometricUI(); updateSoundButtonsUI(); showToast('Biometría desactivada', 'success'); }
function updateBiometricUI() {
  const hasBio = !!localStorage.getItem(BIO_KEY + '_' + activeProfileId);
  const btn = document.getElementById('btnBiometric'); if (btn) btn.style.display = hasBio ? 'flex' : 'none';
  const bioType = detectBiometricType();
  const iconEl = document.getElementById('bioIcon'); const textEl = document.getElementById('bioText');
  if (iconEl) iconEl.textContent = bioType.icon;
  if (textEl) textEl.textContent = bioType.text;
  const descEl = document.getElementById('bioStatusDesc'); if (descEl) descEl.textContent = hasBio ? `✅ Activada (${bioType.text})` : `Detectado: ${bioType.text}`;
  const bt = document.getElementById('btnBiometricToggle'); if (bt) bt.textContent = hasBio ? 'Desactivar' : 'Activar';
}
async function unlockWithBiometric() {
  const idStr = localStorage.getItem(BIO_KEY + '_' + activeProfileId); if (!idStr) return;
  try {
    const rawId = Uint8Array.from(atob(idStr), c => c.charCodeAt(0));
    const challenge = new Uint8Array(32); crypto.getRandomValues(challenge);
    const assertion = await navigator.credentials.get({ publicKey: { challenge, allowCredentials: [{ id: rawId, type: 'public-key' }], userVerification: 'required', timeout: 60000 } });
    if (assertion) enterApp(false);
  } catch (e) { showToast('Verificación cancelada', 'error'); }
}

function renderPinDots() { document.querySelectorAll('#pinDisplay .pin-dot').forEach((d, i) => d.classList.toggle('filled', i < pinBuffer.length)); }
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
      if (pinBuffer === currentPin || isPanic) { saveSession(0); enterApp(!!isPanic); }
      else {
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
  const k = document.getElementById('pinKeypad'); if (!k || k.dataset.bound === 'true') return;
  k.dataset.bound = 'true';
  k.addEventListener('click', (e) => {
    const b = e.target.closest('.pin-key'); if (!b || b.disabled) return;
    playButtonSound(); vibrate(15);
    if (b.dataset.num !== undefined) handlePinKey(b.dataset.num);
    else if (b.dataset.action) handlePinKey(b.dataset.action);
  });
}
function flashPinKey(key) {
  let selector; if (key === 'del') selector = '.pin-key.del'; else if (key === 'clear') selector = '.pin-key[data-action="clear"]'; else selector = `.pin-key[data-num="${key}"]`;
  const btn = document.querySelector(selector); if (!btn) return;
  btn.style.transform = 'scale(0.9)'; btn.style.background = 'rgba(248,165,214,0.5)';
  setTimeout(() => { btn.style.transform = ''; btn.style.background = ''; }, 120);
}
function initPinKeyboard() {
  document.addEventListener('keydown', (e) => {
    const pinScreen = document.getElementById('pinScreen');
    if (!pinScreen || pinScreen.style.display === 'none') return;
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const k = e.key;
    if (/^[0-9]$/.test(k)) { e.preventDefault(); flashPinKey(k); playButtonSound(); handlePinKey(k); }
    else if (k === 'Backspace') { e.preventDefault(); flashPinKey('del'); playButtonSound(); handlePinKey('del'); }
    else if (k === 'Delete' || k === 'Escape' || k.toLowerCase() === 'c') { e.preventDefault(); flashPinKey('clear'); playButtonSound(); handlePinKey('clear'); }
  });
}
function openPinModal() { document.getElementById('oldPin').value = ''; document.getElementById('newPin').value = ''; document.getElementById('confirmPin').value = ''; document.getElementById('pinModalOverlay').classList.add('active'); }
function closePinModal() { document.getElementById('pinModalOverlay')?.classList.remove('active'); }
function confirmPinChange() {
  const btn = document.getElementById('btnConfirmPinModal');
  const o = document.getElementById('oldPin').value.trim(), n = document.getElementById('newPin').value.trim(), c = document.getElementById('confirmPin').value.trim();
  if (o !== currentPin) { showToast('PIN actual incorrecto', 'error'); return; }
  if (!/^\d{4}$/.test(n)) { showToast('El nuevo PIN debe tener 4 dígitos', 'error'); return; }
  if (n !== c) { showToast('Los PIN no coinciden', 'error'); return; }
  withLoading(btn, () => { currentPin = n; profiles[activeProfileId].pin = n; saveProfiles(); clearSession(); closePinModal(); showToast('PIN cambiado con éxito', 'success'); });
}

function openGoalModal() { renderGoalModalList(); document.getElementById('newGoalName').value = ''; document.getElementById('goalInput').value = ''; document.getElementById('goalDeadline').value = ''; document.getElementById('goalModalOverlay').classList.add('active'); }
function closeGoalModal() { document.getElementById('goalModalOverlay')?.classList.remove('active'); }
function renderGoalModalList() {
  const list = document.getElementById('goalModalList'); if (!list) return;
  list.innerHTML = '';
  if (!state.goals.length) { list.innerHTML = '<div class="empty-msg">Sin metas</div>'; return; }
  state.goals.forEach((g, idx) => {
    const row = document.createElement('div'); row.className = 'goal-mini';
    row.innerHTML = `<span>${idx === 0 ? '⭐ ' : '📌 '}${g.name} — ${formatMoney(g.target)}${g.deadline ? ' 📅 ' + g.deadline : ''}</span><button class="btn tiny danger" data-delg="${g.id}">🗑️</button>`;
    list.appendChild(row);
  });
  list.querySelectorAll('[data-delg]').forEach(b => b.addEventListener('click', () => {
    state.goals = state.goals.filter(g => g.id !== b.dataset.delg);
    if (!state.goals.length) state.goals.push({ id: 'g_main', name: 'Meta Principal', target: 0 });
    state.goal = state.goals[0].target || 0;
    saveState(); renderGoalModalList(); render();
  }));
}
function confirmGoal() {
  const btn = document.getElementById('btnConfirmGoalModal');
  const name = (document.getElementById('newGoalName').value.trim()) || 'Meta Principal';
  const target = Number(document.getElementById('goalInput').value);
  const deadline = document.getElementById('goalDeadline').value || '';
  if (!target || target <= 0) { showToast('Ingresa un monto válido', 'error'); return; }
  withLoading(btn, () => {
    state.goals.push({ id: 'g_' + Date.now(), name, target: Math.round(target * 100) / 100, deadline });
    state.goal = state.goals[0].target || 0;
    saveState(); render(); renderGoalModalList();
    document.getElementById('newGoalName').value = ''; document.getElementById('goalInput').value = ''; document.getElementById('goalDeadline').value = '';
    showToast(`Meta "${name}" agregada`, 'success');
  });
}

function openProfilesModal() { renderProfilesList(); document.getElementById('profilesModalOverlay').classList.add('active'); }
function closeProfilesModal() { document.getElementById('profilesModalOverlay')?.classList.remove('active'); }
function renderProfilesList() {
  const list = document.getElementById('profilesList'); if (!list) return;
  list.innerHTML = '';
  Object.entries(profiles).forEach(([id, p]) => {
    const row = document.createElement('div');
    row.className = 'profile-item' + (id === activeProfileId ? ' active' : '');
    row.innerHTML = `<div class="profile-name">${p.name}${id === activeProfileId ? ' ✓' : ''}${p.account ? ' 👤' : ''}</div><div class="profile-actions">${id !== activeProfileId ? `<button class="btn tiny secondary" data-switch="${id}">Cambiar</button>` : ''}${id !== 'principal' ? `<button class="btn tiny danger" data-delete="${id}">🗑️</button>` : ''}</div>`;
    list.appendChild(row);
  });
  list.querySelectorAll('[data-switch]').forEach(b => b.addEventListener('click', () => {
    activeProfileId = b.dataset.switch; localStorage.setItem(ACTIVE_PROFILE_KEY, activeProfileId);
    clearSession(); loadState(); closeProfilesModal(); updateBiometricUI();
    if (profiles[activeProfileId].account) showLoginScreen(); else enterAppAfterLogin();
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
    const id = 'p_' + Date.now(); profiles[id] = { name, pin }; saveProfiles();
    document.getElementById('newProfileName').value = ''; document.getElementById('newProfilePin').value = '';
    renderProfilesList(); showToast(`Perfil "${name}" creado`, 'success');
  });
}

function updateAccountUI() {
  const acc = profiles[activeProfileId]?.account;
  const desc = document.getElementById('accountStatusDesc');
  if (desc) desc.textContent = acc ? `✅ ${acc.user}${acc.email ? ' · ' + acc.email : ''}` : 'Sin cuenta configurada (solo PIN)';
}
function openAccountModal() {
  const acc = profiles[activeProfileId]?.account;
  document.getElementById('accountInfo').innerHTML = acc ? `<div class="config-item"><span>Usuario:</span><strong>${acc.user}</strong></div>${acc.email ? `<div class="config-item"><span>Email:</span><strong>${acc.email}</strong></div>` : ''}` : '<div class="config-item">Aún no tienes cuenta configurada. Crea una para mayor seguridad.</div>';
  document.getElementById('accountCreateForm').style.display = 'block';
  document.getElementById('accUser').value = acc?.user || '';
  document.getElementById('accEmail').value = acc?.email || '';
  document.getElementById('accPass').value = ''; document.getElementById('accPass2').value = '';
  document.getElementById('accSecQ').value = acc?.secQ || 'mascota';
  document.getElementById('accSecA').value = '';
  document.getElementById('accountError').textContent = '';
  document.getElementById('accountModalOverlay').classList.add('active');
}
function closeAccountModal() { document.getElementById('accountModalOverlay')?.classList.remove('active'); }
async function saveAccount() {
  const btn = document.getElementById('btnSaveAccount');
  const user = document.getElementById('accUser').value.trim();
  const email = document.getElementById('accEmail').value.trim();
  const pass = document.getElementById('accPass').value;
  const pass2 = document.getElementById('accPass2').value;
  const secQ = document.getElementById('accSecQ').value;
  const secA = document.getElementById('accSecA').value.trim().toLowerCase();
  const errEl = document.getElementById('accountError'); errEl.textContent = '';
  if (!user) { errEl.textContent = 'Ingresa un usuario'; return; }
  const existing = profiles[activeProfileId]?.account;
  if (!existing) {
    if (pass.length < 4) { errEl.textContent = 'Contraseña mínimo 4 caracteres'; return; }
    if (pass !== pass2) { errEl.textContent = 'Las contraseñas no coinciden'; return; }
    if (!secA) { errEl.textContent = 'Ingresa respuesta de seguridad'; return; }
  }
  withLoading(btn, async () => {
    const salt = existing?.salt || randomSalt();
    const passHash = (pass && pass.length >= 4 && pass === pass2) ? await sha256(pass + salt) : existing?.passHash;
    const secAHash = secA ? await sha256(secA + salt) : existing?.secAHash;
    if (!passHash || !secAHash) { errEl.textContent = 'Faltan datos'; return; }
    profiles[activeProfileId].account = { user, email, passHash, salt, secQ, secAHash, createdAt: existing?.createdAt || Date.now() };
    saveProfiles(); closeAccountModal(); updateAccountUI(); render();
    showToast('Cuenta actualizada', 'success');
  });
}

function exportData() {
  const data = { version: 5, exportDate: new Date().toISOString(), deposits: state.deposits, trash: state.trash, goal: state.goal, goals: state.goals, categories: state.categories, debts: state.debts, recurring: state.recurring };
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a'); a.href = url; a.download = `ahorro-respaldo-${new Date().toISOString().slice(0, 10)}.json`;
  a.click(); URL.revokeObjectURL(url); showToast('Respaldo descargado', 'success');
}
function importData(file) {
  const r = new FileReader();
  r.onload = (e) => {
    try {
      const data = JSON.parse(e.target.result);
      if (!data || !Array.isArray(data.deposits)) { showToast('Archivo inválido', 'error'); return; }
      if (!confirm('¿Reemplazar todos los datos actuales con el respaldo?')) return;
      state.deposits = data.deposits; state.trash = data.trash || []; state.goal = data.goal || 0;
      state.goals = data.goals || [{ id: 'g_main', name: 'Meta Principal', target: state.goal }];
      state.categories = data.categories || ['General']; state.debts = data.debts || [];
      state.recurring = data.recurring || state.recurring;
      saveState(); render(); showToast('Respaldo importado con éxito', 'success');
    } catch { showToast('Error al leer el archivo', 'error'); }
  };
  r.readAsText(file);
}
function exportPDF() {
  const total = getBalance();
  let html = `<html><head><title>Reporte de Ahorro</title><style>body{font-family:Arial;padding:30px;color:#2d0a4e;}h1{color:#8b2fc9;}h2{color:#d946a8;margin-top:24px;}table{width:100%;border-collapse:collapse;margin-top:12px;}th,td{padding:8px;border-bottom:1px solid #ddd;font-size:13px;}th{background:#f5e6ff;color:#5b1a8a;}.total{font-size:20px;font-weight:bold;color:#d946a8;margin-top:16px;}.deposit{color:#22a06b;}.withdraw{color:#e53e3e;}</style></head><body><h1>💰 Reporte de Ahorro</h1><p>Generado: ${new Date().toLocaleString('es-ES')}</p><p class="total">Balance total: ${formatMoney(total)}</p><h2>Movimientos</h2><table><tr><th>Fecha</th><th>Tipo</th><th>Categoría</th><th>Monto</th><th>Nota</th></tr>`;
  state.deposits.slice().sort((a, b) => a.date.localeCompare(b.date)).forEach(d => {
    html += `<tr><td>${formatDate(d.date)}</td><td class="${d.type}">${d.type === 'deposit' ? '✅ Depósito' : '❌ Extracción'}</td><td>${d.category || 'General'}</td><td class="${d.type}">${d.type === 'deposit' ? '+' : '-'}${formatMoney(d.amount)}</td><td>${d.note || '—'}</td></tr>`;
  });
  html += `</table></body></html>`;
  const blob = new Blob([html], { type: 'text/html' }); const url = URL.createObjectURL(blob);
  const a = document.createElement('a'); a.href = url; a.download = `reporte-ahorro-${new Date().toISOString().slice(0, 10)}.html`;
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
    r.innerHTML = `<div>💰 <strong>Monto final: ${formatMoney(Math.round(total))}</strong></div><div style="margin-top:8px;">📊 Total invertido: ${formatMoney(invested)}</div><div>✨ Intereses ganados: <strong style="color:#4ade80;">+${formatMoney(Math.round(interest))}</strong></div>`;
  });
}

function applyTheme() {
  const t = localStorage.getItem(THEME_KEY) || 'dark';
  document.body.classList.toggle('light-theme', t === 'light');
  document.body.classList.toggle('theme-amoled', t === 'amoled');
  document.body.classList.toggle('theme-ocean', t === 'ocean');
  document.body.classList.toggle('theme-emerald', t === 'emerald');
  document.body.classList.toggle('theme-sunset', t === 'sunset');
  updateThemeUI();
  document.body.classList.toggle('discreet', localStorage.getItem(DISCREET_KEY) === 'true');
  document.body.classList.toggle('large-font', localStorage.getItem(LARGE_KEY) === 'true');
  document.body.classList.toggle('high-contrast', localStorage.getItem(CONTRAST_KEY) === 'true');
  applyFont(); applyColors();
}
function updateThemeUI() {
  const t = localStorage.getItem(THEME_KEY) || 'dark';
  const map = { dark: 'Oscuro 🌙', light: 'Claro ☀️', amoled: 'AMOLED Negro ⚫', ocean: 'Océano 🌊', emerald: 'Esmeralda 🌿', sunset: 'Atardecer 🌅' };
  const d = document.getElementById('themeStatusDesc'); if (d) d.textContent = `Tema actual: ${map[t] || t}`;
  const ts = document.getElementById('themeSelect'); if (ts && ts.value !== t) ts.value = t;
}

const FONTS = [
  { id: 'Outfit', name: 'Outfit (Moderna)', css: 'Outfit', url: 'Outfit:wght@300;400;500;600;700;800' },
  { id: 'Poppins', name: 'Poppins (Clásica)', css: 'Poppins', url: 'Poppins:wght@300;400;500;600;700' },
  { id: 'Plus Jakarta Sans', name: 'Plus Jakarta Sans', css: 'Plus Jakarta Sans', url: 'Plus+Jakarta+Sans:wght@300;400;500;600;700;800' },
  { id: 'Sora', name: 'Sora (Tech)', css: 'Sora', url: 'Sora:wght@300;400;500;600;700;800' },
  { id: 'DM Sans', name: 'DM Sans (Limpia)', css: 'DM Sans', url: 'DM+Sans:wght@300;400;500;600;700' },
  { id: 'Manrope', name: 'Manrope (Suave)', css: 'Manrope', url: 'Manrope:wght@300;400;500;600;700;800' },
  { id: 'Quicksand', name: 'Quicksand (Redonda)', css: 'Quicksand', url: 'Quicksand:wght@300;400;500;600;700' },
  { id: 'Fredoka', name: 'Fredoka (Divertida)', css: 'Fredoka', url: 'Fredoka:wght@300;400;500;600;700' },
  { id: 'Bricolage Grotesque', name: 'Bricolage Grotesque', css: 'Bricolage Grotesque', url: 'Bricolage+Grotesque:wght@300;400;500;600;700;800' },
  { id: 'Playfair Display', name: 'Playfair Display (Lujo)', css: 'Playfair Display', url: 'Playfair+Display:wght@400;500;600;700;800' },
  { id: 'Unbounded', name: 'Unbounded (Futurista)', css: 'Unbounded', url: 'Unbounded:wght@400;600;700' }
];
const PALETTES = [
  { id: 'purple-pink', name: 'Morado / Rosa', c1: '#8b2fc9', c2: '#d946a8', light: '#f8a5d6', bg1: '#2d0a4e', bg2: '#5b1a8a' },
  { id: 'blue-cyan', name: 'Azul / Cian', c1: '#1d4ed8', c2: '#06b6d4', light: '#67e8f9', bg1: '#0a1931', bg2: '#185adb' },
  { id: 'green-mint', name: 'Verde / Menta', c1: '#047857', c2: '#10b981', light: '#6ee7b7', bg1: '#022c22', bg2: '#065f46' },
  { id: 'sunset-orange', name: 'Atardecer / Naranja', c1: '#b91c1c', c2: '#f97316', light: '#fdba74', bg1: '#4a1c40', bg2: '#7f1d1d' },
  { id: 'red-rose', name: 'Rojo / Rosa', c1: '#be123c', c2: '#fb7185', light: '#fda4af', bg1: '#3b0718', bg2: '#881337' },
  { id: 'gold-dark', name: 'Dorado / Ámbar', c1: '#b45309', c2: '#f59e0b', light: '#fcd34d', bg1: '#1c1002', bg2: '#451a03' },
  { id: 'neon-black', name: 'Neón / Negro', c1: '#7c3aed', c2: '#00f5d4', light: '#a7f3d0', bg1: '#000000', bg2: '#111111' },
  { id: 'pastel-candy', name: 'Pastel / Caramelo', c1: '#a855f7', c2: '#ec4899', light: '#fbcfe8', bg1: '#3b0764', bg2: '#701a75' }
];
function loadGoogleFont(fontObj) {
  const id = 'gfont-' + fontObj.id.replace(/\s+/g, '-').toLowerCase();
  if (document.getElementById(id)) return;
  const link = document.createElement('link');
  link.id = id; link.rel = 'stylesheet';
  link.href = `https://fonts.googleapis.com/css2?family=${fontObj.url}&display=swap`;
  document.head.appendChild(link);
}
function applyFont() {
  const fontId = localStorage.getItem(FAMILY_KEY) || 'Outfit';
  const fontObj = FONTS.find(f => f.id === fontId) || FONTS[0];
  loadGoogleFont(fontObj);
  document.documentElement.style.setProperty('--font-main', `'${fontObj.css}', 'Poppins', system-ui, sans-serif`);
  const prev = document.getElementById('fontPreview'); if (prev) prev.style.fontFamily = `'${fontObj.css}', sans-serif`;
  const sel = document.getElementById('fontSelect'); if (sel) sel.value = fontObj.id;
  if (chartInstance) renderChart(); if (typeChartInstance) renderTypeChart(); if (sobresChartInstance) renderSobres();
}
function applyColors() {
  let pal = null; try { pal = JSON.parse(localStorage.getItem(PALETTE_KEY) || 'null'); } catch {}
  if (!pal) pal = PALETTES[0];
  document.documentElement.style.setProperty('--accent-1', pal.c1);
  document.documentElement.style.setProperty('--accent-2', pal.c2);
  document.documentElement.style.setProperty('--accent-light', pal.light || pal.c2);
  document.documentElement.style.setProperty('--bg-1', pal.bg1 || '#2d0a4e');
  document.documentElement.style.setProperty('--bg-2', pal.bg2 || '#5b1a8a');
  const cp = document.getElementById('colorPrimary'); if (cp) cp.value = pal.c1;
  const cs = document.getElementById('colorSecondary'); if (cs) cs.value = pal.c2;
  document.querySelectorAll('#paletteSwatches .swatch').forEach(sw => sw.classList.toggle('active', sw.dataset.pal === pal.id));
  if (chartInstance) renderChart(); if (typeChartInstance) renderTypeChart(); if (sobresChartInstance) renderSobres();
}
function populateFontsAndColors() {
  const sel = document.getElementById('fontSelect');
  if (sel) {
    sel.innerHTML = '';
    FONTS.forEach(f => { const o = document.createElement('option'); o.value = f.id; o.textContent = f.name; sel.appendChild(o); });
    sel.value = localStorage.getItem(FAMILY_KEY) || 'Outfit';
  }
  const sw = document.getElementById('paletteSwatches');
  if (sw) {
    sw.innerHTML = '';
    PALETTES.forEach(p => {
      const b = document.createElement('button');
      b.type = 'button'; b.className = 'swatch'; b.dataset.pal = p.id; b.title = p.name;
      b.style.background = `linear-gradient(135deg, ${p.c1}, ${p.c2})`;
      b.addEventListener('click', () => { localStorage.setItem(PALETTE_KEY, JSON.stringify(p)); applyColors(); showToast(`Paleta: ${p.name}`, 'success'); });
      sw.appendChild(b);
    });
  }
  applyFont(); applyColors();
}

function checkRecurringBanner() {
  const banner = document.getElementById('recurringBanner'), text = document.getElementById('recurringText');
  if (!banner) return;
  const r = state.recurring, today = new Date(), todayISO = today.toISOString().slice(0, 10);
  if (!r || !r.enabled || !(r.amount > 0)) { banner.style.display = 'none'; return; }
  if (today.getDay() !== Number(r.day) || r.lastRun === todayISO) { banner.style.display = 'none'; return; }
  banner.style.display = 'flex';
  if (text) text.textContent = `💰 Ahorro programado pendiente: ${formatMoney(r.amount)} (${r.category || 'General'})`;
}
function applyRecurring() {
  const r = state.recurring; if (!r || !r.enabled) return;
  const todayISO = new Date().toISOString().slice(0, 10);
  state.deposits.push({ id: Date.now() + '-' + Math.random().toString(36).slice(2, 7), type: 'deposit', amount: Math.round(r.amount * 100) / 100, date: todayISO, note: 'Ahorro programado semanal', category: r.category || 'General' });
  r.lastRun = todayISO; saveState(); render();
  playDepositSound(); speakText(t('successDeposit'));
  showToast(`¡Ahorro programado de ${formatMoney(r.amount)} registrado!`, 'success'); launchConfetti();
}
function skipRecurring() { const todayISO = new Date().toISOString().slice(0, 10); state.recurring.lastRun = todayISO; saveState(); checkRecurringBanner(); showToast('Omitido por hoy', 'info'); }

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
  ['click', 'keydown', 'mousemove', 'touchstart'].forEach(ev => document.addEventListener(ev, reset, { passive: true }));
  reset();
}

async function setupNotifications() {
  if (!('Notification' in window)) { showToast('Tu navegador no soporta notificaciones', 'error'); return; }
  const p = await Notification.requestPermission();
  if (p === 'granted') { localStorage.setItem(NOTIFY_KEY, 'true'); showToast('Notificaciones activadas', 'success'); new Notification('💰 Gestor de Ahorro', { body: '¡Notificaciones activadas!' }); scheduleDailyReminder(); }
  else showToast('Permiso denegado', 'error');
}
function scheduleDailyReminder() {
  setInterval(() => {
    if (localStorage.getItem(NOTIFY_KEY) !== 'true') return;
    if (Notification.permission !== 'granted') return;
    const today = new Date().toISOString().slice(0, 10);
    const savedToday = state.deposits.some(d => d.date === today && d.type === 'deposit');
    if (!savedToday && new Date().getHours() >= 20) {
      const streak = getCurrentStreak();
      new Notification('🔥 Racha en peligro', { body: streak > 0 ? `¡No pierdas tu racha de ${streak} días!` : '¡Hoy aún no has ahorrado!' });
    }
  }, 3600000);
}

function toggleEncryption() {
  const btn = document.getElementById('btnEncrypt');
  if (isEncrypted()) { if (!confirm('¿Desactivar el cifrado?')) return; withLoading(btn, () => { localStorage.setItem(ENCRYPTED_KEY, 'false'); saveState(); btn.textContent = 'Activar'; showToast('Cifrado desactivado', 'success'); }); }
  else { if (!confirm('¿Activar el cifrado AES-256 con tu PIN?')) return; withLoading(btn, () => { localStorage.setItem(ENCRYPTED_KEY, 'true'); saveState(); btn.textContent = 'Desactivar'; showToast('Cifrado activado', 'success'); }); }
}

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
function closeCloudModal() { document.getElementById('cloudModalOverlay')?.classList.remove('active'); }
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
  const payload = JSON.stringify({ version: 5, exportDate: new Date().toISOString(), updatedAt: state.updatedAt || Date.now(), deposits: state.deposits, trash: state.trash, goal: state.goal, goals: state.goals, categories: state.categories, debts: state.debts, recurring: state.recurring }, null, 2);
  withLoading(btn, async () => {
    try {
      if (provider === 'github_gist') {
        const token = document.getElementById('gistToken').value.trim();
        const gistId = document.getElementById('gistId').value.trim();
        if (!token) { showToast('Ingresa tu token de GitHub Gist', 'error'); return; }
        const filename = `ahorro-respaldo-${activeProfileId}.json`;
        let res;
        if (gistId) res = await fetch(`https://api.github.com/gists/${gistId}`, { method: 'PATCH', headers: { 'Authorization': `Bearer ${token}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ files: { [filename]: { content: payload } } }) });
        else res = await fetch('https://api.github.com/gists', { method: 'POST', headers: { 'Authorization': `Bearer ${token}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ description: 'Respaldo Gestor de Ahorro', public: false, files: { [filename]: { content: payload } } }) });
        if (!res.ok) throw new Error('Error GitHub Gist: ' + res.status);
        const data = await res.json();
        document.getElementById('gistId').value = data.id; localStorage.setItem('cloud_gist_id', data.id);
        showToast(`Respaldo subido a GitHub Gist (${data.id})`, 'success');
      } else if (provider === 'webdav') {
        const url = document.getElementById('webdavUrl').value.trim(), user = document.getElementById('webdavUser').value.trim(), pass = document.getElementById('webdavPass').value;
        if (!url) { showToast('Ingresa la URL WebDAV', 'error'); return; }
        const headers = { 'Content-Type': 'application/json' }; if (user) headers['Authorization'] = 'Basic ' + btoa(`${user}:${pass}`);
        const res = await fetch(url, { method: 'PUT', headers, body: payload });
        if (!res.ok) throw new Error('Error WebDAV: ' + res.status);
        showToast('Respaldo subido a WebDAV', 'success');
      } else if (provider === 'custom_url') {
        const url = document.getElementById('customUrl').value.trim(), token = document.getElementById('customToken').value.trim();
        if (!url) { showToast('Ingresa la URL', 'error'); return; }
        const headers = { 'Content-Type': 'application/json' }; if (token) headers['Authorization'] = token;
        const res = await fetch(url, { method: 'POST', headers, body: payload });
        if (!res.ok) throw new Error('Error servidor: ' + res.status);
        showToast('Respaldo subido a tu servidor', 'success');
      } else if (provider === 'dropbox') {
        const token = document.getElementById('dropboxToken').value.trim();
        if (!token) { showToast('Ingresa token de Dropbox', 'error'); return; }
        const res = await fetch('https://content.dropboxapi.com/2/files/upload', { method: 'POST', headers: { 'Authorization': `Bearer ${token}`, 'Dropbox-API-Arg': JSON.stringify({ path: `/ahorro-respaldo-${activeProfileId}.json`, mode: 'overwrite', autorename: true, mute: false }), 'Content-Type': 'application/octet-stream' }, body: payload });
        if (!res.ok) throw new Error('Error Dropbox: ' + res.status);
        showToast('Respaldo subido a Dropbox', 'success');
      } else showToast('Configuración guardada', 'info');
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
        const url = document.getElementById('webdavUrl').value.trim(), user = document.getElementById('webdavUser').value.trim(), pass = document.getElementById('webdavPass').value;
        if (!url) { showToast('Ingresa la URL WebDAV', 'error'); return; }
        const headers = {}; if (user) headers['Authorization'] = 'Basic ' + btoa(`${user}:${pass}`);
        const res = await fetch(url, { headers }); if (!res.ok) throw new Error('Error WebDAV: ' + res.status);
        text = await res.text();
      } else if (provider === 'custom_url') {
        const url = document.getElementById('customUrl').value.trim(), token = document.getElementById('customToken').value.trim();
        if (!url) { showToast('Ingresa la URL', 'error'); return; }
        const headers = {}; if (token) headers['Authorization'] = token;
        const res = await fetch(url, { headers }); if (!res.ok) throw new Error('Error servidor: ' + res.status);
        text = await res.text();
      } else if (provider === 'github_gist') {
        const token = document.getElementById('gistToken').value.trim(), gistId = document.getElementById('gistId').value.trim();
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
      } else { showToast('Usa Exportar/Importar JSON para este proveedor', 'info'); return; }
      if (!text) throw new Error('No se encontró respaldo');
      const data = JSON.parse(text);
      if (!data || !Array.isArray(data.deposits)) throw new Error('Respaldo inválido');
      if (!confirm('¿Reemplazar los datos actuales con el respaldo?')) return;
      state.deposits = data.deposits; state.trash = data.trash || []; state.goal = data.goal || 0;
      state.goals = data.goals || [{ id: 'g_main', name: 'Meta Principal', target: state.goal }];
      state.categories = data.categories || ['General']; state.debts = data.debts || [];
      state.recurring = data.recurring || state.recurring;
      state.updatedAt = data.updatedAt || Date.now();
      saveState(); render(); closeCloudModal(); showToast('Respaldo importado con éxito', 'success');
    } catch (err) { showToast(err.message || 'Error al descargar', 'error'); }
  });
}

function buildPayload() {
  return { version: 5, exportDate: new Date().toISOString(), updatedAt: state.updatedAt || Date.now(), deposits: state.deposits, trash: state.trash, goal: state.goal, goals: state.goals, categories: state.categories, debts: state.debts, recurring: state.recurring };
}
function mergeStates(a, b) {
  const byId = (arr) => { const m = new Map(); (arr || []).forEach(x => m.set(x.id, x)); return m; };
  const newer = (a.updatedAt || 0) >= (b.updatedAt || 0) ? a : b;
  const older = newer === a ? b : a;
  const trashMap = new Map([...byId(older.trash), ...byId(newer.trash)]);
  const trash = [...trashMap.values()];
  const trashIds = new Set(trash.map(t => t.id));
  const depMap = new Map();
  [...(older.deposits || []), ...(newer.deposits || [])].forEach(d => { if (trashIds.has(d.id)) return; depMap.set(d.id, d); });
  const deposits = [...depMap.values()].sort((x, y) => (x.date || '').localeCompare(y.date || ''));
  const cats = [...new Set([...(older.categories || ['General']), ...(newer.categories || ['General'])])];
  const goalMap = new Map();
  (older.goals || []).forEach(g => goalMap.set(g.id, g));
  (newer.goals || []).forEach(g => goalMap.set(g.id, g));
  const goals = [...goalMap.values()];
  if (!goals.length) goals.push({ id: 'g_main', name: 'Meta Principal', target: 0 });
  const debtMap = new Map();
  (older.debts || []).forEach(d => debtMap.set(d.id, d));
  (newer.debts || []).forEach(d => { if (!debtMap.has(d.id)) debtMap.set(d.id, d); else { const cur = debtMap.get(d.id); const pa = cur.payments || [], pb = d.payments || []; if (pb.length > pa.length) cur.payments = pb; } });
  return { deposits, trash, categories: cats, goals, debts: [...debtMap.values()], goal: goals[0]?.target || newer.goal || 0, recurring: newer.recurring || older.recurring, updatedAt: Math.max(a.updatedAt || 0, b.updatedAt || 0) };
}
async function cloudFetchData(provider) {
  try {
    if (provider === 'github_gist') {
      const token = localStorage.getItem('cloud_gist_token') || '', gistId = localStorage.getItem('cloud_gist_id') || '';
      if (!token || !gistId) return null;
      const res = await fetch(`https://api.github.com/gists/${gistId}`, { headers: { 'Authorization': `Bearer ${token}` } });
      if (!res.ok) return null;
      const data = await res.json(); const files = Object.values(data.files || {});
      if (!files.length) return null;
      return JSON.parse(files[0].content);
    }
    if (provider === 'webdav') {
      const url = localStorage.getItem('cloud_webdav_url') || '', user = localStorage.getItem('cloud_webdav_user') || '', pass = localStorage.getItem('cloud_webdav_pass') || '';
      if (!url) return null;
      const headers = {}; if (user) headers['Authorization'] = 'Basic ' + btoa(`${user}:${pass}`);
      const res = await fetch(url, { headers });
      if (res.status === 404 || !res.ok) return null;
      return JSON.parse(await res.text());
    }
    if (provider === 'custom_url') {
      const url = localStorage.getItem('cloud_custom_url') || '', token = localStorage.getItem('cloud_custom_token') || '';
      if (!url) return null;
      const headers = {}; if (token) headers['Authorization'] = token;
      const res = await fetch(url, { headers });
      if (res.status === 404 || !res.ok) return null;
      return JSON.parse(await res.text());
    }
    if (provider === 'dropbox') {
      const token = localStorage.getItem('cloud_dropbox_token') || '';
      if (!token) return null;
      const res = await fetch('https://content.dropboxapi.com/2/files/download', { method: 'POST', headers: { 'Authorization': `Bearer ${token}`, 'Dropbox-API-Arg': JSON.stringify({ path: `/ahorro-respaldo-${activeProfileId}.json` }) } });
      if (!res.ok) return null;
      return JSON.parse(await res.text());
    }
  } catch { return null; }
  return null;
}
async function cloudPushData(payload, provider) {
  const body = JSON.stringify(payload, null, 2);
  if (provider === 'github_gist') {
    const token = localStorage.getItem('cloud_gist_token') || '';
    let gistId = localStorage.getItem('cloud_gist_id') || '';
    if (!token) throw new Error('Falta token Gist');
    const filename = `ahorro-respaldo-${activeProfileId}.json`;
    let res;
    if (gistId) res = await fetch(`https://api.github.com/gists/${gistId}`, { method: 'PATCH', headers: { 'Authorization': `Bearer ${token}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ files: { [filename]: { content: body } } }) });
    else res = await fetch('https://api.github.com/gists', { method: 'POST', headers: { 'Authorization': `Bearer ${token}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ description: 'Respaldo Gestor de Ahorro', public: false, files: { [filename]: { content: body } } }) });
    if (!res.ok) throw new Error('Gist ' + res.status);
    const data = await res.json(); if (!gistId) localStorage.setItem('cloud_gist_id', data.id);
    return;
  }
  if (provider === 'webdav') {
    const url = localStorage.getItem('cloud_webdav_url') || '', user = localStorage.getItem('cloud_webdav_user') || '', pass = localStorage.getItem('cloud_webdav_pass') || '';
    if (!url) throw new Error('Falta URL WebDAV');
    const headers = { 'Content-Type': 'application/json' }; if (user) headers['Authorization'] = 'Basic ' + btoa(`${user}:${pass}`);
    const res = await fetch(url, { method: 'PUT', headers, body });
    if (!res.ok) throw new Error('WebDAV ' + res.status);
    return;
  }
  if (provider === 'custom_url') {
    const url = localStorage.getItem('cloud_custom_url') || '', token = localStorage.getItem('cloud_custom_token') || '';
    if (!url) throw new Error('Falta URL');
    const headers = { 'Content-Type': 'application/json' }; if (token) headers['Authorization'] = token;
    const res = await fetch(url, { method: 'POST', headers, body });
    if (!res.ok) throw new Error('Servidor ' + res.status);
    return;
  }
  if (provider === 'dropbox') {
    const token = localStorage.getItem('cloud_dropbox_token') || '';
    if (!token) throw new Error('Falta token Dropbox');
    const res = await fetch('https://content.dropboxapi.com/2/files/upload', { method: 'POST', headers: { 'Authorization': `Bearer ${token}`, 'Dropbox-API-Arg': JSON.stringify({ path: `/ahorro-respaldo-${activeProfileId}.json`, mode: 'overwrite', autorename: true, mute: false }), 'Content-Type': 'application/octet-stream' }, body });
    if (!res.ok) throw new Error('Dropbox ' + res.status);
    return;
  }
  throw new Error('Proveedor no soportado');
}
async function autoSync(manual = false) {
  if (syncing || panicMode) return;
  if (!manual && localStorage.getItem(AUTOSYNC_KEY) !== 'true') return;
  if (!navigator.onLine) { if (manual) showToast('Sin conexión a internet', 'error'); return; }
  const provider = localStorage.getItem('cloud_provider') || '';
  if (!['github_gist', 'webdav', 'custom_url', 'dropbox'].includes(provider)) { if (manual) showToast('Configura GitHub Gist, WebDAV, Dropbox o URL en la nube', 'info'); return; }
  syncing = true;
  try {
    const localBefore = JSON.stringify({ d: state.deposits, t: state.trash, g: state.goals, c: state.categories, db: state.debts });
    const remote = await cloudFetchData(provider);
    if (!remote) { await cloudPushData(buildPayload(), provider); if (manual) showToast('Respaldo subido a la nube', 'success'); syncing = false; return; }
    const merged = mergeStates(state, remote);
    state.deposits = merged.deposits; state.trash = merged.trash; state.goal = merged.goal; state.goals = merged.goals; state.categories = merged.categories; state.debts = merged.debts; state.recurring = merged.recurring; state.updatedAt = merged.updatedAt;
    const localAfter = JSON.stringify({ d: state.deposits, t: state.trash, g: state.goals, c: state.categories, db: state.debts });
    const remoteStr = JSON.stringify({ d: remote.deposits || [], t: remote.trash || [], g: remote.goals || [], c: remote.categories || [], db: remote.debts || [] });
    if (localAfter !== remoteStr) { state.updatedAt = Date.now(); saveState(true); await cloudPushData(buildPayload(), provider); } else saveState(true);
    render();
    if (localAfter !== localBefore) showToast('☁️ Datos actualizados desde la nube', 'info');
    else if (manual) showToast('Sincronización completada', 'success');
  } catch (err) { console.warn('Auto-sync error', err); if (manual) showToast('Error al sincronizar: ' + (err.message || err), 'error'); }
  finally { syncing = false; }
}

function openSobreModal() { document.getElementById('newSobreName').value = ''; document.getElementById('newSobreEmoji').value = ''; document.getElementById('sobreModalOverlay').classList.add('active'); }
function closeSobreModal() { document.getElementById('sobreModalOverlay')?.classList.remove('active'); }
function saveSobre() {
  const btn = document.getElementById('btnSaveSobre'), name = document.getElementById('newSobreName').value.trim(), emoji = document.getElementById('newSobreEmoji').value.trim() || '📁';
  if (!name) { showToast('Ingresa un nombre', 'error'); return; }
  if (getCategoryNames().includes(name)) { showToast('Ese sobre ya existe', 'error'); return; }
  withLoading(btn, () => { state.categories.push({ name, emoji }); saveState(); render(); closeSobreModal(); showToast(`Sobre "${name}" creado`, 'success'); });
}
function openDebtModal() { document.getElementById('debtName').value = ''; document.getElementById('debtAmount').value = ''; document.getElementById('debtType').value = 'debo'; document.getElementById('debtModalOverlay').classList.add('active'); }
function closeDebtModal() { document.getElementById('debtModalOverlay')?.classList.remove('active'); }
function saveDebt() {
  const btn = document.getElementById('btnSaveDebt'), name = document.getElementById('debtName').value.trim(), amount = Number(document.getElementById('debtAmount').value), type = document.getElementById('debtType').value;
  if (!name) { showToast('Ingresa un nombre', 'error'); return; }
  if (!amount || amount <= 0) { showToast('Ingresa un monto válido', 'error'); return; }
  withLoading(btn, () => { state.debts.push({ id: 'd_' + Date.now(), name, amount: Math.round(amount * 100) / 100, type, payments: [] }); saveState(); render(); closeDebtModal(); showToast('Deuda registrada', 'success'); });
}
function openWrapped() {
  const year = new Date().getFullYear();
  const yd = state.deposits.filter(d => new Date(d.date + 'T00:00:00').getFullYear() === year);
  const totalDep = yd.filter(d => d.type === 'deposit').reduce((a, d) => a + d.amount, 0);
  const totalWith = yd.filter(d => d.type === 'withdraw').reduce((a, d) => a + d.amount, 0);
  const maxStreak = getMaxStreak();
  const groups = {}; yd.forEach(d => { const dt = new Date(d.date + 'T00:00:00'); const k = dt.getMonth(); if (!groups[k]) groups[k] = 0; groups[k] += d.type === 'deposit' ? d.amount : -d.amount; });
  let bestM = 0, bestKey = null; Object.entries(groups).forEach(([k, v]) => { if (v > bestM) { bestM = v; bestKey = k; } });
  const bestMonthName = bestKey !== null ? MONTHS[Number(bestKey)] : '—';
  document.getElementById('wrappedYearLabel').textContent = `Resumen del año ${year}`;
  document.getElementById('wrappedStats').innerHTML = `<div class="config-item"><span>💰 Total ahorrado</span><strong>${formatMoney(totalDep)}</strong></div><div class="config-item"><span>➖ Total extraído</span><strong>${formatMoney(totalWith)}</strong></div><div class="config-item"><span>🔥 Mejor racha</span><strong>${maxStreak} días</strong></div><div class="config-item"><span>🏆 Mejor mes</span><strong>${bestMonthName} (${formatMoney(bestM)})</strong></div>`;
  const canvas = document.getElementById('wrappedCanvas'); const ctx = canvas.getContext('2d');
  const W = canvas.width, H = canvas.height;
  const grad = ctx.createLinearGradient(0, 0, W, H); grad.addColorStop(0, '#2d0a4e'); grad.addColorStop(0.5, '#5b1a8a'); grad.addColorStop(1, '#d946a8');
  ctx.fillStyle = grad; ctx.fillRect(0, 0, W, H);
  const ff = getComputedStyle(document.body).fontFamily || 'Outfit, sans-serif';
  ctx.fillStyle = '#fff'; ctx.textAlign = 'center'; ctx.font = `bold 44px ${ff}`; ctx.fillText('🎁 Mi Wrapped', W / 2, 90);
  ctx.font = `bold 32px ${ff}`; ctx.fillStyle = '#f8a5d6'; ctx.fillText(String(year), W / 2, 140);
  const lines = [['💰 Total ahorrado', formatMoney(totalDep)], ['➖ Total extraído', formatMoney(totalWith)], ['🔥 Mejor racha', maxStreak + ' días'], ['🏆 Mejor mes', bestMonthName]];
  ctx.font = `bold 26px ${ff}`; let y = 230;
  lines.forEach(([l, v]) => { ctx.fillStyle = '#f8a5d6'; ctx.textAlign = 'left'; ctx.fillText(l, 60, y); ctx.fillStyle = '#fff'; ctx.textAlign = 'right'; ctx.fillText(String(v), W - 60, y); y += 85; });
  ctx.fillStyle = 'rgba(255,255,255,0.6)'; ctx.font = `18px ${ff}`; ctx.textAlign = 'center'; ctx.fillText('Generado por Gestor de Ahorro', W / 2, H - 40);
  document.getElementById('wrappedModalOverlay').classList.add('active');
}
function closeWrapped() { document.getElementById('wrappedModalOverlay')?.classList.remove('active'); }
function downloadWrapped() { const c = document.getElementById('wrappedCanvas'); const a = document.createElement('a'); a.href = c.toDataURL('image/png'); a.download = `wrapped-ahorro-${new Date().getFullYear()}.png`; a.click(); showToast('Imagen descargada', 'success'); }

function startVoiceInput() {
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!SR) { showToast('Tu navegador no soporta dictado por voz', 'error'); return; }
  const r = new SR(); r.lang = 'es-ES'; r.interimResults = false; r.maxAlternatives = 1;
  showToast('🎤 Escuchando... di el monto', 'info');
  r.onresult = (e) => {
    const txt = e.results[0][0].transcript.toLowerCase();
    const n = parseSpanishNumber(txt);
    if (n > 0) {
      const inp = document.getElementById('inputAmount'); if (inp) inp.value = n;
      let matchedCat = null;
      getCategoryNames().forEach(c => { if (c !== 'General' && txt.includes(c.toLowerCase())) matchedCat = c; });
      if (matchedCat) { const sel = document.getElementById('inputCategory'); if (sel) sel.value = matchedCat; }
      showToast(`Monto: ${n} CUP${matchedCat ? ' · Sobre: ' + matchedCat : ''}`, 'success');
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
  text.split(/\s+/).forEach(w => { if (map[w] !== undefined) { if (w === 'mil') { total += (cur || 1) * 1000; cur = 0; } else if (map[w] >= 100) total += map[w]; else cur += map[w]; } });
  return total + cur;
}

function registerServiceWorker() {
  if (!('serviceWorker' in navigator)) return;
  let hadController = !!navigator.serviceWorker.controller;
  navigator.serviceWorker.addEventListener('controllerchange', () => { if (hadController) window.location.reload(); });
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js', { updateViaCache: 'none' })
      .then(reg => reg.update()).catch(err => console.warn('Error SW:', err));
  });
}

function initApp() {
  const t0 = performance.now();
  setLoadingProgress(15, 'Iniciando');
  loadProfiles(); loadState();
  setLoadingProgress(40, 'Cargando tus ahorros');
  applyTheme();
  setLoadingProgress(60, 'Aplicando apariencia');
  renderPinDots(); initPinKeypad(); initPinKeyboard(); registerServiceWorker();
  updateSoundButtonsUI(); updateBiometricUI(); setupAutoLock();
  populateVoiceSelect(); populateFontsAndColors(); updateAccountUI();
  setLoadingProgress(85, 'Preparando interfaz');

  const params = new URLSearchParams(window.location.search);
  const action = params.get('action');
  if (action === 'deposit' || action === 'withdraw') pendingAction = action;

  document.addEventListener('click', (e) => {
    const b = e.target.closest('button, .btn, .pin-key');
    if (b && !b.disabled) { playButtonSound(); vibrate(15); }
    unlockAudio();
  });

  document.getElementById('btnLogin')?.addEventListener('click', doLogin);
  document.getElementById('btnForgotPass')?.addEventListener('click', showForgotForm);
  document.getElementById('btnResetPass')?.addEventListener('click', resetPassword);
  document.getElementById('btnBackLogin')?.addEventListener('click', backToLogin);
  document.getElementById('btnCreate')?.addEventListener('click', createAccount);
  document.getElementById('btnSkipCreate')?.addEventListener('click', () => { closeCreateForm(); enterAppAfterLogin(); });
  document.getElementById('btnCreateAccount')?.addEventListener('click', () => { document.getElementById('loginForm').style.display = 'none'; document.getElementById('createForm').style.display = 'block'; });
  document.getElementById('loginPass')?.addEventListener('keydown', (e) => { if (e.key === 'Enter') doLogin(); });

  document.getElementById('btnBiometric')?.addEventListener('click', unlockWithBiometric);

  document.getElementById('btnDeposit')?.addEventListener('click', () => openModal('deposit'));
  document.getElementById('btnWithdraw')?.addEventListener('click', () => openModal('withdraw'));
  document.getElementById('btnCancelModal')?.addEventListener('click', () => withLoading(document.getElementById('btnCancelModal'), closeModal));
  document.getElementById('btnConfirmModal')?.addEventListener('click', confirmModal);
  document.getElementById('modalOverlay')?.addEventListener('click', (e) => { if (e.target === e.currentTarget) closeModal(); });
  document.getElementById('btnVoiceInput')?.addEventListener('click', startVoiceInput);

  document.getElementById('btnCancelEdit')?.addEventListener('click', () => withLoading(document.getElementById('btnCancelEdit'), closeEditModal));
  document.getElementById('btnSaveEdit')?.addEventListener('click', saveEdit);
  document.getElementById('editModalOverlay')?.addEventListener('click', (e) => { if (e.target === e.currentTarget) closeEditModal(); });

  document.getElementById('btnRecApply')?.addEventListener('click', applyRecurring);
  document.getElementById('btnRecSkip')?.addEventListener('click', skipRecurring);

  document.getElementById('settingsBtn')?.addEventListener('click', openSettingsModal);
  document.getElementById('btnCloseSettings')?.addEventListener('click', () => withLoading(document.getElementById('btnCloseSettings'), closeSettingsModal));
  document.getElementById('settingsModalOverlay')?.addEventListener('click', (e) => { if (e.target === e.currentTarget) closeSettingsModal(); });

  document.getElementById('themeSelect')?.addEventListener('change', (e) => { localStorage.setItem(THEME_KEY, e.target.value); applyTheme(); renderChart(); renderTypeChart(); renderSobres(); showToast('Tema cambiado', 'success'); });
  document.getElementById('fontSelect')?.addEventListener('change', (e) => { localStorage.setItem(FAMILY_KEY, e.target.value); applyFont(); showToast(`Fuente: ${e.target.value}`, 'success'); });
  document.getElementById('colorPrimary')?.addEventListener('input', (e) => { const c2 = document.getElementById('colorSecondary')?.value || '#d946a8'; const custom = { id: 'custom', name: 'Personalizada', c1: e.target.value, c2, light: c2, bg1: '#1a0533', bg2: e.target.value }; localStorage.setItem(PALETTE_KEY, JSON.stringify(custom)); applyColors(); });
  document.getElementById('colorSecondary')?.addEventListener('input', (e) => { const c1 = document.getElementById('colorPrimary')?.value || '#8b2fc9'; const custom = { id: 'custom', name: 'Personalizada', c1, c2: e.target.value, light: e.target.value, bg1: '#1a0533', bg2: c1 }; localStorage.setItem(PALETTE_KEY, JSON.stringify(custom)); applyColors(); });
  document.getElementById('btnResetColors')?.addEventListener('click', () => { localStorage.setItem(PALETTE_KEY, JSON.stringify(PALETTES[0])); applyColors(); showToast('Colores restablecidos', 'success'); });

  document.getElementById('langSelect')?.addEventListener('change', (e) => { currentLang = e.target.value; localStorage.setItem(LANG_KEY, currentLang); const desc = document.getElementById('langDesc'); if (desc) desc.textContent = `Idioma actual: ${currentLang === 'es' ? 'Español' : 'English'}`; showToast('Idioma cambiado', 'success'); });

  document.getElementById('btnSoundToggle')?.addEventListener('click', () => { const c = isSoundEnabled(); localStorage.setItem(SOUND_KEY, c ? 'false' : 'true'); updateSoundButtonsUI(); });
  document.getElementById('btnVoiceToggle')?.addEventListener('click', () => { const c = isVoiceEnabled(); localStorage.setItem(VOICE_KEY, c ? 'false' : 'true'); updateSoundButtonsUI(); });
  document.getElementById('voiceSelect')?.addEventListener('change', (e) => { localStorage.setItem(VOICE_NAME_KEY, e.target.value); showToast(e.target.value ? `Voz: ${e.target.value}` : 'Voz automática', 'success'); speakText('Su depósito ha llegado con éxito'); });
  document.getElementById('btnTestVoice')?.addEventListener('click', () => speakText('Su depósito ha llegado con éxito'));

  document.getElementById('btnVoiceDiag')?.addEventListener('click', () => {
    const diagEl = document.getElementById('voiceDiagDesc');
    const voices = loadVoices();
    const esVoices = voices.filter(v => (v.lang || '').toLowerCase().startsWith('es'));
    if (!('speechSynthesis' in window)) { diagEl.textContent = '❌ Navegador sin soporte de voz'; return; }
    if (!esVoices.length) diagEl.textContent = '⚠️ No hay voces en español instaladas';
    else { const picked = pickSpanishFemaleVoice(); diagEl.textContent = `✅ ${esVoices.length} voces ES · Elegida: ${picked?.name || 'N/A'}`; }
    speakText('Prueba de voz del gestor de ahorro');
    setTimeout(() => { if (window.speechSynthesis.speaking) diagEl.textContent += ' · Hablando'; else diagEl.textContent += ' · No suena (toca pantalla primero)'; }, 800);
  });

  document.getElementById('btnDiscreetToggle')?.addEventListener('click', () => { const c = localStorage.getItem(DISCREET_KEY) === 'true'; localStorage.setItem(DISCREET_KEY, c ? 'false' : 'true'); applyTheme(); updateSoundButtonsUI(); });
  document.getElementById('btnDiscreet')?.addEventListener('click', () => { const c = localStorage.getItem(DISCREET_KEY) === 'true'; localStorage.setItem(DISCREET_KEY, c ? 'false' : 'true'); applyTheme(); updateSoundButtonsUI(); showToast(c ? 'Modo discreto desactivado' : 'Modo discreto activado 👁️', 'info'); });
  document.getElementById('btnVibrationToggle')?.addEventListener('click', () => { const c = localStorage.getItem(VIBRATION_KEY) === 'false'; localStorage.setItem(VIBRATION_KEY, c ? 'true' : 'false'); updateSoundButtonsUI(); if (!c) vibrate(80); });
  document.getElementById('btnLargeFont')?.addEventListener('click', () => { const c = localStorage.getItem(LARGE_KEY) === 'true'; localStorage.setItem(LARGE_KEY, c ? 'false' : 'true'); applyTheme(); updateSoundButtonsUI(); });
  document.getElementById('btnHighContrast')?.addEventListener('click', () => { const c = localStorage.getItem(CONTRAST_KEY) === 'true'; localStorage.setItem(CONTRAST_KEY, c ? 'false' : 'true'); applyTheme(); updateSoundButtonsUI(); });

  document.getElementById('btnSaveRates')?.addEventListener('click', () => { const usd = Number(document.getElementById('rateUsd').value) || 0, eur = Number(document.getElementById('rateEur').value) || 0; localStorage.setItem(RATES_KEY, JSON.stringify({ usd, eur })); render(); showToast('Tasas guardadas', 'success'); });

  document.getElementById('btnRecToggle')?.addEventListener('click', () => { state.recurring.enabled = !state.recurring.enabled; saveState(); updateSoundButtonsUI(); checkRecurringBanner(); showToast(state.recurring.enabled ? 'Ahorro programado activado' : 'Ahorro programado desactivado', 'success'); });
  document.getElementById('btnSaveRecurring')?.addEventListener('click', () => {
    const day = Number(document.getElementById('recDay').value), amount = Number(document.getElementById('recAmount').value), category = document.getElementById('recCategory').value || 'General';
    if (!amount || amount <= 0) { showToast('Ingresa un monto válido', 'error'); return; }
    state.recurring = { ...state.recurring, day, amount: Math.round(amount * 100) / 100, category };
    saveState(); checkRecurringBanner(); showToast('Programación guardada', 'success');
  });

  document.getElementById('autolockSelect')?.addEventListener('change', (e) => { localStorage.setItem(AUTOLOCK_KEY, e.target.value); setupAutoLock(); showToast('Auto-bloqueo actualizado', 'success'); });
  document.getElementById('btnPanicPin')?.addEventListener('click', () => {
    const cur = localStorage.getItem(PANIC_PIN_KEY) || '';
    const v = prompt('PIN de pánico (4 dígitos). Vacío para desactivar.', cur);
    if (v === null) return;
    if (v === '') { localStorage.removeItem(PANIC_PIN_KEY); showToast('PIN de pánico desactivado', 'success'); return; }
    if (!/^\d{4}$/.test(v)) { showToast('Debe tener 4 dígitos', 'error'); return; }
    if (v === currentPin) { showToast('No puede ser igual al PIN normal', 'error'); return; }
    localStorage.setItem(PANIC_PIN_KEY, v); showToast('PIN de pánico guardado 🆘', 'success');
  });
  document.getElementById('btnBiometricToggle')?.addEventListener('click', () => { if (localStorage.getItem(BIO_KEY + '_' + activeProfileId)) disableBiometric(); else registerBiometric(); });

  document.getElementById('btnOpenPinFromSettings')?.addEventListener('click', () => { closeSettingsModal(); openPinModal(); });
  document.getElementById('btnCancelPinModal')?.addEventListener('click', () => withLoading(document.getElementById('btnCancelPinModal'), closePinModal));
  document.getElementById('btnConfirmPinModal')?.addEventListener('click', confirmPinChange);
  document.getElementById('pinModalOverlay')?.addEventListener('click', (e) => { if (e.target === e.currentTarget) closePinModal(); });

  document.getElementById('btnEditGoal')?.addEventListener('click', openGoalModal);
  document.getElementById('btnCancelGoalModal')?.addEventListener('click', () => withLoading(document.getElementById('btnCancelGoalModal'), closeGoalModal));
  document.getElementById('btnConfirmGoalModal')?.addEventListener('click', confirmGoal);
  document.getElementById('goalModalOverlay')?.addEventListener('click', (e) => { if (e.target === e.currentTarget) closeGoalModal(); });

  document.getElementById('monthsGrid')?.addEventListener('click', (e) => {
    const delBtn = e.target.closest('.del-btn'), editBtn = e.target.closest('.edit-btn'), favBtn = e.target.closest('.fav-btn');
    if (delBtn) {
      const idx = state.deposits.findIndex(d => d.id === delBtn.dataset.id); if (idx === -1) return;
      const [removed] = state.deposits.splice(idx, 1); state.trash.push(removed); saveState(); render();
      showToast('Movimiento movido a papelera', 'info', () => { const ti = state.trash.findIndex(t => t.id === removed.id); if (ti !== -1) state.trash.splice(ti, 1); state.deposits.splice(idx, 0, removed); saveState(); render(); showToast('Movimiento restaurado', 'success'); });
    } else if (editBtn) openEditModal(editBtn.dataset.edit);
    else if (favBtn) { const d = state.deposits.find(x => x.id === favBtn.dataset.fav); if (!d) return; d.favorite = !d.favorite; saveState(); render(); showToast(d.favorite ? '⭐ Marcado como favorito' : 'Favorito quitado', 'info'); }
  });
  document.getElementById('trashList')?.addEventListener('click', (e) => { const b = e.target.closest('.restore-btn'); if (!b) return; const idx = state.trash.findIndex(t => t.id === b.dataset.id); if (idx === -1) return; const [rest] = state.trash.splice(idx, 1); state.deposits.push(rest); saveState(); render(); showToast('Movimiento restaurado', 'success'); });
  document.getElementById('btnEmptyTrash')?.addEventListener('click', () => { if (!confirm('¿Vaciar la papelera?')) return; withLoading(document.getElementById('btnEmptyTrash'), () => { state.trash = []; saveState(); render(); showToast('Papelera vaciada', 'success'); }); });

  document.getElementById('btnExport')?.addEventListener('click', () => withLoading(document.getElementById('btnExport'), exportData));
  document.getElementById('btnImport')?.addEventListener('click', () => document.getElementById('fileInput').click());
  document.getElementById('fileInput')?.addEventListener('change', (e) => { if (e.target.files[0]) importData(e.target.files[0]); e.target.value = ''; });
  document.getElementById('btnExportPDF')?.addEventListener('click', () => withLoading(document.getElementById('btnExportPDF'), exportPDF));
  document.getElementById('btnExportExcel')?.addEventListener('click', () => withLoading(document.getElementById('btnExportExcel'), exportExcel));

  document.getElementById('searchInput')?.addEventListener('input', (e) => { currentFilter.search = e.target.value; renderMonths(); });
  document.getElementById('typeFilter')?.addEventListener('change', (e) => { currentFilter.type = e.target.value; renderMonths(); });
  document.getElementById('sortSelect')?.addEventListener('change', (e) => { currentFilter.sort = e.target.value; renderMonths(); });
  document.getElementById('dateFrom')?.addEventListener('change', (e) => { currentFilter.dateFrom = e.target.value; renderMonths(); });
  document.getElementById('dateTo')?.addEventListener('change', (e) => { currentFilter.dateTo = e.target.value; renderMonths(); });
  document.getElementById('yearFilter')?.addEventListener('change', (e) => { currentFilter.year = e.target.value; renderMonths(); renderChart(); });

  document.getElementById('btnCompareYear')?.addEventListener('click', () => { compareYear = !compareYear; renderChart(); showToast(compareYear ? 'Comparando con año anterior' : 'Comparación desactivada', 'info'); });
  document.getElementById('btnSimulate')?.addEventListener('click', simulate);
  document.getElementById('btnQuickDeposit')?.addEventListener('click', quickDeposit);

  document.getElementById('btnNewSobre')?.addEventListener('click', openSobreModal);
  document.getElementById('btnCancelSobre')?.addEventListener('click', () => withLoading(document.getElementById('btnCancelSobre'), closeSobreModal));
  document.getElementById('btnSaveSobre')?.addEventListener('click', saveSobre);
  document.getElementById('sobreModalOverlay')?.addEventListener('click', (e) => { if (e.target === e.currentTarget) closeSobreModal(); });

  document.getElementById('btnNewDebt')?.addEventListener('click', openDebtModal);
  document.getElementById('btnCancelDebt')?.addEventListener('click', () => withLoading(document.getElementById('btnCancelDebt'), closeDebtModal));
  document.getElementById('btnSaveDebt')?.addEventListener('click', saveDebt);
  document.getElementById('debtModalOverlay')?.addEventListener('click', (e) => { if (e.target === e.currentTarget) closeDebtModal(); });

  document.getElementById('btnWrapped')?.addEventListener('click', openWrapped);
  document.getElementById('btnCloseWrapped')?.addEventListener('click', () => withLoading(document.getElementById('btnCloseWrapped'), closeWrapped));
  document.getElementById('btnDownloadWrapped')?.addEventListener('click', downloadWrapped);
  document.getElementById('wrappedModalOverlay')?.addEventListener('click', (e) => { if (e.target === e.currentTarget) closeWrapped(); });

  document.getElementById('btnNotify')?.addEventListener('click', setupNotifications);
  document.getElementById('btnCloudSync')?.addEventListener('click', openCloudModal);
  document.getElementById('btnCloseCloud')?.addEventListener('click', () => withLoading(document.getElementById('btnCloseCloud'), closeCloudModal));
  document.getElementById('btnCloudBackup')?.addEventListener('click', cloudBackup);
  document.getElementById('btnCloudDownload')?.addEventListener('click', cloudDownload);
  document.getElementById('cloudProvider')?.addEventListener('change', updateCloudFieldsVisibility);
  document.getElementById('cloudModalOverlay')?.addEventListener('click', (e) => { if (e.target === e.currentTarget) closeCloudModal(); });

  document.getElementById('btnAutoSyncToggle')?.addEventListener('click', () => {
    const on = localStorage.getItem(AUTOSYNC_KEY) === 'true';
    localStorage.setItem(AUTOSYNC_KEY, on ? 'false' : 'true');
    updateSoundButtonsUI();
    showToast(on ? 'Sincronización automática desactivada' : 'Sincronización automática activada', 'success');
    if (!on) autoSync(true);
  });
  window.addEventListener('online', () => { if (localStorage.getItem(AUTOSYNC_KEY) === 'true') autoSync(); });
  setInterval(() => { if (localStorage.getItem(AUTOSYNC_KEY) === 'true' && navigator.onLine) autoSync(); }, 5 * 60 * 1000);

  document.getElementById('btnProfiles')?.addEventListener('click', openProfilesModal);
  document.getElementById('btnCloseProfiles')?.addEventListener('click', () => withLoading(document.getElementById('btnCloseProfiles'), closeProfilesModal));
  document.getElementById('btnAddProfile')?.addEventListener('click', addProfile);
  document.getElementById('profilesModalOverlay')?.addEventListener('click', (e) => { if (e.target === e.currentTarget) closeProfilesModal(); });

  document.getElementById('btnAccountManage')?.addEventListener('click', openAccountModal);
  document.getElementById('btnCloseAccount')?.addEventListener('click', () => withLoading(document.getElementById('btnCloseAccount'), closeAccountModal));
  document.getElementById('btnSaveAccount')?.addEventListener('click', saveAccount);
  document.getElementById('accountModalOverlay')?.addEventListener('click', (e) => { if (e.target === e.currentTarget) closeAccountModal(); });

  document.getElementById('btnLogout')?.addEventListener('click', () => { if (confirm('¿Cerrar sesión en este dispositivo?')) logout(); });

  document.getElementById('btnEncrypt')?.addEventListener('click', toggleEncryption);

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      closeModal(); closePinModal(); closeGoalModal(); closeProfilesModal(); closeCloudModal();
      closeSettingsModal(); closeSobreModal(); closeDebtModal(); closeWrapped(); closeEditModal(); closeAccountModal();
    }
    const tag = (e.target.tagName || '').toLowerCase();
    if (tag === 'input' || tag === 'textarea' || tag === 'select') return;
    if (document.getElementById('app').style.display !== 'block') return;
    if (e.key === '/') { e.preventDefault(); document.getElementById('searchInput')?.focus(); }
    else if (e.key.toLowerCase() === 'd' && !e.ctrlKey && !e.metaKey) openModal('deposit');
    else if (e.key.toLowerCase() === 'e' && !e.ctrlKey && !e.metaKey) openModal('withdraw');
  });

  const acc = profiles[activeProfileId]?.account;
  const session = getSession();
  if (acc && !session) setTimeout(() => showLoginScreen(), 400);
  else if (acc && session) setTimeout(() => enterApp(false), 400);
  else setTimeout(() => { document.getElementById('pinScreen').style.display = 'flex'; document.getElementById('pinSubtitle').textContent = `Ingresa tu PIN de ${profiles[activeProfileId]?.name || 'Principal'}`; updateBiometricUI(); }, 400);

  const finishLoading = () => {
    const elapsed = performance.now() - t0;
    const wait = Math.max(0, 900 - elapsed);
    setTimeout(hideLoading, wait);
  };
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(finishLoading).catch(finishLoading);
  else finishLoading();

  console.log('Gestor de Ahorro V9 inicializado');
}

if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', initApp);
else initApp();

// --- PARCHE DE EMERGENCIA ---

// 1. Definir la función que falta para evitar el ReferenceError en la línea 1818
if (typeof window.openSettingsModal !== 'function') {
    window.openSettingsModal = function() {
        console.log("Abriendo configuración...");
        // Busca si existe un modal de configuración en tu HTML y lo muestra
        const modal = document.querySelector('#settings-modal, #modal-configuracion, .settings-modal, #configModal');
        if (modal) {
            modal.style.display = 'flex';
            modal.classList.add('active', 'show');
        } else {
            alert("Configuración (función openSettingsModal pendiente de conectar)");
        }
    };
}

// 2. Forzar la desaparición de la pantalla de carga (Splash / Loader)
function ocultarPantallaDeCarga() {
    const selectoresPosibles = [
        '#loadingScreen', '#splash-screen', '#loading-screen', '#loader', '#preloader',
        '.splash-screen', '.loading-screen', '.loader', '.preloader', '.pantalla-carga'
    ];
    
    selectoresPosibles.forEach(selector => {
        const el = document.querySelector(selector);
        if (el) {
            el.style.opacity = '0';
            el.style.transition = 'opacity 0.4s ease';
            setTimeout(() => {
                el.style.display = 'none';
                el.remove(); // Opcional: lo elimina del DOM
            }, 400);
        }
    });
}

// Ejecutar cuando cargue el documento y como respaldo a los 800ms
document.addEventListener('DOMContentLoaded', () => {
    setTimeout(ocultarPantallaDeCarga, 500);
});
window.addEventListener('load', () => {
    setTimeout(ocultarPantallaDeCarga, 300);
});
// Respaldo por si acaso
setTimeout(ocultarPantallaDeCarga, 1500);
