// Service worker da Vitas.
// Estratégia "cache-first" com atualização em segundo plano: a app abre logo a
// partir da cópia guardada (sem esperar pela rede, que era o que mostrava um
// ecrã branco ao abrir no iPhone) e, ao mesmo tempo, vai buscar a versão nova.
// Uma versão nova (CACHE diferente) instala-se sozinha e a app recarrega-se.
// Os dados do utilizador NÃO passam por aqui (ficam no localStorage).
const CACHE = 'vitas-v55';
// O motor do recorte (15 MB) só se descarrega quando é usado e fica guardado à
// parte, para não ter de vir outra vez em cada versão nova da app.
const CUT = 'vitas-recorte-1';
const ASSETS = [
  './',
  './index.html',
  './css/style.css',
  './js/app.js',
  './js/scene.js',
  './js/stage.js',
  './js/cut.js',
  './js/store.js',
  './js/utils.js',
  './js/icons.js',
  './js/sync.js',
  './js/social.js',
  './js/family.js',
  './js/config.js',
  './js/vendor/supabase.js',
  './fonts/inter.woff2',
  './img/vitara.webp',
  './manifest.webmanifest',
  './icons/apple-touch-icon.png',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/favicon.png'
];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(ASSETS)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE && k !== CUT).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== self.location.origin) return;
  if (req.url.includes('/js/vendor/recorte/')) {
    e.respondWith(caches.open(CUT).then(async (cache) => {
      const hit = await cache.match(req);
      if (hit) return hit;
      const res = await fetch(req);
      if (res.ok) await cache.put(req, res.clone());
      return res;
    }));
    return;
  }
  const nav = req.mode === 'navigate';
  e.respondWith(caches.open(CACHE).then(async (cache) => {
    const hit = (await cache.match(req, { ignoreSearch: nav })) || (nav ? await cache.match('./') : null);
    const net = fetch(req)
      .then((res) => { if (res && res.ok) cache.put(nav ? './' : req, res.clone()); return res; })
      .catch(() => null);
    if (hit) { e.waitUntil(net); return hit; }
    return (await net) || (await cache.match('./index.html')) || Response.error();
  }));
});

self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  e.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((list) => {
      for (const c of list) if ('focus' in c) return c.focus();
      return self.clients.openWindow('./');
    })
  );
});
