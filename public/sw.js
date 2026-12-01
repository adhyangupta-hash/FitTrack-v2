// ============================================================
// sw.js - the FitTrack "service worker"
// ============================================================
// A service worker is a small script the browser keeps running in the
// background for a website. It sits between the page and the internet,
// and is what lets FitTrack be installed like an app and still open
// when the connection is poor.
//
// Our strategy is "network first":
//   1. Ask the internet for the page or file, as normal.
//   2. If that works, show it and keep a copy in the cache.
//   3. If it fails (offline), show the cached copy instead.
// That way people always get the newest version when they are online.
//
// We never cache /api/... requests: logins and saved data must always
// come from the server itself.
// ============================================================

// Change this name when the caching rules change, so old caches are cleared.
const CACHE_NAME = "fittrack-v3";

// The core pages and files, saved as soon as the app is installed.
const CORE_FILES = [
  "/",
  "/landing.html",
  "/auth.html",
  "/dashboard.html",
  "/css/landing.css",
  "/css/auth.css",
  "/css/dashboard.css",
  "/js/landing.js",
  "/js/auth.js",
  "/js/app.js",
  "/js/features.js",
  "/js/exercises.js",
  "/js/pwa.js",
  "/assets/favicon.svg",
  "/assets/icon-192.png",
  "/manifest.webmanifest"
];

self.addEventListener("install", (event) => {
  event.waitUntil(caches.open(CACHE_NAME).then((cache) => cache.addAll(CORE_FILES)));
  self.skipWaiting(); // start using this version straight away
});

self.addEventListener("activate", (event) => {
  // Delete caches left over from older versions of this file.
  event.waitUntil(
    caches.keys().then((names) =>
      Promise.all(names.filter((name) => name !== CACHE_NAME).map((name) => caches.delete(name)))
    )
  );
  self.clients.claim();
});

self.addEventListener("fetch", (event) => {
  const request = event.request;
  const url = new URL(request.url);

  // Leave alone: other websites (YouTube, icon libraries), API calls,
  // and anything that is not a simple "GET" (like logging in).
  if (url.origin !== self.location.origin || url.pathname.startsWith("/api/") || request.method !== "GET") {
    return;
  }

  event.respondWith(
    fetch(request)
      .then((response) => {
        if (response.ok) {
          const copy = response.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(request, copy));
        }
        return response;
      })
      .catch(() =>
        caches.match(request, { ignoreSearch: true }).then((cached) => cached || caches.match("/dashboard.html"))
      )
  );
});
