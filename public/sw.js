// Minimal app-shell service worker. It never touches /api/* or non-GET
// requests, so model replies and credentials are never cached.
const CACHE = "openbot-shell-v5";
const SHELL = [
  "/",
  "/openbot-icon.svg",
  "/manifest.webmanifest",
  "/icon/192",
  "/icon/512",
  "/icon-maskable",
  "/apple-icon",
];

self.addEventListener("install", (event) => {
  // No skipWaiting here: an updated worker waits until the page, after the
  // user agrees (see the SKIP_WAITING message below), so a reload never swaps
  // the build under an open chat.
  event.waitUntil(
    caches
      .open(CACHE)
      .then((cache) => Promise.allSettled(SHELL.map((url) => cache.add(url)))),
  );
});

self.addEventListener("message", (event) => {
  if (event.data && event.data.type === "SKIP_WAITING") self.skipWaiting();
});

// A click on a routine's notification brings the app forward on that thread.
// An open page is told by message; with none open, the page that opens reads
// the request from its address (see notification-open.ts).
self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const data = event.notification.data || {};
  const botId = data.botId;
  const threadId = data.threadId;
  const wanted = typeof botId === "string" && typeof threadId === "string";
  event.waitUntil(
    (async () => {
      const windows = await self.clients.matchAll({
        type: "window",
        includeUncontrolled: true,
      });
      const target =
        windows.find((client) => client.visibilityState === "visible") ||
        windows[0];
      if (target) {
        if (wanted) {
          target.postMessage({ type: "OPEN_THREAD", botId, threadId });
        }
        return target.focus();
      }
      const query = wanted
        ? "?notifyBot=" +
          encodeURIComponent(botId) +
          "&notifyThread=" +
          encodeURIComponent(threadId)
        : "";
      return self.clients.openWindow("/" + query);
    })(),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    Promise.all([
      caches
        .keys()
        .then((keys) =>
          Promise.all(
            keys
              .filter((key) => key !== CACHE)
              .map((key) => caches.delete(key)),
          ),
        ),
      self.registration?.navigationPreload?.enable(),
    ]).then(() => self.clients.claim()),
  );
});

self.addEventListener("fetch", (event) => {
  const request = event.request;
  if (request.method !== "GET") return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  if (url.pathname.startsWith("/api/")) return;

  if (request.mode === "navigate") {
    event.respondWith(
      (async () => {
        try {
          const preload = await event.preloadResponse;
          if (preload) return preload;
          return await fetch(request);
        } catch {
          return caches.match("/");
        }
      })(),
    );
    return;
  }

  if (url.pathname.startsWith("/_next/static/")) {
    // Hashed, immutable build assets: cache-first so the shell can hydrate offline.
    event.respondWith(
      caches.match(request).then(
        (cached) =>
          cached ||
          fetch(request).then((response) => {
            if (response.ok) {
              const copy = response.clone();
              caches.open(CACHE).then((cache) => cache.put(request, copy));
            }
            return response;
          }),
      ),
    );
    return;
  }

  const isStaticShellAsset =
    url.pathname !== "/" &&
    (SHELL.includes(url.pathname) || url.pathname.startsWith("/icon/"));

  if (isStaticShellAsset) {
    // Stale-while-revalidate for static shell assets.
    event.respondWith(
      caches.match(request).then((cached) => {
        const network = fetch(request).then((response) => {
          if (response.ok) {
            const copy = response.clone();
            caches.open(CACHE).then((cache) => cache.put(request, copy));
          }
          return response;
        });
        if (cached) {
          network.catch(() => {});
          return cached;
        }
        return network;
      }),
    );
  }
});
