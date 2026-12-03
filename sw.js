/* Service Worker: macht die App installierbar und startet sie auch ohne Netz.
   Er speichert nur die App-Dateien. Die Trainingsdaten liegen in der App selbst
   (Gerätespeicher) und in der Datenbank-Datei im gewählten Ordner.
   Außerdem nimmt er Dateien entgegen, die auf Android über „Teilen → TriCloud“
   geschickt werden (Excel-Protokoll oder Datenbank-Datei).
   Version und Dateiliste setzt build.mjs beim Bauen ein. */
const CACHE = 'tricloud-app-fc5d860f07';
const CORE = ["./","./index.html","./assets/app-ca55af356c.js","./assets/app-acbe11f0e1.css","./manifest.webmanifest","./favicon.svg","./icon-192.png","./icon-512.png","./apple-touch-icon.png"];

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

const SHARE_CACHE = 'tricloud-geteilt';

self.addEventListener('fetch', (event) => {
  const req = event.request;
  // Geteilte Datei (Android „Teilen“) zwischenspeichern und die App öffnen
  if (req.method === 'POST' && new URL(req.url).pathname.endsWith('/teilen-empfangen')) {
    event.respondWith(
      (async () => {
        try {
          const form = await req.formData();
          const file = form.getAll('datei').find((f) => f && typeof f === 'object' && 'size' in f);
          if (file) {
            const cache = await caches.open(SHARE_CACHE);
            await cache.put(
              './geteilte-datei',
              new Response(file, {
                headers: { 'Content-Type': file.type || 'application/octet-stream', 'X-Dateiname': encodeURIComponent(file.name || 'geteilt') }
              })
            );
          }
        } catch (e) {
          /* ohne Datei einfach die App öffnen */
        }
        return Response.redirect('./?geteilt=1', 303);
      })()
    );
    return;
  }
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
