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

// Web Push state outside the versioned shell cache, so an update keeps it.
const PUSH_STATE = "openbot-push-v1";
const PUSH_TOKEN_KEY = "/__openbot/push-token";
const NEWS_FALLBACK = {
  pt: "Uma rotina tem novidade.",
  en: "A routine has news.",
  es: "Una rutina tiene novedades.",
};

self.addEventListener("message", (event) => {
  if (event.data && event.data.type === "SKIP_WAITING") self.skipWaiting();
  // The page hands over its access token (OPENBOT_ACCESS_TOKEN), so a push
  // can ask /api/notifications/news while no page is open.
  if (event.data && event.data.type === "PUSH_CONTEXT") {
    event.waitUntil(savePushToken(event.data.token));
  }
});

async function savePushToken(token) {
  const cache = await caches.open(PUSH_STATE);
  if (typeof token === "string" && token) {
    await cache.put(PUSH_TOKEN_KEY, new Response(token));
  } else {
    await cache.delete(PUSH_TOKEN_KEY);
  }
}

async function readPushToken() {
  const cache = await caches.open(PUSH_STATE);
  const hit = await cache.match(PUSH_TOKEN_KEY);
  return hit ? hit.text() : null;
}

// The notices this subscriber has not seen, or null when the server could
// not be asked (offline, refused).
async function fetchRoutineNews(endpoint) {
  const headers = {
    "content-type": "application/json",
    "x-openbot-client": "1",
  };
  const token = await readPushToken();
  if (token) headers.authorization = "Bearer " + token;
  try {
    const response = await fetch("/api/notifications/news", {
      method: "POST",
      headers,
      body: JSON.stringify({ endpoint }),
      credentials: "same-origin",
    });
    if (!response.ok) return null;
    const body = await response.json();
    return Array.isArray(body.notices) ? body.notices : null;
  } catch {
    return null;
  }
}

function newsFallbackBody() {
  const language = String(self.navigator?.language || "en").slice(0, 2);
  return NEWS_FALLBACK[language] || NEWS_FALLBACK.en;
}

// A push carries no content: it only says a routine wrote something. A
// focused page refreshes itself; otherwise this worker asks the server and
// shows one notification per thread. A push must always end in a
// notification when no page is focused, so a failed ask shows a plain one.
async function showRoutineNews() {
  const windows = await self.clients.matchAll({
    type: "window",
    includeUncontrolled: true,
  });
  const focused = windows.find(
    (client) => client.visibilityState === "visible" && client.focused,
  );
  if (focused) {
    focused.postMessage({ type: "ROUTINE_NEWS" });
    return;
  }
  const subscription = await self.registration.pushManager.getSubscription();
  const notices = subscription
    ? await fetchRoutineNews(subscription.endpoint)
    : null;
  if (notices && notices.length > 0) {
    await Promise.all(
      notices.map((notice) =>
        self.registration.showNotification(notice.title, {
          body: notice.body,
          tag: notice.tag,
          data: { botId: notice.botId, threadId: notice.threadId },
        }),
      ),
    );
    return;
  }
  if (notices) {
    // Another push already took this news: keep what is on screen.
    const shown = await self.registration.getNotifications();
    const latest = shown[shown.length - 1];
    if (latest) {
      await self.registration.showNotification(latest.title, {
        body: latest.body,
        tag: latest.tag,
        data: latest.data,
        silent: true,
      });
      return;
    }
  }
  await self.registration.showNotification("Open Bot", {
    body: newsFallbackBody(),
    tag: "routine-news",
  });
}

self.addEventListener("push", (event) => {
  event.waitUntil(showRoutineNews());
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
              .filter((key) => key !== CACHE && key !== PUSH_STATE)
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
