// Luna vs Bolt (lvb-v31): restaurado da v29. So apaga caches deste jogo (lvb- e o antigo mvm-).
const CACHE = 'lvb-v32';
const FILES = ['./', './index.html', './hark.css', './hark-hero.css', './hark.js', './chars.js', './controls.js', './bg.jpg', './luna_idle.webp', './luna_beam.webp', './luna_missile.webp', './bolt_idle.webp', './bolt_beam.webp', './bolt_missile.webp', './gun_luna.webp', './gun_bolt.webp', './holster_luna.webp', './holster_bolt.webp', './gift_rosa.webp', './gift_perfume.webp', './gift_gg.webp', './gift_pimenta.webp', './manifest.json', './icon-v2-192.png', './icon-v2-512.png', './icon-v2-maskable-512.png'];
self.addEventListener('install', e => { e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES))); self.skipWaiting(); });
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE && (k.startsWith('lvb-') || k.startsWith('mvm-'))).map(k => caches.delete(k))))); self.clients.claim(); });
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || !e.request.url.startsWith(self.location.origin)) return;
  e.respondWith(fetch(e.request).then(r => { const c = r.clone(); caches.open(CACHE).then(ca => ca.put(e.request, c)); return r; }).catch(() => caches.match(e.request)));
});
