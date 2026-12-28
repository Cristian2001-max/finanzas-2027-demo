/* Service Worker PWA para Finanzas 2027 (rutas relativas compatibles con GitHub Pages y localhost) */
const CACHE_NAME = 'finanzas-2027-v4';
const ASSETS = [
  './',
  './index.html',
  './manifest.json',
  './static/icon.svg',
  './static/styles.css?v=monai4',
  './static/charts.js?v=monai4',
  './static/app.js?v=monai4',
  './js/seed-data.js?v=monai4',
  './js/finance-engine.js?v=monai4',
  './js/local-api.js?v=monai4',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then((cache) => cache.addAll(ASSETS).catch(() => {}))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.pathname.includes('/api/')) return;
  event.respondWith(
    caches.match(req).then((cached) => {
      const network = fetch(req)
        .then((res) => {
          if (res && res.status === 200 && res.type === 'basic') {
            const clone = res.clone();
            caches.open(CACHE_NAME).then((c) => c.put(req, clone)).catch(() => {});
          }
          return res;
        })
        .catch(() => cached);
      return cached || network;
    })
  );
});
