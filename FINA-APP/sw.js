const CACHE = 'fina-v1';

const APP_SHELL = [
  './',
  './index.html',
  './manifest.json',
  './css/style.css',
  './js/font-loader.js',
  './js/app.js',
  './js/main.js',
  './fonts/montserrat-400.otf',
  './fonts/montserrat-600.otf',
  './fonts/montserrat-700.otf',
  './fonts/montserrat-800.otf',
  './fonts/montserrat-900.otf',
  './icons/app-icon.jpg',
  './assets/logo.png',
  './assets/logo-loading.png',
  './assets/avatar-fina.jpg'
];

self.addEventListener('install', e => {
  e.waitUntil(
    caches.open(CACHE).then(cache => cache.addAll(APP_SHELL)).then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', e => {
  e.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k))))
      .then(() => clients.claim())
  );
});

self.addEventListener('fetch', e => {
  e.respondWith(
    caches.open(CACHE).then(cache =>
      cache.match(e.request).then(cached => cached || fetch(e.request).then(res => {
        if (res && res.status === 200 && res.type === 'basic') {
          cache.put(e.request, res.clone());
        }
        return res;
      }))
    )
  );
});
