/* خزانة — offline shell.
   Indexes: network-first (fresh counts when online, last copy when not).
   Shell assets: stale-while-revalidate (instant start, updated in the background).
   Media: never touched, the browser fetches it directly. */
const V = 'khazna-v10';
const SHELL = [
  './', 'index.html', 'app.css?v=1.0.6b', 'app.js?v=1.0.6b', 'manifest.webmanifest',
  'fonts/cairo-400-ar.woff2', 'fonts/cairo-400-lat.woff2',
  'fonts/amiri-700-ar.woff2', 'fonts/amiri-400-ar.woff2',
  'icons/icon-192.png', 'icons/icon-512.png'
];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(V).then(c => c.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(keys =>
    Promise.all(keys.filter(k => k !== V).map(k => caches.delete(k)))
  ).then(() => self.clients.claim()));
});

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== location.origin) return;   // media and fonts on other hosts: pass through

  // a navigation that cannot reach the network still gets the shell, never a blank page
  if (req.mode === 'navigate') {
    e.respondWith(
      fetch(req).then(r => {
        const copy = r.clone();
        caches.open(V).then(c => c.put(req, copy));
        return r;
      }).catch(() => caches.match(req)
        .then(hit => hit || caches.match('index.html'))
        .then(hit => hit || caches.match('./')))
    );
    return;
  }

  const isIndex = /(projects\.json|_manifest\.json|\/manifests\/)/.test(url.pathname);

  if (isIndex) {
    e.respondWith(
      fetch(req).then(r => {
        const copy = r.clone();
        caches.open(V).then(c => c.put(req, copy));
        return r;
      }).catch(() => caches.match(req).then(hit =>
        hit || new Response('{}', { headers: { 'content-type': 'application/json' } })))
    );
    return;
  }

  // shell: answer from cache at once, refresh the copy in the background
  e.respondWith(
    caches.match(req).then(hit => {
      const network = fetch(req).then(r => {
        if (r.ok && r.type === 'basic') {
          const copy = r.clone();
          caches.open(V).then(c => c.put(req, copy));
        }
        return r;
      }).catch(() => hit);
      return hit || network;
    })
  );
});
