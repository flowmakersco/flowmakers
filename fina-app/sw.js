/* ══════════════════════════════════════════════════════════════
   Fina — Service Worker (PWA offline)
   Estratégia: pré-cache do app shell na instalação + cache-first.
   Para publicar uma atualização do app, incremente CACHE_VERSION —
   o SW antigo é substituído e o cache velho é apagado no activate.
   ══════════════════════════════════════════════════════════════ */
const CACHE_VERSION = 'fina-v1';

const PRECACHE = [
  './',
  './index.html',
  './manifest.webmanifest',
  './css/styles.css',
  './js/app.js',
  './assets/fonts/montserrat-400.otf',
  './assets/fonts/montserrat-600.otf',
  './assets/fonts/montserrat-700.otf',
  './assets/fonts/montserrat-800.otf',
  './assets/fonts/montserrat-900.otf',
  './assets/img/logo.png',
  './assets/img/logo-loading.png',
  './assets/img/fina-avatar.jpg',
  './assets/icons/apple-touch-icon.png',
  './assets/icons/favicon-32.png',
  './assets/icons/icon-192.png',
  './assets/icons/icon-512.png',
  './assets/icons/icon-512-maskable.png'
];

self.addEventListener('install', event => {
  event.waitUntil(
    caches.open(CACHE_VERSION)
      .then(cache => cache.addAll(PRECACHE))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(k => k !== CACHE_VERSION).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', event => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  event.respondWith(
    caches.match(req, { ignoreSearch: req.mode === 'navigate' }).then(cached => {
      if (cached) return cached;
      return fetch(req).then(res => {
        if (res && res.status === 200 && res.type === 'basic') {
          const clone = res.clone();
          caches.open(CACHE_VERSION).then(cache => cache.put(req, clone));
        }
        return res;
      }).catch(() => {
        // Offline e sem cache: para navegação, devolve o app shell.
        if (req.mode === 'navigate') return caches.match('./index.html');
      });
    })
  );
});
