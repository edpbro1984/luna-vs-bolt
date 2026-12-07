const CACHE = 'mvm-v19';
const FILES = ['./', './index.html', './hark.css', './hark-hero.css', './hark.js', './girl_push.png', './boy_push.png', './chars.js', './girl_happy.webp', './girl_angry.webp', './boy_happy.webp', './boy_angry.webp', './girl_kick.webp', './girl_punch.webp', './boy_kick.webp', './boy_punch.webp', './girls.m4a', './boys.m4a', './manifest.json', './icon-192.png', './icon-512.png'];
self.addEventListener('install', e => { e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES.map(f => new Request(f, { cache: 'reload' }))))); self.skipWaiting(); });
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k))))); self.clients.claim(); });
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || !e.request.url.startsWith(self.location.origin)) return;
  e.respondWith(fetch(e.request.url, { cache: 'no-store', credentials: 'same-origin' }).then(r => { const c = r.clone(); caches.open(CACHE).then(ca => ca.put(e.request, c)); return r; }).catch(() => caches.match(e.request)));
});
