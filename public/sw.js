const CACHE = 'da-store-shell-v4';
self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE).then((cache) => cache.addAll([
    '/', '/manifest.webmanifest', '/da-store-logo.png', '/favicon-48.png',
    '/icon-192.png?v=portrait', '/icon-512.png?v=portrait', '/maskable-512.png',
    '/apple-touch-icon.png?v=portrait',
  ])));
  self.skipWaiting();
});
self.addEventListener('activate', (event) => {
  event.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((key) => key !== CACHE).map((key) => caches.delete(key)))));
  self.clients.claim();
});
self.addEventListener('fetch', (event) => {
  const request = event.request;
  if (request.method !== 'GET' || new URL(request.url).origin !== self.location.origin) return;
  if (request.mode === 'navigate') {
    event.respondWith(fetch(request).catch(() => caches.match('/')));
    return;
  }
  const path = new URL(request.url).pathname;
  if (/\.(js|css|mjs)$/i.test(path) || path.startsWith('/assets/')) {
    event.respondWith(fetch(request).catch(() => caches.match(request)));
    return;
  }
  event.respondWith(caches.match(request).then((cached) => cached || fetch(request).then((response) => {
    if (response.ok && response.type === 'basic' && !/\.(js|css|mjs)$/i.test(path)) {
      caches.open(CACHE).then((cache) => cache.put(request, response.clone()));
    }
    return response;
  })));
});
