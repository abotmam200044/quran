/* حفظ القرآن — service worker
   network-first for the app itself so a new build is never pinned behind an old cache;
   cache-first only for things that never change: fonts, icons, manifest. */
const VERSION = 'hifz-v1';
const SHELL = VERSION + '-shell';
const IMMUTABLE = VERSION + '-immutable';
const PAGE = './';
const PRECACHE = ['./icon-192.png', './icon-512.png', './icon-maskable-512.png', './manifest.json'];

self.addEventListener('install', function (e) {
  e.waitUntil(
    caches.open(IMMUTABLE)
      .then(function (c) { return c.addAll(PRECACHE); })
      .catch(function () { /* a missing icon must not block the install */ })
  );
});

self.addEventListener('activate', function (e) {
  e.waitUntil(
    caches.keys().then(function (keys) {
      return Promise.all(keys.map(function (k) {
        return (k === SHELL || k === IMMUTABLE) ? null : caches.delete(k);
      }));
    }).then(function () { return self.clients.claim(); })
  );
});

self.addEventListener('message', function (e) {
  if (e.data && e.data.type === 'SKIP_WAITING') self.skipWaiting();
});

function isFont(url) {
  return /^https:\/\/fonts\.(googleapis|gstatic)\.com\//.test(url);
}
function isImmutable(url) {
  if (!/\/quran\//.test(url)) return false;
  return /\.(png|ico|svg|webmanifest)$/.test(url) || /manifest\.json$/.test(url);
}

/* the app: always ask the network first, keep the answer for offline */
function networkFirst(req) {
  return fetch(req).then(function (res) {
    if (res && res.ok) {
      const copy = res.clone();
      caches.open(SHELL).then(function (c) {
        c.put(req, copy.clone()).catch(function () {});
        if (req.mode === 'navigate') c.put(PAGE, copy).catch(function () {});
      });
    }
    return res;
  }).catch(function () {
    return caches.match(req).then(function (hit) {
      return hit || caches.match(PAGE);
    });
  });
}

/* fonts and icons: cache first, fill the cache on the way through */
function cacheFirst(req) {
  return caches.match(req).then(function (hit) {
    if (hit) return hit;
    return fetch(req).then(function (res) {
      if (res && (res.ok || res.type === 'opaque')) {
        const copy = res.clone();
        caches.open(IMMUTABLE).then(function (c) { c.put(req, copy).catch(function () {}); });
      }
      return res;
    });
  });
}

self.addEventListener('fetch', function (e) {
  const req = e.request;
  if (req.method !== 'GET') return;
  if (req.mode === 'navigate') { e.respondWith(networkFirst(req)); return; }
  if (isFont(req.url) || isImmutable(req.url)) { e.respondWith(cacheFirst(req)); return; }
  /* quran text and audio stay live: no interception */
});
