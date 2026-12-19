const CACHE_NAME = 'gestor-ahorro-v9-1';
const CORE_ASSETS = ['./', './index.html', './styles.css', './script.js', './manifest.json', './icon.svg', './icon-192.png', './icon-512.png'];
const CDN_ASSETS = [
  'https://cdn.jsdelivr.net/npm/chart.js@4.4.1/dist/chart.umd.min.js',
  'https://cdnjs.cloudflare.com/ajax/libs/crypto-js/4.2.0/crypto-js.min.js'
];
self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE_NAME).then(async (cache) => {
    await cache.addAll(CORE_ASSETS).catch(() => {});
    await Promise.all(CDN_ASSETS.map(url => fetch(url).then(res => { if (res && res.ok) return cache.put(url, res); }).catch(() => null)));
  }));
  self.skipWaiting();
});
self.addEventListener('activate', (event) => {
  event.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k !== CACHE_NAME).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return;
  if (event.request.mode === 'navigate') {
    event.respondWith(fetch(event.request).then(res => { const c = res.clone(); caches.open(CACHE_NAME).then(cc => cc.put('./index.html', c)); return res; }).catch(() => caches.match('./index.html').then(r => r || caches.match('./'))));
    return;
  }
  event.respondWith(caches.match(event.request).then(cached => {
    if (cached) return cached;
    return fetch(event.request).then(res => { if (res && res.status === 200) { const c = res.clone(); caches.open(CACHE_NAME).then(cc => cc.put(event.request, c)); } return res; }).catch(() => { if (event.request.destination === 'document') return caches.match('./index.html'); });
  }));
});
