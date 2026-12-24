/* Mon petit jeu — fonctionnement hors connexion.
   Pour publier une mise à jour : changer le numéro de version ci-dessous. */
const CACHE = 'mon-petit-jeu-v33';
const ASSETS = [
  './', './index.html', './style.css', './app.js', './manifest.webmanifest',
  './fonts/baloo-2-latin-600-normal.woff2', './fonts/baloo-2-latin-800-normal.woff2',
  './fonts/nunito-latin-600-normal.woff2', './fonts/nunito-latin-800-normal.woff2',
  './icons/icon-192.png', './icons/icon-512.png', './icons/maskable-512.png', './icons/apple-touch-icon.png'
];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(ASSETS.map(u => new Request(u, { cache: 'reload' })))).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;   // GitHub (sauvegarde) : jamais par ici

  e.respondWith(
    caches.open(CACHE).then(async cache => {
      const cached = await cache.match(req, { ignoreSearch: true });
      // tout de suite depuis le téléphone, sans toucher au réseau : une version est toujours complète,
      // jamais un mélange d'anciens et de nouveaux fichiers
      if (cached) return cached;
      const network = fetch(req).catch(() => null);
      // pas en mémoire : on attend le réseau 4 s au plus (réseau faible = pas d'attente sans fin)
      const res = await Promise.race([network, new Promise(r => setTimeout(() => r(null), 4000))]);
      if (res) return res;
      if (req.mode === 'navigate') return cache.match('./index.html');
      return new Response('', { status: 504 });
    })
  );
});
