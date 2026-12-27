const CACHE_NAME = "kwikkwash-team-shell-v5-kw09";
const APP_PATH = "/kwikkwash/teamlogin/";
const APP_SHELL = [
  APP_PATH,
  `${APP_PATH}index.html`,
  `${APP_PATH}styles.css`,
  `${APP_PATH}app.js?v=kw08a`,
  `${APP_PATH}offline.html`,
  `${APP_PATH}manifest.webmanifest?v=kw09`,
  `${APP_PATH}assets/kwikkwash-team-192.png?v=kw09`,
  `${APP_PATH}assets/kwikkwash-team-512.png?v=kw09`,
  `${APP_PATH}assets/kwikkwash-team-maskable-512.png?v=kw09`,
];

self.addEventListener("install", (event) => {
  event.waitUntil(caches.open(CACHE_NAME).then((cache) => cache.addAll(APP_SHELL)));
  // Activate naturally when existing clients close.
});

self.addEventListener("activate", (event) => {
  // Preserve prior shell caches until migration is complete.
});

self.addEventListener("fetch", (event) => {
  if (event.request.method !== "GET") return;
  const url = new URL(event.request.url);
  if (url.origin !== self.location.origin || !url.pathname.startsWith(APP_PATH)) return;

  if (event.request.mode === "navigate") {
    event.respondWith(
      fetch(event.request).catch(() => caches.open(CACHE_NAME).then(cache => cache.match(`${APP_PATH}offline.html`)))
    );
    return;
  }

  event.respondWith(
    caches.open(CACHE_NAME).then(cache => cache.match(event.request)).then((cached) => cached || fetch(event.request))
  );
});
