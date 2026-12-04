import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import vm from "node:vm";

type Listener = (event: Record<string, unknown>) => void;
type Shown = { title: string; options: Record<string, unknown> };
type Sent = {
  url: string;
  init: { headers: Record<string, string>; body: string };
};

const ENDPOINT = "https://fcm.googleapis.com/fcm/send/abc";

function loadWorker(
  options: {
    windows?: Array<Record<string, unknown>>;
    subscribed?: boolean;
    news?: { ok: boolean; notices?: unknown } | "throw";
    onScreen?: Shown[];
    language?: string;
  } = {},
) {
  const { windows = [], subscribed = true, onScreen = [] } = options;
  const listeners: Record<string, Listener> = {};
  const shown: Shown[] = [];
  const sent: Sent[] = [];
  const store = new Map<string, string>();

  const self = {
    navigator: { language: options.language ?? "pt-BR" },
    addEventListener: (type: string, listener: Listener) => {
      listeners[type] = listener;
    },
    skipWaiting: async () => {},
    clients: { matchAll: async () => windows },
    registration: {
      pushManager: {
        getSubscription: async () =>
          subscribed ? { endpoint: ENDPOINT } : null,
      },
      showNotification: async (
        title: string,
        notificationOptions: Record<string, unknown>,
      ) => {
        shown.push({ title, options: notificationOptions });
      },
      getNotifications: async () =>
        onScreen.map(({ title, options: o }) => ({ title, ...o })),
    },
  };
  const caches = {
    open: async () => ({
      put: async (key: string, response: { text(): Promise<string> }) => {
        store.set(key, await response.text());
      },
      delete: async (key: string) => store.delete(key),
      match: async (key: string) => {
        const value = store.get(key);
        return value === undefined ? undefined : { text: async () => value };
      },
    }),
  };
  const context = vm.createContext({
    self,
    caches,
    URL,
    Response: class {
      #text: string;
      constructor(text: string) {
        this.#text = text;
      }
      async text() {
        return this.#text;
      }
    },
    fetch: async (url: string, init: Sent["init"]) => {
      sent.push({ url, init });
      const news = options.news ?? { ok: true, notices: [] };
      if (news === "throw") throw new Error("offline");
      return { ok: news.ok, json: async () => ({ notices: news.notices }) };
    },
  });
  vm.runInContext(
    readFileSync(new URL("../../../public/sw.js", import.meta.url), "utf8"),
    context,
  );

  async function fire(type: string, data?: unknown) {
    let wait: Promise<unknown> | undefined;
    listeners[type]!({
      data,
      waitUntil: (p: Promise<unknown>) => {
        wait = p;
      },
    });
    await wait;
  }
  return { fire, shown, sent, store };
}

const notice = (n: number) => ({
  title: "Chief of Staff",
  body: `news ${n}`,
  tag: `routine:r${n}`,
  botId: "chief",
  threadId: `routine:r${n}`,
});

test("push: a focused page is told to refresh and no notification shows", async () => {
  const posted: unknown[] = [];
  const page = {
    visibilityState: "visible",
    focused: true,
    postMessage: (message: unknown) => posted.push(message),
  };
  const { fire, shown, sent } = loadWorker({ windows: [page] });
  await fire("push");
  // Objects made inside the vm come from another realm: compare as JSON.
  assert.equal(
    JSON.stringify(posted),
    JSON.stringify([{ type: "ROUTINE_NEWS" }]),
  );
  assert.deepEqual(shown, []);
  assert.deepEqual(sent, []);
});

test("push: asks the server for this subscriber's news and shows each one", async () => {
  const { fire, shown, sent } = loadWorker({
    news: { ok: true, notices: [notice(1), notice(2)] },
  });
  await fire("push");
  assert.equal(sent.length, 1);
  assert.equal(sent[0]!.url, "/api/notifications/news");
  assert.deepEqual(JSON.parse(sent[0]!.init.body), { endpoint: ENDPOINT });
  assert.equal(sent[0]!.init.headers["x-openbot-client"], "1");
  assert.equal(sent[0]!.init.headers.authorization, undefined);
  assert.deepEqual(
    shown.map((s) => [s.title, s.options.body, s.options.tag]),
    [
      ["Chief of Staff", "news 1", "routine:r1"],
      ["Chief of Staff", "news 2", "routine:r2"],
    ],
  );
  assert.equal(
    JSON.stringify(shown[0]!.options.data),
    JSON.stringify({ botId: "chief", threadId: "routine:r1" }),
  );
});

test("push: the access token the page handed over goes as a Bearer header", async () => {
  const { fire, sent, store } = loadWorker({
    news: { ok: true, notices: [notice(1)] },
  });
  await fire("message", { type: "PUSH_CONTEXT", token: "s3cret" });
  assert.equal(store.size, 1);
  await fire("push");
  assert.equal(sent[0]!.init.headers.authorization, "Bearer s3cret");
  await fire("message", { type: "PUSH_CONTEXT", token: null });
  assert.equal(store.size, 0);
});

test("push: a refused or failed ask still ends in a plain notification", async () => {
  for (const news of [{ ok: false }, "throw"] as const) {
    const { fire, shown } = loadWorker({ news, language: "en-US" });
    await fire("push");
    assert.deepEqual(
      shown.map((s) => [s.title, s.options.body, s.options.tag]),
      [["Open Bot", "A routine has news.", "routine-news"]],
    );
  }
  const { fire, shown } = loadWorker({ subscribed: false });
  await fire("push");
  assert.equal(shown[0]!.options.body, "Uma rotina tem novidade.");
});

test("push: news already taken keeps the notification on screen, quietly", async () => {
  const onScreen = [
    { title: "Chief of Staff", options: { body: "news 1", tag: "routine:r1" } },
  ];
  const { fire, shown } = loadWorker({
    news: { ok: true, notices: [] },
    onScreen,
  });
  await fire("push");
  assert.equal(shown.length, 1);
  assert.equal(shown[0]!.title, "Chief of Staff");
  assert.equal(shown[0]!.options.tag, "routine:r1");
  assert.equal(shown[0]!.options.silent, true);
});
