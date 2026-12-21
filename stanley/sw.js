/* Stanley's Job Town offline worker: keeps the app on the iPad so it opens with no Wi-Fi.
 * Bump VERSION whenever /jobtown/ or this folder changes. */
const VERSION = 'jt-stanley-v8';
const SHELL = ['./', 'index.html', 'manifest.webmanifest', 'icons/icon-192.png', 'icons/apple-touch-icon.png',
  '/jobtown/styles.css?v=8', '/jobtown/engine.js?v=8', '/jobtown/pretend.js?v=8', '/jobtown/extras.js?v=8', '/jobtown/jobs2.js?v=8'];
self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(VERSION).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k.startsWith('jt-stanley-') && k !== VERSION).map((k) => caches.delete(k))))
    .then(() => self.clients.claim()));
});
self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET') return;
  const url = new URL(e.request.url);
  const font = url.hostname === 'fonts.googleapis.com' || url.hostname === 'fonts.gstatic.com';
  const ours = url.origin === location.origin && (url.pathname.startsWith('/stanley/') || url.pathname.startsWith('/jobtown/'));
  if (!font && !ours) return;
  // network first so updates arrive, cache as the fallback for offline
  e.respondWith(fetch(e.request).then((res) => {
    if (res.ok || res.type === 'opaque') { const copy = res.clone(); caches.open(VERSION).then((c) => c.put(e.request, copy)); }
    return res;
  }).catch(() => caches.match(e.request, { ignoreSearch: false }).then((hit) => hit || caches.match('index.html'))));
});
