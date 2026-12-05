// Network first so updates arrive; cached copy when offline (e.g. no signal on the road).
const CACHE = 'iron-hud-v24';
const ASSETS = [
  './',
  'index.html',
  'style.css',
  'app.js',
  'effects.js',
  'voice.js',
  'manifest.webmanifest',
  'icons/icon-180.png',
  'icons/icon-512.png',
  'widget.html',
  'widgets/IronHUD.js',
  'widgets/HUD.js',
];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(ASSETS)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== location.origin) return;
  e.respondWith(
    fetch(req)
      .then((res) => {
        if (res.ok) {
          const copy = res.clone();
          caches.open(CACHE).then((c) => c.put(req, copy));
        }
        return res;
      })
      .catch(() => caches.match(req, { ignoreSearch: true }).then((r) => r || caches.match('index.html'))),
  );
});
