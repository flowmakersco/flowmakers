// Fina — Service Worker
// Registered from index.html via navigator.serviceWorker.register('./sw.js').
// Using an external file (instead of a blob: URL created at runtime) is
// required for the registration to persist correctly across app restarts
// once installed to the home screen — a blob: URL becomes invalid as soon
// as the page/tab that created it is closed, so a blob-based SW silently
// stops working for an installed iOS/Android PWA.

const CACHE_VERSION = 'fina-v1';
const CACHE_NAME = `fina-cache-${CACHE_VERSION}`;

// App shell: the minimal set of files needed to boot the app offline.
const APP_SHELL = [
  './',
  './index.html',
  './manifest.json',
  './assets/fonts/Montserrat-Regular.otf',
  './assets/fonts/Montserrat-SemiBold.otf',
  './assets/fonts/Montserrat-Bold.otf',
  './assets/fonts/Montserrat-ExtraBold.otf',
  './assets/fonts/Montserrat-Black.otf',
  './assets/icons/icon-192.png',
  './assets/icons/icon-512.png',
  './assets/icons/apple-touch-icon.png',
  './assets/images/login-logo.png',
  './assets/images/loading-logo.png',
  './assets/images/termos-icon.jpg',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then((cache) => cache.addAll(APP_SHELL))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(
        keys
          .filter((key) => key.startsWith('fina-cache-') && key !== CACHE_NAME)
          .map((key) => caches.delete(key))
      ))
      .then(() => self.clients.claim())
  );
});

// Navigation requests (loading the app itself): network-first, so users
// always get the latest app when online, falling back to the cached shell
// when offline. Everything else (fonts, icons, images, etc.): stale-while
// -revalidate — serve from cache immediately for speed, then refresh the
// cache in the background.
self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request)
        .then((response) => {
          const copy = response.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put('./index.html', copy));
          return response;
        })
        .catch(() => caches.match('./index.html'))
    );
    return;
  }

  event.respondWith(
    caches.match(request).then((cached) => {
      const fetchPromise = fetch(request)
        .then((response) => {
          if (response && response.status === 200 && response.type === 'basic') {
            const copy = response.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(request, copy));
          }
          return response;
        })
        .catch(() => cached);
      return cached || fetchPromise;
    })
  );
});
