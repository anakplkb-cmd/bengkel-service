const CACHE_NAME = "servismotor-v8";
const APP_SHELL = [
  "./",
  "./index.html",
  "./styles.css",
  "./auth.css",
  "./scan.css",
  "./etalase.css",
  "./laporan.css",
  "./config.js",
  "./db.js",
  "./icons.js",
  "./ui.js",
  "./app.js",
  "./screens.js",
  "./pages.js",
  "./dashboard.js",
  "./nota.js",
  "./settings.js",
  "./scanner.js",
  "./opname.js",
  "./barcode.js",
  "./etalase.js",
  "./laporan-cetak.js",
  "./manifest.json",
  "./icon-192.png",
  "./icon-512.png"
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(APP_SHELL)).then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  // Data Supabase tidak di-cache agar selalu real-time
  if (url.hostname.endsWith("supabase.co")) return;

  // Network dulu, cache sebagai cadangan saat offline
  event.respondWith(
    fetch(req)
      .then((res) => {
        const copy = res.clone();
        caches.open(CACHE_NAME).then((cache) => cache.put(req, copy)).catch(() => {});
        return res;
      })
      .catch(() => caches.match(req).then((cached) => cached || caches.match("./index.html")))
  );
});
