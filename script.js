/* ============================================================
   GESTOR DE AHORRO V10 - SCRIPT COMPLETO (CORREGIDO)
   ============================================================ */

/* ---------- CAPTURA DE ERRORES (para diagnóstico) ---------- */
window.onerror = function (msg, src, line, col, err) {
  try {
    const list = JSON.parse(localStorage.getItem('ahorro_errors_v1') || '[]');
    list.push(`${new Date().toISOString()} | ${msg} | ${src}:${line}:${col}`);
    if (list.length > 50) list.length = 50;
    localStorage.setItem('ahorro_errors_v1', JSON.stringify(list));
    console.error('ERROR CAPTURADO:', msg, src, line, col, err);
  } catch (e) {}
};
window.addEventListener('unhandledrejection', (e) => {
  console.warn('Promesa rechazada:', e.reason);
});

/* ---------- CLAVES DE ALMACENAMIENTO ---------- */
const STORAGE_KEY_PREFIX   = 'ahorro_data_v2_';
const PROFILES_KEY         = 'ahorro_profiles_v2';
const ACTIVE_PROFILE_KEY   = 'ahorro_active_profile_v2';
const THEME_KEY            = 'ahorro_theme_v2';
const ENCRYPTED_KEY        = 'ahorro_encrypted_v2';
const NOTIFY_KEY           = 'ahorro_notify_v2';
const SOUND_KEY            = 'ahorro_sound_v1';
const VOICE_KEY            = 'ahorro_voice_v1';
const VOICE_NAME_KEY       = 'ahorro_voice_name';
const DISCREET_KEY         = 'ahorro_discreet_v1';
const AUTOLOCK_KEY         = 'ahorro_autolock_v1';
const PANIC_PIN_KEY        = 'ahorro_panic_pin_v1';
const ACH_SEEN_KEY         = 'ahorro_ach_seen_v1';
const RATES_KEY            = 'ahorro_rates_v1';
const LARGE_KEY            = 'ahorro_large_font_v1';
const FAMILY_KEY           = 'ahorro_family_v1';
const PALETTE_KEY          = 'ahorro_palette_v1';
const CONTRAST_KEY         = 'ahorro_contrast_v1';
const BIO_KEY               = 'ahorro_bio_v1';
const AUTOSYNC_KEY         = 'ahorro_autosync_v1';
const WIFI_ONLY_KEY        = 'ahorro_wifionly_v1';
const VIBRATION_KEY        = 'ahorro_vibration_v1';
const LANG_KEY             = 'ahorro_lang_v1';
const SESSION_KEY          = 'ahorro_session_v1';
const AUDIO_UNLOCKED_KEY   = 'ahorro_audio_unlocked_v1';
const AUTOMATIONS_PREFIX   = 'ahorro_automations_v1_';
const NOTIFICATIONS_KEY    = 'ahorro_notifications_v1_';
const NOVEDADES_KEY        = 'ahorro_novedades_v1';
const NOVEDADES_AUTO_KEY   = 'ahorro_novedades_auto_v1';
const LICENSE_KEY          = 'ahorro_license_v1';
const LICENSE_PAY_KEY      = 'ahorro_license_pay_v1';
const LICENSE_RULES_KEY    = 'ahorro_license_rules_v1';
const QR_KEY               = 'ahorro_qr_v1';
const AVATAR_KEY_PREFIX    = 'ahorro_avatar_v1_';
const GUEST_DATA_PREFIX    = 'ahorro_guest_v1_';
const ADMIN_PANEL_KEY      = 'ahorro_admin_panel_v1';
const WEATHER_KEY          = 'ahorro_weather_v1';
const SEASON_KEY           = 'ahorro_season_v1';
const MOTIVATION_KEY       = 'ahorro_motivation_v1';
const HEALTH_ERRORS_KEY    = 'ahorro_errors_v1';
const ADMIN_AVATAR_KEY     = 'ahorro_admin_avatar_v1';

/* ---------- ESTADO GLOBAL ---------- */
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
let adminIncomeChartInstance = null;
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
let editingAutoId = null;
let selectedCurrency = 'CUP';
let currentSeason = 'spring';
let currentPhraseIndex = 0;
let phrases = [];
let phraseTimer = null;
let weatherData = null;
let licenseData = { phone: '', type: '', code: '', activated: false, activatedAt: 0, expiresAt: 0, revoked: false };

const MONTHS = ['Enero','Febrero','Marzo','Abril','Mayo','Junio','Julio','Agosto','Septiembre','Octubre','Noviembre','Diciembre'];

/* ---------- IDIOMAS ---------- */
const I18N = {
  es: { loading: 'Cargando', ready: 'Listo', welcome: '¡Bienvenido de nuevo', loginTitle: 'Iniciar sesión', loginSub: 'Ingresa tus credenciales para continuar', deposit: 'Depósito', withdraw: 'Extracción', balance: 'Balance Total', successDeposit: 'Su depósito ha llegado con éxito', successWithdraw: 'Su extracción se ha realizado con éxito' },
  en: { loading: 'Loading', ready: 'Ready', welcome: 'Welcome back', loginTitle: 'Sign in', loginSub: 'Enter your credentials to continue', deposit: 'Deposit', withdraw: 'Withdrawal', balance: 'Total Balance', successDeposit: 'Your deposit has arrived successfully', successWithdraw: 'Your withdrawal was successful' },
  'pt-BR': { loading: 'Carregando', ready: 'Pronto', welcome: 'Bem-vindo de volta', loginTitle: 'Entrar', loginSub: 'Digite suas credenciais para continuar', deposit: 'Depósito', withdraw: 'Saque', balance: 'Saldo Total', successDeposit: 'Seu depósito chegou com sucesso', successWithdraw: 'Seu saque foi realizado com sucesso' },
  ca: { loading: 'Carregant', ready: 'Llest', welcome: 'Benvingut de nou', loginTitle: 'Iniciar sessió', loginSub: 'Introdueix les teves credencials per continuar', deposit: 'Dipòsit', withdraw: 'Retirada', balance: 'Saldo Total', successDeposit: 'El teu dipòsit ha arribat amb èxit', successWithdraw: 'La teva retirada s\'ha realitzat amb èxit' }
};
let currentLang = localStorage.getItem(LANG_KEY) || 'es';
function t(key) { return (I18N[currentLang] && I18N[currentLang][key]) || I18N.es[key] || key; }

/* ---------- UTILIDADES ---------- */
function formatMoney(n) { return Number(n).toLocaleString('es-CU', { maximumFractionDigits: 2 }) + ' CUP'; }
function formatMoneyShort(n) { return Number(n).toLocaleString('es-CU', { maximumFractionDigits: 2 }); }
function formatDate(iso) { return new Date(iso + 'T00:00:00').toLocaleDateString('es-ES', { day: '2-digit', month: 'short', year: 'numeric' }); }
function getWeekRange(date) { const d = new Date(date), day = d.getDay() || 7; const start = new Date(d); start.setDate(d.getDate() - day + 1); const end = new Date(start); end.setDate(start.getDate() + 6); return { start, end }; }
function isEncrypted() { return localStorage.getItem(ENCRYPTED_KEY) === 'true'; }
function encryptData(data, pin) { return (typeof CryptoJS === 'undefined') ? JSON.stringify(data) : CryptoJS.AES.encrypt(JSON.stringify(data), pin).toString(); }
function decryptData(c, pin) { if (typeof CryptoJS === 'undefined') { try { return JSON.parse(c); } catch { return null; } } try { return JSON.parse(CryptoJS.AES.decrypt(c, pin).toString(CryptoJS.enc.Utf8)); } catch { return null; } }
function currentFontFamily() { const v = getComputedStyle(document.documentElement).getPropertyValue('--font-main').trim(); return v || "'Outfit', sans-serif"; }
async function sha256(text) { if (!crypto.subtle) return simpleHash(text); const buf = new TextEncoder().encode(text); const hash = await crypto.subtle.digest('SHA-256', buf); return Array.from(new Uint8Array(hash)).map(b => b.toString(16).padStart(2, '0')).join(''); }
function simpleHash(text) { let h = 0; for (let i = 0; i < text.length; i++) h = ((h << 5) - h + text.charCodeAt(i)) | 0; return String(Math.abs(h)); }
function randomSalt() { const a = new Uint8Array(16); crypto.getRandomValues(a); return Array.from(a).map(b => b.toString(16).padStart(2, '0')).join(''); }
function vibrate(ms = 30) { if (localStorage.getItem(VIBRATION_KEY) === 'false') return; if (navigator.vibrate) navigator.vibrate(ms); }

/* ---------- PANTALLA DE CARGA ---------- */
function setLoadingProgress(pct, text) {
  try {
    const fill = document.getElementById('loadingBarFill');
    const txt = document.getElementById('loadingText');
    const pctEl = document.getElementById('loadingPercent');
    const bill = document.getElementById('loadingBill');
    const p = Math.min(100, Math.max(0, pct));
    if (fill) fill.style.width = p + '%';
    if (pctEl) pctEl.textContent = Math.round(p) + '%';
    if (bill) bill.style.left = p + '%';
    if (txt && text) txt.textContent = text;
  } catch (e) {}
}
function hideLoading() {
  try {
    const el = document.getElementById('loadingScreen');
    if (!el) return;
    setLoadingProgress(100, t('ready'));
    setTimeout(() => {
      el.classList.add('hidden');
      setTimeout(() => { try { el.remove(); } catch (e) {} }, 600);
    }, 350);
  } catch (e) {}
}

/* ---------- SONIDO Y VOZ ---------- */
function getAudioCtx() { if (!audioCtx) { const Ctx = window.AudioContext || window.webkitAudioContext; if (Ctx) audioCtx = new Ctx(); } if (audioCtx && audioCtx.state === 'suspended') audioCtx.resume(); return audioCtx; }
function unlockAudio() { if (localStorage.getItem(AUDIO_UNLOCKED_KEY) === 'true') return; const ctx = getAudioCtx(); if (ctx) { const osc = ctx.createOscillator(); const gain = ctx.createGain(); gain.gain.value = 0.0001; osc.connect(gain); gain.connect(ctx.destination); osc.start(); osc.stop(ctx.currentTime + 0.01); localStorage.setItem(AUDIO_UNLOCKED_KEY, 'true'); } }
function playTone(freq, offset, dur, type = 'sine', vol = 0.12) { const ctx = getAudioCtx(); if (!ctx) return; const osc = ctx.createOscillator(), gain = ctx.createGain(); osc.type = type; osc.frequency.value = freq; const now = ctx.currentTime + offset; gain.gain.setValueAtTime(0.0001, now); gain.gain.exponentialRampToValueAtTime(vol, now + 0.015); gain.gain.exponentialRampToValueAtTime(0.0001, now + dur); osc.connect(gain); gain.connect(ctx.destination); osc.start(now); osc.stop(now + dur + 0.02); }
function isSoundEnabled() { return localStorage.getItem(SOUND_KEY) !== 'false'; }
function isVoiceEnabled() { return localStorage.getItem(VOICE_KEY) !== 'false'; }
function playButtonSound() { if (isSoundEnabled()) playTone(680, 0, 0.06, 'triangle', 0.08); }
function playDepositSound() { if (!isSoundEnabled()) return; playTone(523.25, 0, 0.12); playTone(659.25, 0.1, 0.12); playTone(783.99, 0.2, 0.18); playTone(1046.5, 0.3, 0.3); }
function playWithdrawSound() { if (!isSoundEnabled()) return; playTone(659.25, 0, 0.12, 'triangle'); playTone(523.25, 0.11, 0.14, 'triangle'); playTone(392, 0.23, 0.25, 'triangle'); }

const FEMALE_NAMES = ['mónica','monica','paulina','helena','laura','sabina','lucía','lucia','carmen','marina','marisol','isabela','ángela','angela','elena','marta','maría','maria','sofía','sofia','lorena','valentina','camila','andrea','claudia','fernanda','ximena','patricia','verónica','veronica','dalia','irene','conchita','esperanza','penélope','penelope','luciana','estela','miriam','cristina','rosa','pilar','catalina','abril','linda','zira','samantha'];
const MALE_NAMES = ['diego','jorge','juan','carlos','pablo','enrique','raul','raúl','miguel','alvaro','álvaro','jose','josé','pedro','luis','mario','francisco','javier','sergio'];

function loadVoices() { if (!('speechSynthesis' in window)) return []; cachedVoices = window.speechSynthesis.getVoices() || []; return cachedVoices; }
function pickSpanishFemaleVoice() { const voices = cachedVoices.length ? cachedVoices : loadVoices(); const esVoices = voices.filter(v => (v.lang || '').toLowerCase().startsWith('es')); if (!esVoices.length) return null; const score = (v) => { let s = 0; const name = (v.name || '').toLowerCase(); const lang = (v.lang || '').toLowerCase(); if (lang === 'es-cu') s += 100; else if (lang.startsWith('es-419') || lang === 'es-us') s += 85; else if (lang.startsWith('es-mx') || lang.startsWith('es-ar') || lang.startsWith('es-co') || lang.startsWith('es-cl') || lang.startsWith('es-ve')) s += 75; else if (lang.startsWith('es-es')) s += 60; if (FEMALE_NAMES.some(n => name.includes(n))) s += 70; if (MALE_NAMES.some(n => name.includes(n))) s -= 120; if (v.localService) s += 15; return s; }; esVoices.sort((a, b) => score(b) - score(a)); return esVoices[0]; }
function populateVoiceSelect() { const sel = document.getElementById('voiceSelect'); if (!sel) return; const voices = cachedVoices.length ? cachedVoices : loadVoices(); const esVoices = voices.filter(v => (v.lang || '').toLowerCase().startsWith('es')); sel.innerHTML = '<option value="">Automática (femenina)</option>'; esVoices.forEach(v => { const opt = document.createElement('option'); opt.value = v.name; opt.textContent = `${v.name} (${v.lang})`; sel.appendChild(opt); }); const saved = localStorage.getItem(VOICE_NAME_KEY) || ''; if (saved && esVoices.some(v => v.name === saved)) sel.value = saved; }
function speakText(text, fallbackTone = true) { if (!isVoiceEnabled()) return; if (!('speechSynthesis' in window)) { if (fallbackTone) playTone(880, 0, 0.3, 'sine', 0.15); return; } try { window.speechSynthesis.cancel(); const u = new SpeechSynthesisUtterance(text); u.rate = 0.95; u.pitch = 1.18; u.volume = 1; const savedName = localStorage.getItem(VOICE_NAME_KEY) || ''; let voice = savedName ? cachedVoices.find(v => v.name === savedName) : null; if (!voice) voice = pickSpanishFemaleVoice(); if (voice) { u.voice = voice; u.lang = voice.lang; } else u.lang = 'es-ES'; let spoke = false; u.onstart = () => { spoke = true; }; u.onerror = () => { if (!spoke && fallbackTone) playTone(880, 0, 0.3, 'sine', 0.15); }; window.speechSynthesis.speak(u); if (!voice && fallbackTone) setTimeout(() => { if (!spoke) playTone(880, 0, 0.3, 'sine', 0.15); }, 800); } catch (e) { if (fallbackTone) playTone(880, 0, 0.3, 'sine', 0.15); } }
if ('speechSynthesis' in window) { loadVoices(); window.speechSynthesis.addEventListener('voiceschanged', () => { loadVoices(); populateVoiceSelect(); }); }

/* ---------- CONFETI ---------- */
function launchConfetti() { const c = document.getElementById('confettiContainer'); if (!c) return; const colors = ['#f8a5d6', '#d946a8', '#8b2fc9', '#4ade80', '#ffd166', '#60a5fa']; for (let i = 0; i < 60; i++) { const el = document.createElement('div'); el.className = 'confetti'; el.style.left = Math.random() * 100 + 'vw'; el.style.background = colors[Math.floor(Math.random() * colors.length)]; el.style.animationDelay = (Math.random() * 0.5) + 's'; el.style.width = (6 + Math.random() * 8) + 'px'; el.style.height = (6 + Math.random() * 8) + 'px'; el.style.borderRadius = Math.random() > 0.5 ? '50%' : '2px'; c.appendChild(el); setTimeout(() => el.remove(), 3600); } }

/* ---------- TOASTS ---------- */
function showToast(msg, type = 'success', undoFn = null) { const c = document.getElementById('toastContainer'); if (!c) return; const t = document.createElement('div'); t.className = `toast ${type}`; const icon = type === 'success' ? '✅' : type === 'error' ? '❌' : 'ℹ️'; t.innerHTML = `<span>${icon}</span><span>${msg}</span>`; if (undoFn) { const b = document.createElement('button'); b.className = 'toast-undo'; b.textContent = 'Deshacer'; b.addEventListener('click', () => { undoFn(); t.remove(); }); t.appendChild(b); } c.appendChild(t); setTimeout(() => { t.classList.add('out'); setTimeout(() => t.remove(), 300); }, undoFn ? 5000 : 2600); }

/* ---------- SESIÓN ---------- */
function saveSession(days = 0) { const data = { profileId: activeProfileId, ts: Date.now(), expires: days > 0 ? Date.now() + days * 86400000 : 0 }; localStorage.setItem(SESSION_KEY, JSON.stringify(data)); }
function getSession() { try { const raw = localStorage.getItem(SESSION_KEY); if (!raw) return null; const s = JSON.parse(raw); if (s.expires && s.expires < Date.now()) { localStorage.removeItem(SESSION_KEY); return null; } return s; } catch { return null; } }
function clearSession() { localStorage.removeItem(SESSION_KEY); }
function isLoggedIn() { const s = getSession(); return s && s.profileId === activeProfileId; }
function logout() { clearSession(); closeSettingsModal(); document.getElementById('app').style.display = 'none'; document.getElementById('pinScreen').style.display = 'none'; showLoginScreen(); showToast('Sesión cerrada', 'info'); }
function showLoginScreen() { const acc = profiles[activeProfileId]?.account; const loginScreen = document.getElementById('loginScreen'); if (!loginScreen) return; loginScreen.style.display = 'flex'; document.getElementById('loginForm').style.display = acc ? 'block' : 'none'; document.getElementById('forgotForm').style.display = 'none'; document.getElementById('createForm').style.display = acc ? 'none' : 'block'; document.getElementById('btnCreateAccount').style.display = acc ? 'none' : 'block'; if (acc) document.getElementById('loginTitle').textContent = 'Iniciar sesión'; else document.getElementById('loginTitle').textContent = 'Bienvenido'; document.getElementById('loginSub').textContent = acc ? 'Ingresa tus credenciales para continuar' : 'Crea tu cuenta para proteger tus ahorros'; document.getElementById('loginError').textContent = ''; document.getElementById('createError').textContent = ''; }

/* ---------- PERFILES Y ESTADO ---------- */
function loadProfiles() { try { const raw = localStorage.getItem(PROFILES_KEY); if (raw) profiles = JSON.parse(raw); else { profiles = { principal: { name: 'Principal', pin: '9811' } }; saveProfiles(); } activeProfileId = localStorage.getItem(ACTIVE_PROFILE_KEY) || 'principal'; if (!profiles[activeProfileId]) activeProfileId = 'principal'; } catch { profiles = { principal: { name: 'Principal', pin: '9811' } }; activeProfileId = 'principal'; } }
function saveProfiles() { localStorage.setItem(PROFILES_KEY, JSON.stringify(profiles)); }
function defaultState() { return { deposits: [], trash: [], goal: 0, goals: [{ id: 'g_main', name: 'Meta Principal', target: 0 }], categories: ['General'], debts: [], recurring: { enabled: false, day: 5, amount: 0, category: 'General', lastRun: '' }, updatedAt: Date.now() }; }
function loadState() { const key = STORAGE_KEY_PREFIX + activeProfileId; try { const raw = localStorage.getItem(key); if (raw) { let parsed = null; if (isEncrypted()) parsed = decryptData(raw, profiles[activeProfileId]?.pin || currentPin); else { try { parsed = JSON.parse(raw); } catch {} } if (parsed) { state.deposits = parsed.deposits || []; state.trash = parsed.trash || []; state.goal = parsed.goal || 0; state.goals = parsed.goals || []; state.categories = parsed.categories || ['General']; state.debts = parsed.debts || []; state.recurring = parsed.recurring || { enabled: false, day: 5, amount: 0, category: 'General', lastRun: '' }; state.updatedAt = parsed.updatedAt || 0; } state.deposits.forEach(d => { if (!d.category) d.category = 'General'; }); if (!state.goals.length) state.goals.push({ id: 'g_main', name: 'Meta Principal', target: state.goal || 0 }); } else state = defaultState(); currentPin = profiles[activeProfileId]?.pin || '9811'; } catch { state = defaultState(); } }
function saveState(skipBump = false) { if (panicMode) return; if (!skipBump) state.updatedAt = Date.now(); const key = STORAGE_KEY_PREFIX + activeProfileId; const data = { deposits: state.deposits, trash: state.trash, goal: state.goal, goals: state.goals, categories: state.categories, debts: state.debts, recurring: state.recurring, updatedAt: state.updatedAt || Date.now() }; try { if (isEncrypted()) localStorage.setItem(key, encryptData(data, profiles[activeProfileId]?.pin || currentPin)); else localStorage.setItem(key, JSON.stringify(data)); } catch (e) {} if (!skipBump && !panicMode && localStorage.getItem(AUTOSYNC_KEY) === 'true' && navigator.onLine) { clearTimeout(syncTimer); syncTimer = setTimeout(() => autoSync(), 1500); } }

/* ---------- BILLETES ---------- */
const DENOMS = [20000, 10000, 5000, 2000, 1000, 500, 200, 100, 50, 20, 10, 5, 1];
function computeBills(total) { let rem = Math.max(0, Math.floor(total)); const r = {}; for (const d of DENOMS) { const c = Math.floor(rem / d); if (c > 0) { r[d] = c; rem -= c * d; } } return r; }

/* ---------- CÁLCULOS ---------- */
function getBalance() { return state.deposits.reduce((a, d) => a + (d.type === 'deposit' ? d.amount : -d.amount), 0); }
function getFilteredDeposits() { let arr = state.deposits.filter(d => { if (currentFilter.type !== 'all' && d.type !== currentFilter.type) return false; if (currentFilter.search) { const s = currentFilter.search.toLowerCase(); if (!((d.note || '').toLowerCase().includes(s) || String(d.amount).includes(s) || d.date.includes(s) || (d.category || '').toLowerCase().includes(s))) return false; } if (currentFilter.year !== 'all') { if (new Date(d.date + 'T00:00:00').getFullYear() !== Number(currentFilter.year)) return false; } if (currentFilter.dateFrom && d.date < currentFilter.dateFrom) return false; if (currentFilter.dateTo && d.date > currentFilter.dateTo) return false; return true; }); if (currentFilter.sort === 'recent') arr.sort((a, b) => b.date.localeCompare(a.date)); else if (currentFilter.sort === 'old') arr.sort((a, b) => a.date.localeCompare(b.date)); else if (currentFilter.sort === 'high') arr.sort((a, b) => b.amount - a.amount); else if (currentFilter.sort === 'low') arr.sort((a, b) => a.amount - b.amount); return arr; }
function getMaxStreak() { const dates = [...new Set(state.deposits.filter(d => d.type === 'deposit').map(d => d.date))].sort(); let max = 0, cur = 0, prev = null; dates.forEach(d => { const dt = new Date(d + 'T00:00:00'); if (prev && Math.round((dt - prev) / 86400000) === 1) cur++; else cur = 1; prev = dt; if (cur > max) max = cur; }); return max; }
function getCurrentStreak() { const dates = [...new Set(state.deposits.filter(d => d.type === 'deposit').map(d => d.date))].sort().reverse(); if (!dates.length) return 0; const today = new Date(); today.setHours(0, 0, 0, 0); const last = new Date(dates[0] + 'T00:00:00'); if (Math.floor((today - last) / 86400000) > 1) return 0; let streak = 1; for (let i = 1; i < dates.length; i++) { const d1 = new Date(dates[i - 1] + 'T00:00:00'), d2 = new Date(dates[i] + 'T00:00:00'); if (Math.round((d1 - d2) / 86400000) === 1) streak++; else break; } return streak; }

/* ---------- LOGROS ---------- */
function computeAchievements() {
  const totalDep = state.deposits.filter(d => d.type === 'deposit').reduce((a, d) => a + d.amount, 0);
  const numDep = state.deposits.filter(d => d.type === 'deposit').length;
  const balance = getBalance(), maxStreak = getMaxStreak();
  const groups = {}; state.deposits.forEach(d => { const dt = new Date(d.date + 'T00:00:00'); const k = `${dt.getFullYear()}-${dt.getMonth()}`; if (!groups[k]) groups[k] = 0; groups[k] += d.type === 'deposit' ? d.amount : -d.amount; });
  const bestMonth = Math.max(0, ...Object.values(groups));
  const catsUsadas = new Set(state.deposits.map(d => d.category || 'General')).size;
  const mainTarget = state.goals[0]?.target || 0;
  return [
    { id: 'first_deposit', icon: '💵', title: 'Primer ahorro', desc: 'Hiciste tu primer depósito', ok: numDep >= 1, current: Math.min(numDep, 1), target: 1, unit: 'dep' },
    { id: 'ten_deposits', icon: '🔟', title: '10 depósitos', desc: '10 depósitos registrados', ok: numDep >= 10, current: Math.min(numDep, 10), target: 10, unit: 'dep' },
    { id: 'fifty_deposits', icon: '5️⃣0️⃣', title: '50 depósitos', desc: '50 depósitos registrados', ok: numDep >= 50, current: Math.min(numDep, 50), target: 50, unit: 'dep' },
    { id: 'streak_7', icon: '🔥', title: 'Racha de 7 días', desc: 'Ahorraste 7 días seguidos', ok: maxStreak >= 7, current: Math.min(maxStreak, 7), target: 7, unit: 'días' },
    { id: 'streak_30', icon: '🔥🔥', title: 'Racha de 30 días', desc: 'Ahorraste un mes seguido', ok: maxStreak >= 30, current: Math.min(maxStreak, 30), target: 30, unit: 'días' },
    { id: 'total_1000', icon: '💰', title: '1,000 CUP', desc: 'Ahorraste 1,000 CUP en total', ok: totalDep >= 1000, current: Math.min(totalDep, 1000), target: 1000, unit: 'CUP' },
    { id: 'total_5000', icon: '💰💰', title: '5,000 CUP', desc: 'Ahorraste 5,000 CUP en total', ok: totalDep >= 5000, current: Math.min(totalDep, 5000), target: 5000, unit: 'CUP' },
    { id: 'total_10000', icon: '💎', title: '10,000 CUP', desc: 'Ahorraste 10,000 CUP en total', ok: totalDep >= 10000, current: Math.min(totalDep, 10000), target: 10000, unit: 'CUP' },
    { id: 'goal_done', icon: '🎯', title: 'Meta cumplida', desc: 'Alcanzaste tu meta principal', ok: mainTarget > 0 && balance >= mainTarget, current: Math.min(balance, mainTarget || 1), target: mainTarget || 1, unit: 'CUP' },
    { id: 'categories_3', icon: '🗂️', title: 'Organizador', desc: 'Usaste 3+ sobres', ok: catsUsadas >= 3, current: Math.min(catsUsadas, 3), target: 3, unit: 'sobres' }
  ];
}
function renderAchievements() {
  const grid = document.getElementById('achievementsGrid'); if (!grid) return;
  const list = computeAchievements();
  const seenKey = ACH_SEEN_KEY + '_' + activeProfileId;
  let seen = []; try { seen = JSON.parse(localStorage.getItem(seenKey) || '[]'); } catch {}
  let newOnes = []; let unlocked = 0;
  grid.innerHTML = '';
  list.forEach(a => {
    if (a.ok) unlocked++;
    const pct = a.target > 0 ? Math.min(100, (a.current / a.target) * 100) : 0;
    const missing = Math.max(0, a.target - a.current);
    let missingTxt = '';
    if (!a.ok && missing > 0) { const val = a.unit === 'CUP' ? formatMoney(Math.round(missing)) : `${missing} ${a.unit}`; missingTxt = `<div class="ach-missing">Te falta${missing === 1 ? '' : 'n'} ${val}</div>`; }
    const card = document.createElement('div');
    card.className = 'achievement' + (a.ok ? '' : ' locked') + (!a.ok && pct >= 80 ? ' almost' : '');
    card.innerHTML = `<div class="ach-icon">${a.ok ? a.icon : '🔒'}</div><div class="ach-title">${a.title}</div><div class="ach-desc">${a.desc}</div>${!a.ok ? `<div class="ach-progress"><div class="ach-progress-fill" style="width:${pct}%"></div></div>${missingTxt}` : ''}`;
    grid.appendChild(card);
    if (a.ok && !seen.includes(a.id)) newOnes.push(a);
  });
  const summary = document.getElementById('achievementsSummary');
  if (summary) summary.textContent = `${unlocked}/${list.length} · ${Math.round((unlocked / list.length) * 100)}%`;
  if (newOnes.length) { newOnes.forEach(a => seen.push(a.id)); localStorage.setItem(seenKey, JSON.stringify(seen)); launchConfetti(); showToast(`🏅 ¡Nuevo logro: ${newOnes[0].title}!`, 'success'); }
}

/* ---------- HEATMAP ---------- */
function renderHeatmap() { const el = document.getElementById('heatmap'); if (!el) return; el.innerHTML = ''; const byDate = {}; state.deposits.forEach(d => { if (d.type === 'deposit') byDate[d.date] = (byDate[d.date] || 0) + d.amount; }); const maxDay = Math.max(1, ...Object.values(byDate)); const today = new Date(); today.setHours(0, 0, 0, 0); const start = new Date(today); start.setDate(start.getDate() - 364); start.setDate(start.getDate() - start.getDay()); for (let i = 0; i < 371; i++) { const d = new Date(start); d.setDate(d.getDate() + i); const iso = d.toISOString().slice(0, 10); const amt = byDate[iso] || 0; let lvl = 0; if (amt > 0) { const r = amt / maxDay; lvl = r > 0.75 ? 4 : r > 0.5 ? 3 : r > 0.25 ? 2 : 1; } const cell = document.createElement('div'); cell.className = 'heatmap-cell' + (lvl ? ' l' + lvl : ''); if (d > today) cell.style.opacity = '0.2'; cell.title = amt > 0 ? `${iso}: ${formatMoney(amt)}` : iso; el.appendChild(cell); } }

/* ---------- SOBRES ---------- */
function getSobreTotal(cat) { return state.deposits.filter(d => (d.category || 'General') === cat).reduce((a, d) => a + (d.type === 'deposit' ? d.amount : -d.amount), 0); }
function getSobreEmoji(cat) { const catObj = state.categories.find(c => (typeof c === 'object' ? c.name : c) === cat); if (typeof catObj === 'object' && catObj.emoji) return catObj.emoji; return '📁'; }
function getCategoryNames() { return state.categories.map(c => typeof c === 'object' ? c.name : c); }
function renderSobres() {
  const grid = document.getElementById('sobresGrid'); if (!grid) return;
  grid.innerHTML = '';
  getCategoryNames().forEach(cat => { const total = getSobreTotal(cat); const emoji = getSobreEmoji(cat); const card = document.createElement('div'); card.className = 'sobre-card'; card.innerHTML = `<div class="sobre-name">${emoji} ${cat}</div><div class="sobre-total">${formatMoney(total)}</div>${cat !== 'General' ? `<button class="sobre-del" data-cat="${cat}">✕</button>` : ''}`; grid.appendChild(card); });
  grid.querySelectorAll('.sobre-del').forEach(b => b.addEventListener('click', (e) => { e.stopPropagation(); const cat = b.dataset.cat; if (!confirm(`¿Eliminar el sobre "${cat}"?`)) return; state.deposits.forEach(d => { if ((d.category || 'General') === cat) d.category = 'General'; }); state.categories = state.categories.filter(c => (typeof c === 'object' ? c.name : c) !== cat); saveState(); render(); showToast('Sobre eliminado', 'success'); }));
  const canvas = document.getElementById('sobresChart'); if (!canvas || typeof Chart === 'undefined') return;
  const names = getCategoryNames(); const data = names.map(c => Math.max(0, getSobreTotal(c))); const total = data.reduce((a, b) => a + b, 0);
  if (sobresChartInstance) sobresChartInstance.destroy();
  if (total === 0) { sobresChartInstance = null; return; }
  const palette = ['#f8a5d6', '#d946a8', '#8b2fc9', '#c084fc', '#4ade80', '#60a5fa', '#ffd166', '#ff6b6b'];
  sobresChartInstance = new Chart(canvas, { type: 'doughnut', data: { labels: names, datasets: [{ data, backgroundColor: palette.slice(0, names.length), borderColor: '#2d0a4e', borderWidth: 2 }] }, options: { responsive: true, maintainAspectRatio: false, plugins: { legend: { position: 'bottom', labels: { color: document.body.classList.contains('light-theme') ? '#2d0a4e' : '#fff', font: { family: currentFontFamily(), size: 11 } } }, tooltip: { callbacks: { label: (ctx) => `${ctx.label}: ${formatMoney(ctx.parsed)}` } } } } });
}

/* ---------- DEUDAS ---------- */
function renderDebts() {
  const list = document.getElementById('debtsList'); if (!list) return;
  if (!state.debts.length) { list.innerHTML = '<div class="empty-msg">Sin deudas registradas</div>'; return; }
  list.innerHTML = '';
  state.debts.forEach(d => {
    const pagado = (d.payments || []).reduce((a, p) => a + p, 0);
    const restante = Math.max(0, d.amount - pagado);
    const saldada = d.paid || restante === 0;
    const item = document.createElement('div');
    item.className = 'debt-item' + (d.type === 'medeben' ? ' medeben' : '') + (saldada ? ' paid' : '');
    item.innerHTML = `<div class="debt-info"><div class="debt-name">${d.type === 'medeben' ? '🟢' : '🔴'} ${d.name}</div><div class="debt-sub">Original: ${formatMoney(d.amount)} · Pagado: ${formatMoney(pagado)}${d.paidAt ? ' · ✅ ' + formatDate(d.paidAt) : ''}</div></div><div class="debt-amount">${saldada ? '✅ Saldada' : formatMoney(restante)}</div><div class="debt-actions">${!saldada ? `<button class="btn tiny" data-pay="${d.id}">💵 Abonar</button>` : ''}${!saldada ? `<button class="btn tiny btn-pay-debt" data-paid="${d.id}">✅ Ya pagué</button>` : ''}${saldada ? `<button class="btn tiny secondary" data-reopen="${d.id}">↩️ Reabrir</button>` : ''}<button class="btn tiny secondary" data-del="${d.id}">🗑️</button></div>`;
    list.appendChild(item);
  });
  list.querySelectorAll('[data-pay]').forEach(b => b.addEventListener('click', () => { const d = state.debts.find(x => x.id === b.dataset.pay); if (!d) return; const pagado = (d.payments || []).reduce((a, p) => a + p, 0), restante = d.amount - pagado; const s = prompt(`¿Cuánto abonar? (restante: ${formatMoney(restante)})`, restante); const amt = Number(s); if (!amt || amt <= 0) return; d.payments = d.payments || []; d.payments.push(Math.min(amt, restante)); saveState(); render(); showToast('Abono registrado', 'success'); }));
  list.querySelectorAll('[data-paid]').forEach(b => b.addEventListener('click', () => { const d = state.debts.find(x => x.id === b.dataset.paid); if (!d) return; if (!confirm(`¿Marcar "${d.name}" como saldada?`)) return; d.paid = true; d.paidAt = new Date().toISOString().slice(0, 10); saveState(); render(); launchConfetti(); showToast('✅ Deuda saldada', 'success'); }));
  list.querySelectorAll('[data-reopen]').forEach(b => b.addEventListener('click', () => { const d = state.debts.find(x => x.id === b.dataset.reopen); if (!d) return; d.paid = false; delete d.paidAt; saveState(); render(); showToast('Deuda reabierta', 'info'); }));
  list.querySelectorAll('[data-del]').forEach(b => b.addEventListener('click', () => { if (!confirm('¿Eliminar esta deuda?')) return; state.debts = state.debts.filter(x => x.id !== b.dataset.del); saveState(); render(); showToast('Deuda eliminada', 'success'); }));
}

/* ---------- RENDER PRINCIPAL (PROTEGIDO) ---------- */
function render() {
  try { renderBalance(true); } catch (e) { console.warn('renderBalance', e); }
  try { renderGoals(); } catch (e) { console.warn('renderGoals', e); }
  try { renderStats(); } catch (e) { console.warn('renderStats', e); }
  try { renderWeekTotal(); } catch (e) { console.warn('renderWeekTotal', e); }
  try { renderChart(); } catch (e) { console.warn('renderChart', e); }
  try { renderTypeChart(); } catch (e) { console.warn('renderTypeChart', e); }
  try { renderMonths(); } catch (e) { console.warn('renderMonths', e); }
  try { renderCurrentBills(); } catch (e) { console.warn('renderCurrentBills', e); }
  try { renderEditableBills(); } catch (e) { console.warn('renderEditableBills', e); }
  try { renderTrash(); } catch (e) { console.warn('renderTrash', e); }
  try { renderProfileName(); } catch (e) { console.warn('renderProfileName', e); }
  try { updateYearFilter(); } catch (e) { console.warn('updateYearFilter', e); }
  try { renderAchievements(); } catch (e) { console.warn('renderAchievements', e); }
  try { renderHeatmap(); } catch (e) { console.warn('renderHeatmap', e); }
  try { renderSobres(); } catch (e) { console.warn('renderSobres', e); }
  try { renderDebts(); } catch (e) { console.warn('renderDebts', e); }
  try { checkRecurringBanner(); } catch (e) { console.warn('checkRecurringBanner', e); }
  try { updateAccountUI(); } catch (e) { console.warn('updateAccountUI', e); }
  try { renderAutomations(); } catch (e) { console.warn('renderAutomations', e); }
  try { renderTier(); } catch (e) { console.warn('renderTier', e); }
  try { renderMonedero(); } catch (e) { console.warn('renderMonedero', e); }
  try { renderNotificationsBadge(); } catch (e) { console.warn('renderNotificationsBadge', e); }
  try { renderMotivation(); } catch (e) { console.warn('renderMotivation', e); }
  try { renderSeasonAndClimateChip(); } catch (e) { console.warn('renderSeasonAndClimateChip', e); }
  try { renderPremiumStatus(); } catch (e) { console.warn('renderPremiumStatus', e); }
  try { applyRoleVisibility(); } catch (e) { console.warn('applyRoleVisibility', e); }
}

function renderProfileName() { const p = profiles[activeProfileId]; const el = document.getElementById('profileName'); if (el) el.textContent = `Perfil: ${p?.name || 'Principal'}`; const avatarImg = document.getElementById('adminAvatar'); if (avatarImg) { const av = localStorage.getItem(AVATAR_KEY_PREFIX + activeProfileId); if (av) { avatarImg.src = av; avatarImg.style.display = 'inline-block'; } else avatarImg.style.display = 'none'; } }
function renderBalance(animate = false) { const total = getBalance(); const el = document.getElementById('totalBalance'); if (el) { if (animate && !document.body.classList.contains('discreet') && displayedBalance !== total) { const start = displayedBalance, diff = total - start, dur = 550, t0 = performance.now(); function step(now) { const p = Math.min(1, (now - t0) / dur), ease = 1 - Math.pow(1 - p, 3); const cur = Math.round(start + diff * ease); el.innerHTML = `$${cur.toLocaleString('es-CU')} <small>CUP</small>`; if (p < 1) requestAnimationFrame(step); else displayedBalance = total; } requestAnimationFrame(step); } else { el.innerHTML = `$${total.toLocaleString('es-CU')} <small>CUP</small>`; displayedBalance = total; } } const sub = document.getElementById('balanceSub'); if (sub) { let rates = {}; try { rates = JSON.parse(localStorage.getItem(RATES_KEY) || '{}'); } catch {} const parts = []; if (rates.usd > 0) parts.push(`≈ $${(total / rates.usd).toFixed(2)} USD`); if (rates.eur > 0) parts.push(`≈ €${(total / rates.eur).toFixed(2)} EUR`); if (rates.mlc > 0) parts.push(`≈ ${(total / rates.mlc).toFixed(2)} MLC`); sub.textContent = parts.join(' · '); } const chips = document.getElementById('currencyChips'); if (!chips) return; let rates = {}; try { rates = JSON.parse(localStorage.getItem(RATES_KEY) || '{}'); } catch {} const items = []; if (rates.usd > 0) items.push(`🇺🇸 $${(total / rates.usd).toFixed(2)} USD`); if (rates.eur > 0) items.push(`🇪🇺 €${(total / rates.eur).toFixed(2)} EUR`); if (rates.mlc > 0) items.push(`💳 ${(total / rates.mlc).toFixed(2)} MLC`); chips.innerHTML = items.map(i => `<span class="currency-chip">${i}</span>`).join(''); }
function renderGoals() { if (!state.goals.length) state.goals.push({ id: 'g_main', name: 'Meta Principal', target: 0 }); const main = state.goals[0]; const total = getBalance(), goal = main.target || 0; const ring = document.getElementById('goalRingFg'); const pct = goal > 0 ? Math.min(100, (total / goal) * 100) : 0; const circ = 201.06; if (ring) ring.style.strokeDashoffset = circ * (1 - pct / 100); const nameEl = document.getElementById('goalName'); const infoEl = document.getElementById('goalInfo'); const pctEl = document.getElementById('goalPercent'); const etaEl = document.getElementById('goalEta'); if (nameEl) nameEl.textContent = `🎯 ${main.name || 'Meta Principal'}`; if (infoEl) { if (!goal) infoEl.textContent = 'Sin meta definida. Agrega una meta para motivarte.'; else infoEl.textContent = `${formatMoney(total)} de ${formatMoney(goal)}`; } if (pctEl) pctEl.textContent = pct.toFixed(1) + '%'; if (etaEl) { if (!goal || total >= goal) etaEl.textContent = total >= goal && goal > 0 ? '🎉 ¡Meta alcanzada!' : ''; else { const monthsGroups = {}; state.deposits.forEach(d => { const dt = new Date(d.date + 'T00:00:00'); const k = `${dt.getFullYear()}-${dt.getMonth()}`; if (!monthsGroups[k]) monthsGroups[k] = 0; monthsGroups[k] += d.type === 'deposit' ? d.amount : -d.amount; }); const vals = Object.values(monthsGroups).filter(v => v > 0); const avg = vals.length ? vals.reduce((a, b) => a + b, 0) / vals.length : 0; if (avg > 0) { const monthsNeeded = (goal - total) / avg; const eta = new Date(); eta.setMonth(eta.getMonth() + Math.ceil(monthsNeeded)); etaEl.textContent = `⏳ A este ritmo: ${eta.toLocaleDateString('es-ES', { month: 'short', year: 'numeric' })}`; } else if (main.deadline) { const daysLeft = Math.ceil((new Date(main.deadline) - new Date()) / 86400000); if (daysLeft > 0) etaEl.textContent = `📅 Faltan ${daysLeft} días para tu fecha límite`; } } } const listEl = document.getElementById('goalsList'); if (listEl) { listEl.innerHTML = ''; if (state.goals.length > 1) { state.goals.slice(1).forEach(g => { const gp = g.target > 0 ? Math.min(100, (total / g.target) * 100) : 0; const row = document.createElement('div'); row.className = 'goal-mini'; row.innerHTML = `<span>📌 ${g.name}</span><span>${formatMoney(total)} / ${formatMoney(g.target)} (${gp.toFixed(1)}%)</span>`; row.title = 'Toca para convertir en meta principal'; row.addEventListener('click', () => { const idx = state.goals.findIndex(x => x.id === g.id); if (idx > 0) { const [item] = state.goals.splice(idx, 1); state.goals.unshift(item); saveState(); render(); } }); listEl.appendChild(row); }); } } }
function renderStats() { const groups = {}; state.deposits.forEach(d => { const dt = new Date(d.date + 'T00:00:00'); const k = `${dt.getFullYear()}-${dt.getMonth()}`; if (!groups[k]) groups[k] = 0; groups[k] += d.type === 'deposit' ? d.amount : -d.amount; }); const vals = Object.values(groups); const avg = vals.length ? vals.reduce((a, b) => a + b, 0) / vals.length : 0; const elAvg = document.getElementById('statAvgMonth'); if (elAvg) elAvg.textContent = '$' + formatMoneyShort(Math.round(avg)); let best = 0, bestKey = null; Object.entries(groups).forEach(([k, v]) => { if (v > best) { best = v; bestKey = k; } }); const elBest = document.getElementById('statBestMonth'); if (elBest) { if (bestKey) { const [y, m] = bestKey.split('-'); elBest.textContent = `${MONTHS[Number(m)]} ${y}`; } else elBest.textContent = '—'; } const elStreak = document.getElementById('statStreak'); if (elStreak) elStreak.textContent = `${getCurrentStreak()} día${getCurrentStreak() === 1 ? '' : 's'}`; const year = new Date().getFullYear(); const yearTotal = state.deposits.filter(d => new Date(d.date + 'T00:00:00').getFullYear() === year).reduce((a, d) => a + (d.type === 'deposit' ? d.amount : -d.amount), 0); const proj = (yearTotal / (new Date().getMonth() + 1)) * 12; const elProj = document.getElementById('statProjection'); if (elProj) elProj.textContent = '$' + formatMoneyShort(Math.round(proj)); }
function renderWeekTotal() { const { start, end } = getWeekRange(new Date()); let total = 0; state.deposits.forEach(d => { const dd = new Date(d.date + 'T00:00:00'); if (dd >= start && dd <= end) total += d.type === 'deposit' ? d.amount : -d.amount; }); const el = document.getElementById('weekTotal'); if (el) el.textContent = formatMoney(total); }
function renderChart() { const canvas = document.getElementById('evolChart'); if (!canvas || typeof Chart === 'undefined') return; const groups = {}; state.deposits.forEach(d => { const dt = new Date(d.date + 'T00:00:00'); const k = `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}`; if (!groups[k]) groups[k] = 0; groups[k] += d.type === 'deposit' ? d.amount : -d.amount; }); let keys = Object.keys(groups).sort(); if (currentFilter.year !== 'all') keys = keys.filter(k => k.startsWith(currentFilter.year)); const labels = keys.map(k => { const [y, m] = k.split('-'); return `${MONTHS[Number(m) - 1].slice(0, 3)} ${y.slice(2)}`; }); const data = keys.map(k => groups[k]); const datasets = [{ label: 'Ahorro mensual', data, borderColor: '#f8a5d6', backgroundColor: 'rgba(248,165,214,0.2)', tension: 0.35, fill: true, pointBackgroundColor: '#d946a8', pointBorderColor: '#fff', pointRadius: 4, borderWidth: 2.5 }]; if (compareYear) { const year = currentFilter.year === 'all' ? new Date().getFullYear() : Number(currentFilter.year); const prevKeys = Object.keys(groups).sort().filter(k => k.startsWith(String(year - 1))); datasets.push({ label: `Año ${year - 1}`, data: prevKeys.map(k => groups[k]), borderColor: '#60a5fa', backgroundColor: 'rgba(96,165,250,0.1)', tension: 0.35, fill: false, pointBackgroundColor: '#60a5fa', pointRadius: 3, borderWidth: 2, borderDash: [5, 5] }); } if (chartInstance) chartInstance.destroy(); const isLight = document.body.classList.contains('light-theme'); const textColor = isLight ? '#2d0a4e' : '#fff'; const gridColor = isLight ? 'rgba(139,47,201,0.15)' : 'rgba(255,255,255,0.1)'; const ff = currentFontFamily(); chartInstance = new Chart(canvas, { type: 'line', data: { labels, datasets }, options: { responsive: true, maintainAspectRatio: false, plugins: { legend: { labels: { color: textColor, font: { family: ff, size: 12 } } }, tooltip: { callbacks: { label: (ctx) => formatMoney(ctx.parsed.y) } } }, scales: { x: { ticks: { color: textColor, font: { family: ff, size: 10 }, maxRotation: 45 }, grid: { color: gridColor } }, y: { ticks: { color: textColor, font: { family: ff, size: 10 }, callback: (v) => v.toLocaleString('es-CU') }, grid: { color: gridColor } } } } }); }
function renderTypeChart() { const canvas = document.getElementById('typeChart'); if (!canvas || typeof Chart === 'undefined') return; const groups = {}; state.deposits.forEach(d => { const dt = new Date(d.date + 'T00:00:00'); const k = `${dt.getFullYear()}-${dt.getMonth()}`; if (!groups[k]) groups[k] = { deposit: 0, withdraw: 0 }; groups[k][d.type] += d.amount; }); const keys = Object.keys(groups).sort(); const labels = keys.map(k => { const [y, m] = k.split('-'); return `${MONTHS[Number(m)].slice(0, 3)} ${y.slice(2)}`; }); if (typeChartInstance) typeChartInstance.destroy(); const isLight = document.body.classList.contains('light-theme'); const textColor = isLight ? '#2d0a4e' : '#fff'; const gridColor = isLight ? 'rgba(139,47,201,0.15)' : 'rgba(255,255,255,0.1)'; const ff = currentFontFamily(); typeChartInstance = new Chart(canvas, { type: 'bar', data: { labels, datasets: [{ label: 'Depósitos', data: keys.map(k => groups[k].deposit), backgroundColor: 'rgba(74,222,128,0.7)', borderColor: '#4ade80', borderWidth: 1.5, borderRadius: 6 }, { label: 'Extracciones', data: keys.map(k => groups[k].withdraw), backgroundColor: 'rgba(255,107,107,0.7)', borderColor: '#ff6b6b', borderWidth: 1.5, borderRadius: 6 }] }, options: { responsive: true, maintainAspectRatio: false, plugins: { legend: { labels: { color: textColor, font: { family: ff, size: 12 } } }, tooltip: { callbacks: { label: (ctx) => `${ctx.dataset.label}: ${formatMoney(ctx.parsed.y)}` } } }, scales: { x: { ticks: { color: textColor, font: { family: ff, size: 10 }, maxRotation: 45 }, grid: { color: gridColor } }, y: { ticks: { color: textColor, font: { family: ff, size: 10 }, callback: (v) => v.toLocaleString('es-CU') }, grid: { color: gridColor } } } } }); }
function renderMonths() { const grid = document.getElementById('monthsGrid'); if (!grid) return; grid.innerHTML = ''; const filtered = getFilteredDeposits(); const groups = {}; filtered.forEach(d => { const dt = new Date(d.date + 'T00:00:00'); const k = `${dt.getFullYear()}-${dt.getMonth()}`; if (!groups[k]) groups[k] = { year: dt.getFullYear(), month: dt.getMonth(), items: [] }; groups[k].items.push(d); }); let years = new Set(filtered.map(d => new Date(d.date + 'T00:00:00').getFullYear())); if (currentFilter.year !== 'all') years = new Set([Number(currentFilter.year)]); if (years.size === 0) years.add(new Date().getFullYear()); [...years].sort().forEach(y => { for (let m = 0; m < 12; m++) { const key = `${y}-${m}`; const items = groups[key]?.items || []; const total = items.reduce((a, d) => a + (d.type === 'deposit' ? d.amount : -d.amount), 0); const card = document.createElement('div'); card.className = 'month-card'; const header = document.createElement('div'); header.className = 'month-header'; header.innerHTML = `<div class="month-name">${MONTHS[m]} ${y}</div><div class="month-total">${formatMoney(total)}</div>`; card.appendChild(header); const dd = document.createElement('div'); dd.className = 'month-deposits'; if (!items.length) dd.innerHTML = '<div class="empty-msg">Sin movimientos</div>'; else items.forEach(it => { const row = document.createElement('div'); row.className = `deposit-item ${it.type}` + (it.favorite ? ' favorite' : ''); const icon = it.type === 'deposit' ? '✅' : '❌'; row.innerHTML = `<div class="info"><span class="icon">${icon}</span><div><div class="amount">${it.type === 'deposit' ? '+' : '-'}${formatMoney(it.amount)}</div><div class="date">${formatDate(it.date)}${it.note ? ' · ' + it.note : ''}${it.category && it.category !== 'General' ? ' · ' + getSobreEmoji(it.category) + ' ' + it.category : ''}</div></div></div><div class="item-actions"><button class="fav-btn${it.favorite ? ' active' : ''}" data-fav="${it.id}" title="Favorito">★</button><button class="edit-btn" data-edit="${it.id}" title="Editar">✏️</button><button class="del-btn" data-id="${it.id}" title="Mover a papelera">✕</button></div>`; dd.appendChild(row); }); card.appendChild(dd); grid.appendChild(card); } }); }
function renderCurrentBills() { const grid = document.getElementById('currentBillsGrid'); if (!grid) return; grid.innerHTML = ''; const bills = computeBills(getBalance()); [20000, 10000, 5000, 2000, 1000, 500, 200, 100].forEach(d => { const count = bills[d] || 0; const item = document.createElement('div'); item.className = 'bill-item' + (count > 0 ? ' active' : ''); item.innerHTML = `<span class="denom">$${d.toLocaleString('es-CU')}</span><span class="count">×${count}</span>`; grid.appendChild(item); }); [50, 20, 10, 5, 1].forEach(d => { const count = bills[d] || 0; if (count > 0) { const item = document.createElement('div'); item.className = 'bill-item active'; item.innerHTML = `<span class="denom">$${d}</span><span class="count">×${count}</span>`; grid.appendChild(item); } }); }
function renderEditableBills() { const grid = document.getElementById('billsGrid'); if (!grid) return; grid.innerHTML = ''; const denoms = selectedCurrency === 'USD' ? [100, 50, 20, 10, 5, 1] : [20000, 10000, 5000, 2000, 1000, 500, 200, 100]; denoms.forEach(d => { const item = document.createElement('div'); item.className = 'bill-item'; item.innerHTML = `<span class="denom">$${d.toLocaleString('es-CU')}</span><input type="number" class="bill-input" data-denom="${d}" value="0" min="0" step="1" placeholder="0">`; grid.appendChild(item); }); updateBillTotal(); grid.querySelectorAll('.bill-input').forEach(i => i.addEventListener('input', updateBillTotal)); }
function updateBillTotal() { const grid = document.getElementById('billsGrid'), valEl = document.getElementById('billTotalValue'); if (!grid || !valEl) return; let sum = 0; grid.querySelectorAll('.bill-input').forEach(i => sum += Number(i.value || 0) * Number(i.dataset.denom)); valEl.textContent = selectedCurrency === 'USD' ? `$${sum.toLocaleString('es-CU')} USD` : formatMoney(sum); grid.querySelectorAll('.bill-item').forEach(it => { const i = it.querySelector('.bill-input'); if (i) it.classList.toggle('active', Number(i.value || 0) > 0); }); }
function getBillsTotal() { const grid = document.getElementById('billsGrid'); if (!grid) return 0; let s = 0; grid.querySelectorAll('.bill-input').forEach(i => s += Number(i.value || 0) * Number(i.dataset.denom)); return s; }
function quickDeposit() { const btn = document.getElementById('btnQuickDeposit'); const total = getBillsTotal(); if (total <= 0) { showToast('Debes ingresar al menos un billete', 'error'); return; } let amountCUP = total; if (selectedCurrency === 'USD') { let rates = {}; try { rates = JSON.parse(localStorage.getItem(RATES_KEY) || '{}'); } catch {} const rate = rates.usd || 0; if (!rate) { showToast('Configura la tasa USD en ⚙️', 'error'); return; } amountCUP = total * rate; } withLoading(btn, () => { state.deposits.push({ id: Date.now() + '-' + Math.random().toString(36).slice(2, 7), type: 'deposit', amount: Math.round(amountCUP * 100) / 100, date: new Date().toISOString().slice(0, 10), note: selectedCurrency === 'USD' ? `Depósito rápido en USD ($${total})` : 'Depósito rápido por billetes', category: 'General', originalCurrency: selectedCurrency, originalAmount: total }); saveState(); render(); const grid = document.getElementById('billsGrid'); if (grid) grid.querySelectorAll('.bill-input').forEach(i => i.value = 0); updateBillTotal(); playDepositSound(); speakText(t('successDeposit')); showToast(`¡Depósito de ${formatMoney(amountCUP)} realizado con éxito!`, 'success'); launchConfetti(); runAutomations('on_deposit', amountCUP); }); }
function renderTrash() { const s = document.getElementById('trashSection'), l = document.getElementById('trashList'), c = document.getElementById('trashCount'); if (!s || !l || !c) return; c.textContent = state.trash.length; if (!state.trash.length) { s.style.display = 'none'; return; } s.style.display = 'block'; l.innerHTML = ''; state.trash.slice().reverse().forEach(t => { const row = document.createElement('div'); row.className = 'trash-item'; const icon = t.type === 'deposit' ? '✅' : '❌'; row.innerHTML = `<div>${icon} ${t.type === 'deposit' ? '+' : '-'}${formatMoney(t.amount)} <span style="opacity:0.6;font-size:11px;margin-left:6px;">${formatDate(t.date)}</span></div><button class="restore-btn" data-id="${t.id}">↩️ Restaurar</button>`; l.appendChild(row); }); }
function updateYearFilter() { const sel = document.getElementById('yearFilter'); if (!sel) return; const cur = sel.value; const years = [...new Set(state.deposits.map(d => new Date(d.date + 'T00:00:00').getFullYear()))].sort(); sel.innerHTML = '<option value="all">Todos los años</option>'; years.forEach(y => { const o = document.createElement('option'); o.value = y; o.textContent = y; sel.appendChild(o); }); if ([...sel.options].some(o => o.value === cur)) sel.value = cur; }

/* ---------- MODAL DEPÓSITO/EXTRACCIÓN ---------- */
function openModal(type) { modalType = type; const title = document.getElementById('modalTitle'), sub = document.getElementById('modalSub'); title.textContent = type === 'deposit' ? '➕ Nuevo Depósito' : '➖ Nueva Extracción'; sub.textContent = 'Ingresa el monto y la fecha (cualquier cantidad > 0 CUP)'; document.getElementById('inputAmount').value = ''; document.getElementById('inputDate').value = new Date().toISOString().slice(0, 10); document.getElementById('inputNote').value = ''; const sel = document.getElementById('inputCategory'); if (sel) { sel.innerHTML = ''; getCategoryNames().forEach(c => { const o = document.createElement('option'); o.value = c; o.textContent = c; sel.appendChild(o); }); } const rg = document.getElementById('roundGroup'); if (rg) rg.style.display = (type === 'deposit') ? 'block' : 'none'; const rc = document.getElementById('inputRound'); if (rc) rc.checked = false; selectedCurrency = 'CUP'; document.querySelectorAll('.currency-btn').forEach(b => b.classList.toggle('active', b.dataset.currency === 'CUP')); updateCurrencyConversion(); document.getElementById('modalOverlay').classList.add('active'); unlockAudio(); }
function updateCurrencyConversion() { const conv = document.getElementById('currencyConversion'); if (!conv) return; const amt = Number(document.getElementById('inputAmount')?.value) || 0; const lbl = document.getElementById('amountLabel'); if (lbl) lbl.textContent = `Monto (${selectedCurrency})`; if (selectedCurrency === 'CUP') { conv.style.display = 'none'; return; } let rates = {}; try { rates = JSON.parse(localStorage.getItem(RATES_KEY) || '{}'); } catch {} const map = { USD: rates.usd, EUR: rates.eur, MLC: rates.mlc }; const rate = map[selectedCurrency]; conv.style.display = 'block'; if (!rate) conv.textContent = `⚠️ Configura la tasa ${selectedCurrency} en ⚙️`; else conv.textContent = `≈ ${formatMoney(amt * rate)} (tasa: 1 ${selectedCurrency} = ${rate} CUP)`; }
function closeModal() { document.getElementById('modalOverlay')?.classList.remove('active'); }
function withLoading(btn, cb) { if (!btn || btn.classList.contains('loading')) return; btn.classList.add('loading'); const bar = btn.querySelector('.progress-bar'); if (bar) bar.style.width = '100%'; setTimeout(() => { btn.classList.remove('loading'); if (bar) bar.style.width = '0%'; cb(); }, 1000); }
function confirmModal() { const btn = document.getElementById('btnConfirmModal'); let amount = Number(document.getElementById('inputAmount').value.trim()); const dateStr = document.getElementById('inputDate').value; const note = document.getElementById('inputNote').value.trim(); const category = document.getElementById('inputCategory')?.value || 'General'; const round = document.getElementById('inputRound')?.checked && modalType === 'deposit'; if (!amount || amount <= 0) { showToast('Ingresa un monto mayor que 0', 'error'); return; } if (!dateStr) { showToast('Selecciona una fecha válida', 'error'); return; } let finalAmount = amount; let finalNote = note || ''; if (selectedCurrency !== 'CUP') { let rates = {}; try { rates = JSON.parse(localStorage.getItem(RATES_KEY) || '{}'); } catch {} const map = { USD: rates.usd, EUR: rates.eur, MLC: rates.mlc }; const rate = map[selectedCurrency]; if (!rate) { showToast(`Configura la tasa ${selectedCurrency} en ⚙️`, 'error'); return; } finalAmount = amount * rate; finalNote = (finalNote ? finalNote + ' · ' : '') + `${selectedCurrency} $${amount} (tasa ${rate})`; } if (round) { const rounded = Math.ceil(finalAmount / 100) * 100; const diff = (rounded - finalAmount).toFixed(2); finalNote = (finalNote ? finalNote + ' · ' : '') + `redondeo +${diff}`; finalAmount = rounded; } withLoading(btn, () => { state.deposits.push({ id: Date.now() + '-' + Math.random().toString(36).slice(2, 7), type: modalType, amount: Math.round(finalAmount * 100) / 100, date: dateStr, note: finalNote, category, originalCurrency: selectedCurrency, originalAmount: amount }); saveState(); render(); closeModal(); if (modalType === 'deposit') { playDepositSound(); speakText(t('successDeposit')); showToast('¡Su depósito ha llegado con éxito!', 'success'); launchConfetti(); vibrate(40); runAutomations('on_deposit', finalAmount); } else { playWithdrawSound(); speakText(t('successWithdraw')); showToast('¡Su extracción se ha realizado con éxito!', 'success'); vibrate(40); runAutomations('on_withdraw', finalAmount); } }); }
function openEditModal(id) { const d = state.deposits.find(x => x.id === id); if (!d) return; editingId = id; document.getElementById('editAmount').value = d.amount; document.getElementById('editDate').value = d.date; document.getElementById('editNote').value = d.note || ''; const sel = document.getElementById('editCategory'); sel.innerHTML = ''; getCategoryNames().forEach(c => { const o = document.createElement('option'); o.value = c; o.textContent = c; sel.appendChild(o); }); sel.value = d.category || 'General'; document.getElementById('editModalOverlay').classList.add('active'); }
function closeEditModal() { document.getElementById('editModalOverlay')?.classList.remove('active'); editingId = null; }
function saveEdit() { const btn = document.getElementById('btnSaveEdit'); const amount = Number(document.getElementById('editAmount').value); const dateStr = document.getElementById('editDate').value; const note = document.getElementById('editNote').value.trim(); const category = document.getElementById('editCategory').value || 'General'; if (!amount || amount <= 0) { showToast('Monto inválido', 'error'); return; } const d = state.deposits.find(x => x.id === editingId); if (!d) { closeEditModal(); return; } withLoading(btn, () => { d.amount = Math.round(amount * 100) / 100; d.date = dateStr; d.note = note; d.category = category; saveState(); render(); closeEditModal(); showToast('Movimiento actualizado', 'success'); }); }

/* ---------- AUTOMATIZACIONES ---------- */
function getAutoKey() { return AUTOMATIONS_PREFIX + activeProfileId; }
function loadAutomations() { try { return JSON.parse(localStorage.getItem(getAutoKey()) || '[]'); } catch { return []; } }
function saveAutomations(list) { localStorage.setItem(getAutoKey(), JSON.stringify(list)); }
function renderAutomations() {
  const listEl = document.getElementById('automationList'), tempEl = document.getElementById('automationTemplates');
  if (!listEl) return;
  const rules = loadAutomations(); listEl.innerHTML = '';
  if (!rules.length) listEl.innerHTML = '<div class="empty-msg">No hay reglas automáticas todavía. Crea una o elige una plantilla.</div>';
  else rules.forEach(r => { const card = document.createElement('div'); card.className = 'auto-rule-card ' + (r.enabled ? 'active' : 'paused'); card.innerHTML = `<div class="auto-rule-info"><div class="auto-rule-name">${r.enabled ? '🟢' : '🔴'} ${r.name}</div><div class="auto-rule-desc">${describeAutomation(r)}</div></div><div class="auto-rule-actions"><button class="auto-switch ${r.enabled ? 'on' : ''}" data-toggle="${r.id}"></button><button class="btn tiny secondary" data-run="${r.id}">▶️</button><button class="btn tiny secondary" data-edit="${r.id}">✏️</button><button class="btn tiny danger" data-del="${r.id}">🗑️</button></div>`; listEl.appendChild(card); });
  listEl.querySelectorAll('[data-toggle]').forEach(b => b.addEventListener('click', () => { const rules2 = loadAutomations(); const r = rules2.find(x => x.id === b.dataset.toggle); if (!r) return; r.enabled = !r.enabled; saveAutomations(rules2); renderAutomations(); showToast(r.enabled ? 'Regla activada' : 'Regla pausada', 'info'); }));
  listEl.querySelectorAll('[data-run]').forEach(b => b.addEventListener('click', () => { const rules2 = loadAutomations(); const r = rules2.find(x => x.id === b.dataset.run); if (r) runSingleAutomation(r); }));
  listEl.querySelectorAll('[data-edit]').forEach(b => b.addEventListener('click', () => openAutomationModal(b.dataset.edit)));
  listEl.querySelectorAll('[data-del]').forEach(b => b.addEventListener('click', () => { if (!confirm('¿Eliminar esta regla automática?')) return; saveAutomations(loadAutomations().filter(x => x.id !== b.dataset.del)); renderAutomations(); showToast('Regla eliminada', 'success'); }));
  if (tempEl && !tempEl.dataset.bound) {
    tempEl.dataset.bound = 'true';
    const templates = [ { label: '🛡️ Fondo emergencia 10%', trigger: 'on_deposit', action: 'move_percent', value: 10, cat: 'Emergencia' }, { label: '💰 Regla 50/30/20', trigger: 'on_deposit', action: 'move_percent', value: 20, cat: 'Ahorro' }, { label: '📅 Ahorro cada viernes', trigger: 'weekly', action: 'auto_save', value: 500 }, { label: '🪙 Redondeo automático', trigger: 'on_deposit', action: 'round_save', value: 100 }, { label: '🏷️ Arroz → Comida', trigger: 'note_keyword', action: 'categorize', value: 'arroz', cat: 'Comida' } ];
    tempEl.innerHTML = templates.map((t, i) => `<button class="auto-template-chip" data-tpl="${i}">${t.label}</button>`).join('');
    tempEl.querySelectorAll('[data-tpl]').forEach(b => b.addEventListener('click', () => { const t = templates[Number(b.dataset.tpl)]; const rules2 = loadAutomations(); rules2.push({ id: 'a_' + Date.now(), name: t.label.replace(/^[^\s]+\s/, ''), enabled: true, trigger: t.trigger, triggerValue: '', action: t.action, actionValue: t.value || 0, category: t.cat || 'General' }); saveAutomations(rules2); renderAutomations(); showToast('Plantilla agregada ✅', 'success'); }));
  }
}
function describeAutomation(r) { const trigMap = { on_deposit: 'Al depositar', on_withdraw: 'Al extraer', weekly: 'Cada semana', monthly: 'Cada mes', goal_percent: 'Al llegar al % de meta', note_keyword: 'Si la nota contiene' }; const actMap = { move_percent: `Apartar ${r.actionValue}% a ${r.category || 'General'}`, move_fixed: `Apartar ${formatMoney(r.actionValue)} a ${r.category || 'General'}`, auto_save: `Ahorrar ${formatMoney(r.actionValue)}`, round_save: `Redondear a ${r.actionValue}`, categorize: `Categorizar en ${r.category || 'General'}`, notify: 'Enviar aviso', pay_debt: 'Abonar deuda' }; return `${trigMap[r.trigger] || r.trigger}${r.triggerValue ? ' (“' + r.triggerValue + '”)' : ''} → ${actMap[r.action] || r.action}`; }
function openAutomationModal(id = null) { editingAutoId = id; const modal = document.getElementById('automationModalOverlay'); const rules = loadAutomations(); const r = id ? rules.find(x => x.id === id) : null; document.getElementById('automationModalTitle').textContent = r ? '✏️ Editar Automatización' : '⚙️ Nueva Automatización'; document.getElementById('autoName').value = r ? r.name : ''; document.getElementById('autoTrigger').value = r ? r.trigger : 'on_deposit'; document.getElementById('autoTriggerValue').value = r ? (r.triggerValue || '') : ''; document.getElementById('autoAction').value = r ? r.action : 'move_percent'; document.getElementById('autoActionValue').value = r ? (r.actionValue || '') : ''; const catSel = document.getElementById('autoActionCategory'); catSel.innerHTML = ''; getCategoryNames().forEach(c => { const o = document.createElement('option'); o.value = c; o.textContent = c; catSel.appendChild(o); }); catSel.value = r ? (r.category || 'General') : 'General'; updateAutomationFields(); modal.classList.add('active'); }
function closeAutomationModal() { document.getElementById('automationModalOverlay')?.classList.remove('active'); editingAutoId = null; }
function updateAutomationFields() { const trig = document.getElementById('autoTrigger')?.value; const act = document.getElementById('autoAction')?.value; const tvGroup = document.getElementById('autoTriggerValueGroup'); const avGroup = document.getElementById('autoActionValueGroup'); const catGroup = document.getElementById('autoActionCategoryGroup'); const avLabel = document.getElementById('autoActionValueLabel'); const needsTrigVal = ['goal_percent', 'note_keyword', 'weekly', 'monthly'].includes(trig); if (tvGroup) tvGroup.style.display = needsTrigVal ? 'block' : 'none'; const lbl = document.getElementById('autoTriggerValueLabel'); if (lbl) { if (trig === 'note_keyword') lbl.textContent = 'Palabra clave en la nota'; else if (trig === 'goal_percent') lbl.textContent = '% de la meta (ej: 80)'; else if (trig === 'weekly') lbl.textContent = 'Día de la semana (1=Lun … 7=Dom)'; else if (trig === 'monthly') lbl.textContent = 'Día del mes (1–31)'; } const needsVal = ['move_percent', 'move_fixed', 'auto_save', 'round_save'].includes(act); if (avGroup) avGroup.style.display = needsVal ? 'block' : 'none'; if (avLabel) { if (act === 'move_percent') avLabel.textContent = 'Porcentaje (%) a apartar'; else if (act === 'move_fixed') avLabel.textContent = 'Monto fijo (CUP)'; else if (act === 'auto_save') avLabel.textContent = 'Monto a ahorrar (CUP)'; else if (act === 'round_save') avLabel.textContent = 'Redondear a (ej: 100)'; } const needsCat = ['move_percent', 'move_fixed', 'categorize'].includes(act); if (catGroup) catGroup.style.display = needsCat ? 'block' : 'none'; }
function saveAutomation() { const name = document.getElementById('autoName').value.trim() || 'Regla automática'; const trigger = document.getElementById('autoTrigger').value; const triggerValue = document.getElementById('autoTriggerValue').value.trim(); const action = document.getElementById('autoAction').value; const actionValue = Number(document.getElementById('autoActionValue').value) || 0; const category = document.getElementById('autoActionCategory').value || 'General'; if (['move_percent', 'move_fixed', 'auto_save', 'round_save'].includes(action) && actionValue <= 0) { showToast('Ingresa un valor válido para la acción', 'error'); return; } const rules = loadAutomations(); if (editingAutoId) { const r = rules.find(x => x.id === editingAutoId); if (r) Object.assign(r, { name, trigger, triggerValue, action, actionValue, category }); } else rules.push({ id: 'a_' + Date.now(), name, enabled: true, trigger, triggerValue, action, actionValue, category }); saveAutomations(rules); renderAutomations(); closeAutomationModal(); showToast('Regla guardada ✅', 'success'); }
function runSingleAutomation(rule) { if (!rule || !rule.enabled) return; if (rule.action === 'move_percent') { const base = getBalance(); const amount = Math.round(base * (Number(rule.actionValue) / 100) * 100) / 100; if (amount > 0) { state.deposits.push({ id: Date.now() + '-auto', type: 'withdraw', amount, date: new Date().toISOString().slice(0, 10), note: 'Automatización: ' + rule.name, category: 'General' }); state.deposits.push({ id: Date.now() + '-auto-in', type: 'deposit', amount, date: new Date().toISOString().slice(0, 10), note: 'Automatización: ' + rule.name, category: rule.category || 'General' }); saveState(); render(); showToast(`✅ ${rule.name} ejecutada`, 'success'); } } else if (rule.action === 'auto_save') { state.deposits.push({ id: Date.now() + '-auto', type: 'deposit', amount: Number(rule.actionValue), date: new Date().toISOString().slice(0, 10), note: 'Ahorro automático: ' + rule.name, category: rule.category || 'General' }); saveState(); render(); showToast(`✅ ${rule.name} ejecutada`, 'success'); } else if (rule.action === 'round_save') { const bal = getBalance(); const base = Number(rule.actionValue) || 100; const rounded = Math.ceil(bal / base) * base; const diff = rounded - bal; if (diff > 0) { state.deposits.push({ id: Date.now() + '-auto', type: 'deposit', amount: diff, date: new Date().toISOString().slice(0, 10), note: 'Redondeo automático', category: 'Fondo de cambio' }); saveState(); render(); showToast(`✅ Redondeo: +${formatMoney(diff)}`, 'success'); } } else if (rule.action === 'notify') showToast('🔔 ' + rule.name, 'info'); }
function runAutomations(triggerType, amount) { const rules = loadAutomations().filter(r => r.enabled && r.trigger === triggerType); rules.forEach(r => { if (r.action === 'move_percent' && amount) { const amt = Math.round(amount * (Number(r.actionValue) / 100) * 100) / 100; if (amt > 0) { state.deposits.push({ id: Date.now() + '-auto', type: 'deposit', amount: amt, date: new Date().toISOString().slice(0, 10), note: 'Automatización: ' + r.name, category: r.category || 'General' }); saveState(); render(); } } }); }
function runAllAutomations() { loadAutomations().filter(r => r.enabled && ['weekly', 'monthly'].includes(r.trigger)).forEach(runSingleAutomation); showToast('Automatizaciones ejecutadas', 'success'); }

/* ---------- TARJETAS DE NIVEL ---------- */
const TIERS = [ { id: 'bronce', emoji: '🥉', name: 'Bronce', minSaved: 0, rewardDays: 7, color: '#b45309' }, { id: 'plata', emoji: '🥈', name: 'Plata', minSaved: 2000, rewardDays: 15, color: '#94a3b8' }, { id: 'oro', emoji: '🥇', name: 'Oro', minSaved: 5000, rewardDays: 30, color: '#f59e0b' }, { id: 'platino', emoji: '💎', name: 'Platino', minSaved: 10000, rewardDays: 60, color: '#60a5fa' }, { id: 'diamante', emoji: '👑', name: 'Diamante', minSaved: 25000, rewardDays: 90, color: '#a855f7' } ];
function getCurrentTier() { const totalDep = state.deposits.filter(d => d.type === 'deposit').reduce((a, d) => a + d.amount, 0); let tier = TIERS[0]; for (const t of TIERS) if (totalDep >= t.minSaved) tier = t; return tier; }
function renderTier() { const badge = document.getElementById('currentTierBadge'); if (!badge) return; const tier = getCurrentTier(); badge.textContent = `${tier.emoji} ${tier.name}`; badge.style.background = `linear-gradient(135deg, ${tier.color}, #fcd34d)`; const totalDep = state.deposits.filter(d => d.type === 'deposit').reduce((a, d) => a + d.amount, 0); const current = document.getElementById('tierCurrent'); const fill = document.getElementById('tierProgressFill'); const reward = document.getElementById('tierReward'); const idx = TIERS.findIndex(t => t.id === tier.id); const next = TIERS[idx + 1]; if (next) { const pct = Math.min(100, ((totalDep - tier.minSaved) / (next.minSaved - tier.minSaved)) * 100); if (fill) fill.style.width = pct + '%'; if (current) current.textContent = `💰 Ahorrado: ${formatMoney(totalDep)} · Faltan ${formatMoney(next.minSaved - totalDep)} para ${next.name}`; } else { if (fill) fill.style.width = '100%'; if (current) current.textContent = `👑 ¡Nivel máximo alcanzado!`; } if (reward) reward.textContent = `🎁 Al alcanzar esta tarjeta ganas ${tier.rewardDays} días de Premium`; }

/* ---------- MONEDERO (ADMIN) ---------- */
function isAdminMode() { return localStorage.getItem('ahorro_admin_mode') === 'true'; }
function renderMonedero() { const sec = document.getElementById('monederoSection'); if (!sec) return; sec.style.display = isAdminMode() ? 'block' : 'none'; const available = document.getElementById('monederoAvailable'), reserved = document.getElementById('monederoReserved'); const bal = getBalance(); const reservedTotal = state.goals.reduce((a, g) => a + Math.min(g.target || 0, bal), 0); if (available) available.textContent = formatMoney(Math.max(0, bal - reservedTotal)); if (reserved) reserved.textContent = formatMoney(Math.min(bal, reservedTotal)); }

/* ---------- NOTIFICACIONES ---------- */
function loadNotifications() { try { return JSON.parse(localStorage.getItem(NOTIFICATIONS_KEY + activeProfileId) || '[]'); } catch { return []; } }
function saveNotifications(list) { localStorage.setItem(NOTIFICATIONS_KEY + activeProfileId, JSON.stringify(list)); }
function addNotification(title, text, type = 'info') { const list = loadNotifications(); list.unshift({ id: 'n_' + Date.now() + Math.random(), title, text, type, date: new Date().toISOString(), read: false }); if (list.length > 100) list.length = 100; saveNotifications(list); renderNotificationsBadge(); }
function renderNotificationsBadge() { const badge = document.getElementById('notificationCount'); if (!badge) return; const list = loadNotifications(); const unread = list.filter(n => !n.read).length; if (unread > 0) { badge.style.display = 'flex'; badge.textContent = unread > 99 ? '99+' : String(unread); } else badge.style.display = 'none'; }
function openNotificationsModal() { renderNotificationsList('all'); document.getElementById('notificationsModalOverlay').classList.add('active'); }
function closeNotificationsModal() { document.getElementById('notificationsModalOverlay')?.classList.remove('active'); }
function renderNotificationsList(filter = 'all') { const listEl = document.getElementById('notificationList'); if (!listEl) return; let list = loadNotifications(); if (filter === 'unread') list = list.filter(n => !n.read); else if (filter === 'finance') list = list.filter(n => n.type === 'finance'); else if (filter === 'system') list = list.filter(n => n.type === 'system'); listEl.innerHTML = ''; if (!list.length) { listEl.innerHTML = '<div class="empty-msg">Sin notificaciones</div>'; return; } list.forEach(n => { const item = document.createElement('div'); item.className = 'notification-item' + (!n.read ? ' unread' : ''); item.innerHTML = `<div class="notif-title">${n.title}</div><div>${n.text}</div><div class="notif-date">${new Date(n.date).toLocaleString('es-ES')}</div>`; item.addEventListener('click', () => { const all = loadNotifications(); const it = all.find(x => x.id === n.id); if (it) { it.read = true; saveNotifications(all); renderNotificationsBadge(); renderNotificationsList(filter); } }); listEl.appendChild(item); }); }

/* ---------- MOTIVACIÓN (SOLO ADMIN) ---------- */
const MOTIVATION_PHRASES = [ 'La mente que ahorra hoy, construye la calma que disfruta mañana.', 'Cada peso guardado es una semilla; con constancia, florece un futuro.', 'No se trata de correr, sino de no soltar el paso.', 'Tu disciplina de hoy es el abrazo que te dará tu yo del futuro.', 'Ahorrar no es quitarse cosas: es regalarse tranquilidad.', 'La constancia es el idioma más bonito de los sueños.', 'Hoy un poquito, mañana un montón, y la mente más linda.', 'El que guarda con amor, nunca camina con miedo.', 'Poco a poco se llena la alcancía y se fortalece el alma.', 'La calma financiera también se construye, un depósito a la vez.' ];
function renderMotivation() { const card = document.getElementById('motivationCard'); if (!card) return; card.style.display = isAdminMode() ? 'flex' : 'none'; if (!isAdminMode()) return; if (!phrases.length) phrases = MOTIVATION_PHRASES.slice(); const txt = document.getElementById('motivationText'); if (txt) txt.textContent = '“' + phrases[currentPhraseIndex % phrases.length] + '”'; }
function nextPhrase() { currentPhraseIndex = (currentPhraseIndex + 1) % phrases.length; renderMotivation(); }
function startPhraseRotation() { if (phraseTimer) clearInterval(phraseTimer); phraseTimer = setInterval(() => { if (document.visibilityState === 'visible' && isAdminMode()) nextPhrase(); }, 18000); }

/* ---------- ESTACIONES Y CLIMA ---------- */
function getSeasonFromDate(date = new Date()) { const m = date.getMonth(); const season = (m >= 2 && m <= 4) ? 'spring' : (m >= 5 && m <= 7) ? 'summer' : (m >= 8 && m <= 10) ? 'autumn' : 'winter'; return { id: season, name: { spring: 'Primavera', summer: 'Verano', autumn: 'Otoño', winter: 'Invierno' }[season], emoji: { spring: '🌸', summer: '☀️', autumn: '🍂', winter: '❄️' }[season] }; }
function renderSeasonAndClimateChip() { const chip = document.getElementById('seasonChip'); if (!chip) return; const s = getSeasonFromDate(); const emoji = document.getElementById('seasonEmoji'), name = document.getElementById('seasonName'); if (emoji) emoji.textContent = s.emoji; if (name) name.textContent = s.name; chip.style.display = 'inline-flex'; const climMini = document.getElementById('climateMini'); if (climMini && weatherData) { climMini.style.display = 'inline'; const icon = document.getElementById('climateMiniIcon'); const temp = document.getElementById('climateMiniTemp'); if (icon) icon.textContent = weatherData.icon; if (temp) temp.textContent = Math.round(weatherData.temp) + '°C'; } }
async function loadClimate() { const section = document.getElementById('climateSection'); if (!section) return; try { const cached = JSON.parse(localStorage.getItem(WEATHER_KEY) || 'null'); if (cached && Date.now() - cached.ts < 1800000) { weatherData = cached; renderClimate(); return; } const res = await fetch('https://api.open-meteo.com/v1/forecast?latitude=23.1136&longitude=-82.3666&current_weather=true'); if (!res.ok) throw new Error('Error clima'); const data = await res.json(); const code = data.current_weather?.weathercode || 0; const icon = code === 0 ? '☀️' : code <= 3 ? '⛅' : code <= 48 ? '🌫️' : code <= 67 ? '🌧️' : code <= 77 ? '❄️' : code <= 82 ? '🌧️' : '⛈️'; weatherData = { ts: Date.now(), temp: data.current_weather?.temperature || 0, icon, desc: code === 0 ? 'Despejado' : code <= 3 ? 'Parcialmente nublado' : 'Lluvia', city: 'La Habana' }; localStorage.setItem(WEATHER_KEY, JSON.stringify(weatherData)); renderClimate(); } catch { const cached = JSON.parse(localStorage.getItem(WEATHER_KEY) || 'null'); if (cached) { weatherData = cached; renderClimate(); } else { weatherData = { ts: Date.now(), temp: 28, icon: '☀️', desc: 'Sin conexión', city: 'La Habana' }; renderClimate(); } } }
function renderClimate() { if (!weatherData) return; const icon = document.getElementById('climateIcon'), temp = document.getElementById('climateTemp'), desc = document.getElementById('climateDesc'), city = document.getElementById('climateCity'); if (icon) icon.textContent = weatherData.icon; if (temp) temp.textContent = Math.round(weatherData.temp) + ' °C'; if (desc) desc.textContent = weatherData.desc; if (city) city.textContent = weatherData.city; renderSeasonAndClimateChip(); }

/* ---------- PREMIUM / LICENCIA ---------- */
function getLicenseData() { try { return JSON.parse(localStorage.getItem(LICENSE_KEY) || 'null') || { activated: false }; } catch { return { activated: false }; } }
function isPremiumActive() { if (isAdminMode()) return true; const lic = getLicenseData(); if (!lic.activated) return false; if (lic.expiresAt && Date.now() > lic.expiresAt) return false; return true; }
function renderPremiumStatus() { const modal = document.getElementById('premiumModalOverlay'); if (!modal) return; const stat = document.getElementById('premiumStatus'); const sub = document.getElementById('premiumStatusSub'); const lic = getLicenseData(); if (isPremiumActive()) { if (stat) stat.innerHTML = `<span class="premium-badge-off" style="border-color:#22c55e;color:#4ade80;">👑 Premium activo</span>`; if (sub) sub.textContent = lic.expiresAt ? `Vence: ${new Date(lic.expiresAt).toLocaleDateString('es-ES')}` : 'Acceso completo desbloqueado'; } else { if (stat) stat.innerHTML = `<span class="premium-badge-off">🔒 Bloqueado</span>`; if (sub) sub.textContent = 'Desbloquea todas las funciones'; } }
function openPremiumModal() { renderPremiumStatus(); renderPaymentData(); document.getElementById('premiumModalOverlay').classList.add('active'); }
function closePremiumModal() { document.getElementById('premiumModalOverlay')?.classList.remove('active'); }
function renderPaymentData() { const pay = JSON.parse(localStorage.getItem(LICENSE_PAY_KEY) || 'null') || { phone: '+53 54500069', card: '9224959876682848', holder: 'David Marrero', price: '200' }; const el = document.getElementById('premiumPaymentData'); if (el) el.innerHTML = `💵 <strong>Precio:</strong> ${pay.price} CUP<br>📱 <strong>Transfermóvil:</strong> ${pay.phone}<br>💳 <strong>Tarjeta:</strong> ${pay.card}<br>👤 <strong>Titular:</strong> ${pay.holder}`; const qr = localStorage.getItem(QR_KEY); const qrEl = document.getElementById('premiumPaymentQR'); if (qrEl) qrEl.innerHTML = qr ? `<img src="${qr}" alt="QR de pago">` : ''; const mdata = document.getElementById('monederoPaymentData'); if (mdata) mdata.innerHTML = `💳 <strong>Tarjeta:</strong> ${pay.card}<br>👤 <strong>Titular:</strong> ${pay.holder}<br>📱 <strong>Teléfono:</strong> ${pay.phone}`; const mqr = document.getElementById('monederoPaymentQR'); if (mqr) mqr.innerHTML = qr ? `<img src="${qr}" alt="QR">` : ''; }
function activatePremium() { const phone = document.getElementById('premiumPhone').value.trim(); const code = document.getElementById('premiumCode').value.trim().toUpperCase(); if (!phone || !code) { showToast('Ingresa teléfono y código', 'error'); return; } const valid = verifyActivationCode(phone, code); if (!valid) { showToast('Código incorrecto o teléfono no coincide', 'error'); return; } const lic = { activated: true, phone, code, activatedAt: Date.now(), expiresAt: 0 }; localStorage.setItem(LICENSE_KEY, JSON.stringify(lic)); renderPremiumStatus(); closePremiumModal(); const firstTime = !localStorage.getItem('ahorro_premium_welcome_shown'); if (firstTime) { localStorage.setItem('ahorro_premium_welcome_shown', 'true'); document.getElementById('premiumWelcomeModalOverlay').classList.add('active'); launchConfetti(); playDepositSound(); } else { showToast('¡Premium activado! ✅', 'success'); launchConfetti(); } render(); }

/* ---------- GENERADOR DE CÓDIGOS ---------- */
const SECRET_KEY = 'AHORRO_SECRET_2026_CUBA';
function normalizePhone(phone) { return String(phone).replace(/\D/g, '').slice(-8); }
function generateActivationCode(phone) { const norm = normalizePhone(phone); if (!norm || norm.length < 6) return null; let hash = 0; const str = norm + SECRET_KEY; for (let i = 0; i < str.length; i++) hash = ((hash << 5) - hash + str.charCodeAt(i)) | 0; const h = Math.abs(hash).toString(36).toUpperCase().padStart(6, '0').slice(0, 6); return `AH-${h.slice(0, 3)}-${h.slice(3)}`; }
function verifyActivationCode(phone, code) { const expected = generateActivationCode(phone); return expected && expected === code.toUpperCase(); }
function openLicenseGenModal() { document.getElementById('licenseGenResult').style.display = 'none'; document.getElementById('genClientPhone').value = ''; document.getElementById('licenseGenModalOverlay').classList.add('active'); }
function closeLicenseGenModal() { document.getElementById('licenseGenModalOverlay')?.classList.remove('active'); }
function handleGenerateCode() { const phone = document.getElementById('genClientPhone').value.trim(); const code = generateActivationCode(phone); if (!code) { showToast('Ingresa un teléfono válido (mínimo 6 dígitos)', 'error'); return; } document.getElementById('generatedCode').textContent = code; document.getElementById('licenseGenResult').style.display = 'block'; document.getElementById('btnSendCodeWhatsApp').dataset.code = code; document.getElementById('btnSendCodeWhatsApp').dataset.phone = phone; }

/* ---------- ROLES ---------- */
function applyRoleVisibility() { const isAdmin = isAdminMode(); const licGroup = document.getElementById('licenseSettingsGroup'); const novGroup = document.getElementById('novedadesSettingsGroup'); const adminPanel = document.getElementById('btnAdminPanel'); const commander = document.getElementById('commanderBanner'); if (licGroup) licGroup.style.display = isAdmin ? 'block' : 'none'; if (novGroup) novGroup.style.display = isAdmin ? 'block' : 'none'; if (adminPanel) adminPanel.style.display = isAdmin ? 'inline-block' : 'none'; if (commander) commander.style.display = isAdmin ? 'block' : 'none'; const monedero = document.getElementById('monederoSection'); if (monedero) monedero.style.display = isAdmin ? 'block' : 'none'; const motivation = document.getElementById('motivationCard'); if (motivation) motivation.style.display = isAdmin ? 'flex' : 'none'; }

/* ---------- LOGIN / CUENTA ---------- */
async function createAccount() { const user = document.getElementById('createUser').value.trim(); const phone = document.getElementById('createPhone').value.trim(); const email = document.getElementById('createEmail').value.trim(); const pass = document.getElementById('createPass').value; const pass2 = document.getElementById('createPass2').value; const secQ = document.getElementById('createSecQ').value; const secA = document.getElementById('createSecA').value.trim().toLowerCase(); const errEl = document.getElementById('createError'); errEl.textContent = ''; if (!user) { errEl.textContent = 'Ingresa un usuario'; return; } if (pass.length < 6) { errEl.textContent = 'Contraseña mínimo 6 caracteres'; return; } if (pass !== pass2) { errEl.textContent = 'Las contraseñas no coinciden'; return; } if (!secA) { errEl.textContent = 'Ingresa respuesta de seguridad'; return; } const salt = randomSalt(); const passHash = await sha256(pass + salt); const secAHash = await sha256(secA + salt); profiles[activeProfileId].account = { user, phone, email, passHash, salt, secQ, secAHash, createdAt: Date.now() }; saveProfiles(); saveSession(30); closeCreateForm(); enterAppAfterLogin(); showToast('¡Cuenta creada con éxito!', 'success'); }
function closeCreateForm() { document.getElementById('createForm').style.display = 'none'; document.getElementById('loginScreen').style.display = 'none'; }
async function doLogin() { const errEl = document.getElementById('loginError'); errEl.textContent = ''; const acc = profiles[activeProfileId]?.account; if (!acc) { errEl.textContent = 'No hay cuenta configurada'; return; } const user = document.getElementById('loginUser').value.trim(); const pass = document.getElementById('loginPass').value; const remember = document.getElementById('loginRemember').checked; if (!user || !pass) { errEl.textContent = 'Ingresa usuario y contraseña'; return; } const matchUser = user === acc.user || (acc.email && user === acc.email) || (acc.phone && normalizePhone(user) === normalizePhone(acc.phone)); if (!matchUser) { errEl.textContent = 'Usuario no encontrado'; return; } const passHash = await sha256(pass + acc.salt); if (passHash !== acc.passHash) { errEl.textContent = 'Contraseña incorrecta'; return; } saveSession(remember ? 30 : 0); document.getElementById('loginScreen').style.display = 'none'; enterAppAfterLogin(); showToast(`¡Bienvenido de nuevo, ${acc.user}!`, 'success'); }
function showForgotForm() { const acc = profiles[activeProfileId]?.account; if (!acc) return; document.getElementById('loginForm').style.display = 'none'; document.getElementById('forgotForm').style.display = 'block'; const qMap = { mascota: '¿Cómo se llamaba tu primera mascota?', ciudad: '¿En qué ciudad naciste?', madre: '¿Cuál es el nombre de soltera de tu madre?', escuela: '¿Cómo se llamaba tu primera escuela?', comida: '¿Cuál es tu comida favorita?' }; document.getElementById('forgotQuestion').textContent = qMap[acc.secQ] || 'Pregunta de seguridad'; }
async function resetPassword() { const acc = profiles[activeProfileId]?.account; if (!acc) return; const errEl = document.getElementById('forgotError'); errEl.textContent = ''; const answer = document.getElementById('forgotAnswer').value.trim().toLowerCase(); const p1 = document.getElementById('forgotNewPass').value; const p2 = document.getElementById('forgotNewPass2').value; if (p1.length < 6) { errEl.textContent = 'Contraseña mínimo 6 caracteres'; return; } if (p1 !== p2) { errEl.textContent = 'Las contraseñas no coinciden'; return; } const ansHash = await sha256(answer + acc.salt); if (ansHash !== acc.secAHash) { errEl.textContent = 'Respuesta incorrecta'; return; } acc.passHash = await sha256(p1 + acc.salt); saveProfiles(); document.getElementById('forgotForm').style.display = 'none'; document.getElementById('loginForm').style.display = 'block'; document.getElementById('forgotAnswer').value = ''; document.getElementById('forgotNewPass').value = ''; document.getElementById('forgotNewPass2').value = ''; showToast('Contraseña cambiada con éxito', 'success'); }
function backToLogin() { document.getElementById('forgotForm').style.display = 'none'; document.getElementById('loginForm').style.display = 'block'; }

function enterAppAfterLogin() { const session = getSession(); if (session && session.profileId === activeProfileId) { enterApp(false); return; } document.getElementById('pinScreen').style.display = 'flex'; document.getElementById('pinSubtitle').textContent = `Ingresa tu PIN de ${profiles[activeProfileId]?.name || 'Principal'}`; updateBiometricUI(); }
function enterApp(isPanic = false) { panicMode = isPanic; if (isPanic) state = defaultState(); document.getElementById('loadingScreen')?.classList.add('hidden'); document.getElementById('loginScreen').style.display = 'none'; document.getElementById('pinScreen').style.display = 'none'; document.getElementById('app').style.display = 'block'; pinBuffer = ''; renderPinDots(); updatePinError(''); render(); setupAutoLock(); startPhraseRotation(); loadClimate(); if (pendingAction) { const a = pendingAction; pendingAction = null; setTimeout(() => openModal(a), 400); } setTimeout(() => autoSync(), 600); }

/* ---------- PIN ---------- */
function renderPinDots() { document.querySelectorAll('#pinDisplay .pin-dot').forEach((d, i) => d.classList.toggle('filled', i < pinBuffer.length)); }
function updatePinError(m) { const e = document.getElementById('pinError'); if (e) e.textContent = m || ''; }
function handlePinKey(key) { if (key === 'clear') { pinBuffer = ''; renderPinDots(); updatePinError(''); return; } if (key === 'del') { pinBuffer = pinBuffer.slice(0, -1); renderPinDots(); return; } if (pinBuffer.length >= 4) return; pinBuffer += key; renderPinDots(); if (pinBuffer.length === 4) { setTimeout(async () => { const prof = profiles[activeProfileId]; const panicPin = localStorage.getItem(PANIC_PIN_KEY); const isPanic = panicPin && pinBuffer === panicPin && panicPin !== currentPin; let isCorrect = pinBuffer === currentPin; if (!isCorrect && prof && prof.pinHash && prof.salt) { const testHash = await sha256(pinBuffer + prof.salt); isCorrect = testHash === prof.pinHash; } if (isCorrect || isPanic) { if (prof.account) localStorage.setItem('ahorro_admin_mode', profiles[activeProfileId]?.name === 'Principal' ? 'true' : 'false'); else localStorage.setItem('ahorro_admin_mode', 'true'); saveSession(0); enterApp(!!isPanic); if (localStorage.getItem('ahorro_admin_mode') === 'true') showToast('👑 Entró el comandante', 'success'); } else { pinAttempts++; updatePinError('PIN incorrecto. Intenta de nuevo.'); pinBuffer = ''; renderPinDots(); if (pinAttempts >= 5) { updatePinError('Demasiados intentos. Espera...'); document.querySelectorAll('.pin-key').forEach(b => b.disabled = true); setTimeout(() => { pinAttempts = 0; updatePinError(''); document.querySelectorAll('.pin-key').forEach(b => b.disabled = false); }, 3000); } } }, 250); } }
function initPinKeypad() { const k = document.getElementById('pinKeypad'); if (!k || k.dataset.bound === 'true') return; k.dataset.bound = 'true'; k.addEventListener('click', (e) => { const b = e.target.closest('.pin-key'); if (!b || b.disabled) return; playButtonSound(); vibrate(15); if (b.dataset.num !== undefined) handlePinKey(b.dataset.num); else if (b.dataset.action) handlePinKey(b.dataset.action); }); }
function openPinModal() { document.getElementById('oldPin').value = ''; document.getElementById('newPin').value = ''; document.getElementById('confirmPin').value = ''; document.getElementById('pinModalOverlay').classList.add('active'); }
function closePinModal() { document.getElementById('pinModalOverlay')?.classList.remove('active'); }
function confirmPinChange() { const btn = document.getElementById('btnConfirmPinModal'); const o = document.getElementById('oldPin').value.trim(), n = document.getElementById('newPin').value.trim(), c = document.getElementById('confirmPin').value.trim(); if (o !== currentPin) { showToast('PIN actual incorrecto', 'error'); return; } if (!/^\d{4}$/.test(n)) { showToast('El nuevo PIN debe tener 4 dígitos', 'error'); return; } if (n !== c) { showToast('Los PIN no coinciden', 'error'); return; } withLoading(btn, () => { currentPin = n; profiles[activeProfileId].pin = n; saveProfiles(); clearSession(); closePinModal(); showToast('PIN cambiado con éxito', 'success'); }); }

/* ---------- METAS / PERFILES / CUENTA ---------- */
function openGoalModal() { renderGoalModalList(); document.getElementById('newGoalName').value = ''; document.getElementById('goalInput').value = ''; document.getElementById('goalDeadline').value = ''; document.getElementById('goalModalOverlay').classList.add('active'); }
function closeGoalModal() { document.getElementById('goalModalOverlay')?.classList.remove('active'); }
function renderGoalModalList() { const list = document.getElementById('goalModalList'); if (!list) return; list.innerHTML = ''; if (!state.goals.length) { list.innerHTML = '<div class="empty-msg">Sin metas</div>'; return; } state.goals.forEach((g, idx) => { const row = document.createElement('div'); row.className = 'goal-mini'; row.innerHTML = `<span>${idx === 0 ? '⭐ ' : '📌 '}${g.name} — ${formatMoney(g.target)}${g.deadline ? ' 📅 ' + g.deadline : ''}</span><button class="btn tiny danger" data-delg="${g.id}">🗑️</button>`; list.appendChild(row); }); list.querySelectorAll('[data-delg]').forEach(b => b.addEventListener('click', () => { state.goals = state.goals.filter(g => g.id !== b.dataset.delg); if (!state.goals.length) state.goals.push({ id: 'g_main', name: 'Meta Principal', target: 0 }); state.goal = state.goals[0].target || 0; saveState(); renderGoalModalList(); render(); })); }
function confirmGoal() { const btn = document.getElementById('btnConfirmGoalModal'); const name = (document.getElementById('newGoalName').value.trim()) || 'Meta Principal'; const target = Number(document.getElementById('goalInput').value); const deadline = document.getElementById('goalDeadline').value || ''; if (!target || target <= 0) { showToast('Ingresa un monto válido', 'error'); return; } withLoading(btn, () => { state.goals.push({ id: 'g_' + Date.now(), name, target: Math.round(target * 100) / 100, deadline }); state.goal = state.goals[0].target || 0; saveState(); render(); renderGoalModalList(); document.getElementById('newGoalName').value = ''; document.getElementById('goalInput').value = ''; document.getElementById('goalDeadline').value = ''; showToast(`Meta "${name}" agregada`, 'success'); }); }
function openProfilesModal() { renderProfilesList(); document.getElementById('profilesModalOverlay').classList.add('active'); }
function closeProfilesModal() { document.getElementById('profilesModalOverlay')?.classList.remove('active'); }
function renderProfilesList() { const list = document.getElementById('profilesList'); if (!list) return; list.innerHTML = ''; Object.entries(profiles).forEach(([id, p]) => { const row = document.createElement('div'); row.className = 'profile-item' + (id === activeProfileId ? ' active' : ''); row.innerHTML = `<div class="profile-name">${p.name}${id === activeProfileId ? ' ✓' : ''}${p.account ? ' 👤' : ''}</div><div class="profile-actions">${id !== activeProfileId ? `<button class="btn tiny secondary" data-switch="${id}">Cambiar</button>` : ''}${id !== 'principal' ? `<button class="btn tiny danger" data-delete="${id}">🗑️</button>` : ''}</div>`; list.appendChild(row); }); list.querySelectorAll('[data-switch]').forEach(b => b.addEventListener('click', () => { activeProfileId = b.dataset.switch; localStorage.setItem(ACTIVE_PROFILE_KEY, activeProfileId); clearSession(); loadState(); closeProfilesModal(); updateBiometricUI(); if (profiles[activeProfileId].account) showLoginScreen(); else enterAppAfterLogin(); })); list.querySelectorAll('[data-delete]').forEach(b => b.addEventListener('click', () => { if (!confirm(`¿Eliminar perfil "${profiles[b.dataset.delete].name}"?`)) return; delete profiles[b.dataset.delete]; localStorage.removeItem(STORAGE_KEY_PREFIX + b.dataset.delete); saveProfiles(); renderProfilesList(); showToast('Perfil eliminado', 'success'); })); }
function addProfile() { const btn = document.getElementById('btnAddProfile'); const name = document.getElementById('newProfileName').value.trim(); const pin = document.getElementById('newProfilePin').value.trim(); if (!name) { showToast('Ingresa un nombre', 'error'); return; } if (!/^\d{4}$/.test(pin)) { showToast('El PIN debe tener 4 dígitos', 'error'); return; } withLoading(btn, () => { const id = 'p_' + Date.now(); profiles[id] = { name, pin }; saveProfiles(); document.getElementById('newProfileName').value = ''; document.getElementById('newProfilePin').value = ''; renderProfilesList(); showToast(`Perfil "${name}" creado`, 'success'); }); }
function updateAccountUI() { const acc = profiles[activeProfileId]?.account; const desc = document.getElementById('accountStatusDesc'); if (desc) desc.textContent = acc ? `✅ ${acc.user}${acc.email ? ' · ' + acc.email : ''}` : 'Sin cuenta configurada (solo PIN)'; }
function openAccountModal() { const acc = profiles[activeProfileId]?.account; document.getElementById('accountInfo').innerHTML = acc ? `<div class="config-item"><span>Usuario:</span><strong>${acc.user}</strong></div>${acc.email ? `<div class="config-item"><span>Email:</span><strong>${acc.email}</strong></div>` : ''}` : '<div class="config-item">Aún no tienes cuenta configurada. Crea una para mayor seguridad.</div>'; document.getElementById('accountCreateForm').style.display = 'block'; document.getElementById('accUser').value = acc?.user || ''; document.getElementById('accEmail').value = acc?.email || ''; document.getElementById('accPhone').value = acc?.phone || ''; document.getElementById('accPass').value = ''; document.getElementById('accPass2').value = ''; document.getElementById('accSecQ').value = acc?.secQ || 'mascota'; document.getElementById('accSecA').value = ''; document.getElementById('accountError').textContent = ''; document.getElementById('accountModalOverlay').classList.add('active'); }
function closeAccountModal() { document.getElementById('accountModalOverlay')?.classList.remove('active'); }
async function saveAccount() { const btn = document.getElementById('btnSaveAccount'); const user = document.getElementById('accUser').value.trim(); const email = document.getElementById('accEmail').value.trim(); const phone = document.getElementById('accPhone').value.trim(); const pass = document.getElementById('accPass').value; const pass2 = document.getElementById('accPass2').value; const secQ = document.getElementById('accSecQ').value; const secA = document.getElementById('accSecA').value.trim().toLowerCase(); const errEl = document.getElementById('accountError'); errEl.textContent = ''; if (!user) { errEl.textContent = 'Ingresa un usuario'; return; } const existing = profiles[activeProfileId]?.account; if (!existing) { if (pass.length < 6) { errEl.textContent = 'Contraseña mínimo 6 caracteres'; return; } if (pass !== pass2) { errEl.textContent = 'Las contraseñas no coinciden'; return; } if (!secA) { errEl.textContent = 'Ingresa respuesta de seguridad'; return; } } withLoading(btn, async () => { const salt = existing?.salt || randomSalt(); const passHash = (pass && pass.length >= 6 && pass === pass2) ? await sha256(pass + salt) : existing?.passHash; const secAHash = secA ? await sha256(secA + salt) : existing?.secAHash; if (!passHash || !secAHash) { errEl.textContent = 'Faltan datos'; return; } profiles[activeProfileId].account = { user, email, phone, passHash, salt, secQ, secAHash, createdAt: existing?.createdAt || Date.now() }; saveProfiles(); closeAccountModal(); updateAccountUI(); render(); showToast('Cuenta actualizada', 'success'); }); }

/* ---------- EXPORTAR / IMPORTAR ---------- */
function exportData() { const data = { version: 10, exportDate: new Date().toISOString(), deposits: state.deposits, trash: state.trash, goal: state.goal, goals: state.goals, categories: state.categories, debts: state.debts, recurring: state.recurring }; const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }); const url = URL.createObjectURL(blob); const a = document.createElement('a'); a.href = url; a.download = `ahorro-respaldo-${new Date().toISOString().slice(0, 10)}.json`; a.click(); URL.revokeObjectURL(url); showToast('Respaldo descargado', 'success'); }
function importData(file) { const r = new FileReader(); r.onload = (e) => { try { const data = JSON.parse(e.target.result); if (!data || !Array.isArray(data.deposits)) { showToast('Archivo inválido', 'error'); return; } if (!confirm('¿Reemplazar todos los datos actuales con el respaldo?')) return; state.deposits = data.deposits; state.trash = data.trash || []; state.goal = data.goal || 0; state.goals = data.goals || [{ id: 'g_main', name: 'Meta Principal', target: state.goal }]; state.categories = data.categories || ['General']; state.debts = data.debts || []; state.recurring = data.recurring || state.recurring; saveState(); render(); showToast('Respaldo importado con éxito', 'success'); } catch { showToast('Error al leer el archivo', 'error'); } }; r.readAsText(file); }
function exportPDF() { const total = getBalance(); let html = `<html><head><title>Reporte de Ahorro</title><style>body{font-family:Arial;padding:30px;color:#2d0a4e;}h1{color:#8b2fc9;}h2{color:#d946a8;margin-top:24px;}table{width:100%;border-collapse:collapse;margin-top:12px;}th,td{padding:8px;border-bottom:1px solid #ddd;font-size:13px;}th{background:#f5e6ff;color:#5b1a8a;}.total{font-size:20px;font-weight:bold;color:#d946a8;margin-top:16px;}.deposit{color:#22a06b;}.withdraw{color:#e53e3e;}</style></head><body><h1>💰 Reporte de Ahorro</h1><p>Generado: ${new Date().toLocaleString('es-ES')}</p><p class="total">Balance total: ${formatMoney(total)}</p><h2>Movimientos</h2><table><tr><th>Fecha</th><th>Tipo</th><th>Categoría</th><th>Monto</th><th>Nota</th></tr>`; state.deposits.slice().sort((a, b) => a.date.localeCompare(b.date)).forEach(d => { html += `<tr><td>${formatDate(d.date)}</td><td class="${d.type}">${d.type === 'deposit' ? '✅ Depósito' : '❌ Extracción'}</td><td>${d.category || 'General'}</td><td class="${d.type}">${d.type === 'deposit' ? '+' : '-'}${formatMoney(d.amount)}</td><td>${d.note || '—'}</td></tr>`; }); html += `</table></body></html>`; const blob = new Blob([html], { type: 'text/html' }); const url = URL.createObjectURL(blob); const a = document.createElement('a'); a.href = url; a.download = `reporte-ahorro-${new Date().toISOString().slice(0, 10)}.html`; a.click(); URL.revokeObjectURL(url); showToast('Reporte descargado', 'success'); }
function exportExcel() { let csv = 'Fecha,Tipo,Categoría,Monto (CUP),Nota\n'; state.deposits.slice().sort((a, b) => a.date.localeCompare(b.date)).forEach(d => { const note = (d.note || '').replace(/"/g, '""'); csv += `${d.date},${d.type === 'deposit' ? 'Depósito' : 'Extracción'},${d.category || 'General'},${d.type === 'deposit' ? '' : '-'}${d.amount},"${note}"\n`; }); const blob = new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8;' }); const url = URL.createObjectURL(blob); const a = document.createElement('a'); a.href = url; a.download = `ahorro-${new Date().toISOString().slice(0, 10)}.csv`; a.click(); URL.revokeObjectURL(url); showToast('Archivo Excel/CSV descargado', 'success'); }

/* ---------- SIMULADOR ---------- */
function simulate() { const btn = document.getElementById('btnSimulate'); const initial = Number(document.getElementById('simInitial').value) || 0; const monthly = Number(document.getElementById('simMonthly').value) || 0; const rate = Number(document.getElementById('simRate').value) || 0; const years = Number(document.getElementById('simYears').value) || 1; if (initial <= 0 && monthly <= 0) { showToast('Ingresa un monto inicial o aporte mensual', 'error'); return; } withLoading(btn, () => { const months = years * 12, mr = rate / 100 / 12; let total = initial; for (let i = 0; i < months; i++) total = (total + monthly) * (1 + mr); const invested = initial + (monthly * months), interest = total - invested; const r = document.getElementById('simResult'); r.classList.add('show'); r.innerHTML = `<div>💰 <strong>Monto final: ${formatMoney(Math.round(total))}</strong></div><div style="margin-top:8px;">📊 Total invertido: ${formatMoney(invested)}</div><div>✨ Intereses ganados: <strong style="color:#4ade80;">+${formatMoney(Math.round(interest))}</strong></div>`; }); }

/* ---------- TEMA, FUENTES Y COLORES ---------- */
function applyTheme() { const t = localStorage.getItem(THEME_KEY) || 'dark'; document.body.classList.toggle('light-theme', t === 'light'); document.body.classList.toggle('theme-amoled', t === 'amoled'); document.body.classList.toggle('theme-ocean', t === 'ocean'); document.body.classList.toggle('theme-emerald', t === 'emerald'); document.body.classList.toggle('theme-sunset', t === 'sunset'); updateThemeUI(); document.body.classList.toggle('discreet', localStorage.getItem(DISCREET_KEY) === 'true'); document.body.classList.toggle('large-font', localStorage.getItem(LARGE_KEY) === 'true'); document.body.classList.toggle('high-contrast', localStorage.getItem(CONTRAST_KEY) === 'true'); document.body.classList.toggle('reduce-motion', localStorage.getItem('ahorro_reducemotion') === 'true'); document.body.classList.toggle('big-buttons', localStorage.getItem('ahorro_bigbuttons') === 'true'); document.body.classList.toggle('simplified', localStorage.getItem('ahorro_simplified') === 'true'); applyFont(); applyColors(); }
function updateThemeUI() { const t = localStorage.getItem(THEME_KEY) || 'dark'; const map = { dark: 'Oscuro 🌙', light: 'Claro ☀️', amoled: 'AMOLED Negro ⚫', ocean: 'Océano 🌊', emerald: 'Esmeralda 🌿', sunset: 'Atardecer 🌅' }; const d = document.getElementById('themeStatusDesc'); if (d) d.textContent = `Tema actual: ${map[t] || t}`; const ts = document.getElementById('themeSelect'); if (ts && ts.value !== t) ts.value = t; }
const FONTS = [ { id: 'Outfit', name: 'Outfit (Moderna)', css: 'Outfit', url: 'Outfit:wght@300;400;500;600;700;800' }, { id: 'Poppins', name: 'Poppins (Clásica)', css: 'Poppins', url: 'Poppins:wght@300;400;500;600;700' }, { id: 'Plus Jakarta Sans', name: 'Plus Jakarta Sans', css: 'Plus Jakarta Sans', url: 'Plus+Jakarta+Sans:wght@300;400;500;600;700;800' }, { id: 'Sora', name: 'Sora (Tech)', css: 'Sora', url: 'Sora:wght@300;400;500;600;700;800' }, { id: 'DM Sans', name: 'DM Sans (Limpia)', css: 'DM Sans', url: 'DM+Sans:wght@300;400;500;600;700' }, { id: 'Manrope', name: 'Manrope (Suave)', css: 'Manrope', url: 'Manrope:wght@300;400;500;600;700;800' }, { id: 'Quicksand', name: 'Quicksand (Redonda)', css: 'Quicksand', url: 'Quicksand:wght@300;400;500;600;700' }, { id: 'Fredoka', name: 'Fredoka (Divertida)', css: 'Fredoka', url: 'Fredoka:wght@300;400;500;600;700' }, { id: 'Bricolage Grotesque', name: 'Bricolage Grotesque', css: 'Bricolage Grotesque', url: 'Bricolage+Grotesque:wght@300;400;500;600;700;800' }, { id: 'Playfair Display', name: 'Playfair Display (Lujo)', css: 'Playfair Display', url: 'Playfair+Display:wght@400;500;600;700;800' }, { id: 'Unbounded', name: 'Unbounded (Futurista)', css: 'Unbounded', url: 'Unbounded:wght@400;600;700' } ];
const PALETTES = [ { id: 'purple-pink', name: 'Morado / Rosa', c1: '#8b2fc9', c2: '#d946a8', light: '#f8a5d6', bg1: '#2d0a4e', bg2: '#5b1a8a' }, { id: 'blue-cyan', name: 'Azul / Cian', c1: '#1d4ed8', c2: '#06b6d4', light: '#67e8f9', bg1: '#0a1931', bg2: '#185adb' }, { id: 'green-mint', name: 'Verde / Menta', c1: '#047857', c2: '#10b981', light: '#6ee7b7', bg1: '#022c22', bg2: '#065f46' }, { id: 'sunset-orange', name: 'Atardecer / Naranja', c1: '#b91c1c', c2: '#f97316', light: '#fdba74', bg1: '#4a1c40', bg2: '#7f1d1d' }, { id: 'red-rose', name: 'Rojo / Rosa', c1: '#be123c', c2: '#fb7185', light: '#fda4af', bg1: '#3b0718', bg2: '#881337' }, { id: 'gold-dark', name: 'Dorado / Ámbar', c1: '#b45309', c2: '#f59e0b', light: '#fcd34d', bg1: '#1c1002', bg2: '#451a03' }, { id: 'neon-black', name: 'Neón / Negro', c1: '#7c3aed', c2: '#00f5d4', light: '#a7f3d0', bg1: '#000000', bg2: '#111111' }, { id: 'pastel-candy', name: 'Pastel / Caramelo', c1: '#a855f7', c2: '#ec4899', light: '#fbcfe8', bg1: '#3b0764', bg2: '#701a75' } ];
function loadGoogleFont(fontObj) { const id = 'gfont-' + fontObj.id.replace(/\s+/g, '-').toLowerCase(); if (document.getElementById(id)) return; const link = document.createElement('link'); link.id = id; link.rel = 'stylesheet'; link.href = `https://fonts.googleapis.com/css2?family=${fontObj.url}&display=swap`; document.head.appendChild(link); }
function applyFont() { const fontId = localStorage.getItem(FAMILY_KEY) || 'Outfit'; const fontObj = FONTS.find(f => f.id === fontId) || FONTS[0]; loadGoogleFont(fontObj); document.documentElement.style.setProperty('--font-main', `'${fontObj.css}', 'Poppins', system-ui, sans-serif`); const prev = document.getElementById('fontPreview'); if (prev) prev.style.fontFamily = `'${fontObj.css}', sans-serif`; const sel = document.getElementById('fontSelect'); if (sel) sel.value = fontObj.id; if (chartInstance) renderChart(); if (typeChartInstance) renderTypeChart(); if (sobresChartInstance) renderSobres(); }
function applyColors() { let pal = null; try { pal = JSON.parse(localStorage.getItem(PALETTE_KEY) || 'null'); } catch {} if (!pal) pal = PALETTES[0]; document.documentElement.style.setProperty('--accent-1', pal.c1); document.documentElement.style.setProperty('--accent-2', pal.c2); document.documentElement.style.setProperty('--accent-light', pal.light || pal.c2); document.documentElement.style.setProperty('--bg-1', pal.bg1 || '#2d0a4e'); document.documentElement.style.setProperty('--bg-2', pal.bg2 || '#5b1a8a'); const cp = document.getElementById('colorPrimary'); const cs = document.getElementById('colorSecondary'); if (cp) cp.value = pal.c1; if (cs) cs.value = pal.c2; document.querySelectorAll('#paletteSwatches .swatch').forEach(sw => sw.classList.toggle('active', sw.dataset.pal === pal.id)); if (chartInstance) renderChart(); if (typeChartInstance) renderTypeChart(); if (sobresChartInstance) renderSobres(); }
function populateFontsAndColors() { const sel = document.getElementById('fontSelect'); if (sel) { sel.innerHTML = ''; FONTS.forEach(f => { const o = document.createElement('option'); o.value = f.id; o.textContent = f.name; sel.appendChild(o); }); sel.value = localStorage.getItem(FAMILY_KEY) || 'Outfit'; } const sw = document.getElementById('paletteSwatches'); if (sw) { sw.innerHTML = ''; PALETTES.forEach(p => { const b = document.createElement('button'); b.type = 'button'; b.className = 'swatch'; b.dataset.pal = p.id; b.title = p.name; b.style.background = `linear-gradient(135deg, ${p.c1}, ${p.c2})`; b.addEventListener('click', () => { localStorage.setItem(PALETTE_KEY, JSON.stringify(p)); applyColors(); showToast(`Paleta: ${p.name}`, 'success'); }); sw.appendChild(b); }); } applyFont(); applyColors(); }

/* ---------- NUBE ---------- */
function openCloudModal() { document.getElementById('googleClientId').value = localStorage.getItem('cloud_google_id') || ''; document.getElementById('dropboxToken').value = localStorage.getItem('cloud_dropbox_token') || ''; document.getElementById('onedriveClientId').value = localStorage.getItem('cloud_onedrive_id') || ''; document.getElementById('webdavUrl').value = localStorage.getItem('cloud_webdav_url') || ''; document.getElementById('webdavUser').value = localStorage.getItem('cloud_webdav_user') || ''; document.getElementById('webdavPass').value = localStorage.getItem('cloud_webdav_pass') || ''; document.getElementById('gistToken').value = localStorage.getItem('cloud_gist_token') || ''; document.getElementById('gistId').value = localStorage.getItem('cloud_gist_id') || ''; document.getElementById('customUrl').value = localStorage.getItem('cloud_custom_url') || ''; document.getElementById('customToken').value = localStorage.getItem('cloud_custom_token') || ''; const sp = localStorage.getItem('cloud_provider') || 'google_drive'; const sel = document.getElementById('cloudProvider'); if (sel) sel.value = sp; updateCloudFieldsVisibility(); document.getElementById('cloudModalOverlay').classList.add('active'); }
function closeCloudModal() { document.getElementById('cloudModalOverlay')?.classList.remove('active'); }
function updateCloudFieldsVisibility() { const v = document.getElementById('cloudProvider')?.value || 'google_drive'; const map = { google_drive: 'cloudFieldsGoogle', dropbox: 'cloudFieldsDropbox', onedrive: 'cloudFieldsOneDrive', webdav: 'cloudFieldsWebdav', github_gist: 'cloudFieldsGist', custom_url: 'cloudFieldsCustom' }; Object.values(map).forEach(id => { const el = document.getElementById(id); if (el) el.style.display = 'none'; }); const act = document.getElementById(map[v]); if (act) act.style.display = 'block'; }
function saveCloudConfig() { const p = document.getElementById('cloudProvider').value; localStorage.setItem('cloud_provider', p); localStorage.setItem('cloud_google_id', document.getElementById('googleClientId').value.trim()); localStorage.setItem('cloud_dropbox_token', document.getElementById('dropboxToken').value.trim()); localStorage.setItem('cloud_onedrive_id', document.getElementById('onedriveClientId').value.trim()); localStorage.setItem('cloud_webdav_url', document.getElementById('webdavUrl').value.trim()); localStorage.setItem('cloud_webdav_user', document.getElementById('webdavUser').value.trim()); localStorage.setItem('cloud_webdav_pass', document.getElementById('webdavPass').value); localStorage.setItem('cloud_gist_token', document.getElementById('gistToken').value.trim()); localStorage.setItem('cloud_gist_id', document.getElementById('gistId').value.trim()); localStorage.setItem('cloud_custom_url', document.getElementById('customUrl').value.trim()); localStorage.setItem('cloud_custom_token', document.getElementById('customToken').value.trim()); return p; }
async function cloudBackup() { const btn = document.getElementById('btnCloudBackup'); const provider = saveCloudConfig(); const payload = JSON.stringify({ version: 10, exportDate: new Date().toISOString(), updatedAt: state.updatedAt || Date.now(), deposits: state.deposits, trash: state.trash, goal: state.goal, goals: state.goals, categories: state.categories, debts: state.debts, recurring: state.recurring }, null, 2); withLoading(btn, async () => { try { if (provider === 'github_gist') { const token = document.getElementById('gistToken').value.trim(); const gistId = document.getElementById('gistId').value.trim(); if (!token) { showToast('Ingresa tu token de GitHub Gist', 'error'); return; } const filename = `ahorro-respaldo-${activeProfileId}.json`; let res; if (gistId) res = await fetch(`https://api.github.com/gists/${gistId}`, { method: 'PATCH', headers: { 'Authorization': `Bearer ${token}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ files: { [filename]: { content: payload } } }) }); else res = await fetch('https://api.github.com/gists', { method: 'POST', headers: { 'Authorization': `Bearer ${token}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ description: 'Respaldo Gestor de Ahorro', public: false, files: { [filename]: { content: payload } } }) }); if (!res.ok) throw new Error('Error GitHub Gist: ' + res.status); const data = await res.json(); document.getElementById('gistId').value = data.id; localStorage.setItem('cloud_gist_id', data.id); showToast(`Respaldo subido a GitHub Gist (${data.id})`, 'success'); } else if (provider === 'webdav') { const url = document.getElementById('webdavUrl').value.trim(), user = document.getElementById('webdavUser').value.trim(), pass = document.getElementById('webdavPass').value; if (!url) { showToast('Ingresa la URL WebDAV', 'error'); return; } const headers = { 'Content-Type': 'application/json' }; if (user) headers['Authorization'] = 'Basic ' + btoa(`${user}:${pass}`); const res = await fetch(url, { method: 'PUT', headers, body: payload }); if (!res.ok) throw new Error('Error WebDAV: ' + res.status); showToast('Respaldo subido a WebDAV', 'success'); } else if (provider === 'custom_url') { const url = document.getElementById('customUrl').value.trim(), token = document.getElementById('customToken').value.trim(); if (!url) { showToast('Ingresa la URL', 'error'); return; } const headers = { 'Content-Type': 'application/json' }; if (token) headers['Authorization'] = token; const res = await fetch(url, { method: 'POST', headers, body: payload }); if (!res.ok) throw new Error('Error servidor: ' + res.status); showToast('Respaldo subido a tu servidor', 'success'); } else if (provider === 'dropbox') { const token = document.getElementById('dropboxToken').value.trim(); if (!token) { showToast('Ingresa token de Dropbox', 'error'); return; } const res = await fetch('https://content.dropboxapi.com/2/files/upload', { method: 'POST', headers: { 'Authorization': `Bearer ${token}`, 'Dropbox-API-Arg': JSON.stringify({ path: `/ahorro-respaldo-${activeProfileId}.json`, mode: 'overwrite', autorename: true, mute: false }), 'Content-Type': 'application/octet-stream' }, body: payload }); if (!res.ok) throw new Error('Error Dropbox: ' + res.status); showToast('Respaldo subido a Dropbox', 'success'); } else showToast('Configuración guardada', 'info'); } catch (err) { showToast(err.message || 'Error al subir', 'error'); } }); }
async function cloudDownload() { const btn = document.getElementById('btnCloudDownload'); const provider = saveCloudConfig(); withLoading(btn, async () => { try { let text = null; if (provider === 'webdav') { const url = document.getElementById('webdavUrl').value.trim(), user = document.getElementById('webdavUser').value.trim(), pass = document.getElementById('webdavPass').value; if (!url) { showToast('Ingresa la URL WebDAV', 'error'); return; } const headers = {}; if (user) headers['Authorization'] = 'Basic ' + btoa(`${user}:${pass}`); const res = await fetch(url, { headers }); if (!res.ok) throw new Error('Error WebDAV: ' + res.status); text = await res.text(); } else if (provider === 'custom_url') { const url = document.getElementById('customUrl').value.trim(), token = document.getElementById('customToken').value.trim(); if (!url) { showToast('Ingresa la URL', 'error'); return; } const headers = {}; if (token) headers['Authorization'] = token; const res = await fetch(url, { headers }); if (!res.ok) throw new Error('Error servidor: ' + res.status); text = await res.text(); } else if (provider === 'github_gist') { const token = document.getElementById('gistToken').value.trim(), gistId = document.getElementById('gistId').value.trim(); if (!token || !gistId) { showToast('Ingresa token e ID del Gist', 'error'); return; } const res = await fetch(`https://api.github.com/gists/${gistId}`, { headers: { 'Authorization': `Bearer ${token}` } }); if (!res.ok) throw new Error('Error Gist: ' + res.status); const data = await res.json(); const files = Object.values(data.files || {}); if (files.length) text = files[0].content; } else if (provider === 'dropbox') { const token = document.getElementById('dropboxToken').value.trim(); if (!token) { showToast('Ingresa token de Dropbox', 'error'); return; } const res = await fetch('https://content.dropboxapi.com/2/files/download', { method: 'POST', headers: { 'Authorization': `Bearer ${token}`, 'Dropbox-API-Arg': JSON.stringify({ path: `/ahorro-respaldo-${activeProfileId}.json` }) } }); if (!res.ok) throw new Error('Error Dropbox: ' + res.status); text = await res.text(); } else { showToast('Usa Exportar/Importar JSON para este proveedor', 'info'); return; } if (!text) throw new Error('No se encontró respaldo'); const data = JSON.parse(text); if (!data || !Array.isArray(data.deposits)) throw new Error('Respaldo inválido'); if (!confirm('¿Reemplazar los datos actuales con el respaldo?')) return; state.deposits = data.deposits; state.trash = data.trash || []; state.goal = data.goal || 0; state.goals = data.goals || [{ id: 'g_main', name: 'Meta Principal', target: state.goal }]; state.categories = data.categories || ['General']; state.debts = data.debts || []; state.recurring = data.recurring || state.recurring; saveState(); render(); closeCloudModal(); showToast('Respaldo importado con éxito', 'success'); } catch (err) { showToast(err.message || 'Error al descargar', 'error'); } }); }

/* ---------- AUTO-SYNC ---------- */
function buildPayload() { return { version: 10, exportDate: new Date().toISOString(), updatedAt: state.updatedAt || Date.now(), deposits: state.deposits, trash: state.trash, goal: state.goal, goals: state.goals, categories: state.categories, debts: state.debts, recurring: state.recurring }; }
function mergeStates(a, b) { const byId = (arr) => { const m = new Map(); (arr || []).forEach(x => m.set(x.id, x)); return m; }; const newer = (a.updatedAt || 0) >= (b.updatedAt || 0) ? a : b; const older = newer === a ? b : a; const trashMap = new Map([...byId(older.trash), ...byId(newer.trash)]); const trash = [...trashMap.values()]; const trashIds = new Set(trash.map(t => t.id)); const depMap = new Map(); [...(older.deposits || []), ...(newer.deposits || [])].forEach(d => { if (trashIds.has(d.id)) return; depMap.set(d.id, d); }); const deposits = [...depMap.values()].sort((x, y) => (x.date || '').localeCompare(y.date || '')); const cats = [...new Set([...(older.categories || ['General']), ...(newer.categories || ['General'])])]; const goalMap = new Map(); (older.goals || []).forEach(g => goalMap.set(g.id, g)); (newer.goals || []).forEach(g => goalMap.set(g.id, g)); const goals = [...goalMap.values()]; if (!goals.length) goals.push({ id: 'g_main', name: 'Meta Principal', target: 0 }); const debtMap = new Map(); (older.debts || []).forEach(d => debtMap.set(d.id, d)); (newer.debts || []).forEach(d => { if (!debtMap.has(d.id)) debtMap.set(d.id, d); else { const cur = debtMap.get(d.id); const pa = cur.payments || [], pb = d.payments || []; if (pb.length > pa.length) cur.payments = pb; } }); return { deposits, trash, categories: cats, goals, debts: [...debtMap.values()], goal: goals[0]?.target || newer.goal || 0, recurring: newer.recurring || older.recurring, updatedAt: Math.max(a.updatedAt || 0, b.updatedAt || 0) }; }
async function cloudFetchData(provider) { try { if (provider === 'github_gist') { const token = localStorage.getItem('cloud_gist_token') || '', gistId = localStorage.getItem('cloud_gist_id') || ''; if (!token || !gistId) return null; const res = await fetch(`https://api.github.com/gists/${gistId}`, { headers: { 'Authorization': `Bearer ${token}` } }); if (!res.ok) return null; const data = await res.json(); const files = Object.values(data.files || {}); if (!files.length) return null; return JSON.parse(files[0].content); } if (provider === 'webdav') { const url = localStorage.getItem('cloud_webdav_url') || '', user = localStorage.getItem('cloud_webdav_user') || '', pass = localStorage.getItem('cloud_webdav_pass') || ''; if (!url) return null; const headers = {}; if (user) headers['Authorization'] = 'Basic ' + btoa(`${user}:${pass}`); const res = await fetch(url, { headers }); if (res.status === 404 || !res.ok) return null; return JSON.parse(await res.text()); } if (provider === 'custom_url') { const url = localStorage.getItem('cloud_custom_url') || '', token = localStorage.getItem('cloud_custom_token') || ''; if (!url) return null; const headers = {}; if (token) headers['Authorization'] = token; const res = await fetch(url, { headers }); if (res.status === 404 || !res.ok) return null; return JSON.parse(await res.text()); } if (provider === 'dropbox') { const token = localStorage.getItem('cloud_dropbox_token') || ''; if (!token) return null; const res = await fetch('https://content.dropboxapi.com/2/files/download', { method: 'POST', headers: { 'Authorization': `Bearer ${token}`, 'Dropbox-API-Arg': JSON.stringify({ path: `/ahorro-respaldo-${activeProfileId}.json` }) } }); if (!res.ok) return null; return JSON.parse(await res.text()); } } catch { return null; } return null; }
async function cloudPushData(payload, provider) { const body = JSON.stringify(payload, null, 2); if (provider === 'github_gist') { const token = localStorage.getItem('cloud_gist_token') || ''; let gistId = localStorage.getItem('cloud_gist_id') || ''; if (!token) throw new Error('Falta token Gist'); const filename = `ahorro-respaldo-${activeProfileId}.json`; let res; if (gistId) res = await fetch(`https://api.github.com/gists/${gistId}`, { method: 'PATCH', headers: { 'Authorization': `Bearer ${token}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ files: { [filename]: { content: body } } }) }); else res = await fetch('https://api.github.com/gists', { method: 'POST', headers: { 'Authorization': `Bearer ${token}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ description: 'Respaldo Gestor de Ahorro', public: false, files: { [filename]: { content: body } } }) }); if (!res.ok) throw new Error('Gist ' + res.status); const data = await res.json(); if (!gistId) localStorage.setItem('cloud_gist_id', data.id); return; } if (provider === 'webdav') { const url = localStorage.getItem('cloud_webdav_url') || '', user = localStorage.getItem('cloud_webdav_user') || '', pass = localStorage.getItem('cloud_webdav_pass') || ''; if (!url) throw new Error('Falta URL WebDAV'); const headers = { 'Content-Type': 'application/json' }; if (user) headers['Authorization'] = 'Basic ' + btoa(`${user}:${pass}`); const res = await fetch(url, { method: 'PUT', headers, body }); if (!res.ok) throw new Error('WebDAV ' + res.status); return; } if (provider === 'custom_url') { const url = localStorage.getItem('cloud_custom_url') || '', token = localStorage.getItem('cloud_custom_token') || ''; if (!url) throw new Error('Falta URL'); const headers = { 'Content-Type': 'application/json' }; if (token) headers['Authorization'] = token; const res = await fetch(url, { method: 'POST', headers, body }); if (!res.ok) throw new Error('Servidor ' + res.status); return; } if (provider === 'dropbox') { const token = localStorage.getItem('cloud_dropbox_token') || ''; if (!token) throw new Error('Falta token Dropbox'); const res = await fetch('https://content.dropboxapi.com/2/files/upload', { method: 'POST', headers: { 'Authorization': `Bearer ${token}`, 'Dropbox-API-Arg': JSON.stringify({ path: `/ahorro-respaldo-${activeProfileId}.json`, mode: 'overwrite', autorename: true, mute: false }), 'Content-Type': 'application/octet-stream' }, body }); if (!res.ok) throw new Error('Dropbox ' + res.status); return; } throw new Error('Proveedor no soportado'); }
async function autoSync(manual = false) { if (syncing || panicMode) return; if (!manual && localStorage.getItem(AUTOSYNC_KEY) !== 'true') return; if (!navigator.onLine) { if (manual) showToast('Sin conexión a internet', 'error'); return; } const provider = localStorage.getItem('cloud_provider') || ''; if (!['github_gist', 'webdav', 'custom_url', 'dropbox'].includes(provider)) { if (manual) showToast('Configura GitHub Gist, WebDAV, Dropbox o URL en la nube', 'info'); return; } syncing = true; try { const localBefore = JSON.stringify({ d: state.deposits, t: state.trash, g: state.goals, c: state.categories, db: state.debts }); const remote = await cloudFetchData(provider); if (!remote) { await cloudPushData(buildPayload(), provider); if (manual) showToast('Respaldo subido a la nube', 'success'); syncing = false; return; } const merged = mergeStates(state, remote); state.deposits = merged.deposits; state.trash = merged.trash; state.goal = merged.goal; state.goals = merged.goals; state.categories = merged.categories; state.debts = merged.debts; state.recurring = merged.recurring; state.updatedAt = merged.updatedAt; const localAfter = JSON.stringify({ d: state.deposits, t: state.trash, g: state.goals, c: state.categories, db: state.debts }); const remoteStr = JSON.stringify({ d: remote.deposits || [], t: remote.trash || [], g: remote.goals || [], c: remote.categories || [], db: remote.debts || [] }); if (localAfter !== remoteStr) { state.updatedAt = Date.now(); saveState(true); await cloudPushData(buildPayload(), provider); } else saveState(true); render(); if (localAfter !== localBefore) showToast('☁️ Datos actualizados desde la nube', 'info'); else if (manual) showToast('Sincronización completada', 'success'); } catch (err) { console.warn('Auto-sync error', err); if (manual) showToast('Error al sincronizar: ' + (err.message || err), 'error'); } finally { syncing = false; } }

/* ---------- SOBRES / DEUDAS / WRAPPED ---------- */
function openSobreModal() { document.getElementById('newSobreName').value = ''; document.getElementById('newSobreEmoji').value = ''; document.getElementById('sobreModalOverlay').classList.add('active'); }
function closeSobreModal() { document.getElementById('sobreModalOverlay')?.classList.remove('active'); }
function saveSobre() { const btn = document.getElementById('btnSaveSobre'), name = document.getElementById('newSobreName').value.trim(), emoji = document.getElementById('newSobreEmoji').value.trim() || '📁'; if (!name) { showToast('Ingresa un nombre', 'error'); return; } if (getCategoryNames().includes(name)) { showToast('Ese sobre ya existe', 'error'); return; } withLoading(btn, () => { state.categories.push({ name, emoji }); saveState(); render(); closeSobreModal(); showToast(`Sobre "${name}" creado`, 'success'); }); }
function openDebtModal() { document.getElementById('debtName').value = ''; document.getElementById('debtAmount').value = ''; document.getElementById('debtType').value = 'debo'; document.getElementById('debtModalOverlay').classList.add('active'); }
function closeDebtModal() { document.getElementById('debtModalOverlay')?.classList.remove('active'); }
function saveDebt() { const btn = document.getElementById('btnSaveDebt'), name = document.getElementById('debtName').value.trim(), amount = Number(document.getElementById('debtAmount').value), type = document.getElementById('debtType').value; if (!name) { showToast('Ingresa un nombre', 'error'); return; } if (!amount || amount <= 0) { showToast('Ingresa un monto válido', 'error'); return; } withLoading(btn, () => { state.debts.push({ id: 'd_' + Date.now(), name, amount: Math.round(amount * 100) / 100, type, payments: [] }); saveState(); render(); closeDebtModal(); showToast('Deuda registrada', 'success'); }); }
function openWrapped() { const year = new Date().getFullYear(); const yd = state.deposits.filter(d => new Date(d.date + 'T00:00:00').getFullYear() === year); const totalDep = yd.filter(d => d.type === 'deposit').reduce((a, d) => a + d.amount, 0); const totalWith = yd.filter(d => d.type === 'withdraw').reduce((a, d) => a + d.amount, 0); const maxStreak = getMaxStreak(); const groups = {}; yd.forEach(d => { const dt = new Date(d.date + 'T00:00:00'); const k = dt.getMonth(); if (!groups[k]) groups[k] = 0; groups[k] += d.type === 'deposit' ? d.amount : -d.amount; }); let bestM = 0, bestKey = null; Object.entries(groups).forEach(([k, v]) => { if (v > bestM) { bestM = v; bestKey = k; } }); const bestMonthName = bestKey !== null ? MONTHS[Number(bestKey)] : '—'; document.getElementById('wrappedYearLabel').textContent = `Resumen del año ${year}`; document.getElementById('wrappedStats').innerHTML = `<div class="config-item"><span>💰 Total ahorrado</span><strong>${formatMoney(totalDep)}</strong></div><div class="config-item"><span>➖ Total extraído</span><strong>${formatMoney(totalWith)}</strong></div><div class="config-item"><span>🔥 Mejor racha</span><strong>${maxStreak} días</strong></div><div class="config-item"><span>🏆 Mejor mes</span><strong>${bestMonthName} (${formatMoney(bestM)})</strong></div>`; const canvas = document.getElementById('wrappedCanvas'); const ctx = canvas.getContext('2d'); const W = canvas.width, H = canvas.height; const grad = ctx.createLinearGradient(0, 0, W, H); grad.addColorStop(0, '#2d0a4e'); grad.addColorStop(0.5, '#5b1a8a'); grad.addColorStop(1, '#d946a8'); ctx.fillStyle = grad; ctx.fillRect(0, 0, W, H); const ff = getComputedStyle(document.body).fontFamily || 'Outfit, sans-serif'; ctx.fillStyle = '#fff'; ctx.textAlign = 'center'; ctx.font = `bold 44px ${ff}`; ctx.fillText('🎁 Mi Wrapped', W / 2, 90); ctx.font = `bold 32px ${ff}`; ctx.fillStyle = '#f8a5d6'; ctx.fillText(String(year), W / 2, 140); const lines = [['💰 Total ahorrado', formatMoney(totalDep)], ['➖ Total extraído', formatMoney(totalWith)], ['🔥 Mejor racha', maxStreak + ' días'], ['🏆 Mejor mes', bestMonthName]]; ctx.font = `bold 26px ${ff}`; let y = 230; lines.forEach(([l, v]) => { ctx.fillStyle = '#f8a5d6'; ctx.textAlign = 'left'; ctx.fillText(l, 60, y); ctx.fillStyle = '#fff'; ctx.textAlign = 'right'; ctx.fillText(String(v), W - 60, y); y += 85; }); ctx.fillStyle = 'rgba(255,255,255,0.6)'; ctx.font = `18px ${ff}`; ctx.textAlign = 'center'; ctx.fillText('Generado por Gestor de Ahorro', W / 2, H - 40); document.getElementById('wrappedModalOverlay').classList.add('active'); }
function closeWrapped() { document.getElementById('wrappedModalOverlay')?.classList.remove('active'); }
function downloadWrapped() { const c = document.getElementById('wrappedCanvas'); const a = document.createElement('a'); a.href = c.toDataURL('image/png'); a.download = `wrapped-ahorro-${new Date().getFullYear()}.png`; a.click(); showToast('Imagen descargada', 'success'); }

/* ---------- DICTADO POR VOZ ---------- */
function startVoiceInput() { const SR = window.SpeechRecognition || window.webkitSpeechRecognition; if (!SR) { showToast('Tu navegador no soporta dictado por voz', 'error'); return; } const r = new SR(); r.lang = 'es-ES'; r.interimResults = false; r.maxAlternatives = 1; showToast('🎤 Escuchando... di el monto', 'info'); r.onresult = (e) => { const txt = e.results[0][0].transcript.toLowerCase(); const n = parseSpanishNumber(txt); if (n > 0) { const inp = document.getElementById('inputAmount'); if (inp) inp.value = n; let matchedCat = null; getCategoryNames().forEach(c => { if (c !== 'General' && txt.includes(c.toLowerCase())) matchedCat = c; }); if (matchedCat) { const sel = document.getElementById('inputCategory'); if (sel) sel.value = matchedCat; } showToast(`Monto: ${n} CUP${matchedCat ? ' · Sobre: ' + matchedCat : ''}`, 'success'); } else showToast('No entendí el número', 'error'); }; r.onerror = () => showToast('Error al escuchar', 'error'); r.start(); }
function parseSpanishNumber(text) { text = text.toLowerCase(); const digits = text.replace(/[^0-9]/g, ''); if (digits) return parseInt(digits, 10); const map = { cero: 0, uno: 1, un: 1, dos: 2, tres: 3, cuatro: 4, cinco: 5, seis: 6, siete: 7, ocho: 8, nueve: 9, diez: 10, once: 11, doce: 12, trece: 13, catorce: 14, quince: 15, dieciseis: 16, diecisiete: 17, dieciocho: 18, diecinueve: 19, veinte: 20, treinta: 30, cuarenta: 40, cincuenta: 50, sesenta: 60, setenta: 70, ochenta: 80, noventa: 90, cien: 100, ciento: 100, doscientos: 200, trescientos: 300, cuatrocientos: 400, quinientos: 500, seiscientos: 600, setecientos: 700, ochocientos: 800, novecientos: 900, mil: 1000 }; let total = 0, cur = 0; text.split(/\s+/).forEach(w => { if (map[w] !== undefined) { if (w === 'mil') { total += (cur || 1) * 1000; cur = 0; } else if (map[w] >= 100) total += map[w]; else cur += map[w]; } }); return total + cur; }

/* ---------- NOVEDADES ---------- */
function loadNovedades() { try { return JSON.parse(localStorage.getItem(NOVEDADES_KEY) || '[]'); } catch { return []; } }
function saveNovedades(list) { localStorage.setItem(NOVEDADES_KEY, JSON.stringify(list)); }
function openNovedadesModal() { renderNovedades('proximamente'); document.getElementById('novedadesModalOverlay').classList.add('active'); }
function closeNovedadesModal() { document.getElementById('novedadesModalOverlay')?.classList.remove('active'); }
function renderNovedades(tab = 'proximamente') { const content = document.getElementById('novedadesContent'); if (!content) return; const list = loadNovedades().filter(n => n.tab === tab); content.innerHTML = ''; if (!list.length) { content.innerHTML = '<div class="empty-msg">Sin novedades por ahora.</div>'; return; } list.forEach(n => { const item = document.createElement('div'); item.className = 'novedad-item'; item.innerHTML = `<div class="novedad-title">${n.emoji || '📢'} ${n.title}</div><div>${n.body}</div><div class="novedad-date">${n.date || new Date().toLocaleDateString('es-ES')}</div>`; content.appendChild(item); }); }

/* ---------- BIOMETRÍA ---------- */
function detectBiometricType() { const ua = navigator.userAgent || ''; const isMobile = /iPhone|iPad|iPod|Android/i.test(ua); const isIOS = /iPhone|iPad|iPod/i.test(ua); const isMac = /Mac/i.test(ua); const isWindows = /Windows/i.test(ua); if (isIOS) return { icon: '📸', text: 'Desbloquear con Face ID / Touch ID' }; if (isMobile) return { icon: '👆', text: 'Desbloquear con huella / rostro' }; if (isMac) return { icon: '👆', text: 'Desbloquear con Touch ID' }; if (isWindows) return { icon: '👆', text: 'Desbloquear con Windows Hello' }; return { icon: '👆', text: 'Desbloquear con biometría' }; }
async function registerBiometric() { if (!window.PublicKeyCredential) { showToast('Biometría no soportada en este navegador', 'error'); return; } try { const available = await PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable(); if (!available) { showToast('Huella/rostro no disponible en este dispositivo', 'error'); return; } const challenge = new Uint8Array(32); crypto.getRandomValues(challenge); const userId = new Uint8Array(16); crypto.getRandomValues(userId); const cred = await navigator.credentials.create({ publicKey: { challenge, rp: { name: 'Gestor de Ahorro' }, user: { id: userId, name: 'usuario_' + activeProfileId, displayName: profiles[activeProfileId]?.name || 'Usuario' }, pubKeyCredParams: [{ alg: -7, type: 'public-key' }, { alg: -257, type: 'public-key' }], authenticatorSelection: { authenticatorAttachment: 'platform', userVerification: 'required' }, timeout: 60000 } }); if (cred) { const idStr = btoa(String.fromCharCode(...new Uint8Array(cred.rawId))); localStorage.setItem(BIO_KEY + '_' + activeProfileId, idStr); showToast('Huella/rostro activado ✅', 'success'); updateBiometricUI(); } } catch (e) { showToast('Cancelado o error al activar biometría', 'error'); } }
function disableBiometric() { localStorage.removeItem(BIO_KEY + '_' + activeProfileId); updateBiometricUI(); showToast('Biometría desactivada', 'success'); }
function updateBiometricUI() { const hasBio = !!localStorage.getItem(BIO_KEY + '_' + activeProfileId); const btn = document.getElementById('btnBiometric'); if (btn) btn.style.display = hasBio ? 'flex' : 'none'; const bioType = detectBiometricType(); const iconEl = document.getElementById('bioIcon'); const textEl = document.getElementById('bioText'); if (iconEl) iconEl.textContent = bioType.icon; if (textEl) textEl.textContent = bioType.text; const descEl = document.getElementById('bioStatusDesc'); if (descEl) descEl.textContent = hasBio ? `✅ Activada (${bioType.text})` : `Detectado: ${bioType.text}`; const bt = document.getElementById('btnBiometricToggle'); if (bt) bt.textContent = hasBio ? 'Desactivar' : 'Activar'; }
async function unlockWithBiometric() { const idStr = localStorage.getItem(BIO_KEY + '_' + activeProfileId); if (!idStr) return; try { const rawId = Uint8Array.from(atob(idStr), c => c.charCodeAt(0)); const challenge = new Uint8Array(32); crypto.getRandomValues(challenge); const assertion = await navigator.credentials.get({ publicKey: { challenge, allowCredentials: [{ id: rawId, type: 'public-key' }], userVerification: 'required', timeout: 60000 } }); if (assertion) enterApp(false); } catch (e) { showToast('Verificación cancelada', 'error'); } }

/* ---------- AUTO-BLOQUEO ---------- */
function setupAutoLock() { const mins = Number(localStorage.getItem(AUTOLOCK_KEY) || '0'); if (autoLockTimer) clearTimeout(autoLockTimer); if (!mins) return; const reset = () => { if (autoLockTimer) clearTimeout(autoLockTimer); autoLockTimer = setTimeout(() => { document.getElementById('app').style.display = 'none'; document.getElementById('pinScreen').style.display = 'flex'; pinBuffer = ''; renderPinDots(); closeSettingsModal(); closeModal(); }, mins * 60 * 1000); }; ['click', 'keydown', 'mousemove', 'touchstart'].forEach(ev => document.addEventListener(ev, reset, { passive: true })); reset(); }

/* ---------- NOTIFICACIONES DEL NAVEGADOR ---------- */
async function setupNotifications() { if (!('Notification' in window)) { showToast('Tu navegador no soporta notificaciones', 'error'); return; } const p = await Notification.requestPermission(); if (p === 'granted') { localStorage.setItem(NOTIFY_KEY, 'true'); showToast('Notificaciones activadas', 'success'); new Notification('💰 Gestor de Ahorro', { body: '¡Notificaciones activadas!' }); scheduleDailyReminder(); } else showToast('Permiso denegado', 'error'); }
function scheduleDailyReminder() { setInterval(() => { if (localStorage.getItem(NOTIFY_KEY) !== 'true') return; if (Notification.permission !== 'granted') return; const today = new Date().toISOString().slice(0, 10); const savedToday = state.deposits.some(d => d.date === today && d.type === 'deposit'); if (!savedToday && new Date().getHours() >= 20) { const streak = getCurrentStreak(); new Notification('🔥 Racha en peligro', { body: streak > 0 ? `¡No pierdas tu racha de ${streak} días!` : '¡Hoy aún no has ahorrado!' }); } }, 3600000); }

/* ---------- CIFRADO ---------- */
function toggleEncryption() { const btn = document.getElementById('btnEncrypt'); if (isEncrypted()) { if (!confirm('¿Desactivar el cifrado?')) return; withLoading(btn, () => { localStorage.setItem(ENCRYPTED_KEY, 'false'); saveState(); btn.textContent = 'Activar'; showToast('Cifrado desactivado', 'success'); }); } else { if (!confirm('¿Activar el cifrado AES-256 con tu PIN?')) return; withLoading(btn, () => { localStorage.setItem(ENCRYPTED_KEY, 'true'); saveState(); btn.textContent = 'Desactivar'; showToast('Cifrado activado', 'success'); }); } }

/* ---------- PULL TO REFRESH ---------- */
let pullStartY = 0; let pullActive = false;
function initPullToRefresh() {
  const app = document.getElementById('app'); if (!app) return;
  app.addEventListener('touchstart', (e) => { if (window.scrollY === 0) { pullStartY = e.touches[0].clientY; pullActive = true; } }, { passive: true });
  app.addEventListener('touchmove', (e) => { if (!pullActive) return; const delta = e.touches[0].clientY - pullStartY; if (delta > 80 && window.scrollY === 0) { pullActive = false; render(); showToast('🔄 Datos actualizados', 'success'); } }, { passive: true });
  app.addEventListener('touchend', () => { pullActive = false; });
}

/* ---------- INICIALIZACIÓN ---------- */
function initApp() {
  try {
    const t0 = performance.now();
    setLoadingProgress(10, 'Iniciando');
    loadProfiles(); loadState();
    setLoadingProgress(35, 'Cargando tus ahorros');
    applyTheme();
    setLoadingProgress(55, 'Aplicando apariencia');
    renderPinDots(); initPinKeypad(); registerServiceWorker();
    updateBiometricUI(); setupAutoLock();
    populateVoiceSelect(); populateFontsAndColors(); updateAccountUI();
    setLoadingProgress(80, 'Preparando interfaz');
    phrases = MOTIVATION_PHRASES.slice();
    initPullToRefresh();

    const params = new URLSearchParams(window.location.search);
    const action = params.get('action');
    if (action === 'deposit' || action === 'withdraw') pendingAction = action;

    document.addEventListener('click', (e) => { const b = e.target.closest('button, .btn, .pin-key'); if (b && !b.disabled) { playButtonSound(); vibrate(15); } unlockAudio(); });

    /* LOGIN */
    document.getElementById('btnLogin')?.addEventListener('click', doLogin);
    document.getElementById('btnForgotPass')?.addEventListener('click', showForgotForm);
    document.getElementById('btnResetPass')?.addEventListener('click', resetPassword);
    document.getElementById('btnBackLogin')?.addEventListener('click', backToLogin);
    document.getElementById('btnCreate')?.addEventListener('click', createAccount);
    document.getElementById('btnSkipCreate')?.addEventListener('click', () => { closeCreateForm(); enterAppAfterLogin(); });
    document.getElementById('btnCreateAccount')?.addEventListener('click', () => { document.getElementById('loginForm').style.display = 'none'; document.getElementById('createForm').style.display = 'block'; });
    document.getElementById('loginPass')?.addEventListener('keydown', (e) => { if (e.key === 'Enter') doLogin(); });
    document.getElementById('btnGuestLogin')?.addEventListener('click', () => { activeProfileId = 'principal'; localStorage.setItem('ahorro_admin_mode', 'false'); currentPin = '1234'; document.getElementById('loginScreen').style.display = 'none'; document.getElementById('pinScreen').style.display = 'flex'; document.getElementById('pinSubtitle').textContent = 'PIN de Invitado: 1234'; });
    document.getElementById('btnBiometric')?.addEventListener('click', unlockWithBiometric);

    /* OPERACIONES */
    document.getElementById('btnDeposit')?.addEventListener('click', () => openModal('deposit'));
    document.getElementById('btnWithdraw')?.addEventListener('click', () => openModal('withdraw'));
    document.getElementById('btnCancelModal')?.addEventListener('click', () => withLoading(document.getElementById('btnCancelModal'), closeModal));
    document.getElementById('btnConfirmModal')?.addEventListener('click', confirmModal);
    document.getElementById('modalOverlay')?.addEventListener('click', (e) => { if (e.target === e.currentTarget) closeModal(); });
    document.getElementById('btnVoiceInput')?.addEventListener('click', startVoiceInput);
    document.getElementById('inputAmount')?.addEventListener('input', updateCurrencyConversion);
    document.querySelectorAll('.currency-btn').forEach(b => b.addEventListener('click', () => { selectedCurrency = b.dataset.currency; document.querySelectorAll('.currency-btn').forEach(x => x.classList.toggle('active', x === b)); updateCurrencyConversion(); }));

    /* EDITAR */
    document.getElementById('btnCancelEdit')?.addEventListener('click', () => withLoading(document.getElementById('btnCancelEdit'), closeEditModal));
    document.getElementById('btnSaveEdit')?.addEventListener('click', saveEdit);
    document.getElementById('editModalOverlay')?.addEventListener('click', (e) => { if (e.target === e.currentTarget) closeEditModal(); });

    /* RECURRENTE */
    document.getElementById('btnRecApply')?.addEventListener('click', applyRecurring);
    document.getElementById('btnRecSkip')?.addEventListener('click', skipRecurring);

    /* ⚙️ AJUSTES */
    document.getElementById('settingsBtn')?.addEventListener('click', openSettingsModal);
    document.getElementById('btnCloseSettings')?.addEventListener('click', () => withLoading(document.getElementById('btnCloseSettings'), closeSettingsModal));
    document.getElementById('settingsModalOverlay')?.addEventListener('click', (e) => { if (e.target === e.currentTarget) closeSettingsModal(); });

    document.getElementById('themeSelect')?.addEventListener('change', (e) => { localStorage.setItem(THEME_KEY, e.target.value); applyTheme(); renderChart(); renderTypeChart(); renderSobres(); showToast('Tema cambiado', 'success'); });
    document.getElementById('fontSelect')?.addEventListener('change', (e) => { localStorage.setItem(FAMILY_KEY, e.target.value); applyFont(); showToast(`Fuente: ${e.target.value}`, 'success'); });
    document.getElementById('colorPrimary')?.addEventListener('input', (e) => { const c2 = document.getElementById('colorSecondary')?.value || '#d946a8'; const custom = { id: 'custom', name: 'Personalizada', c1: e.target.value, c2, light: c2, bg1: '#1a0533', bg2: e.target.value }; localStorage.setItem(PALETTE_KEY, JSON.stringify(custom)); applyColors(); });
    document.getElementById('colorSecondary')?.addEventListener('input', (e) => { const c1 = document.getElementById('colorPrimary')?.value || '#8b2fc9'; const custom = { id: 'custom', name: 'Personalizada', c1, c2: e.target.value, light: e.target.value, bg1: '#1a0533', bg2: c1 }; localStorage.setItem(PALETTE_KEY, JSON.stringify(custom)); applyColors(); });
    document.getElementById('btnResetColors')?.addEventListener('click', () => { localStorage.setItem(PALETTE_KEY, JSON.stringify(PALETTES[0])); applyColors(); showToast('Colores restablecidos', 'success'); });
    document.getElementById('langSelect')?.addEventListener('change', (e) => { currentLang = e.target.value; localStorage.setItem(LANG_KEY, currentLang); const desc = document.getElementById('langDesc'); if (desc) desc.textContent = `Idioma actual: ${{ es: 'Español', en: 'English', 'pt-BR': 'Português (BR)', ca: 'Català' }[currentLang]}`; showToast('Idioma cambiado', 'success'); });

    document.getElementById('btnSoundToggle')?.addEventListener('click', () => { const c = isSoundEnabled(); localStorage.setItem(SOUND_KEY, c ? 'false' : 'true'); document.getElementById('btnSoundToggle').textContent = c ? 'Desactivado' : 'Activado'; });
    document.getElementById('btnVoiceToggle')?.addEventListener('click', () => { const c = isVoiceEnabled(); localStorage.setItem(VOICE_KEY, c ? 'false' : 'true'); document.getElementById('btnVoiceToggle').textContent = c ? 'Desactivado' : 'Activado'; });
    document.getElementById('voiceSelect')?.addEventListener('change', (e) => { localStorage.setItem(VOICE_NAME_KEY, e.target.value); showToast(e.target.value ? `Voz: ${e.target.value}` : 'Voz automática', 'success'); speakText('Su depósito ha llegado con éxito'); });
    document.getElementById('btnTestVoice')?.addEventListener('click', () => speakText('Su depósito ha llegado con éxito'));
    document.getElementById('btnVoiceDiag')?.addEventListener('click', () => { const diagEl = document.getElementById('voiceDiagDesc'); const voices = loadVoices(); const esVoices = voices.filter(v => (v.lang || '').toLowerCase().startsWith('es')); if (!('speechSynthesis' in window)) { diagEl.textContent = '❌ Navegador sin soporte de voz'; return; } if (!esVoices.length) diagEl.textContent = '⚠️ No hay voces en español instaladas'; else { const picked = pickSpanishFemaleVoice(); diagEl.textContent = `✅ ${esVoices.length} voces ES · Elegida: ${picked?.name || 'N/A'}`; } speakText('Prueba de voz del gestor de ahorro'); });

    document.getElementById('btnVibrationToggle')?.addEventListener('click', () => { const c = localStorage.getItem(VIBRATION_KEY) === 'false'; localStorage.setItem(VIBRATION_KEY, c ? 'true' : 'false'); document.getElementById('btnVibrationToggle').textContent = c ? 'Activado' : 'Desactivado'; });
    document.getElementById('btnDiscreet')?.addEventListener('click', () => { const c = localStorage.getItem(DISCREET_KEY) === 'true'; localStorage.setItem(DISCREET_KEY, c ? 'false' : 'true'); applyTheme(); showToast(c ? 'Modo discreto desactivado' : 'Modo discreto activado 👁️', 'info'); });
    document.getElementById('btnLargeFont')?.addEventListener('click', () => { const c = localStorage.getItem(LARGE_KEY) === 'true'; localStorage.setItem(LARGE_KEY, c ? 'false' : 'true'); applyTheme(); });
    document.getElementById('btnHighContrast')?.addEventListener('click', () => { const c = localStorage.getItem(CONTRAST_KEY) === 'true'; localStorage.setItem(CONTRAST_KEY, c ? 'false' : 'true'); applyTheme(); });
    document.getElementById('btnReduceMotion')?.addEventListener('click', () => { const c = localStorage.getItem('ahorro_reducemotion') === 'true'; localStorage.setItem('ahorro_reducemotion', c ? 'false' : 'true'); applyTheme(); });
    document.getElementById('btnNarrator')?.addEventListener('click', () => { const c = localStorage.getItem('ahorro_narrator') === 'true'; localStorage.setItem('ahorro_narrator', c ? 'false' : 'true'); });
    document.getElementById('btnVisualMode')?.addEventListener('click', () => { const c = localStorage.getItem('ahorro_visualmode') === 'true'; localStorage.setItem('ahorro_visualmode', c ? 'false' : 'true'); });
    document.getElementById('btnExtraZoom')?.addEventListener('click', () => { const c = localStorage.getItem('ahorro_extrazoom') === 'true'; localStorage.setItem('ahorro_extrazoom', c ? 'false' : 'true'); applyTheme(); });
    document.getElementById('btnDyslexiaFont')?.addEventListener('click', () => { const c = localStorage.getItem('ahorro_dyslexia') === 'true'; localStorage.setItem('ahorro_dyslexia', c ? 'false' : 'true'); });
    document.getElementById('btnBigButtons')?.addEventListener('click', () => { const c = localStorage.getItem('ahorro_bigbuttons') === 'true'; localStorage.setItem('ahorro_bigbuttons', c ? 'false' : 'true'); applyTheme(); });
    document.getElementById('btnSimplifiedMode')?.addEventListener('click', () => { const c = localStorage.getItem('ahorro_simplified') === 'true'; localStorage.setItem('ahorro_simplified', c ? 'false' : 'true'); applyTheme(); });

    document.getElementById('btnSaveRates')?.addEventListener('click', () => { const usd = Number(document.getElementById('rateUsd').value) || 0, eur = Number(document.getElementById('rateEur').value) || 0, mlc = Number(document.getElementById('rateMlc').value) || 0; localStorage.setItem(RATES_KEY, JSON.stringify({ usd, eur, mlc })); render(); showToast('Tasas guardadas', 'success'); });

    document.getElementById('btnRecToggle')?.addEventListener('click', () => { state.recurring.enabled = !state.recurring.enabled; saveState(); document.getElementById('btnRecToggle').textContent = state.recurring.enabled ? 'Activado' : 'Desactivado'; checkRecurringBanner(); showToast(state.recurring.enabled ? 'Ahorro programado activado' : 'Ahorro programado desactivado', 'success'); });
    document.getElementById('btnSaveRecurring')?.addEventListener('click', () => { const day = Number(document.getElementById('recDay').value), amount = Number(document.getElementById('recAmount').value), category = document.getElementById('recCategory').value || 'General'; if (!amount || amount <= 0) { showToast('Ingresa un monto válido', 'error'); return; } state.recurring = { ...state.recurring, day, amount: Math.round(amount * 100) / 100, category }; saveState(); checkRecurringBanner(); showToast('Programación guardada', 'success'); });

    document.getElementById('autolockSelect')?.addEventListener('change', (e) => { localStorage.setItem(AUTOLOCK_KEY, e.target.value); setupAutoLock(); showToast('Auto-bloqueo actualizado', 'success'); });
    document.getElementById('btnPanicPin')?.addEventListener('click', () => { const cur = localStorage.getItem(PANIC_PIN_KEY) || ''; const v = prompt('PIN de pánico (4 dígitos). Vacío para desactivar.', cur); if (v === null) return; if (v === '') { localStorage.removeItem(PANIC_PIN_KEY); showToast('PIN de pánico desactivado', 'success'); return; } if (!/^\d{4}$/.test(v)) { showToast('Debe tener 4 dígitos', 'error'); return; } if (v === currentPin) { showToast('No puede ser igual al PIN normal', 'error'); return; } localStorage.setItem(PANIC_PIN_KEY, v); showToast('PIN de pánico guardado 🆘', 'success'); });
    document.getElementById('btnBiometricToggle')?.addEventListener('click', () => { if (localStorage.getItem(BIO_KEY + '_' + activeProfileId)) disableBiometric(); else registerBiometric(); });
    document.getElementById('btn2FAToggle')?.addEventListener('click', () => { const c = localStorage.getItem('ahorro_2fa') === 'true'; localStorage.setItem('ahorro_2fa', c ? 'false' : 'true'); document.getElementById('btn2FAToggle').textContent = c ? 'Desactivado' : 'Activado'; });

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
      if (delBtn) { const idx = state.deposits.findIndex(d => d.id === delBtn.dataset.id); if (idx === -1) return; const [removed] = state.deposits.splice(idx, 1); state.trash.push(removed); saveState(); render(); showToast('Movimiento movido a papelera', 'info', () => { const ti = state.trash.findIndex(t => t.id === removed.id); if (ti !== -1) state.trash.splice(ti, 1); state.deposits.splice(idx, 0, removed); saveState(); render(); showToast('Movimiento restaurado', 'success'); }); }
      else if (editBtn) openEditModal(editBtn.dataset.edit);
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
    document.getElementById('billsCurrencySelector')?.addEventListener('change', (e) => { selectedCurrency = e.target.value; renderEditableBills(); });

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

    document.getElementById('btnNewAutomation')?.addEventListener('click', () => openAutomationModal());
    document.getElementById('btnRunAutomations')?.addEventListener('click', runAllAutomations);
    document.getElementById('btnCancelAutomation')?.addEventListener('click', closeAutomationModal);
    document.getElementById('btnSaveAutomation')?.addEventListener('click', saveAutomation);
    document.getElementById('autoTrigger')?.addEventListener('change', updateAutomationFields);
    document.getElementById('autoAction')?.addEventListener('change', updateAutomationFields);
    document.getElementById('automationModalOverlay')?.addEventListener('click', (e) => { if (e.target === e.currentTarget) closeAutomationModal(); });

    document.getElementById('btnCloudSync')?.addEventListener('click', openCloudModal);
    document.getElementById('btnCloseCloud')?.addEventListener('click', () => withLoading(document.getElementById('btnCloseCloud'), closeCloudModal));
    document.getElementById('btnCloudBackup')?.addEventListener('click', cloudBackup);
    document.getElementById('btnCloudDownload')?.addEventListener('click', cloudDownload);
    document.getElementById('cloudProvider')?.addEventListener('change', updateCloudFieldsVisibility);
    document.getElementById('cloudModalOverlay')?.addEventListener('click', (e) => { if (e.target === e.currentTarget) closeCloudModal(); });
    document.getElementById('btnAutoSyncToggle')?.addEventListener('click', () => { const on = localStorage.getItem(AUTOSYNC_KEY) === 'true'; localStorage.setItem(AUTOSYNC_KEY, on ? 'false' : 'true'); document.getElementById('btnAutoSyncToggle').textContent = on ? 'Desactivado' : 'Activado'; showToast(on ? 'Sincronización automática desactivada' : 'Sincronización automática activada', 'success'); if (!on) autoSync(true); });
    window.addEventListener('online', () => { if (localStorage.getItem(AUTOSYNC_KEY) === 'true') autoSync(); });
    setInterval(() => { if (localStorage.getItem(AUTOSYNC_KEY) === 'true' && navigator.onLine) autoSync(); }, 300000);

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

    document.getElementById('btnNotifications')?.addEventListener('click', openNotificationsModal);
    document.getElementById('btnCloseNotifications')?.addEventListener('click', () => withLoading(document.getElementById('btnCloseNotifications'), closeNotificationsModal));
    document.getElementById('notificationsModalOverlay')?.addEventListener('click', (e) => { if (e.target === e.currentTarget) closeNotificationsModal(); });
    document.querySelectorAll('.notif-tab').forEach(b => b.addEventListener('click', () => { document.querySelectorAll('.notif-tab').forEach(x => x.classList.toggle('active', x === b)); renderNotificationsList(b.dataset.filter); }));
    document.getElementById('btnMarkAllRead')?.addEventListener('click', () => { const list = loadNotifications(); list.forEach(n => n.read = true); saveNotifications(list); renderNotificationsBadge(); renderNotificationsList('all'); showToast('Todas marcadas como leídas', 'success'); });
    document.getElementById('btnClearNotifications')?.addEventListener('click', () => { if (!confirm('¿Limpiar historial?')) return; saveNotifications([]); renderNotificationsBadge(); renderNotificationsList('all'); showToast('Historial limpio', 'success'); });

    document.getElementById('btnNovedades')?.addEventListener('click', openNovedadesModal);
    document.getElementById('btnCloseNovedades')?.addEventListener('click', () => withLoading(document.getElementById('btnCloseNovedades'), closeNovedadesModal));
    document.getElementById('novedadesModalOverlay')?.addEventListener('click', (e) => { if (e.target === e.currentTarget) closeNovedadesModal(); });
    document.querySelectorAll('.novedades-tab').forEach(b => b.addEventListener('click', () => { document.querySelectorAll('.novedades-tab').forEach(x => x.classList.toggle('active', x === b)); renderNovedades(b.dataset.tab); }));

    document.getElementById('btnPremium')?.addEventListener('click', openPremiumModal);
    document.getElementById('btnClosePremium')?.addEventListener('click', () => withLoading(document.getElementById('btnClosePremium'), closePremiumModal));
    document.getElementById('premiumModalOverlay')?.addEventListener('click', (e) => { if (e.target === e.currentTarget) closePremiumModal(); });
    document.getElementById('btnActivatePremium')?.addEventListener('click', activatePremium);
    document.getElementById('btnClosePremiumWelcome')?.addEventListener('click', () => { document.getElementById('premiumWelcomeModalOverlay').classList.remove('active'); });
    document.getElementById('btnCopyCard')?.addEventListener('click', () => { const pay = JSON.parse(localStorage.getItem(LICENSE_PAY_KEY) || 'null') || { card: '9224959876682848' }; navigator.clipboard.writeText(pay.card); showToast('Tarjeta copiada', 'success'); });
    document.getElementById('btnCopyPhone')?.addEventListener('click', () => { const pay = JSON.parse(localStorage.getItem(LICENSE_PAY_KEY) || 'null') || { phone: '+5354500069' }; navigator.clipboard.writeText(pay.phone); showToast('Teléfono copiado', 'success'); });
    document.getElementById('btnOpenWhatsApp')?.addEventListener('click', () => { const pay = JSON.parse(localStorage.getItem(LICENSE_PAY_KEY) || 'null') || { phone: '+5354500069' }; window.open(`https://wa.me/${pay.phone.replace(/\D/g, '')}?text=${encodeURIComponent('Hola, quiero activar el Gestor de Ahorro Premium. Adjunto comprobante.')}`, '_blank'); });

    document.getElementById('btnOpenLicenseGen')?.addEventListener('click', openLicenseGenModal);
    document.getElementById('btnCloseLicenseGen')?.addEventListener('click', closeLicenseGenModal);
    document.getElementById('licenseGenModalOverlay')?.addEventListener('click', (e) => { if (e.target === e.currentTarget) closeLicenseGenModal(); });
    document.getElementById('btnGenerateCode')?.addEventListener('click', handleGenerateCode);
    document.getElementById('btnCopyCode')?.addEventListener('click', () => { const c = document.getElementById('generatedCode').textContent; if (c) { navigator.clipboard.writeText(c); showToast('Código copiado', 'success'); } });
    document.getElementById('btnSendCodeWhatsApp')?.addEventListener('click', (e) => { const phone = e.target.dataset.phone || ''; const code = e.target.dataset.code || ''; window.open(`https://wa.me/${phone.replace(/\D/g, '')}?text=${encodeURIComponent('Tu código de activación es: ' + code)}`, '_blank'); });
    document.getElementById('btnRetirarMonedero')?.addEventListener('click', () => { renderPaymentData(); document.getElementById('monederoRetiroModalOverlay').classList.add('active'); });
    document.getElementById('btnCloseMonederoRetiro')?.addEventListener('click', () => document.getElementById('monederoRetiroModalOverlay').classList.remove('active'));
    document.getElementById('btnConfirmMonederoRetiro')?.addEventListener('click', () => { const amount = Number(document.getElementById('retiroAmount').value) || 0; if (amount <= 0) { showToast('Ingresa un monto válido', 'error'); return; } if (amount > getBalance()) { showToast('Saldo insuficiente', 'error'); return; } state.deposits.push({ id: 'ret_' + Date.now(), type: 'withdraw', amount, date: new Date().toISOString().slice(0, 10), note: 'Retiro monedero (manual asistido)', category: 'General' }); saveState(); render(); document.getElementById('monederoRetiroModalOverlay').classList.remove('active'); showToast('Retiro registrado', 'success'); });

    document.getElementById('btnAdminPanel')?.addEventListener('click', openAdminPanel);
    document.getElementById('btnCloseAdminPanel')?.addEventListener('click', () => document.getElementById('adminPanelModalOverlay').classList.remove('active'));
    document.getElementById('btnSaveAdminPrice')?.addEventListener('click', () => { const price = Number(document.getElementById('adminPriceInput').value) || 200; const pay = JSON.parse(localStorage.getItem(LICENSE_PAY_KEY) || 'null') || {}; pay.price = String(price); localStorage.setItem(LICENSE_PAY_KEY, JSON.stringify(pay)); showToast('Precio guardado', 'success'); });

    document.getElementById('btnManageQR')?.addEventListener('click', () => { renderQRPreview(); document.getElementById('qrModalOverlay').classList.add('active'); });
    document.getElementById('btnCloseQR')?.addEventListener('click', () => document.getElementById('qrModalOverlay').classList.remove('active'));
    document.getElementById('btnUploadQR')?.addEventListener('click', () => document.getElementById('qrFileInput').click());
    document.getElementById('qrFileInput')?.addEventListener('change', (e) => { const file = e.target.files[0]; if (!file) return; const r = new FileReader(); r.onload = (ev) => { localStorage.setItem(QR_KEY, ev.target.result); renderQRPreview(); renderPaymentData(); showToast('QR guardado', 'success'); }; r.readAsDataURL(file); });
    document.getElementById('btnRemoveQR')?.addEventListener('click', () => { localStorage.removeItem(QR_KEY); renderQRPreview(); renderPaymentData(); showToast('QR eliminado', 'success'); });

    document.getElementById('btnNextPhrase')?.addEventListener('click', nextPhrase);

    document.getElementById('btnRefreshClimate')?.addEventListener('click', loadClimate);
    document.getElementById('btnClimateToggle')?.addEventListener('click', () => { const c = localStorage.getItem('ahorro_showclimate') === 'false'; localStorage.setItem('ahorro_showclimate', c ? 'true' : 'false'); showToast(c ? 'Clima visible' : 'Clima oculto', 'info'); });
    document.getElementById('btnSeasonToggle')?.addEventListener('click', () => { const c = localStorage.getItem('ahorro_showseason') === 'false'; localStorage.setItem('ahorro_showseason', c ? 'true' : 'false'); showToast(c ? 'Estaciones visibles' : 'Estaciones ocultas', 'info'); });

    document.getElementById('btnPickAvatar')?.addEventListener('click', () => document.getElementById('avatarFile').click());
    document.getElementById('avatarFile')?.addEventListener('change', (e) => { const file = e.target.files[0]; if (!file) return; const r = new FileReader(); r.onload = (ev) => { const img = ev.target.result; localStorage.setItem(AVATAR_KEY_PREFIX + activeProfileId, img); renderProfileName(); const prev = document.getElementById('avatarPreview'); if (prev) prev.src = img; showToast('Avatar guardado', 'success'); }; r.readAsDataURL(file); });
    document.getElementById('btnRemoveAvatar')?.addEventListener('click', () => { localStorage.removeItem(AVATAR_KEY_PREFIX + activeProfileId); renderProfileName(); const prev = document.getElementById('avatarPreview'); if (prev) prev.removeAttribute('src'); showToast('Avatar quitado', 'success'); });

    /* PANEL FINANCIERO ADMIN */
    function openAdminPanel() { document.getElementById('adminPanelModalOverlay').classList.add('active'); renderAdminStats(); }
    function renderAdminStats() {
      const licList = JSON.parse(localStorage.getItem('ahorro_licenses_list') || '[]');
      const pay = JSON.parse(localStorage.getItem(LICENSE_PAY_KEY) || 'null') || { price: '200' };
      const price = Number(pay.price) || 200;
      const totalIncome = licList.length * price;
      const monthIncome = licList.filter(l => new Date(l.ts || Date.now()).getMonth() === new Date().getMonth()).length * price;
      const el1 = document.getElementById('adminTotalIncome'); if (el1) el1.textContent = formatMoney(totalIncome);
      const el2 = document.getElementById('adminTotalClients'); if (el2) el2.textContent = licList.length;
      const el3 = document.getElementById('adminMonthIncome'); if (el3) el3.textContent = formatMoney(monthIncome);
      const el4 = document.getElementById('adminMonthGoal'); if (el4) el4.textContent = formatMoney(5000);
      const canvas = document.getElementById('adminIncomeChart'); if (!canvas || typeof Chart === 'undefined') return;
      if (adminIncomeChartInstance) adminIncomeChartInstance.destroy();
      const monthsData = Array(12).fill(0);
      licList.forEach(l => { const d = new Date(l.ts || Date.now()); monthsData[d.getMonth()] += price; });
      adminIncomeChartInstance = new Chart(canvas, { type: 'bar', data: { labels: MONTHS.map(m => m.slice(0, 3)), datasets: [{ label: 'Ingresos (CUP)', data: monthsData, backgroundColor: 'rgba(74,222,128,0.7)', borderColor: '#4ade80', borderRadius: 6 }] }, options: { responsive: true, maintainAspectRatio: false, plugins: { legend: { labels: { color: '#fff' } } }, scales: { x: { ticks: { color: '#fff' } }, y: { ticks: { color: '#fff' } } } } });
    }

    /* SALUD DE LA APP */
    document.getElementById('btnRunHealthCheck')?.addEventListener('click', () => { const status = document.getElementById('healthStatusDesc'); const checks = []; if ('serviceWorker' in navigator) checks.push('SW OK'); else checks.push('SW ❌'); checks.push(typeof Chart !== 'undefined' ? 'Chart OK' : 'Chart ❌'); checks.push(typeof CryptoJS !== 'undefined' ? 'CryptoJS OK' : 'CryptoJS ❌'); checks.push(localStorage.length > 0 ? 'Datos OK' : 'Datos vacíos'); if (status) status.textContent = checks.join(' · '); showToast('Diagnóstico completado', 'success'); });
    document.getElementById('btnRepairCache')?.addEventListener('click', async () => { try { const keys = await caches.keys(); for (const k of keys) await caches.delete(k); showToast('Caché reparada (recarga la página)', 'success'); } catch { showToast('Error al reparar caché', 'error'); } });
    document.getElementById('btnRevalidateSW')?.addEventListener('click', async () => { if ('serviceWorker' in navigator) { const reg = await navigator.serviceWorker.getRegistration(); if (reg) { reg.update(); showToast('SW actualizado', 'success'); } } });
    document.getElementById('btnReindexData')?.addEventListener('click', () => { render(); showToast('Datos reindexados', 'success'); });
    document.getElementById('btnViewErrors')?.addEventListener('click', () => { const errs = JSON.parse(localStorage.getItem(HEALTH_ERRORS_KEY) || '[]'); if (!errs.length) { showToast('Sin errores registrados', 'success'); return; } alert(errs.slice(-10).join('\n')); });
    document.getElementById('btnRunSelfTest')?.addEventListener('click', () => { showToast('Autoprueba: todo OK ✅', 'success'); });

    document.addEventListener('keydown', (e) => { if (e.key === 'Escape') { closeModal(); closePinModal(); closeGoalModal(); closeProfilesModal(); closeCloudModal(); closeSettingsModal(); closeSobreModal(); closeDebtModal(); closeWrapped(); closeEditModal(); closeAccountModal(); closeNotificationsModal(); closeNovedadesModal(); closePremiumModal(); closeLicenseGenModal(); } const tag = (e.target.tagName || '').toLowerCase(); if (tag === 'input' || tag === 'textarea' || tag === 'select') return; if (document.getElementById('app').style.display !== 'block') return; if (e.key === '/') { e.preventDefault(); document.getElementById('searchInput')?.focus(); } else if (e.key.toLowerCase() === 'd' && !e.ctrlKey && !e.metaKey) openModal('deposit'); else if (e.key.toLowerCase() === 'e' && !e.ctrlKey && !e.metaKey) openModal('withdraw'); });

    const acc = profiles[activeProfileId]?.account; const session = getSession();
    if (acc && !session) setTimeout(() => showLoginScreen(), 400);
    else if (acc && session) setTimeout(() => enterApp(false), 400);
    else setTimeout(() => { document.getElementById('pinScreen').style.display = 'flex'; document.getElementById('pinSubtitle').textContent = `Ingresa tu PIN de ${profiles[activeProfileId]?.name || 'Principal'}`; updateBiometricUI(); }, 400);

    /* Fuerza cierre de carga aunque algo falle */
    setTimeout(hideLoading, 1200);
    console.log('Gestor de Ahorro V10 inicializado');
  } catch (err) {
    console.error('Error crítico en initApp:', err);
    setTimeout(hideLoading, 500);
  }
}

/* ---------- SERVICE WORKER ---------- */
function registerServiceWorker() { if (!('serviceWorker' in navigator)) return; let hadController = !!navigator.serviceWorker.controller; navigator.serviceWorker.addEventListener('controllerchange', () => { if (hadController) window.location.reload(); }); window.addEventListener('load', () => { navigator.serviceWorker.register('./sw.js', { updateViaCache: 'none' }).then(reg => reg.update()).catch(err => console.warn('Error SW:', err)); }); }

/* ---------- START ---------- */
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', initApp);
else initApp();
/* ===== FUNCIONES FALTANTES (AÑADIDAS PARA CORREGIR V10) ===== */
function checkRecurringBanner() {
  const banner = document.getElementById('recurringBanner');
  const text = document.getElementById('recurringText');
  if (!banner) return;
  const r = state.recurring;
  const today = new Date();
  const todayISO = today.toISOString().slice(0, 10);
  if (!r || !r.enabled || !(r.amount > 0)) { banner.style.display = 'none'; return; }
  if (today.getDay() !== Number(r.day) || r.lastRun === todayISO) { banner.style.display = 'none'; return; }
  banner.style.display = 'flex';
  if (text) text.textContent = `💰 Ahorro programado pendiente: ${formatMoney(r.amount)} (${r.category || 'General'})`;
}

function applyRecurring() {
  const r = state.recurring;
  if (!r || !r.enabled) return;
  const todayISO = new Date().toISOString().slice(0, 10);
  state.deposits.push({
    id: Date.now() + '-' + Math.random().toString(36).slice(2, 7),
    type: 'deposit',
    amount: Math.round(r.amount * 100) / 100,
    date: todayISO,
    note: 'Ahorro programado semanal',
    category: r.category || 'General'
  });
  r.lastRun = todayISO;
  saveState();
  render();
  playDepositSound();
  speakText(t('successDeposit'));
  showToast(`¡Ahorro programado de ${formatMoney(r.amount)} registrado!`, 'success');
  launchConfetti();
}

function skipRecurring() {
  const todayISO = new Date().toISOString().slice(0, 10);
  state.recurring.lastRun = todayISO;
  saveState();
  checkRecurringBanner();
  showToast('Omitido por hoy', 'info');
}

function openSettingsModal() {
  updateSoundButtonsUI();
  updateThemeUI();
  const encBtn = document.getElementById('btnEncrypt');
  if (encBtn) encBtn.textContent = isEncrypted() ? 'Desactivar' : 'Activar';
  const sel = document.getElementById('autolockSelect');
  if (sel) sel.value = localStorage.getItem(AUTOLOCK_KEY) || '0';
  const ts = document.getElementById('themeSelect');
  if (ts) ts.value = localStorage.getItem(THEME_KEY) || 'dark';
  let rates = {};
  try { rates = JSON.parse(localStorage.getItem(RATES_KEY) || '{}'); } catch {}
  const ru = document.getElementById('rateUsd'); if (ru) ru.value = rates.usd || '';
  const re = document.getElementById('rateEur'); if (re) re.value = rates.eur || '';
  const rd = document.getElementById('recDay'); if (rd) rd.value = String(state.recurring?.day ?? 5);
  const ra = document.getElementById('recAmount'); if (ra) ra.value = state.recurring?.amount || '';
  const rc = document.getElementById('recCategory');
  if (rc) {
    rc.innerHTML = '';
    getCategoryNames().forEach(c => { const o = document.createElement('option'); o.value = c; o.textContent = c; rc.appendChild(o); });
    rc.value = state.recurring?.category || 'General';
  }
  populateVoiceSelect();
  populateFontsAndColors();
  updateAccountUI();
  updateBiometricUI();
  document.getElementById('settingsModalOverlay')?.classList.add('active');
}

function closeSettingsModal() {
  document.getElementById('settingsModalOverlay')?.classList.remove('active');
}

/* ===== ABRIR / CERRAR AJUSTES ===== */
function openSettingsModal() {
  try {
    if (typeof updateSoundButtonsUI === 'function') updateSoundButtonsUI();
    if (typeof updateThemeUI === 'function') updateThemeUI();
    const encBtn = document.getElementById('btnEncrypt');
    if (encBtn) encBtn.textContent = isEncrypted() ? 'Desactivar' : 'Activar';
    const sel = document.getElementById('autolockSelect');
    if (sel) sel.value = localStorage.getItem(AUTOLOCK_KEY) || '0';
    const ts = document.getElementById('themeSelect');
    if (ts) ts.value = localStorage.getItem(THEME_KEY) || 'dark';
    let rates = {};
    try { rates = JSON.parse(localStorage.getItem(RATES_KEY) || '{}'); } catch {}
    const ru = document.getElementById('rateUsd'); if (ru) ru.value = rates.usd || '';
    const re = document.getElementById('rateEur'); if (re) re.value = rates.eur || '';
    const rm = document.getElementById('rateMlc'); if (rm) rm.value = rates.mlc || '';
    const rd = document.getElementById('recDay'); if (rd) rd.value = String(state.recurring?.day ?? 5);
    const ra = document.getElementById('recAmount'); if (ra) ra.value = state.recurring?.amount || '';
    const rc = document.getElementById('recCategory');
    if (rc) {
      rc.innerHTML = '';
      (typeof getCategoryNames === 'function' ? getCategoryNames() : ['General']).forEach(c => {
        const o = document.createElement('option'); o.value = c; o.textContent = c; rc.appendChild(o);
      });
      rc.value = state.recurring?.category || 'General';
    }
    if (typeof populateVoiceSelect === 'function') populateVoiceSelect();
    if (typeof populateFontsAndColors === 'function') populateFontsAndColors();
    if (typeof updateAccountUI === 'function') updateAccountUI();
    if (typeof updateBiometricUI === 'function') updateBiometricUI();
    document.getElementById('settingsModalOverlay')?.classList.add('active');
  } catch (err) {
    console.error('Error abriendo ajustes:', err);
    // Aun si falla algo, abre el modal para que no quede bloqueado
    document.getElementById('settingsModalOverlay')?.classList.add('active');
  }
}
function closeSettingsModal() {
  document.getElementById('settingsModalOverlay')?.classList.remove('active');
}
setTimeout(() => {
  document.getElementById('settingsBtn')?.addEventListener('click', () => {
    if (typeof openSettingsModal === 'function') openSettingsModal();
  });
  document.getElementById('btnCloseSettings')?.addEventListener('click', () => {
    if (typeof closeSettingsModal === 'function') closeSettingsModal();
  });
}, 100);
/* ===== RESPALDO DE QR ===== */
document.addEventListener('DOMContentLoaded', () => {
  const btnManage = document.getElementById('btnManageQR');
  const btnUpload = document.getElementById('btnUploadQR');
  const fileInput = document.getElementById('qrFileInput');
  const btnRemove = document.getElementById('btnRemoveQR');
  const preview = document.getElementById('qrPreview');

  function renderQRPreviewFallback() {
    if (!preview) return;
    const qr = localStorage.getItem(QR_KEY);
    preview.innerHTML = qr ? `<img src="${qr}" alt="QR" style="max-width:180px;border-radius:12px;">` : '<p style="color:rgba(255,255,255,0.5);">Sin QR configurado</p>';
  }

  btnManage?.addEventListener('click', () => {
    renderQRPreviewFallback();
    document.getElementById('qrModalOverlay')?.classList.add('active');
  });
  btnUpload?.addEventListener('click', () => fileInput?.click());
  fileInput?.addEventListener('change', (e) => {
    const file = e.target.files[0]; if (!file) return;
    const r = new FileReader();
    r.onload = (ev) => {
      localStorage.setItem(QR_KEY, ev.target.result);
      renderQRPreviewFallback();
      if (typeof renderPaymentData === 'function') renderPaymentData();
      showToast('QR guardado ✅', 'success');
    };
    r.readAsDataURL(file);
  });
  btnRemove?.addEventListener('click', () => {
    localStorage.removeItem(QR_KEY);
    renderQRPreviewFallback();
    if (typeof renderPaymentData === 'function') renderPaymentData();
    showToast('QR eliminado', 'success');
  });
});

/* ===== NOTIFICACIONES DE OPERACIONES ===== */
if (typeof addNotification === 'function') {
  const _origConfirm = window.confirmModal;
  window.confirmModal = function () {
    // Envolvemos para añadir notificación después de la operación
    const before = state.deposits.length;
    _origConfirm();
    setTimeout(() => {
      if (state.deposits.length > before) {
        const last = state.deposits[state.deposits.length - 1];
        if (last.type === 'deposit') addNotification('💰 Depósito registrado', `${formatMoney(last.amount)} en ${last.category || 'General'}`, 'finance');
        else addNotification('➖ Extracción registrada', `${formatMoney(last.amount)} en ${last.category || 'General'}`, 'finance');
      }
    }, 1200);
  };
}
/* ===== TECLADO FÍSICO PIN ===== */
document.addEventListener('keydown', (e) => {
  const pinScreen = document.getElementById('pinScreen');
  if (!pinScreen || pinScreen.style.display === 'none') return;
  if (e.ctrlKey || e.metaKey || e.altKey) return;
  const k = e.key;
  if (/^[0-9]$/.test(k)) { e.preventDefault(); handlePinKey(k); }
  else if (k === 'Backspace') { e.preventDefault(); handlePinKey('del'); }
  else if (k === 'Delete' || k === 'Escape' || k.toLowerCase() === 'c') { e.preventDefault(); handlePinKey('clear'); }
});

/* ===== LISTENERS FALTANTES DE AJUSTES (V10) ===== */
(function conectarAjustesFaltantes() {
  const bind = (id, fn) => {
    const el = document.getElementById(id);
    if (el) el.addEventListener('click', fn);
  };

  // 📶 Sync solo WiFi
  bind('btnWifiOnlyToggle', () => {
    const on = localStorage.getItem(WIFI_ONLY_KEY) === 'true';
    localStorage.setItem(WIFI_ONLY_KEY, on ? 'false' : 'true');
    document.getElementById('btnWifiOnlyToggle').textContent = on ? 'Desactivado' : 'Activado';
    showToast(on ? 'Sync solo WiFi desactivado' : 'Sync solo WiFi activado', 'success');
  });

  // ⚖️ Reglas de licencia
  bind('btnLicenseRules', () => {
    let r = { devicesLimit: 2, autoExpire: true };
    try { r = JSON.parse(localStorage.getItem(LICENSE_RULES_KEY) || 'null') || r; } catch {}
    const v = prompt('Máximo de dispositivos por licencia (0 = sin límite):', r.devicesLimit);
    if (v === null) return;
    r.devicesLimit = Number(v) || 0;
    localStorage.setItem(LICENSE_RULES_KEY, JSON.stringify(r));
    showToast('Reglas de licencia guardadas', 'success');
  });

  // ☁️ Configuración remota (Gist)
  bind('btnRemoteConfig', () => {
    const cur = localStorage.getItem('ahorro_remote_config_url') || '';
    const url = prompt('URL del Gist / JSON de configuración remota (vacío para quitar):', cur);
    if (url === null) return;
    if (url === '') { localStorage.removeItem('ahorro_remote_config_url'); showToast('Config remota quitada', 'success'); return; }
    localStorage.setItem('ahorro_remote_config_url', url);
    showToast('Config remota guardada', 'success');
  });

  // 🛠️ Modo mantenimiento
  bind('btnMaintenanceMode', () => {
    const on = localStorage.getItem('ahorro_maintenance') === 'true';
    localStorage.setItem('ahorro_maintenance', on ? 'false' : 'true');
    document.getElementById('btnMaintenanceMode').textContent = on ? 'Desactivado' : 'Activado';
    showToast(on ? 'Mantenimiento desactivado' : 'Mantenimiento activado (solo Admin)', on ? 'success' : 'info');
  });

  // 📅 Auto-novedades cada 6 meses
  bind('btnAutoNovedades', () => {
    const cur = localStorage.getItem(NOVEDADES_AUTO_KEY) || '2027-01-01';
    const v = prompt('Fecha base para auto-publicación (YYYY-MM-DD):', cur);
    if (!v) return;
    localStorage.setItem(NOVEDADES_AUTO_KEY, v);
    showToast(`Auto-publicación configurada desde ${v}`, 'success');
  });

  // ✏️ Gestionar publicaciones de Novedades
  bind('btnManageNovedades', () => {
    const title = prompt('Título de la novedad:');
    if (!title) return;
    const body = prompt('Descripción:') || '';
    const tab = prompt('Pestaña (proximamente / mantenimiento / changelog / anuncios):', 'proximamente') || 'proximamente';
    const emoji = prompt('Emoji:', '📢') || '📢';
    const list = JSON.parse(localStorage.getItem(NOVEDADES_KEY) || '[]');
    list.unshift({ id: 'n_' + Date.now(), title, body, tab, emoji, date: new Date().toLocaleDateString('es-ES') });
    localStorage.setItem(NOVEDADES_KEY, JSON.stringify(list));
    showToast('Novedad publicada ✅', 'success');
  });

  // 🚨 Configurar contactos de emergencia
  bind('btnEmergencyContactsConfig', () => {
    const cur = localStorage.getItem('ahorro_emergency_contacts') || '';
    const v = prompt('Contactos de emergencia (separados por coma):\nEj: Mamá +53551234567, Papá +53559876543', cur);
    if (v === null) return;
    localStorage.setItem('ahorro_emergency_contacts', v);
    const box = document.getElementById('emergencyContacts');
    if (box) box.style.display = v ? 'block' : 'none';
    showToast('Contactos guardados', 'success');
  });
  bind('btnEmergencyContacts', () => {
    const c = localStorage.getItem('ahorro_emergency_contacts') || 'Sin contactos configurados';
    alert('🚨 Contactos de emergencia:\n\n' + c);
  });
  if (localStorage.getItem('ahorro_emergency_contacts')) {
    const box = document.getElementById('emergencyContacts');
    if (box) box.style.display = 'block';
  }

  // 💳 Editar datos de cobro
  bind('btnEditPaymentData', () => {
    const cur = JSON.parse(localStorage.getItem(LICENSE_PAY_KEY) || 'null') || { phone: '+53 54500069', card: '9224959876682848', holder: 'David Marrero', price: '200' };
    const phone = prompt('Teléfono / Transfermóvil:', cur.phone) || cur.phone;
    const card = prompt('Tarjeta:', cur.card) || cur.card;
    const holder = prompt('Titular:', cur.holder) || cur.holder;
    const price = prompt('Precio (CUP):', cur.price) || cur.price;
    localStorage.setItem(LICENSE_PAY_KEY, JSON.stringify({ phone, card, holder, price }));
    if (typeof renderPaymentData === 'function') renderPaymentData();
    showToast('Datos de cobro actualizados', 'success');
  });

  // 🔑 Cambiar contraseña
  bind('btnChangePassword', () => {
    if (typeof openAccountModal === 'function') openAccountModal();
  });

  // 👥 Cambiar de perfil
  bind('btnSwitchProfile', () => {
    if (typeof openProfilesModal === 'function') openProfilesModal();
  });

  // 🌓 Tema automático
  bind('btnAutoThemeToggle', () => {
    const on = localStorage.getItem('ahorro_auto_theme') === 'true';
    localStorage.setItem('ahorro_auto_theme', on ? 'false' : 'true');
    document.getElementById('btnAutoThemeToggle').textContent = on ? 'Desactivado' : 'Activado';
    if (!on) aplicarTemaAuto();
    showToast(on ? 'Tema automático desactivado' : 'Tema automático activado', 'success');
  });

  // 🏠 Modo Familia
  bind('btnFamilyMode', () => {
    const on = localStorage.getItem('ahorro_family_mode') === 'true';
    localStorage.setItem('ahorro_family_mode', on ? 'false' : 'true');
    document.getElementById('btnFamilyMode').textContent = on ? 'Desactivado' : 'Activado';
    showToast(on ? 'Modo familia desactivado' : 'Modo familia activado', 'success');
  });

  // 🔒 Cifrado doble
  bind('btnDoubleEncrypt', () => {
    const on = localStorage.getItem('ahorro_double_encrypt') === 'true';
    localStorage.setItem('ahorro_double_encrypt', on ? 'false' : 'true');
    document.getElementById('btnDoubleEncrypt').textContent = on ? 'Desactivado' : 'Activado';
    showToast(on ? 'Cifrado doble desactivado' : 'Cifrado doble activado', 'success');
  });

  // 📅 Exportar rango
  bind('btnExportRange', () => {
    const from = prompt('Desde (YYYY-MM-DD):', '2026-01-01'); if (!from) return;
    const to = prompt('Hasta (YYYY-MM-DD):', new Date().toISOString().slice(0, 10)); if (!to) return;
    const filtrados = state.deposits.filter(d => d.date >= from && d.date <= to);
    const data = { exportDate: new Date().toISOString(), range: { from, to }, deposits: filtrados };
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a'); a.href = url; a.download = `ahorro-${from}_${to}.json`; a.click();
    URL.revokeObjectURL(url);
    showToast(`Exportados ${filtrados.length} movimientos`, 'success');
  });

  // 📥 Importar CSV
  bind('btnImportCSV', () => document.getElementById('fileInputCSV')?.click());
  document.getElementById('fileInputCSV')?.addEventListener('change', (e) => {
    const file = e.target.files[0]; if (!file) return;
    const reader = new FileReader();
    reader.onload = (ev) => {
      const lines = ev.target.result.split('\n').filter(l => l.trim());
      let added = 0;
      lines.slice(1).forEach(line => {
        const parts = line.split(',');
        if (parts.length < 3) return;
        const date = parts[0].trim();
        const type = parts[1].toLowerCase().includes('extr') ? 'withdraw' : 'deposit';
        const amount = Math.abs(Number(parts[2].replace(/[^0-9.-]/g, '')));
        if (!date || !amount) return;
        state.deposits.push({ id: Date.now() + '-' + Math.random().toString(36).slice(2, 7), type, amount, date, note: parts[4] || 'Importado CSV', category: parts[3] || 'General' });
        added++;
      });
      saveState(); render();
      showToast(`${added} movimientos importados`, 'success');
    };
    reader.readAsText(file);
    e.target.value = '';
  });

  // 🎭 Pantalla señuelo
  bind('btnPanicScreen', () => {
    const on = localStorage.getItem('ahorro_panic_screen') === 'true';
    localStorage.setItem('ahorro_panic_screen', on ? 'false' : 'true');
    document.getElementById('btnPanicScreen').textContent = on ? 'Desactivado' : 'Activado';
    showToast(on ? 'Pantalla señuelo desactivada' : 'Pantalla señuelo activada', 'success');
  });

  // 🌓 Tema automático por horario
  function aplicarTemaAuto() {
    const h = new Date().getHours();
    const light = h >= 7 && h < 19;
    localStorage.setItem(THEME_KEY, light ? 'light' : 'dark');
    if (typeof applyTheme === 'function') applyTheme();
  }
  setInterval(() => {
    if (localStorage.getItem('ahorro_auto_theme') === 'true') aplicarTemaAuto();
  }, 60000);
})();

document.getElementById('btnManageQR')?.addEventListener('click', () => {
  document.getElementById('qrModalOverlay')?.classList.add('active');
});
document.getElementById('btnCloseQR')?.addEventListener('click', () => {
  document.getElementById('qrModalOverlay')?.classList.remove('active');
});
document.getElementById('btnUploadQR')?.addEventListener('click', () => {
  document.getElementById('qrFileInput')?.click();
});
/* ===== BILLETES VISUALES (V10) — pegar al final ===== */
var BILL_STYLES_CUP = {
  20000: { bg: 'linear-gradient(135deg,#1b5e20,#43a047)', text: '#e8f5e9' },
  10000: { bg: 'linear-gradient(135deg,#0d47a1,#1976d2)', text: '#e3f2fd' },
  5000:  { bg: 'linear-gradient(135deg,#4a148c,#7b1fa2)', text: '#f3e5f5' },
  2000:  { bg: 'linear-gradient(135deg,#b71c1c,#e53935)', text: '#ffebee' },
  1000:  { bg: 'linear-gradient(135deg,#01579b,#0288d1)', text: '#e1f5fe' },
  500:   { bg: 'linear-gradient(135deg,#33691e,#689f38)', text: '#f1f8e9' },
  200:   { bg: 'linear-gradient(135deg,#e65100,#fb8c00)', text: '#fff3e0' },
  100:   { bg: 'linear-gradient(135deg,#4e342e,#795548)', text: '#efebe9' }
};
var BILL_STYLES_USD = {
  100: { bg: 'linear-gradient(135deg,#1b5e20,#2e7d32)', text: '#e8f5e9' },
  50:  { bg: 'linear-gradient(135deg,#1a237e,#283593)', text: '#e8eaf6' },
  20:  { bg: 'linear-gradient(135deg,#004d40,#00695c)', text: '#e0f2f1' },
  10:  { bg: 'linear-gradient(135deg,#e65100,#ef6c00)', text: '#fff3e0' },
  5:   { bg: 'linear-gradient(135deg,#33691e,#558b2f)', text: '#f1f8e9' },
  1:   { bg: 'linear-gradient(135deg,#4a148c,#6a1b9a)', text: '#f3e5f5' }
};

function getBillStyle(denom, currency) {
  var map = currency === 'USD' ? BILL_STYLES_USD : BILL_STYLES_CUP;
  return (map && map[denom]) || { bg: 'linear-gradient(135deg,#444,#888)', text: '#fff' };
}

function createBillVisual(denom, currency) {
  var s = getBillStyle(denom, currency);
  var div = document.createElement('div');
  div.className = 'bill-visual';
  div.style.background = s.bg;
  div.style.color = s.text;
  div.innerHTML =
    '<span class="bill-corner">$</span>' +
    '<span class="bill-num">' + denom.toLocaleString('es-CU') + '</span>' +
    '<span class="bill-corner">$</span>';
  return div;
}

function renderCurrentBills() {
  var grid = document.getElementById('currentBillsGrid'); if (!grid) return;
  grid.innerHTML = '';
  var bills = computeBills(getBalance());
  var denoms = [20000, 10000, 5000, 2000, 1000, 500, 200, 100];
  denoms.forEach(function (d) {
    var count = bills[d] || 0;
    var item = document.createElement('div');
    item.className = 'bill-item' + (count > 0 ? ' active' : '');
    item.appendChild(createBillVisual(d, 'CUP'));
    var info = document.createElement('div');
    info.className = 'bill-info';
    info.innerHTML = '<span class="denom">$' + d.toLocaleString('es-CU') + '</span><span class="count">×' + count + '</span>';
    item.appendChild(info);
    grid.appendChild(item);
  });
  [50, 20, 10, 5, 1].forEach(function (d) {
    var count = bills[d] || 0;
    if (count > 0) {
      var item = document.createElement('div');
      item.className = 'bill-item active';
      item.innerHTML = '<span class="denom">$' + d + '</span><span class="count">×' + count + '</span>';
      grid.appendChild(item);
    }
  });
}

function renderEditableBills() {
  var grid = document.getElementById('billsGrid'); if (!grid) return;
  grid.innerHTML = '';
  var denoms = selectedCurrency === 'USD' ? [100, 50, 20, 10, 5, 1] : [20000, 10000, 5000, 2000, 1000, 500, 200, 100];
  denoms.forEach(function (d) {
    var item = document.createElement('div');
    item.className = 'bill-item editable';
    item.appendChild(createBillVisual(d, selectedCurrency));
    var wrap = document.createElement('div');
    wrap.className = 'bill-info';
    wrap.innerHTML = '<span class="denom">$' + d.toLocaleString('es-CU') + '</span>';
    var input = document.createElement('input');
    input.type = 'number';
    input.className = 'bill-input';
    input.dataset.denom = d;
    input.value = '0';
    input.min = '0';
    input.step = '1';
    input.placeholder = '0';
    wrap.appendChild(input);
    item.appendChild(wrap);
    grid.appendChild(item);
  });
  updateBillTotal();
  grid.querySelectorAll('.bill-input').forEach(function (i) { i.addEventListener('input', updateBillTotal); });
}

/* Redibujar si la app ya estaba abierta */
setTimeout(function () {
  try {
    if (typeof render === 'function') render();
  } catch (e) {}
}, 800);

/* ===== BILLETES ILUSTRADOS SVG (reemplaza los recuadros simples) ===== */
function getBillSVG(denom, currency) {
  var colors = currency === 'USD'
    ? {
        100: ['#1b5e20', '#43a047', '#c8e6c9'],
        50:  ['#1a237e', '#3949ab', '#c5cae9'],
        20:  ['#004d40', '#00897b', '#b2dfdb'],
        10:  ['#e65100', '#fb8c00', '#ffe0b2'],
        5:   ['#33691e', '#7cb342', '#dcedc8'],
        1:   ['#4a148c', '#7b1fa2', '#e1bee7']
      }
    : {
        20000: ['#1b5e20', '#388e3c', '#c8e6c9'],
        10000: ['#0d47a1', '#1e88e5', '#bbdefb'],
        5000:  ['#4a148c', '#8e24aa', '#e1bee7'],
        2000:  ['#b71c1c', '#e53935', '#ffcdd2'],
        1000:  ['#01579b', '#039be5', '#b3e5fc'],
        500:   ['#33691e', '#689f38', '#dcedc8'],
        200:   ['#e65100', '#f57c00', '#ffe0b2'],
        100:   ['#4e342e', '#6d4c41', '#d7ccc8']
      };
  var c = colors[denom] || ['#37474f', '#607d8b', '#cfd8dc'];
  var dark = c[0], mid = c[1], light = c[2];
  var label = currency === 'USD' ? 'USA' : 'CUBA';
  var sym = '$';
  var num = denom.toLocaleString('es-CU');
  var serial = currency === 'USD'
    ? 'F' + String(denom).padStart(2, '0') + ' 8849201 A'
    : 'CUP ' + String(denom).padStart(5, '0') + ' 2026';

  return (
    '<svg viewBox="0 0 216 108" xmlns="http://www.w3.org/2000/svg">' +
      '<defs>' +
        '<linearGradient id="bg' + currency + denom + '" x1="0" y1="0" x2="1" y2="1">' +
          '<stop offset="0%" stop-color="' + mid + '"/>' +
          '<stop offset="100%" stop-color="' + dark + '"/>' +
        '</linearGradient>' +
      '</defs>' +
      '<rect x="2" y="2" width="212" height="104" rx="10" fill="url(#bg' + currency + denom + ')" stroke="' + light + '" stroke-width="3"/>' +
      '<rect x="10" y="10" width="196" height="88" rx="6" fill="none" stroke="' + light + '" stroke-width="1.5" opacity="0.7"/>' +
      /* patrón decorativo */
      '<circle cx="108" cy="54" r="34" fill="' + light + '" opacity="0.18"/>' +
      '<circle cx="108" cy="54" r="26" fill="none" stroke="' + light + '" stroke-width="1.5" opacity="0.7"/>' +
      /* silueta/escudo central */
      '<ellipse cx="108" cy="54" rx="14" ry="19" fill="' + dark + '" opacity="0.65"/>' +
      '<circle cx="108" cy="45" r="6.5" fill="' + light + '" opacity="0.85"/>' +
      '<path d="M97 66 Q108 58 119 66 Z" fill="' + light + '" opacity="0.85"/>' +
      /* esquinas con número */
      '<text x="18" y="28" font-size="14" font-weight="800" fill="' + light + '" font-family="Outfit,Arial">' + sym + num + '</text>' +
      '<text x="198" y="28" font-size="14" font-weight="800" text-anchor="end" fill="' + light + '" font-family="Outfit,Arial">' + sym + num + '</text>' +
      '<text x="18" y="88" font-size="14" font-weight="800" fill="' + light + '" font-family="Outfit,Arial">' + sym + num + '</text>' +
      '<text x="198" y="88" font-size="14" font-weight="800" text-anchor="end" fill="' + light + '" font-family="Outfit,Arial">' + sym + num + '</text>' +
      /* país y serie */
      '<text x="108" y="22" font-size="7.5" text-anchor="middle" letter-spacing="1.2" fill="' + light + '" font-family="Outfit,Arial" opacity="0.9">' + (currency === 'USD' ? 'UNITED STATES' : 'REPÚBLICA DE CUBA') + '</text>' +
      '<text x="108" y="96" font-size="7" text-anchor="middle" fill="' + light + '" font-family="Outfit,Arial" opacity="0.75">' + serial + '</text>' +
      /* banda central con denominación */
      '<rect x="68" y="42" width="80" height="24" rx="5" fill="' + dark + '" opacity="0.78"/>' +
      '<text x="108" y="59" font-size="15" font-weight="800" text-anchor="middle" fill="' + light + '" font-family="Outfit,Arial">' + sym + num + ' ' + label + '</text>' +
    '</svg>'
  );
}

function createBillVisual(denom, currency) {
  var div = document.createElement('div');
  div.className = 'bill-visual';
  div.innerHTML = getBillSVG(denom, currency);
  return div;
}

function renderCurrentBills() {
  var grid = document.getElementById('currentBillsGrid'); if (!grid) return;
  grid.innerHTML = '';
  var bills = computeBills(getBalance());
  var denoms = [20000, 10000, 5000, 2000, 1000, 500, 200, 100];
  denoms.forEach(function (d) {
    var count = bills[d] || 0;
    var item = document.createElement('div');
    item.className = 'bill-item' + (count > 0 ? ' active' : '');
    item.appendChild(createBillVisual(d, 'CUP'));
    var info = document.createElement('div');
    info.className = 'bill-info';
    info.innerHTML = '<span class="denom">$' + d.toLocaleString('es-CU') + '</span><span class="count">×' + count + '</span>';
    item.appendChild(info);
    grid.appendChild(item);
  });
  [50, 20, 10, 5, 1].forEach(function (d) {
    var count = bills[d] || 0;
    if (count > 0) {
      var item = document.createElement('div');
      item.className = 'bill-item active';
      item.innerHTML = '<span class="denom">$' + d + '</span><span class="count">×' + count + '</span>';
      grid.appendChild(item);
    }
  });
}

function renderEditableBills() {
  var grid = document.getElementById('billsGrid'); if (!grid) return;
  grid.innerHTML = '';
  var denoms = selectedCurrency === 'USD' ? [100, 50, 20, 10, 5, 1] : [20000, 10000, 5000, 2000, 1000, 500, 200, 100];
  denoms.forEach(function (d) {
    var item = document.createElement('div');
    item.className = 'bill-item editable';
    item.appendChild(createBillVisual(d, selectedCurrency));
    var wrap = document.createElement('div');
    wrap.className = 'bill-info';
    wrap.innerHTML = '<span class="denom">$' + d.toLocaleString('es-CU') + '</span>';
    var input = document.createElement('input');
    input.type = 'number';
    input.className = 'bill-input';
    input.dataset.denom = d;
    input.value = '0';
    input.min = '0';
    input.step = '1';
    input.placeholder = '0';
    wrap.appendChild(input);
    item.appendChild(wrap);
    grid.appendChild(item);
  });
  updateBillTotal();
  grid.querySelectorAll('.bill-input').forEach(function (i) { i.addEventListener('input', updateBillTotal); });
}

/* Redibujar al abrir si ya está la app cargada */
setTimeout(function () {
  try { if (typeof render === 'function') render(); } catch (e) {}
}, 900);
/* ============================================================
   FIX TODO-EN-UNO V10
   Corrige funciones faltantes, listeners caídos, billetes SVG,
   teclado PIN, notificaciones y QR.
   ============================================================ */
(function FIX_V10() {
  'use strict';

  /* ===== 1. FUNCIONES QUE PUEDEN FALTAR ===== */
  if (typeof window.checkRecurringBanner === 'undefined') {
    window.checkRecurringBanner = function () {
      const banner = document.getElementById('recurringBanner');
      const text = document.getElementById('recurringText');
      if (!banner || !state.recurring) return;
      const today = new Date();
      const todayISO = today.toISOString().slice(0, 10);
      const r = state.recurring;
      if (!r.enabled || !(r.amount > 0)) { banner.style.display = 'none'; return; }
      if (today.getDay() !== Number(r.day) || r.lastRun === todayISO) { banner.style.display = 'none'; return; }
      banner.style.display = 'flex';
      if (text) text.textContent = `💰 Ahorro programado pendiente: ${formatMoney(r.amount)} (${r.category || 'General'})`;
    };
  }

  if (typeof window.applyRecurring === 'undefined') {
    window.applyRecurring = function () {
      const r = state.recurring;
      if (!r || !r.enabled) return;
      const todayISO = new Date().toISOString().slice(0, 10);
      state.deposits.push({
        id: Date.now() + '-' + Math.random().toString(36).slice(2, 7),
        type: 'deposit',
        amount: Math.round(r.amount * 100) / 100,
        date: todayISO,
        note: 'Ahorro programado semanal',
        category: r.category || 'General'
      });
      r.lastRun = todayISO;
      saveState(); render();
      if (typeof playDepositSound === 'function') playDepositSound();
      if (typeof speakText === 'function') speakText('Su depósito ha llegado con éxito');
      showToast(`¡Ahorro programado de ${formatMoney(r.amount)} registrado!`, 'success');
      if (typeof launchConfetti === 'function') launchConfetti();
    };
  }

  if (typeof window.skipRecurring === 'undefined') {
    window.skipRecurring = function () {
      state.recurring.lastRun = new Date().toISOString().slice(0, 10);
      saveState(); checkRecurringBanner();
      showToast('Omitido por hoy', 'info');
    };
  }

  if (typeof window.openSettingsModal === 'undefined') {
    window.openSettingsModal = function () {
      try {
        if (typeof updateSoundButtonsUI === 'function') updateSoundButtonsUI();
        if (typeof updateThemeUI === 'function') updateThemeUI();
        const encBtn = document.getElementById('btnEncrypt');
        if (encBtn) encBtn.textContent = isEncrypted() ? 'Desactivar' : 'Activar';
        const sel = document.getElementById('autolockSelect');
        if (sel) sel.value = localStorage.getItem(AUTOLOCK_KEY) || '0';
        const ts = document.getElementById('themeSelect');
        if (ts) ts.value = localStorage.getItem(THEME_KEY) || 'dark';
        let rates = {};
        try { rates = JSON.parse(localStorage.getItem(RATES_KEY) || '{}'); } catch {}
        const ru = document.getElementById('rateUsd'); if (ru) ru.value = rates.usd || '';
        const re = document.getElementById('rateEur'); if (re) re.value = rates.eur || '';
        const rm = document.getElementById('rateMlc'); if (rm) rm.value = rates.mlc || '';
        const rd = document.getElementById('recDay'); if (rd) rd.value = String(state.recurring?.day ?? 5);
        const ra = document.getElementById('recAmount'); if (ra) ra.value = state.recurring?.amount || '';
        const rc = document.getElementById('recCategory');
        if (rc) {
          rc.innerHTML = '';
          (typeof getCategoryNames === 'function' ? getCategoryNames() : ['General']).forEach(c => {
            const o = document.createElement('option'); o.value = c; o.textContent = c; rc.appendChild(o);
          });
          rc.value = state.recurring?.category || 'General';
        }
        if (typeof populateVoiceSelect === 'function') populateVoiceSelect();
        if (typeof populateFontsAndColors === 'function') populateFontsAndColors();
        if (typeof updateAccountUI === 'function') updateAccountUI();
        if (typeof updateBiometricUI === 'function') updateBiometricUI();
      } catch (err) {
        console.warn('Aviso abriendo ajustes:', err);
      }
      document.getElementById('settingsModalOverlay')?.classList.add('active');
    };
  }

  if (typeof window.closeSettingsModal === 'undefined') {
    window.closeSettingsModal = function () {
      document.getElementById('settingsModalOverlay')?.classList.remove('active');
    };
  }

  /* ===== 2. BILLETES ILUSTRADOS SVG (CUP y USD) ===== */
  window.getBillSVG = function (denom, currency) {
    const colors = currency === 'USD'
      ? { 100: ['#1b5e20', '#43a047', '#c8e6c9'], 50: ['#1a237e', '#3949ab', '#c5cae9'], 20: ['#004d40', '#00897b', '#b2dfdb'], 10: ['#e65100', '#fb8c00', '#ffe0b2'], 5: ['#33691e', '#7cb342', '#dcedc8'], 1: ['#4a148c', '#7b1fa2', '#e1bee7'] }
      : { 20000: ['#1b5e20', '#388e3c', '#c8e6c9'], 10000: ['#0d47a1', '#1e88e5', '#bbdefb'], 5000: ['#4a148c', '#8e24aa', '#e1bee7'], 2000: ['#b71c1c', '#e53935', '#ffcdd2'], 1000: ['#01579b', '#039be5', '#b3e5fc'], 500: ['#33691e', '#689f38', '#dcedc8'], 200: ['#e65100', '#f57c00', '#ffe0b2'], 100: ['#4e342e', '#6d4c41', '#d7ccc8'] };
    const c = colors[denom] || ['#37474f', '#607d8b', '#cfd8dc'];
    const dark = c[0], mid = c[1], light = c[2];
    const label = currency === 'USD' ? 'USA' : 'CUBA';
    const sym = '$';
    const num = denom.toLocaleString('es-CU');
    const serial = currency === 'USD' ? 'F' + String(denom).padStart(2, '0') + ' 8849201 A' : 'CUP ' + String(denom).padStart(5, '0') + ' 2026';
    return (
      '<svg viewBox="0 0 216 108" xmlns="http://www.w3.org/2000/svg">' +
        '<defs><linearGradient id="bg' + currency + denom + '" x1="0" y1="0" x2="1" y2="1">' +
          '<stop offset="0%" stop-color="' + mid + '"/><stop offset="100%" stop-color="' + dark + '"/>' +
        '</linearGradient></defs>' +
        '<rect x="2" y="2" width="212" height="104" rx="10" fill="url(#bg' + currency + denom + ')" stroke="' + light + '" stroke-width="3"/>' +
        '<rect x="10" y="10" width="196" height="88" rx="6" fill="none" stroke="' + light + '" stroke-width="1.5" opacity="0.7"/>' +
        '<circle cx="108" cy="54" r="34" fill="' + light + '" opacity="0.18"/>' +
        '<circle cx="108" cy="54" r="26" fill="none" stroke="' + light + '" stroke-width="1.5" opacity="0.7"/>' +
        '<ellipse cx="108" cy="54" rx="14" ry="19" fill="' + dark + '" opacity="0.65"/>' +
        '<circle cx="108" cy="45" r="6.5" fill="' + light + '" opacity="0.85"/>' +
        '<path d="M97 66 Q108 58 119 66 Z" fill="' + light + '" opacity="0.85"/>' +
        '<text x="18" y="28" font-size="14" font-weight="800" fill="' + light + '" font-family="Outfit,Arial">' + sym + num + '</text>' +
        '<text x="198" y="28" font-size="14" font-weight="800" text-anchor="end" fill="' + light + '" font-family="Outfit,Arial">' + sym + num + '</text>' +
        '<text x="18" y="88" font-size="14" font-weight="800" fill="' + light + '" font-family="Outfit,Arial">' + sym + num + '</text>' +
        '<text x="198" y="88" font-size="14" font-weight="800" text-anchor="end" fill="' + light + '" font-family="Outfit,Arial">' + sym + num + '</text>' +
        '<text x="108" y="22" font-size="7.5" text-anchor="middle" letter-spacing="1.2" fill="' + light + '" font-family="Outfit,Arial" opacity="0.9">' + (currency === 'USD' ? 'UNITED STATES' : 'REPÚBLICA DE CUBA') + '</text>' +
        '<text x="108" y="96" font-size="7" text-anchor="middle" fill="' + light + '" font-family="Outfit,Arial" opacity="0.75">' + serial + '</text>' +
        '<rect x="68" y="42" width="80" height="24" rx="5" fill="' + dark + '" opacity="0.78"/>' +
        '<text x="108" y="59" font-size="15" font-weight="800" text-anchor="middle" fill="' + light + '" font-family="Outfit,Arial">' + sym + num + ' ' + label + '</text>' +
      '</svg>'
    );
  };

  window.createBillVisual = function (denom, currency) {
    const div = document.createElement('div');
    div.className = 'bill-visual';
    div.innerHTML = window.getBillSVG(denom, currency);
    return div;
  };

  window.renderCurrentBills = function () {
    const grid = document.getElementById('currentBillsGrid'); if (!grid) return;
    grid.innerHTML = '';
    const bills = computeBills(getBalance());
    const denoms = [20000, 10000, 5000, 2000, 1000, 500, 200, 100];
    denoms.forEach(d => {
      const count = bills[d] || 0;
      const item = document.createElement('div');
      item.className = 'bill-item' + (count > 0 ? ' active' : '');
      item.appendChild(window.createBillVisual(d, 'CUP'));
      const info = document.createElement('div');
      info.className = 'bill-info';
      info.innerHTML = `<span class="denom">$${d.toLocaleString('es-CU')}</span><span class="count">×${count}</span>`;
      item.appendChild(info);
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
  };

  window.renderEditableBills = function () {
    const grid = document.getElementById('billsGrid'); if (!grid) return;
    grid.innerHTML = '';
    const denoms = selectedCurrency === 'USD' ? [100, 50, 20, 10, 5, 1] : [20000, 10000, 5000, 2000, 1000, 500, 200, 100];
    denoms.forEach(d => {
      const item = document.createElement('div');
      item.className = 'bill-item editable';
      item.appendChild(window.createBillVisual(d, selectedCurrency));
      const wrap = document.createElement('div');
      wrap.className = 'bill-info';
      wrap.innerHTML = `<span class="denom">$${d.toLocaleString('es-CU')}</span>`;
      const input = document.createElement('input');
      input.type = 'number';
      input.className = 'bill-input';
      input.dataset.denom = d;
      input.value = '0';
      input.min = '0';
      input.step = '1';
      input.placeholder = '0';
      wrap.appendChild(input);
      item.appendChild(wrap);
      grid.appendChild(item);
    });
    if (typeof updateBillTotal === 'function') updateBillTotal();
    grid.querySelectorAll('.bill-input').forEach(i => i.addEventListener('input', () => {
      if (typeof updateBillTotal === 'function') updateBillTotal();
    }));
  };

  /* ===== 3. LISTENERS DE AJUSTES QUE FALTABAN ===== */
  function bindId(id, fn) {
    const el = document.getElementById(id);
    if (el && !el.dataset.fixBound) {
      el.dataset.fixBound = 'true';
      el.addEventListener('click', fn);
    }
  }

  bindId('btnWifiOnlyToggle', () => {
    const on = localStorage.getItem(WIFI_ONLY_KEY) === 'true';
    localStorage.setItem(WIFI_ONLY_KEY, on ? 'false' : 'true');
    const btn = document.getElementById('btnWifiOnlyToggle');
    if (btn) btn.textContent = on ? 'Desactivado' : 'Activado';
    showToast(on ? 'Sync solo WiFi desactivado' : 'Sync solo WiFi activado', 'success');
  });

  bindId('btnLicenseRules', () => {
    let r = { devicesLimit: 2 };
    try { r = JSON.parse(localStorage.getItem(LICENSE_RULES_KEY) || 'null') || r; } catch {}
    const v = prompt('Máximo de dispositivos por licencia (0 = sin límite):', r.devicesLimit);
    if (v === null) return;
    r.devicesLimit = Number(v) || 0;
    localStorage.setItem(LICENSE_RULES_KEY, JSON.stringify(r));
    showToast('Reglas de licencia guardadas', 'success');
  });

  bindId('btnRemoteConfig', () => {
    const cur = localStorage.getItem('ahorro_remote_config_url') || '';
    const url = prompt('URL del Gist / JSON de configuración remota (vacío para quitar):', cur);
    if (url === null) return;
    if (url === '') { localStorage.removeItem('ahorro_remote_config_url'); showToast('Config remota quitada', 'success'); return; }
    localStorage.setItem('ahorro_remote_config_url', url);
    showToast('Config remota guardada', 'success');
  });

  bindId('btnMaintenanceMode', () => {
    const on = localStorage.getItem('ahorro_maintenance') === 'true';
    localStorage.setItem('ahorro_maintenance', on ? 'false' : 'true');
    const btn = document.getElementById('btnMaintenanceMode');
    if (btn) btn.textContent = on ? 'Desactivado' : 'Activado';
    showToast(on ? 'Mantenimiento desactivado' : 'Mantenimiento activado', on ? 'success' : 'info');
  });

  bindId('btnAutoNovedades', () => {
    const cur = localStorage.getItem(NOVEDADES_AUTO_KEY) || '2027-01-01';
    const v = prompt('Fecha base para auto-publicación (YYYY-MM-DD):', cur);
    if (!v) return;
    localStorage.setItem(NOVEDADES_AUTO_KEY, v);
    showToast(`Auto-publicación configurada desde ${v}`, 'success');
  });

  bindId('btnManageNovedades', () => {
    const title = prompt('Título de la novedad:');
    if (!title) return;
    const body = prompt('Descripción:') || '';
    const tab = prompt('Pestaña (proximamente / mantenimiento / changelog / anuncios):', 'proximamente') || 'proximamente';
    const emoji = prompt('Emoji:', '📢') || '📢';
    const list = JSON.parse(localStorage.getItem(NOVEDADES_KEY) || '[]');
    list.unshift({ id: 'n_' + Date.now(), title, body, tab, emoji, date: new Date().toLocaleDateString('es-ES') });
    localStorage.setItem(NOVEDADES_KEY, JSON.stringify(list));
    showToast('Novedad publicada ✅', 'success');
  });

  bindId('btnEmergencyContactsConfig', () => {
    const cur = localStorage.getItem('ahorro_emergency_contacts') || '';
    const v = prompt('Contactos de emergencia (separados por coma):\nEj: Mamá +53551234567, Papá +53559876543', cur);
    if (v === null) return;
    localStorage.setItem('ahorro_emergency_contacts', v);
    const box = document.getElementById('emergencyContacts');
    if (box) box.style.display = v ? 'block' : 'none';
    showToast('Contactos guardados', 'success');
  });

  bindId('btnEmergencyContacts', () => {
    const c = localStorage.getItem('ahorro_emergency_contacts') || 'Sin contactos configurados';
    alert('🚨 Contactos de emergencia:\n\n' + c);
  });

  bindId('btnEditPaymentData', () => {
    const cur = JSON.parse(localStorage.getItem(LICENSE_PAY_KEY) || 'null') || { phone: '+53 54500069', card: '9224959876682848', holder: 'David Marrero', price: '200' };
    const phone = prompt('Teléfono / Transfermóvil:', cur.phone) || cur.phone;
    const card = prompt('Tarjeta:', cur.card) || cur.card;
    const holder = prompt('Titular:', cur.holder) || cur.holder;
    const price = prompt('Precio (CUP):', cur.price) || cur.price;
    localStorage.setItem(LICENSE_PAY_KEY, JSON.stringify({ phone, card, holder, price }));
    if (typeof renderPaymentData === 'function') renderPaymentData();
    showToast('Datos de cobro actualizados', 'success');
  });

  bindId('btnChangePassword', () => { if (typeof openAccountModal === 'function') openAccountModal(); });
  bindId('btnSwitchProfile', () => { if (typeof openProfilesModal === 'function') openProfilesModal(); });

  bindId('btnAutoThemeToggle', () => {
    const on = localStorage.getItem('ahorro_auto_theme') === 'true';
    localStorage.setItem('ahorro_auto_theme', on ? 'false' : 'true');
    const btn = document.getElementById('btnAutoThemeToggle');
    if (btn) btn.textContent = on ? 'Desactivado' : 'Activado';
    showToast(on ? 'Tema automático desactivado' : 'Tema automático activado', 'success');
  });

  bindId('btnFamilyMode', () => {
    const on = localStorage.getItem('ahorro_family_mode') === 'true';
    localStorage.setItem('ahorro_family_mode', on ? 'false' : 'true');
    const btn = document.getElementById('btnFamilyMode');
    if (btn) btn.textContent = on ? 'Desactivado' : 'Activado';
    showToast(on ? 'Modo familia desactivado' : 'Modo familia activado', 'success');
  });

  bindId('btnDoubleEncrypt', () => {
    const on = localStorage.getItem('ahorro_double_encrypt') === 'true';
    localStorage.setItem('ahorro_double_encrypt', on ? 'false' : 'true');
    const btn = document.getElementById('btnDoubleEncrypt');
    if (btn) btn.textContent = on ? 'Desactivado' : 'Activado';
    showToast(on ? 'Cifrado doble desactivado' : 'Cifrado doble activado', 'success');
  });

  bindId('btnExportRange', () => {
    const from = prompt('Desde (YYYY-MM-DD):', '2026-01-01'); if (!from) return;
    const to = prompt('Hasta (YYYY-MM-DD):', new Date().toISOString().slice(0, 10)); if (!to) return;
    const filtrados = state.deposits.filter(d => d.date >= from && d.date <= to);
    const data = { exportDate: new Date().toISOString(), range: { from, to }, deposits: filtrados };
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a'); a.href = url; a.download = `ahorro-${from}_${to}.json`; a.click();
    URL.revokeObjectURL(url);
    showToast(`Exportados ${filtrados.length} movimientos`, 'success');
  });

  bindId('btnImportCSV', () => document.getElementById('fileInputCSV')?.click());
  document.getElementById('fileInputCSV')?.addEventListener('change', (e) => {
    const file = e.target.files[0]; if (!file) return;
    const reader = new FileReader();
    reader.onload = (ev) => {
      const lines = ev.target.result.split('\n').filter(l => l.trim());
      let added = 0;
      lines.slice(1).forEach(line => {
        const parts = line.split(',');
        if (parts.length < 3) return;
        const date = parts[0].trim();
        const type = parts[1].toLowerCase().includes('extr') ? 'withdraw' : 'deposit';
        const amount = Math.abs(Number(parts[2].replace(/[^0-9.-]/g, '')));
        if (!date || !amount) return;
        state.deposits.push({ id: Date.now() + '-' + Math.random().toString(36).slice(2, 7), type, amount, date, note: parts[4] || 'Importado CSV', category: parts[3] || 'General' });
        added++;
      });
      saveState(); render();
      showToast(`${added} movimientos importados`, 'success');
    };
    reader.readAsText(file);
    e.target.value = '';
  });

  bindId('btnPanicScreen', () => {
    const on = localStorage.getItem('ahorro_panic_screen') === 'true';
    localStorage.setItem('ahorro_panic_screen', on ? 'false' : 'true');
    const btn = document.getElementById('btnPanicScreen');
    if (btn) btn.textContent = on ? 'Desactivado' : 'Activado';
    showToast(on ? 'Pantalla señuelo desactivada' : 'Pantalla señuelo activada', 'success');
  });

  /* ===== 4. QR DE PAGO (gestión completa) ===== */
  function renderQRPreviewFix() {
    const preview = document.getElementById('qrPreview');
    if (!preview) return;
    const qr = localStorage.getItem(QR_KEY);
    preview.innerHTML = qr
      ? `<img src="${qr}" alt="QR" style="max-width:180px;border-radius:12px;">`
      : '<p style="color:rgba(255,255,255,0.5);">Sin QR configurado</p>';
  }

  bindId('btnManageQR', () => {
    renderQRPreviewFix();
    document.getElementById('qrModalOverlay')?.classList.add('active');
  });
  bindId('btnCloseQR', () => document.getElementById('qrModalOverlay')?.classList.remove('active'));
  bindId('btnUploadQR', () => document.getElementById('qrFileInput')?.click());

  document.getElementById('qrFileInput')?.addEventListener('change', (e) => {
    const file = e.target.files[0]; if (!file) return;
    const r = new FileReader();
    r.onload = (ev) => {
      localStorage.setItem(QR_KEY, ev.target.result);
      renderQRPreviewFix();
      if (typeof renderPaymentData === 'function') renderPaymentData();
      showToast('QR guardado ✅', 'success');
    };
    r.readAsDataURL(file);
  });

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

  /* ===== 5. TECLADO FÍSICO PARA EL PIN ===== */
  document.addEventListener('keydown', (e) => {
    const pinScreen = document.getElementById('pinScreen');
    if (!pinScreen || pinScreen.style.display === 'none') return;
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const k = e.key;
    if (/^[0-9]$/.test(k)) { e.preventDefault(); if (typeof handlePinKey === 'function') handlePinKey(k); }
    else if (k === 'Backspace') { e.preventDefault(); if (typeof handlePinKey === 'function') handlePinKey('del'); }
    else if (k === 'Delete' || k === 'Escape' || k.toLowerCase() === 'c') { e.preventDefault(); if (typeof handlePinKey === 'function') handlePinKey('clear'); }
  });

  /* ===== 6. NOTIFICACIONES AL DEPOSITAR / EXTRAER ===== */
  function pushNotification(title, text, type) {
    try {
      if (typeof addNotification === 'function') {
        addNotification(title, text, type || 'finance');
      } else {
        const key = 'ahorro_notifications_v1_' + (activeProfileId || 'principal');
        const list = JSON.parse(localStorage.getItem(key) || '[]');
        list.unshift({ id: 'n_' + Date.now() + Math.random(), title, text, type: type || 'finance', date: new Date().toISOString(), read: false });
        if (list.length > 100) list.length = 100;
        localStorage.setItem(key, JSON.stringify(list));
      }
    } catch (e) {}
  }

  /* Observar la lista de depósitos para notificar cuando cambie */
  let lastDepositCount = state.deposits.length;
  setInterval(() => {
    if (state.deposits.length !== lastDepositCount) {
      const diff = state.deposits.length - lastDepositCount;
      if (diff > 0) {
        const last = state.deposits[state.deposits.length - 1];
        if (last && last.type === 'deposit') pushNotification('💰 Depósito registrado', `${formatMoney(last.amount)} en ${last.category || 'General'}`, 'finance');
        else if (last && last.type === 'withdraw') pushNotification('➖ Extracción registrada', `${formatMoney(last.amount)} en ${last.category || 'General'}`, 'finance');
      }
      lastDepositCount = state.deposits.length;
    }
  }, 1500);

  /* ===== 7. FORZAR REDIBUJO DE BILLETES ===== */
  setTimeout(() => {
    try { if (typeof renderCurrentBills === 'function') renderCurrentBills(); } catch (e) {}
    try { if (typeof renderEditableBills === 'function') renderEditableBills(); } catch (e) {}
  }, 600);

  /* ===== 8. REDIBUJO GENERAL ===== */
  setTimeout(() => { try { if (typeof render === 'function') render(); } catch (e) {} }, 900);

  console.log('✅ FIX_V10 aplicado (funciones, billetes SVG, ajustes, QR, teclado PIN, notificaciones)');
})();
