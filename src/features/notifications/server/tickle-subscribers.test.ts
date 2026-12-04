import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { test } from "node:test";
import { withDb } from "../../routines/server/routines-test-db.ts";
import type { PushOutcome } from "./push-sender.ts";
import {
  listPushSubscriptions,
  savePushSubscription,
} from "./push-subscriptions-repository.ts";
import { tickleSubscribers } from "./tickle-subscribers.ts";

const T0 = Date.parse("2026-12-04T10:00:00Z");
const ep = (name: string) => `https://fcm.googleapis.com/fcm/send/${name}`;

test("tickle: no subscriber means no key and no request", () =>
  withDb(async (db) => {
    let keyRead = false;
    let sent = 0;
    const counts = await tickleSubscribers(db, {
      masterKey: () => {
        keyRead = true;
        return randomBytes(32);
      },
      send: async () => {
        sent += 1;
        return "sent";
      },
    });
    assert.deepEqual(counts, { sent: 0, gone: 0, blocked: 0, failed: 0 });
    assert.equal(keyRead, false);
    assert.equal(sent, 0);
  }));

test("tickle: every subscriber is woken; gone and blocked ones are dropped", () =>
  withDb(async (db) => {
    const outcomes: Record<string, PushOutcome> = {
      [ep("ok")]: "sent",
      [ep("dead")]: "gone",
      [ep("refused")]: "blocked",
      [ep("flaky")]: "failed",
    };
    for (const endpoint of Object.keys(outcomes)) {
      savePushSubscription(db, endpoint, T0);
    }
    const key = randomBytes(32);
    const called: string[] = [];
    const counts = await tickleSubscribers(db, {
      masterKey: () => key,
      send: async (endpoint, keys) => {
        assert.match(keys.publicKey, /^[A-Za-z0-9_-]{87}$/);
        called.push(endpoint);
        return outcomes[endpoint]!;
      },
    });
    assert.deepEqual(counts, { sent: 1, gone: 1, blocked: 1, failed: 1 });
    assert.deepEqual(called.sort(), Object.keys(outcomes).sort());
    // A failure may be temporary, so that subscription stays.
    assert.deepEqual(listPushSubscriptions(db).sort(), [ep("flaky"), ep("ok")]);
  }));
