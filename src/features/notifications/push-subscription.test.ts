import assert from "node:assert/strict";
import { test } from "node:test";
import {
  base64UrlToBytes,
  syncPushSubscription,
  type PushEnv,
} from "./push-subscription.ts";

const KEY = Buffer.from(new Uint8Array(65).fill(7)).toString("base64url");
const OTHER_KEY = new Uint8Array(65).fill(9).buffer;
const ENDPOINT = "https://fcm.googleapis.com/fcm/send/abc";

function fakeEnv(
  options: {
    existing?: { endpoint: string; key?: ArrayBuffer } | null;
    saveOk?: boolean;
    token?: string | null;
    noPush?: boolean;
  } = {},
) {
  const calls: Array<{
    url: string;
    method: string;
    body?: unknown;
    auth: string | null;
  }> = [];
  const posted: unknown[] = [];
  const unsubscribed: string[] = [];
  const subscribedWith: Uint8Array[] = [];
  const make = (endpoint: string, key?: ArrayBuffer) => ({
    endpoint,
    options: { applicationServerKey: key ?? null },
    unsubscribe: async () => {
      unsubscribed.push(endpoint);
      return true;
    },
  });
  let current = options.existing
    ? make(options.existing.endpoint, options.existing.key)
    : null;
  const env: PushEnv = {
    registration: async () => ({
      pushManager: options.noPush
        ? undefined
        : {
            getSubscription: async () => current,
            subscribe: async ({ applicationServerKey }) => {
              subscribedWith.push(applicationServerKey);
              current = make(ENDPOINT, applicationServerKey.buffer);
              return current;
            },
          },
      active: { postMessage: (message: unknown) => posted.push(message) },
    }),
    fetch: async (url, init) => {
      const headers = new Headers(init.headers);
      calls.push({
        url,
        method: init.method ?? "GET",
        body: init.body ? JSON.parse(String(init.body)) : undefined,
        auth: headers.get("authorization"),
      });
      if (url.endsWith("/push-key")) return Response.json({ publicKey: KEY });
      return new Response("{}", {
        status: options.saveOk === false ? 400 : 200,
      });
    },
    readToken: () => options.token ?? null,
  };
  return { env, calls, posted, unsubscribed, subscribedWith };
}

test("base64UrlToBytes decodes an unpadded base64url key", () => {
  assert.deepEqual([...base64UrlToBytes("AQID_w")], [1, 2, 3, 255]);
});

test("on: subscribes with the server key, saves the endpoint, hands over the token", async () => {
  const { env, calls, posted, subscribedWith } = fakeEnv({ token: "t0k" });
  assert.equal(await syncPushSubscription(true, env), "subscribed");
  assert.deepEqual([...subscribedWith[0]!], [...new Uint8Array(65).fill(7)]);
  assert.deepEqual(
    calls.map((c) => [c.method, c.url, c.body, c.auth]),
    [
      ["GET", "/api/notifications/push-key", undefined, "Bearer t0k"],
      [
        "POST",
        "/api/notifications/subscription",
        { endpoint: ENDPOINT },
        "Bearer t0k",
      ],
    ],
  );
  assert.deepEqual(posted, [{ type: "PUSH_CONTEXT", token: "t0k" }]);
});

test("on: a subscription for another server key is replaced", async () => {
  const { env, unsubscribed, subscribedWith } = fakeEnv({
    existing: {
      endpoint: "https://fcm.googleapis.com/fcm/send/old",
      key: OTHER_KEY,
    },
  });
  assert.equal(await syncPushSubscription(true, env), "subscribed");
  assert.deepEqual(unsubscribed, ["https://fcm.googleapis.com/fcm/send/old"]);
  assert.equal(subscribedWith.length, 1);
});

test("on: a refused endpoint is unsubscribed again", async () => {
  const { env, unsubscribed, posted } = fakeEnv({ saveOk: false });
  assert.equal(await syncPushSubscription(true, env), "failed");
  assert.deepEqual(unsubscribed, [ENDPOINT]);
  assert.deepEqual(posted, []);
});

test("off: forgets the endpoint on the server and unsubscribes", async () => {
  const { env, calls, unsubscribed } = fakeEnv({
    existing: { endpoint: ENDPOINT },
  });
  assert.equal(await syncPushSubscription(false, env), "unsubscribed");
  assert.deepEqual(
    calls.map((c) => [c.method, c.body]),
    [["DELETE", { endpoint: ENDPOINT }]],
  );
  assert.deepEqual(unsubscribed, [ENDPOINT]);
});

test("off with nothing subscribed, or no push at all, makes no request", async () => {
  const quiet = fakeEnv();
  assert.equal(await syncPushSubscription(false, quiet.env), "unsubscribed");
  assert.deepEqual(quiet.calls, []);
  const none = fakeEnv({ noPush: true });
  assert.equal(await syncPushSubscription(true, none.env), "unsupported");
  assert.deepEqual(none.calls, []);
});
