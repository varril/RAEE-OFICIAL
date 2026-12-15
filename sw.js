const CACHE_NAME = "raee-episi-uns-v4";
const STATIC_ASSETS = [
  "/",
  "/index.html",
  "/styles.css",
  "/supabase-config.js",
  "/analytics-supabase.js",
  "/app.js",
  "/manifest.webmanifest",
  "/404.html",
  "/assets/logo-uns.png",
  "/assets/logo-episi.png",
  "/assets/equipo-raee-episi.jpg",
  "/assets/equipo-raee-episi-640w.jpg",
  "/assets/ciclo-vida-raee.png",
  "/assets/reutilizacion-casa.png",
  "/assets/almacenamiento-seguro.png",
  "/assets/entrega-uns.png"
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(STATIC_ASSETS)).catch(() => {})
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
  const req = event.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);

  // Nunca cachear llamadas a Supabase ni el panel admin
  if (url.hostname.includes("supabase.co") || url.pathname.startsWith("/admin")) {
    return;
  }

  // Network-first para HTML/JS/CSS para recibir actualizaciones al instante, con fallback offline
  if (req.mode === "navigate" || /\.(html|js|css)$/.test(url.pathname)) {
    event.respondWith(
      fetch(req)
        .then((res) => {
          const clone = res.clone();
          caches.open(CACHE_NAME).then((c) => c.put(req, clone)).catch(() => {});
          return res;
        })
        .catch(() => caches.match(req).then((r) => r || caches.match("/index.html")))
    );
    return;
  }

  // Cache-first con actualización en segundo plano para imágenes estáticas
  event.respondWith(
    caches.match(req).then((cached) => {
      const networkFetch = fetch(req)
        .then((res) => {
          const clone = res.clone();
          caches.open(CACHE_NAME).then((c) => c.put(req, clone)).catch(() => {});
          return res;
        })
        .catch(() => cached);
      return cached || networkFetch;
    })
  );
});
