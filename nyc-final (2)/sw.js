// arvyn Service Worker
// =====================
// Caches the app shell so arvyn works offline and feels instant on subsequent visits.
// Strategy: cache-first for the shell, network-first for the AI endpoint (always live).

const CACHE_VERSION = 'arvyn-v4';
const SHELL_FILES = [
  '/',
  '/index.html',
  '/manifest.json',
  '/assets/arvyn-logo-new.svg',
  '/assets/nyc-walk.mp4',
  '/fonts/Chillax-Bold.woff2',
  '/fonts/Chillax-Semibold.woff2',
];

// Install: pre-cache the app shell
self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_VERSION).then((cache) => cache.addAll(SHELL_FILES))
      .catch(() => {}) // silent if any single resource is missing
  );
  self.skipWaiting();
});

// Activate: clean up old cache versions
self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE_VERSION).map((k) => caches.delete(k)))
    )
  );
  self.clients.claim();
});

// Fetch: cache-first for shell, network-first for AI calls and external API
self.addEventListener('fetch', (event) => {
  const url = new URL(event.request.url);

  // AI endpoint must always be live — never cached
  if (url.pathname.includes('/ai-picks') || url.hostname.includes('nominatim')) {
    return; // let the browser handle it normally
  }

  // For everything same-origin: cache first, network fallback
  if (url.origin === location.origin) {
    event.respondWith(
      caches.match(event.request).then((cached) => {
        if (cached) return cached;
        return fetch(event.request).then((response) => {
          // Cache successful responses for next time
          if (response.ok && response.type === 'basic') {
            const clone = response.clone();
            caches.open(CACHE_VERSION).then((cache) => cache.put(event.request, clone));
          }
          return response;
        }).catch(() => caches.match('/index.html'));
      })
    );
  }
});
