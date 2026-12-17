// Offline for /spielbetrieb/ (rules, deadlines, glossary). Network first with a short timeout, so the
// pages stay current online and open from the cache in a hall without reception.
const CACHE = "spielbetrieb-v1";
const PRECACHE = [
  "/spielbetrieb/", "/spielbetrieb/regelwerk/", "/spielbetrieb/glossar/",
  "/spielbetrieb/spielbetrieb.css", "/spielbetrieb/spielbetrieb.js", "/spielbetrieb/pwa.js", "/spielbetrieb/fristen.json",
  "/spielbetrieb/regelwerk/regelwerk.css", "/spielbetrieb/regelwerk/regelwerk.js",
  "/spielbetrieb/glossar/glossar.css", "/spielbetrieb/glossar/glossar.js", "/spielbetrieb/glossar.json",
  "/spielbetrieb/manifest.webmanifest", "/spielbetrieb/icons/icon-192.png",
  "/shell/tokens.css", "/shell/ui.css", "/shell/tt-shell.js",
  "/shell/fonts/roboto-regular.woff2", "/shell/fonts/roboto-medium.woff2", "/shell/fonts/roboto-bold.woff2",
  "/assets/favicon.svg",
];
const TIMEOUT = 3000;

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(PRECACHE.map((u) => new Request(u, { cache: "reload" })))).then(() => self.skipWaiting()));
});

self.addEventListener("activate", (e) => {
  e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k.startsWith("spielbetrieb-") && k !== CACHE).map((k) => caches.delete(k))))
    .then(() => self.clients.claim()));
});

const cacheable = (url) => url.origin === location.origin
  && (url.pathname.startsWith("/spielbetrieb/") || url.pathname.startsWith("/shell/") || url.pathname.startsWith("/assets/"))
  && !url.pathname.endsWith(".ics");

self.addEventListener("fetch", (e) => {
  const req = e.request;
  const url = new URL(req.url);
  if (req.method !== "GET" || !cacheable(url)) return;
  e.respondWith((async () => {
    const cache = await caches.open(CACHE);
    const key = req.mode === "navigate" ? url.origin + url.pathname : req;   // ?q= and #anchors share the page
    const network = fetch(req).then((res) => {
      if (res.ok) cache.put(key, res.clone());
      return res;
    });
    const cached = await cache.match(key, { ignoreSearch: req.mode === "navigate" });
    if (!cached) return network;
    const timeout = new Promise((resolve) => setTimeout(() => resolve(cached), TIMEOUT));
    e.waitUntil(network.catch(() => {}));
    return Promise.race([network.catch(() => cached), timeout]);
  })());
});

self.addEventListener("message", async (e) => {
  if (e.data !== "status") return;
  const cache = await caches.open(CACHE);
  const missing = (await Promise.all(PRECACHE.map((u) => cache.match(u)))).filter((r) => !r).length;
  e.source.postMessage({ type: "status", offline: missing === 0 });
});
