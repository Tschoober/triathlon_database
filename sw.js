/* Service Worker: macht die App installierbar und startet sie auch ohne Netz.
   Er speichert nur die App-Dateien. Die Trainingsdaten liegen in der App selbst
   (Gerätespeicher) und im privaten GitHub-Daten-Repository.
   Version und Dateiliste setzt build.mjs beim Bauen ein. */
const CACHE = 'tricloud-app-2c9cd45ffe';
const CORE = ["./","./index.html","./assets/app-267b50a8ac.js","./assets/app-288ab9e293.css","./manifest.webmanifest","./favicon.svg","./icon-192.png","./icon-512.png","./apple-touch-icon.png"];

self.addEventListener('install', (event) => {
  self.skipWaiting();
  event.waitUntil(caches.open(CACHE).then((cache) => cache.addAll(CORE).catch(() => undefined)));
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith('tricloud-app-') && k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  // Anfragen an GitHub, Gemini usw. nie anfassen
  if (url.origin !== self.location.origin) return;

  // Seitenaufruf: zuerst Netz (neue Version), sonst gespeicherte Version
  if (req.mode === 'navigate') {
    event.respondWith(
      fetch(req)
        .then((res) => {
          if (res && res.ok) {
            const copy = res.clone();
            caches.open(CACHE).then((cache) => cache.put('./index.html', copy));
          }
          return res;
        })
        .catch(() => caches.match('./index.html').then((hit) => hit || caches.match('./')))
    );
    return;
  }

  // App-Dateien (JS, CSS, Icons): zuerst Cache, sonst Netz und merken
  event.respondWith(
    caches.match(req).then(
      (hit) =>
        hit ||
        fetch(req).then((res) => {
          if (res && res.ok) {
            const copy = res.clone();
            caches.open(CACHE).then((cache) => cache.put(req, copy));
          }
          return res;
        })
    )
  );
});
