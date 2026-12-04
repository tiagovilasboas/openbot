import assert from "node:assert/strict";
import { test } from "node:test";
import { routine, withDb } from "../../routines/server/routines-test-db.ts";
import {
  finishRun,
  startRun,
} from "../../routines/server/routine-runs-repository.ts";
import { saveRoutine } from "../../routines/server/routines-repository.ts";
import {
  deletePushSubscription,
  listPushSubscriptions,
  MAX_PUSH_SUBSCRIPTIONS,
  savePushSubscription,
} from "./push-subscriptions-repository.ts";

const T0 = Date.parse("2026-12-01T10:00:00Z");
const url = (n: number) => `https://push.example/${n}`;

test("saving twice keeps one row; delete removes it", () =>
  withDb((db) => {
    savePushSubscription(db, url(1), T0);
    savePushSubscription(db, url(1), T0 + 1);
    assert.deepEqual(listPushSubscriptions(db), [url(1)]);
    deletePushSubscription(db, url(1));
    deletePushSubscription(db, url(1));
    assert.deepEqual(listPushSubscriptions(db), []);
  }));

test("more than 20 subscriptions drop the oldest", () =>
  withDb((db) => {
    for (let i = 0; i < MAX_PUSH_SUBSCRIPTIONS + 2; i++) {
      savePushSubscription(db, url(i), T0 + i);
    }
    const list = listPushSubscriptions(db);
    assert.equal(list.length, MAX_PUSH_SUBSCRIPTIONS);
    assert.equal(list[0], url(2));
    assert.equal(list.at(-1), url(MAX_PUSH_SUBSCRIPTIONS + 1));
  }));

test("a refreshed subscription survives the cap over an older one", () =>
  withDb((db) => {
    for (let i = 0; i < MAX_PUSH_SUBSCRIPTIONS; i++) {
      savePushSubscription(db, url(i), T0 + i);
    }
    savePushSubscription(db, url(0), T0 + 100);
    savePushSubscription(db, url(99), T0 + 101);
    const list = listPushSubscriptions(db);
    assert.ok(list.includes(url(0)));
    assert.ok(!list.includes(url(1)));
  }));

test("a new subscriber starts at the current run; a known one keeps its cursor", () =>
  withDb((db) => {
    saveRoutine(db, routine({ runInThread: true }), T0);
    const id = startRun(db, "r1", "schedule", T0);
    finishRun(
      db,
      id,
      "r1",
      { status: "succeeded", nothingNew: false, output: "x" },
      T0,
    );
    savePushSubscription(db, url(1), T0);
    const cursor = () =>
      (
        db
          .prepare("SELECT cursor FROM push_subscriptions WHERE endpoint = ?")
          .get(url(1)) as { cursor: number }
      ).cursor;
    assert.equal(cursor(), id);
    db.prepare("UPDATE push_subscriptions SET cursor = 0").run();
    savePushSubscription(db, url(1), T0 + 5);
    assert.equal(cursor(), 0);
  }));
