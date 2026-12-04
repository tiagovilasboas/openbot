import assert from "node:assert/strict";
import { generateKeyPairSync } from "node:crypto";
import test from "node:test";
import { sendPushTickle } from "./push-sender.ts";
import type { VapidKeys } from "./vapid-keys.ts";

const ENDPOINT = "https://fcm.googleapis.com/fcm/send/abc";
const keys: VapidKeys = {
  privateKey: generateKeyPairSync("ec", { namedCurve: "prime256v1" })
    .privateKey,
  publicKey: "pub",
};

function stub(status: number) {
  const calls: { url: string; init: RequestInit }[] = [];
  const fetchImpl = (async (url: string, init: RequestInit) => {
    calls.push({ url, init });
    return new Response(null, { status });
  }) as unknown as typeof fetch;
  return { calls, fetchImpl };
}

test("blocks a disallowed endpoint without any network call", async () => {
  const { calls, fetchImpl } = stub(201);
  for (const url of [
    "https://example.com/x",
    "http://fcm.googleapis.com/x",
    "https://127.0.0.1/x",
    "nope",
  ]) {
    assert.equal(await sendPushTickle(url, { keys, fetchImpl }), "blocked");
  }
  assert.equal(calls.length, 0);
});

test("sends an empty signed POST with the push headers", async () => {
  const { calls, fetchImpl } = stub(201);
  assert.equal(await sendPushTickle(ENDPOINT, { keys, fetchImpl }), "sent");
  const [{ url, init }] = calls;
  assert.equal(url, ENDPOINT);
  assert.equal(init.method, "POST");
  assert.equal(init.body, undefined);
  assert.equal(init.redirect, "manual");
  assert.ok(init.signal);
  const headers = init.headers as Record<string, string>;
  assert.equal(headers.TTL, "86400");
  assert.equal(headers.Urgency, "normal");
  assert.equal(headers["Content-Length"], "0");
  assert.match(headers.Authorization, /^vapid t=.+, k=pub$/);
});

test("maps response statuses to outcomes", async () => {
  const expected: [number, string][] = [
    [200, "sent"],
    [201, "sent"],
    [202, "sent"],
    [404, "gone"],
    [410, "gone"],
    [500, "failed"],
    [429, "failed"],
    [301, "failed"],
    [307, "failed"],
  ];
  for (const [status, outcome] of expected) {
    const { fetchImpl } = stub(status);
    assert.equal(
      await sendPushTickle(ENDPOINT, { keys, fetchImpl }),
      outcome,
      String(status),
    );
  }
});

test("a thrown fetch is a failure", async () => {
  const fetchImpl = (async () => {
    throw new Error("boom");
  }) as unknown as typeof fetch;
  assert.equal(await sendPushTickle(ENDPOINT, { keys, fetchImpl }), "failed");
});

test("the default transport refuses a host resolving to a private address", async () => {
  const lookup = async () => ["10.0.0.5"];
  assert.equal(await sendPushTickle(ENDPOINT, { keys, lookup }), "failed");
});
