const CACHE_NAME = "abu-dhabi-26-v30";
const APP_SHELL = [
  "./",
  "./index.html",
  "./manifest.webmanifest",
  "./assets/styles.css",
  "./assets/icon.svg",
  "./assets/icon-192.png",
  "./assets/icon-512.png",
  "./assets/apple-touch-icon.png",
  "./assets/hotel-marriott-palm.jpg",
  "./assets/hotel-w-abudhabi.jpg",
  "./assets/logo-f1-machaca.jpg",
  "./assets/hero-f1-abudhabi.jpg",
  "./assets/badge-mercedes-paddock.jpg",
  "./assets/badge-tagheuer-paddock.jpg",
  "./assets/day-02.jpg",
  "./assets/day-03.jpg",
  "./assets/day-04.jpg",
  "./assets/day-05.jpg",
  "./assets/day-06.jpg",
  "./assets/day-07.jpg",
  "./assets/day-08.jpg",
  "./assets/concert-02.jpg",
  "./assets/concert-03.jpg",
  "./assets/concert-04.jpg",
  "./assets/concert-05.jpg",
  "./assets/concert-06.jpg",
  "./js/default-state.js",
  "./js/app.js",
  "./js/i18n.js",
  "./js/storage.js",
  "./js/notes-scanner.js",
  "./js/qr.js",
  "./js/print.js",
  "./data/trip-state.json"
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(APP_SHELL))
  );
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)))
    )
  );
  self.clients.claim();
});

self.addEventListener("fetch", (event) => {
  const url = new URL(event.request.url);
  if (url.origin !== self.location.origin) return;

  // Network-first for trip-state.json so online checks get fresh data
  if (url.pathname.endsWith("/data/trip-state.json")) {
    event.respondWith(
      fetch(event.request)
        .then((res) => {
          const copy = res.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put("./data/trip-state.json", copy));
          return res;
        })
        .catch(() => caches.match("./data/trip-state.json"))
    );
    return;
  }

  // Cache-first for app shell
  event.respondWith(
    caches.match(event.request).then((cached) => {
      if (cached) return cached;
      return fetch(event.request).then((res) => {
        if (event.request.method === "GET" && res.status === 200) {
          const copy = res.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(event.request, copy));
        }
        return res;
      });
    })
  );
});
