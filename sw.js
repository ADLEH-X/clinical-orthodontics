/**
 * OrthoClinical — Offline-First Service Worker
 * Pre-caches all application HTML, CSS, JS, local WOFF2 fonts, and clinical seed data
 * so the application opens and functions 100% offline even after closing the browser.
 */

const CACHE_NAME = "orthoclinical-offline-v5";

const CORE_ASSETS = [
  "./",
  "./index.html",
  "./fonts.css",
  "./styles.css",
  "./manifest.webmanifest",
  "./assets/icons/app-icon.svg",
  "./assets/fonts/dm-mono-normal-400.woff2",
  "./assets/fonts/dm-mono-normal-500.woff2",
  "./assets/fonts/fraunces-italic-400-600.woff2",
  "./assets/fonts/fraunces-normal-400-700.woff2",
  "./assets/fonts/instrument-sans-normal-400-700.woff2",
  "./data/clinical-library.js",
  "./js/journals-sjr.js",
  "./js/taxonomy-engine.js",
  "./js/clinical-synthesizer.js",
  "./js/offline-store.js",
  "./js/clinical-sync.js",
  "./js/smart-search.js",
  "./js/app.js"
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(CACHE_NAME)
      .then((cache) => cache.addAll(CORE_ASSETS))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((key) => key !== CACHE_NAME)
            .map((key) => caches.delete(key))
        )
      )
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;

  const url = new URL(req.url);

  // Network-first for same-origin static assets; skip cross-origin & /api/ endpoints
  if (url.origin !== self.location.origin || url.pathname.startsWith("/api/")) {
    return;
  }

  event.respondWith(
    fetch(req)
      .then((networkResponse) => {
        if (networkResponse && networkResponse.status === 200) {
          const clone = networkResponse.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(req, clone));
        }
        return networkResponse;
      })
      .catch(() => caches.match(req).then((cached) => cached || caches.match("./index.html")))
  );
});
