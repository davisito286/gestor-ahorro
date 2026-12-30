/* ============================================================
   NATIVE BRIDGE (Capacitor) — V10
   Activa plugins nativos SOLO dentro del APK.
   En PWA web no hace nada.
   ============================================================ */
(function () {
  const cap = window.Capacitor;
  const isNative = !!(cap && cap.isNativePlatform && cap.isNativePlatform());

  if (!isNative) {
    console.log('🌐 Modo web (PWA) — puente nativo inactivo');
    return;
  }

  console.log('📱 Modo nativo (Capacitor) — puente nativo activo');
  const P = (name) => (cap.Plugins && cap.Plugins[name]) ? cap.Plugins[name] : null;

  const Bridge = {
    isNative: true,

    async vibrate(ms = 30) {
      try {
        const H = P('Haptics');
        if (H) {
          const style = ms >= 60 ? 'Heavy' : ms >= 30 ? 'Medium' : 'Light';
          await H.impact({ style });
        }
      } catch (e) {}
    },

    async toast(text) {
      try {
        const T = P('Toast');
        if (T) await T.show({ text: String(text), duration: 'short' });
      } catch (e) {}
    },

    async shareText(text, title = 'Gestor de Ahorro') {
      try {
        const S = P('Share');
        if (S) await S.share({ title, text, dialogTitle: 'Compartir' });
      } catch (e) {}
    },

    async copyToClipboard(text) {
      try {
        const C = P('Clipboard');
        if (C) await C.write({ string: String(text) });
      } catch (e) {}
    },

    async saveFile(name, content) {
      try {
        const FS = P('Filesystem');
        if (!FS) return false;
        await FS.writeFile({
          path: name,
          data: content,
          directory: 'DOCUMENTS',
          encoding: 'utf8'
        });
        return true;
      } catch (e) { return false; }
    },

    async saveBase64(name, base64) {
      try {
        const FS = P('Filesystem');
        if (!FS) return false;
        await FS.writeFile({ path: name, data: base64, directory: 'DOCUMENTS' });
        return true;
      } catch (e) { return false; }
    },

    async scheduleNotification(id, title, body, date) {
      try {
        const LN = P('LocalNotifications');
        if (!LN) return false;
        let perm = await LN.checkPermissions();
        if (perm.display !== 'granted') perm = await LN.requestPermissions();
        if (perm.display !== 'granted') return false;
        await LN.schedule({
          notifications: [{
            id: Number(id) || Date.now(),
            title,
            body,
            schedule: { at: new Date(date), allowWhileIdle: true }
          }]
        });
        return true;
      } catch (e) { return false; }
    },

    async cancelAllNotifications() {
      try {
        const LN = P('LocalNotifications');
        if (LN) await LN.cancel({ notifications: [] });
      } catch (e) {}
    },

    async savePref(key, value) {
      try {
        const Pr = P('Preferences');
        if (Pr) await Pr.set({ key, value: String(value) });
      } catch (e) {}
    },

    async getPref(key) {
      try {
        const Pr = P('Preferences');
        if (Pr) { const r = await Pr.get({ key }); return r.value; }
      } catch (e) { return null; }
    },

    async setStatusBar(color) {
      try {
        const SB = P('StatusBar');
        if (SB) {
          await SB.setBackgroundColor({ color });
          await SB.setStyle({ style: 'DARK' });
        }
      } catch (e) {}
    },

    async takePhoto() {
      try {
        const Cam = P('Camera');
        if (!Cam) return null;
        const photo = await Cam.getPhoto({
          quality: 70,
          allowEditing: false,
          resultType: 'dataUrl',
          source: 'PROMPT'
        });
        return photo.dataUrl || null;
      } catch (e) { return null; }
    },

    async getNetworkStatus() {
      try {
        const N = P('Network');
        if (N) return await N.getStatus();
      } catch (e) { return null; }
    },

    onBackButton(callback) {
      try {
        const A = P('App');
        if (A) A.addListener('backButton', callback);
      } catch (e) {}
    },

    async hideKeyboard() {
      try {
        const K = P('Keyboard');
        if (K) await K.hide();
      } catch (e) {}
    },

    async exitApp() {
      try {
        const A = P('App');
        if (A) await A.exitApp();
      } catch (e) {}
    }
  };

  window.NativeBridge = Bridge;

  /* Sobrescribir navigator.vibrate → Haptics nativo */
  navigator.vibrate = function (ms) {
    Bridge.vibrate(typeof ms === 'number' ? ms : 30);
    return true;
  };

  /* Sobrescribir clipboard → plugin nativo */
  if (navigator.clipboard && navigator.clipboard.writeText) {
    const origWrite = navigator.clipboard.writeText.bind(navigator.clipboard);
    navigator.clipboard.writeText = async function (text) {
      try { await Bridge.copyToClipboard(text); }
      catch (e) { try { await origWrite(text); } catch (e2) {} }
    };
  }

  /* Programar recordatorios nativos 7 días */
  async function scheduleNativeReminders() {
    const enabled = localStorage.getItem('ahorro_notify_v2') === 'true';
    if (!enabled) return;
    const LN = P('LocalNotifications');
    if (!LN) return;
    let perm = await LN.checkPermissions();
    if (perm.display !== 'granted') perm = await LN.requestPermissions();
    if (perm.display !== 'granted') return;
    await LN.cancel({ notifications: [] });
    const notifications = [];
    for (let i = 0; i < 7; i++) {
      const date = new Date();
      date.setDate(date.getDate() + i);
      date.setHours(20, 0, 0, 0);
      if (date.getTime() < Date.now()) continue;
      notifications.push({
        id: 1000 + i,
        title: '💰 Recordatorio de ahorro',
        body: '¡Hoy aún no has ahorrado! Abre la app y deposita.',
        schedule: { at: date, allowWhileIdle: true }
      });
    }
    if (notifications.length) {
      await LN.schedule({ notifications });
      console.log('📅 ' + notifications.length + ' recordatorios nativos programados');
    }
  }

  document.addEventListener('submit', () => Bridge.hideKeyboard());

  Bridge.onBackButton(() => {
    const modals = document.querySelectorAll('.modal-overlay.active');
    if (modals.length > 0) {
      modals.forEach(m => m.classList.remove('active'));
      return;
    }
    const pinScreen = document.getElementById('pinScreen');
    const appVisible = document.getElementById('app')?.style.display === 'block';
    if (!appVisible && pinScreen && pinScreen.style.display !== 'none') {
      Bridge.exitApp();
    }
  });

  window.addEventListener('load', () => {
    Bridge.setStatusBar('#5b1a8a');
    setTimeout(() => {
      try { const SS = P('SplashScreen'); if (SS) SS.hide(); } catch (e) {}
    }, 400);
    setTimeout(() => { scheduleNativeReminders().catch(() => {}); }, 1500);
  });

  console.log('✅ NativeBridge listo. Plugins:', Object.keys(cap.Plugins || {}).join(', '));
})();
