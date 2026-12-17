/* ============================================================
   SERVICE WORKER — Gestor de Ahorro
   Permite que la app funcione 100% sin conexión
   ============================================================ */
   const CACHE_NAME = 'ahorro-cache-v1';
   const CORE_ASSETS = [
     './',
     './index.html',
     './styles.css',
     './script.js',
     './manifest.json',
     'https://cdn.jsdelivr.net/npm/chart.js@4.4.1/dist/chart.umd.min.js',
     'https://cdnjs.cloudflare.com/ajax/libs/crypto-js/4.2.0/crypto-js.min.js',
     'https://fonts.googleapis.com/css2?family=Poppins:wght@300;400;500;600;700&display=swap'
   ];
   
   /* Instalación: guarda los archivos en caché */
   self.addEventListener('install', (event) => {
     event.waitUntil(
       caches.open(CACHE_NAME).then((cache) => {
         return Promise.all(
           CORE_ASSETS.map((url) =>
             cache.add(url).catch((err) => console.warn('No se pudo cachear:', url, err))
           )
         );
       }).then(() => self.skipWaiting())
     );
   });
   
   /* Activación: limpia cachés viejas */
   self.addEventListener('activate', (event) => {
     event.waitUntil(
       caches.keys().then((keys) =>
         Promise.all(
           keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k))
         )
       ).then(() => self.clients.claim())
     );
   });
   
   /* Fetch: cache-first con fallback a red */
   self.addEventListener('fetch', (event) => {
     const { request } = event;
     if (request.method !== 'GET') return;
   
     event.respondWith(
       caches.match(request).then((cached) => {
         if (cached) return cached;
         return fetch(request).then((response) => {
           // Guarda en caché lo que se descarga
           if (response && response.status === 200) {
             const clone = response.clone();
             caches.open(CACHE_NAME).then((cache) => cache.put(request, clone));
           }
           return response;
         }).catch(() => {
           // Si no hay red ni caché, devuelve algo (opcional)
           if (request.destination === 'document') {
             return caches.match('./index.html');
           }
         });
       })
     );
   });