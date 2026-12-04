import assert from "node:assert/strict";
import { test } from "node:test";
import type { DatabaseSync } from "node:sqlite";
import {
  finishRun,
  startRun,
} from "../../routines/server/routine-runs-repository.ts";
import { saveRoutine } from "../../routines/server/routines-repository.ts";
import { routine, withDb } from "../../routines/server/routines-test-db.ts";
import {
  handleDeleteSubscription,
  handleNews,
  handleSaveSubscription,
} from "./notifications-handler.ts";
import { listPushSubscriptions } from "./push-subscriptions-repository.ts";

const T0 = Date.parse("2026-12-01T10:00:00Z");
const EP = "https://fcm.googleapis.com/fcm/send/abc";
const post = (path: string, body: unknown, method = "POST") =>
  new Request(`http://localhost:3000${path}`, {
    method,
    body: typeof body === "string" ? body : JSON.stringify(body),
  });
const SUB = "/api/notifications/subscription";
const NEWS = "/api/notifications/news";

function say(db: DatabaseSync, output: string): void {
  const id = startRun(db, "r1", "schedule", T0);
  finishRun(
    db,
    id,
    "r1",
    { status: "succeeded", nothingNew: false, output },
    T0,
  );
}

test("subscription: valid save and delete", () =>
  withDb(async (db) => {
    const saved = await handleSaveSubscription(
      post(SUB, { endpoint: EP }),
      db,
      () => T0,
    );
    assert.equal(saved.status, 200);
    assert.deepEqual(listPushSubscriptions(db), [EP]);
    const gone = await handleDeleteSubscription(
      post(SUB, { endpoint: EP }, "DELETE"),
      db,
    );
    assert.equal(gone.status, 200);
    assert.deepEqual(listPushSubscriptions(db), []);
  }));

test("subscription: invalid bodies and endpoints are 400", () =>
  withDb(async (db) => {
    const bad: unknown[] = [
      "not json",
      "null",
      {},
      { endpoint: 5 },
      { endpoint: "http://push.example/x" },
      { endpoint: "not a url" },
      { endpoint: `https://push.example/${"a".repeat(1100)}` },
    ];
    for (const body of bad) {
      const res = await handleSaveSubscription(post(SUB, body), db);
      assert.equal(res.status, 400, JSON.stringify(body).slice(0, 40));
      assert.deepEqual(await res.json(), { error: "invalid_endpoint" });
    }
    assert.deepEqual(listPushSubscriptions(db), []);
  }));

test("subscription: an https endpoint off the push-service allowlist is refused", () =>
  withDb(async (db) => {
    for (const endpoint of [
      "https://push.example/abc",
      "https://127.0.0.1/abc",
      "https://evilpush.apple.com/abc",
    ]) {
      const res = await handleSaveSubscription(post(SUB, { endpoint }), db);
      assert.equal(res.status, 400, endpoint);
      assert.deepEqual(await res.json(), { error: "unsupported_push_service" });
    }
    assert.deepEqual(listPushSubscriptions(db), []);
  }));

test("subscription: an oversized body is 413", () =>
  withDb(async (db) => {
    const big = JSON.stringify({ endpoint: EP, pad: "x".repeat(70_000) });
    const res = await handleSaveSubscription(post(SUB, big), db);
    assert.equal(res.status, 413);
  }));

test("news: a new subscriber gets no history; later news arrives once", () =>
  withDb(async (db) => {
    saveRoutine(db, routine({ runInThread: true }), T0);
    say(db, "before");
    await handleSaveSubscription(post(SUB, { endpoint: EP }), db, () => T0);
    const empty = await handleNews(post(NEWS, { endpoint: EP }), db, () => T0);
    assert.deepEqual(await empty.json(), { notices: [] });
    say(db, "after");
    const first = await handleNews(post(NEWS, { endpoint: EP }), db, () => T0);
    const body = (await first.json()) as { notices: { body: string }[] };
    assert.deepEqual(
      body.notices.map((n) => n.body),
      ["after"],
    );
    const again = await handleNews(post(NEWS, { endpoint: EP }), db, () => T0);
    assert.deepEqual(await again.json(), { notices: [] });
  }));

test("news: an unknown endpoint is 404; a bad one is 400", () =>
  withDb(async (db) => {
    const unknown = await handleNews(post(NEWS, { endpoint: EP }), db);
    assert.equal(unknown.status, 404);
    assert.deepEqual(await unknown.json(), { error: "unknown_subscription" });
    const bad = await handleNews(
      post(NEWS, { endpoint: "http://x.test/" }),
      db,
    );
    assert.equal(bad.status, 400);
  }));
