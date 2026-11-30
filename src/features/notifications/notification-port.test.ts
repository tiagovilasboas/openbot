import assert from "node:assert/strict";
import test from "node:test";
import {
  notificationPort,
  type NotificationPermissionState,
  type NotificationPort,
} from "./notification-port.ts";
import {
  loadRoutineNews,
  saveRoutineNews,
  turnOnRoutineNews,
  type SettingStorage,
} from "./routine-news-setting.ts";
import {
  createRoutineNewsHandler,
  type RoutineNewsChange,
} from "./routine-news-handler.ts";
import {
  openThreadFromMessage,
  openThreadFromSearch,
  searchWithoutOpenThread,
} from "./notification-open.ts";
import type { RoutineNotice } from "./routine-news.ts";

const notice: RoutineNotice = {
  title: "Bot",
  body: "News",
  tag: "routine-r1",
  botId: "b1",
  threadId: "routine-r1",
};

function fakeNotification(permission: NotificationPermission) {
  const created: Array<{ title: string; options?: NotificationOptions }> = [];
  class Fake {
    static permission = permission;
    static async requestPermission() {
      return Fake.permission;
    }
    constructor(title: string, options?: NotificationOptions) {
      created.push({ title, options });
    }
  }
  return { Fake, created };
}

test("the port is unsupported where the browser has no Notification", async () => {
  const port = notificationPort({});
  assert.equal(port.permission(), "unsupported");
  assert.equal(await port.request(), "unsupported");
  await port.show(notice);
});

test("show goes through the service worker registration with the tag", async () => {
  const { Fake, created } = fakeNotification("granted");
  const shown: Array<{ title: string; options?: NotificationOptions }> = [];
  const port = notificationPort({
    Notification: Fake,
    registration: async () => ({
      showNotification: async (title, options) => {
        shown.push({ title, options });
      },
    }),
  });
  await port.show(notice);
  assert.equal(created.length, 0);
  assert.equal(shown[0].title, "Bot");
  assert.equal(shown[0].options?.tag, "routine-r1");
  assert.equal(shown[0].options?.body, "News");
  assert.deepEqual(shown[0].options?.data, {
    botId: "b1",
    threadId: "routine-r1",
  });
});

test("show falls back to new Notification without a registration", async () => {
  const { Fake, created } = fakeNotification("granted");
  const port = notificationPort({ Notification: Fake });
  await port.show(notice);
  assert.equal(created.length, 1);
  assert.equal(created[0].options?.tag, "routine-r1");
});

test("show never throws when the browser refuses", async () => {
  const { Fake } = fakeNotification("granted");
  const port = notificationPort({
    Notification: Fake,
    registration: async () => {
      throw new Error("no worker");
    },
  });
  await port.show(notice);
});

function memoryStorage(): SettingStorage & { data: Map<string, string> } {
  const data = new Map<string, string>();
  return {
    data,
    getItem: (k) => data.get(k) ?? null,
    setItem: (k, v) => void data.set(k, v),
    removeItem: (k) => void data.delete(k),
  };
}

test("the setting is off by default and survives a save", () => {
  const storage = memoryStorage();
  assert.equal(loadRoutineNews(storage), false);
  saveRoutineNews(true, storage);
  assert.equal(loadRoutineNews(storage), true);
  saveRoutineNews(false, storage);
  assert.equal(loadRoutineNews(storage), false);
});

function fakePort(
  permission: NotificationPermissionState,
  answer: NotificationPermissionState = permission,
): NotificationPort & { asked: number } {
  const port = {
    asked: 0,
    permission: () => permission,
    request: async () => {
      port.asked++;
      return answer;
    },
    show: async () => {},
  };
  return port;
}

test("turning on asks the browser and stays on only when it grants", async () => {
  const saved: boolean[] = [];
  const granted = fakePort("default", "granted");
  assert.equal(
    await turnOnRoutineNews(granted, (on) => saved.push(on)),
    "granted",
  );
  assert.equal(granted.asked, 1);
  assert.deepEqual(saved, [true]);
});

test("a refused permission keeps the setting off and reports the state", async () => {
  const saved: boolean[] = [];
  assert.equal(
    await turnOnRoutineNews(fakePort("default", "denied"), (on) =>
      saved.push(on),
    ),
    "denied",
  );
  const blocked = fakePort("denied");
  assert.equal(
    await turnOnRoutineNews(blocked, (on) => saved.push(on)),
    "denied",
  );
  assert.equal(blocked.asked, 0);
  assert.equal(
    await turnOnRoutineNews(fakePort("unsupported"), (on) => saved.push(on)),
    "unsupported",
  );
  assert.deepEqual(saved, [false, false, false]);
});

test("an already granted permission is not asked for again", async () => {
  const saved: boolean[] = [];
  const port = fakePort("granted");
  await turnOnRoutineNews(port, (on) => saved.push(on));
  assert.equal(port.asked, 0);
  assert.deepEqual(saved, [true]);
});

function change(overrides: Partial<RoutineNewsChange> = {}): RoutineNewsChange {
  return {
    botId: "b1",
    threadId: "routine-r1",
    before: [],
    after: [{ id: 1, role: "assistant", text: "**News**" }],
    afterFirstLoad: true,
    ...overrides,
  };
}

function handlerFor(opts: {
  enabled: boolean;
  permission: NotificationPermissionState;
}) {
  const shown: RoutineNotice[] = [];
  const handler = createRoutineNewsHandler({
    notifications: {
      permission: () => opts.permission,
      request: async () => opts.permission,
      show: async (n) => void shown.push(n),
    },
    enabled: () => opts.enabled,
    botName: () => "Weather",
    viewing: () => ({ botId: "b2", threadId: "main", pageVisible: true }),
  });
  return { handler, shown };
}

test("the handler shows one notification for a change worth it", () => {
  const { handler, shown } = handlerFor({
    enabled: true,
    permission: "granted",
  });
  handler.mirrored(change());
  assert.equal(shown.length, 1);
  assert.equal(shown[0].title, "Weather");
  assert.equal(shown[0].body, "News");
});

test("the handler stays quiet when off or when permission was revoked", () => {
  const off = handlerFor({ enabled: false, permission: "granted" });
  off.handler.mirrored(change());
  const revoked = handlerFor({ enabled: true, permission: "denied" });
  revoked.handler.mirrored(change());
  assert.equal(off.shown.length + revoked.shown.length, 0);
});

test("open requests come from the worker message or the address", () => {
  assert.deepEqual(
    openThreadFromMessage({ type: "OPEN_THREAD", botId: "b", threadId: "t" }),
    { botId: "b", threadId: "t" },
  );
  assert.equal(openThreadFromMessage({ type: "SKIP_WAITING" }), null);
  assert.equal(openThreadFromMessage(null), null);
  assert.equal(
    openThreadFromMessage({ type: "OPEN_THREAD", botId: "b" }),
    null,
  );
  assert.deepEqual(
    openThreadFromSearch("?x=1&notifyBot=b%201&notifyThread=routine-r1"),
    { botId: "b 1", threadId: "routine-r1" },
  );
  assert.equal(openThreadFromSearch("?notifyBot=b"), null);
  assert.equal(
    searchWithoutOpenThread("?x=1&notifyBot=b&notifyThread=t"),
    "?x=1",
  );
  assert.equal(searchWithoutOpenThread("?notifyBot=b&notifyThread=t"), "");
});
