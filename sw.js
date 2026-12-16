/* Surgery II (NMD4202) Q-Bank: offline cache for the installed (Add to Home Screen) app.
   Page loads are network-first, so a new deploy shows up at once when online; when offline
   (or the network takes over 6 s), the last cached copy opens instead.
   Bump CACHE when the list of cached files changes. */
const CACHE = "s2-qbank-v1";
const CORE = ["./", "./manifest.webmanifest", "./icon-192.png", "./icon-512.png", "./apple-touch-icon.png"];

self.addEventListener("install", function (event) {
  event.waitUntil(
    caches.open(CACHE).then(function (cache) { return cache.addAll(CORE); }).then(function () { return self.skipWaiting(); })
  );
});

self.addEventListener("activate", function (event) {
  event.waitUntil(
    caches.keys().then(function (keys) {
      return Promise.all(keys.filter(function (k) { return k.indexOf("s2-qbank-") === 0 && k !== CACHE; })
        .map(function (k) { return caches.delete(k); }));
    }).then(function () { return self.clients.claim(); })
  );
});

function networkFirst(event) {
  const req = event.request;
  return caches.open(CACHE).then(function (cache) {
    return cache.match(req, { ignoreSearch: true }).then(function (hit) { return hit || cache.match("./"); }).then(function (cached) {
      const net = fetch(req).then(function (res) {
        if (res && res.ok && res.type === "basic") {
          const copy = res.clone();
          const path = new URL(req.url).pathname;
          const isApp = /\/(index\.html)?$/.test(path);
          event.waitUntil(Promise.all([cache.put(req, copy.clone()), isApp ? cache.put("./", copy) : Promise.resolve()]));
        }
        return res;
      });
      if (!cached) return net;
      const slow = new Promise(function (resolve) { setTimeout(function () { resolve(cached); }, 6000); });
      return Promise.race([net.catch(function () { return cached; }), slow]);
    });
  });
}

self.addEventListener("fetch", function (event) {
  const req = event.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin || url.pathname.indexOf("/_vercel/") === 0) return;
  if (req.mode === "navigate") {
    event.respondWith(networkFirst(event));
    return;
  }
  event.respondWith(caches.match(req).then(function (hit) { return hit || fetch(req); }));
});
