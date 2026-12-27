const CACHE = 'mym-v1';
// So lange wird auf das Netz gewartet, danach kommt die gespeicherte Version.
const WAIT = 2500;

self.addEventListener('install', () => {
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then(function (keys) {
        return Promise.all(keys.filter(function (k) { return k !== CACHE; })
          .map(function (k) { return caches.delete(k); }));
      })
      .then(function () { return self.clients.claim(); })
  );
});

// Netz zuerst, damit nach einem Upload sofort die neue Version da ist.
// Haengt das Netz, startet die App nach WAIT mit der gespeicherten Version;
// die neue wird im Hintergrund fertig geladen und gilt beim naechsten Start.
self.addEventListener('fetch', function (event) {
  var req = event.request;
  if (req.method !== 'GET') return;
  var own = new URL(req.url).origin === self.location.origin;

  var stored = function () {
    return caches.match(req, { ignoreSearch: own }).then(function (hit) {
      if (hit || !own || req.mode !== 'navigate') return hit;
      return caches.match('./index.html');
    });
  };

  var net = fetch(req).then(function (res) {
    if (own && !res.ok) return res;
    var copy = res.clone();
    var put = caches.open(CACHE).then(function (c) { return c.put(req, copy); }).catch(function () {});
    return put.then(function () { return res; }, function () { return res; });
  });
  event.waitUntil(net.catch(function () {}));

  event.respondWith(new Promise(function (resolve, reject) {
    var done = false;
    var give = function (r) { if (!done && r) { done = true; resolve(r); } };
    if (own) setTimeout(function () { if (!done) stored().then(give).catch(function () {}); }, WAIT);
    net.then(function (r) {
      // GitHub meldet einen Fehler: lieber die gespeicherte Version zeigen
      if (own && !r.ok) return stored().then(function (h) { give(h || r); });
      give(r);
    }).catch(function (e) {
      stored().then(function (h) { if (h) give(h); else if (!done) { done = true; reject(e); } }, reject);
    });
  }));
});
