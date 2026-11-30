import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import vm from "node:vm";

type Listener = (event: Record<string, unknown>) => void;

function loadWorker(
  options: {
    offline?: boolean;
    puts?: string[];
    adds?: string[];
    failAddFor?: string;
    cacheKeys?: string[];
    deletedKeys?: string[];
    navigationPreloadSupported?: boolean;
    windows?: unknown[];
    opened?: string[];
  } = {},
) {
  const {
    offline = false,
    puts = [],
    adds = [],
    failAddFor,
    cacheKeys = [],
    deletedKeys = [],
    navigationPreloadSupported = true,
    windows = [],
    opened = [],
  } = options;
  const listeners: Record<string, Listener> = {};
  const fetched: string[] = [];
  const cache = new Map<string, string>();
  let navigationPreloadEnabled = false;

  const self = {
    location: { origin: "https://bot.local" },
    addEventListener: (type: string, listener: Listener) => {
      listeners[type] = listener;
    },
    skipWaiting: async () => {},
    clients: {
      claim: async () => {},
      matchAll: async () => windows,
      openWindow: async (url: string) => {
        opened.push(url);
      },
    },
    registration: navigationPreloadSupported
      ? {
          navigationPreload: {
            enable: async () => {
              navigationPreloadEnabled = true;
            },
          },
        }
      : {},
  };
  const caches = {
    open: async () => ({
      add: async (url: string) => {
        if (url === failAddFor) throw new Error(`failed to fetch ${url}`);
        adds.push(url);
      },
      put: async (request: { url: string }) => {
        puts.push(request.url);
      },
    }),
    keys: async () => cacheKeys,
    delete: async (key: string) => {
      deletedKeys.push(key);
      return true;
    },
    match: async (request: string | { url: string }) => {
      const key = typeof request === "string" ? request : request.url;
      return cache.get(key);
    },
  };
  const context = vm.createContext({
    self,
    caches,
    URL,
    fetch: async (request: { url: string }) => {
      if (offline) throw new Error("offline");
      fetched.push(request.url);
      return { ok: true, clone: () => "copy" };
    },
  });
  const source = readFileSync(
    new URL("../../../public/sw.js", import.meta.url),
    "utf8",
  );
  vm.runInContext(source, context);
  return {
    listeners,
    fetched,
    cache,
    wasNavigationPreloadEnabled: () => navigationPreloadEnabled,
  };
}

function fetchEvent(
  url: string,
  method = "GET",
  mode = "cors",
  preloadResponse?: Promise<unknown>,
) {
  let responded: Promise<unknown> | undefined;
  return {
    event: {
      request: { url, method, mode },
      preloadResponse,
      respondWith: (response: Promise<unknown>) => {
        responded = response;
      },
    },
    responded: () => responded,
  };
}

test("install precaches shell assets resiliently even if one icon fails", async () => {
  const adds: string[] = [];
  const { listeners } = loadWorker({ adds, failAddFor: "/apple-icon" });
  let waitPromise: Promise<unknown> | undefined;
  listeners.install({
    waitUntil: (p: Promise<unknown>) => {
      waitPromise = p;
    },
  });
  await waitPromise;
  assert.ok(adds.includes("/"));
  assert.ok(adds.includes("/openbot-icon.svg"));
  assert.ok(adds.includes("/manifest.webmanifest"));
  assert.ok(adds.includes("/icon/192"));
  assert.ok(adds.includes("/icon/512"));
  assert.ok(adds.includes("/icon-maskable"));
  assert.ok(!adds.includes("/apple-icon"));
});

test("activate enables navigation preload and deletes stale shell caches", async () => {
  const deletedKeys: string[] = [];
  const { listeners, wasNavigationPreloadEnabled } = loadWorker({
    cacheKeys: ["openbot-shell-v4", "openbot-shell-v5"],
    deletedKeys,
  });
  let waitPromise: Promise<unknown> | undefined;
  listeners.activate({
    waitUntil: (p: Promise<unknown>) => {
      waitPromise = p;
    },
  });
  await waitPromise;
  assert.deepEqual(deletedKeys, ["openbot-shell-v4"]);
  assert.equal(wasNavigationPreloadEnabled(), true);
});

test("service worker ignores API calls and non-GET requests", () => {
  const { listeners } = loadWorker();
  for (const probe of [
    fetchEvent("https://bot.local/api/chat"),
    fetchEvent("https://bot.local/", "POST"),
    fetchEvent("https://other.example/x.js"),
  ]) {
    listeners.fetch(probe.event);
    assert.equal(probe.responded(), undefined);
  }
});

test("navigation uses preload or network and falls back to the cached shell offline", async () => {
  const preloaded = loadWorker();
  const withPreload = fetchEvent(
    "https://bot.local/",
    "GET",
    "navigate",
    Promise.resolve({ ok: true, source: "preload" }),
  );
  preloaded.listeners.fetch(withPreload.event);
  assert.equal(
    ((await withPreload.responded()) as { source: string }).source,
    "preload",
  );
  assert.deepEqual(preloaded.fetched, []);

  const online = loadWorker();
  const live = fetchEvent("https://bot.local/", "GET", "navigate");
  online.listeners.fetch(live.event);
  assert.equal(((await live.responded()) as { ok: boolean }).ok, true);

  const offline = loadWorker({ offline: true });
  offline.cache.set("/", "cached-shell");
  const down = fetchEvent("https://bot.local/", "GET", "navigate");
  offline.listeners.fetch(down.event);
  assert.equal(await down.responded(), "cached-shell");
});

test("unrelated same-origin requests are not intercepted", () => {
  const { listeners, fetched } = loadWorker();
  const other = fetchEvent("https://bot.local/some/page.json");
  listeners.fetch(other.event);
  assert.equal(other.responded(), undefined);
  assert.deepEqual(fetched, []);
});

test("build assets are cached on first fetch and reused offline", async () => {
  const puts: string[] = [];
  const first = loadWorker({ puts });
  const asset = fetchEvent("https://bot.local/_next/static/app.js");
  first.listeners.fetch(asset.event);
  await asset.responded();
  await new Promise((resolve) => setImmediate(resolve));
  assert.deepEqual(puts, ["https://bot.local/_next/static/app.js"]);

  const offline = loadWorker({ offline: true });
  offline.cache.set("https://bot.local/_next/static/app.js", "cached-js");
  const again = fetchEvent("https://bot.local/_next/static/app.js");
  offline.listeners.fetch(again.event);
  assert.equal(await again.responded(), "cached-js");
});

test("static shell assets use stale-while-revalidate", async () => {
  const puts: string[] = [];
  const swr = loadWorker({ puts });
  swr.cache.set("https://bot.local/openbot-icon.svg", "cached-svg");
  const icon = fetchEvent("https://bot.local/openbot-icon.svg");
  swr.listeners.fetch(icon.event);
  assert.equal(await icon.responded(), "cached-svg");
  await new Promise((resolve) => setImmediate(resolve));
  assert.deepEqual(swr.fetched, ["https://bot.local/openbot-icon.svg"]);
  assert.deepEqual(puts, ["https://bot.local/openbot-icon.svg"]);

  const missPuts: string[] = [];
  const miss = loadWorker({ puts: missPuts });
  const manifest = fetchEvent("https://bot.local/manifest.webmanifest");
  miss.listeners.fetch(manifest.event);
  assert.equal(((await manifest.responded()) as { ok: boolean }).ok, true);
  await new Promise((resolve) => setImmediate(resolve));
  assert.deepEqual(missPuts, ["https://bot.local/manifest.webmanifest"]);
});

function clickNotification(
  listeners: Record<string, Listener>,
  data: unknown,
): { closed: () => boolean; done: () => Promise<unknown> } {
  let closed = false;
  let waited: Promise<unknown> = Promise.resolve();
  listeners.notificationclick({
    notification: {
      data,
      close: () => {
        closed = true;
      },
    },
    waitUntil: (p: Promise<unknown>) => {
      waited = p;
    },
  });
  return { closed: () => closed, done: () => waited };
}

test("a notification click focuses an open page and tells it which thread", async () => {
  const messages: unknown[] = [];
  let focused = 0;
  const page = {
    visibilityState: "visible",
    postMessage: (m: unknown) => messages.push(m),
    focus: async () => {
      focused++;
    },
  };
  const opened: string[] = [];
  const { listeners } = loadWorker({ windows: [page], opened });
  const click = clickNotification(listeners, {
    botId: "b1",
    threadId: "routine-r1",
  });
  await click.done();
  assert.equal(click.closed(), true);
  assert.equal(focused, 1);
  assert.deepEqual(JSON.parse(JSON.stringify(messages)), [
    { type: "OPEN_THREAD", botId: "b1", threadId: "routine-r1" },
  ]);
  assert.deepEqual(opened, []);
});

test("a notification click with no page open opens one on the thread", async () => {
  const opened: string[] = [];
  const { listeners } = loadWorker({ windows: [], opened });
  await clickNotification(listeners, {
    botId: "b 1",
    threadId: "routine-r1",
  }).done();
  assert.deepEqual(opened, ["/?notifyBot=b%201&notifyThread=routine-r1"]);
});

test("a notification click without a thread just brings the app forward", async () => {
  const messages: unknown[] = [];
  const page = {
    visibilityState: "hidden",
    postMessage: (m: unknown) => messages.push(m),
    focus: async () => {},
  };
  const { listeners } = loadWorker({ windows: [page] });
  await clickNotification(listeners, undefined).done();
  assert.deepEqual(messages, []);
});
