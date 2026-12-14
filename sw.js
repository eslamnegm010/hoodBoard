/* HoodBoard PWA Service Worker — App Shell Offline Support */
const CACHE_NAME = 'hoodboard-shell-v12';
const APP_SHELL = [
  './',
  './index.html',
  './manifest.webmanifest',
  './assets/logo.png',
  './assets/icon-192.png',
  './assets/apple-touch-icon.png',
  './assets/favicon.png',
  './css/tokens.css',
  './css/layout.css',
  './css/controls.css',
  './css/modals.css',
  './js/core/namespace.js',
  './js/core/i18n.js',
  './js/core/storage.js',
  './js/core/history.js',
  './js/core/pwa.js',
  './js/studio/overlays.js',
  './js/studio/canvas-tools.js',
  './js/studio/canvas-core.js',
  './js/features/timeline.js',
  './js/features/pdf-import.js',
  './js/features/slides.js',
  './js/features/whiteboard.js',
  './js/features/projects.js',
  './js/features/exporter.js',
  './js/app.js',
  './lessons/curriculum-base.css',
  './lessons/interactive-studio.css',
  './lessons/interactive-studio.js',
  './lessons/harakat.html',
  './lessons/madoud.html',
  './lessons/deck-studio.css',
  './lessons/deck-studio.js',
  './lessons/sukoon.html',
  './lessons/shaddah.html',
  './lessons/tanween.html',
  './lessons/hamzah-lam.html'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then((cache) => cache.addAll(APP_SHELL))
      .catch(() => {})
      .then(() => self.clients.matchAll({ type: 'window', includeUncontrolled: true }))
      .then((clients) => {
        if (!clients || clients.length === 0) {
          return self.skipWaiting();
        }
      })
      .catch(() => {})
  );
});

self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SKIP_WAITING') {
    self.skipWaiting();
  }
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)))
    )
  );
  self.clients.claim();
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;

  const url = new URL(req.url);
  if (url.origin === self.location.origin) {
    if (url.pathname.endsWith('/version.json') || url.pathname === '/version.json') {
      return;
    }
    const cleanUrl = new URL(req.url);
    cleanUrl.searchParams.delete('v');
    const cacheKey = cleanUrl.toString();

    event.respondWith(
      fetch(req)
        .then((res) => {
          if (res && res.status === 200) {
            const clone = res.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(cacheKey, clone)).catch(() => {});
          }
          return res;
        })
        .catch(() => caches.match(cacheKey).then((cached) => cached || caches.match(req, { ignoreSearch: true })))
    );
  }
});
