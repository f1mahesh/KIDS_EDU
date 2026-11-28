const CACHE_NAME = 'playspark-lg-v3';
const APP_SHELL = [
  './',
  './index.html',
  './mountain.jpeg',
  './shiv%20ji.jpeg',
  './parvati.jpeg',
  './ganesha%20before%20elephant.jpeg',
  './ganeshsa.jpeg'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(APP_SHELL)).catch(() => undefined)
  );
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)))
      )
      .then(() => self.clients.claim())
  );
});

self.addEventListener('message', (event) => {
  const data = event.data;
  if (!data || typeof data !== 'object') return;
  if (data.type === 'SKIP_WAITING') {
    self.skipWaiting();
  } else if (data.type === 'FORCE_HARD_REFRESH') {
    event.waitUntil(
      caches
        .keys()
        .then((keys) => Promise.all(keys.map((k) => caches.delete(k))))
        .then(() => self.skipWaiting())
    );
  }
});

function networkFirstWithCache(request, fallbackUrl = null) {
  return fetch(request, { cache: 'no-cache' })
    .then((res) => {
      if (res && res.ok && res.type === 'basic') {
        const copy = res.clone();
        caches.open(CACHE_NAME).then((cache) => cache.put(request, copy));
      }
      return res;
    })
    .catch(() =>
      caches.match(request).then((cached) => {
        if (cached) return cached;
        return fallbackUrl ? caches.match(fallbackUrl) : undefined;
      })
    );
}

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  // Always check network first for page navigations so app shell & bundles stay fresh
  if (request.mode === 'navigate') {
    event.respondWith(
      networkFirstWithCache(request, './index.html').then(
        (res) => res || caches.match('./')
      )
    );
    return;
  }

  // Un-hashed legacy scripts/styles must also use network-first so updates land on phones immediately
  if (url.pathname.includes('/legacy/') || url.pathname.endsWith('/sw.js')) {
    event.respondWith(networkFirstWithCache(request));
    return;
  }

  // Content-hashed Vite bundles and media assets use fast cache-first
  event.respondWith(
    caches.match(request).then(
      (cached) =>
        cached ||
        fetch(request)
          .then((res) => {
            if (res && res.ok && res.type === 'basic') {
              const copy = res.clone();
              caches.open(CACHE_NAME).then((cache) => cache.put(request, copy));
            }
            return res;
          })
          .catch(() => caches.match('./index.html'))
    )
  );
});
