// Service worker: oyunu internetsiz de açılabilir yapar.
// - Oyun dosyaları kurulumda önbelleğe alınır (yeni sürümde CACHE adı değişir).
// - Hareket algılama kütüphanesi, modeller ve yazı tipi ilk kullanımda önbelleğe alınır;
//   sonraki açılışlarda internet olmasa da çalışır.
const CACHE = 'bulut-v1';
const SHELL = [
  './', 'index.html', 'style.css', 'manifest.webmanifest', 'privacy.html',
  'icons/icon-192.png', 'icons/icon-512.png',
  'js/i18n.js', 'js/i18n-en.js', 'js/settings.js', 'js/audio.js', 'js/music.js', 'js/stars.js',
  'js/kid.js', 'js/seasons.js', 'js/wardrobe.js', 'js/parent.js', 'js/runner.js', 'js/pose.js',
  'js/blow.js', 'js/game.js',
];
const RUNTIME_HOSTS = ['cdn.jsdelivr.net', 'storage.googleapis.com', 'fonts.googleapis.com', 'fonts.gstatic.com'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(caches.keys()
    .then(keys => Promise.all(keys.filter(k => k.startsWith('bulut-') && k !== CACHE && k !== 'bulut-runtime').map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);

  // kütüphane, model, yazı tipi: önce önbellek (sürümleri sabit)
  if (RUNTIME_HOSTS.includes(url.hostname)) {
    e.respondWith(caches.open('bulut-runtime').then(async c => {
      const hit = await c.match(req);
      if (hit) return hit;
      const res = await fetch(req);
      if (res.ok || res.type === 'opaque') c.put(req, res.clone());
      return res;
    }));
    return;
  }

  // oyunun kendi dosyaları: önce ağ (güncel kalsın), olmazsa önbellek
  if (url.origin === location.origin) {
    e.respondWith(fetch(req).then(res => {
      if (res.ok) { const copy = res.clone(); caches.open(CACHE).then(c => c.put(req, copy)); }
      return res;
    }).catch(() => caches.match(req).then(r => r || caches.match('index.html'))));
  }
});
