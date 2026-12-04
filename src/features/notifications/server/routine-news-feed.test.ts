import assert from "node:assert/strict";
import { test } from "node:test";
import type { DatabaseSync } from "node:sqlite";
import { DEFAULT_BOT } from "../../bots/bot-types.ts";
import { replaceBots } from "../../bots/server/bots-repository.ts";
import { routineThreadId } from "../../routines/routine-thread-id.ts";
import {
  finishRun,
  startRun,
  type RunEnd,
} from "../../routines/server/routine-runs-repository.ts";
import { saveRoutine } from "../../routines/server/routines-repository.ts";
import { routine, withDb } from "../../routines/server/routines-test-db.ts";
import { routineNewsSince } from "./routine-news-feed.ts";

const T0 = Date.parse("2026-12-01T10:00:00Z");

function run(db: DatabaseSync, id: string, end: RunEnd): number {
  const runId = startRun(db, id, "schedule", T0);
  finishRun(db, runId, id, end, T0);
  return runId;
}
const said = (output: string): RunEnd => ({
  status: "succeeded",
  nothingNew: false,
  output,
});

test("the first call returns the cursor and no history", () =>
  withDb((db) => {
    saveRoutine(db, routine({ runInThread: true }), T0);
    const last = run(db, "r1", said("old"));
    assert.deepEqual(routineNewsSince(db, null, 5, T0), {
      cursor: last,
      notices: [],
    });
    assert.deepEqual(routineNewsSince(db, 0, 5, T0).notices, []);
  }));

test("runs after the cursor become notices, oldest first, with bot name", () =>
  withDb((db) => {
    replaceBots(db, [{ ...DEFAULT_BOT, id: "bot-a", name: "Ana" }]);
    saveRoutine(db, routine({ runInThread: true }), T0);
    const first = run(db, "r1", said("one"));
    const second = run(db, "r1", said("# Two\n**bold** [link](http://x)"));
    const third = run(db, "r1", said("three"));
    const { cursor, notices } = routineNewsSince(db, first, 5, T0);
    assert.equal(cursor, third);
    assert.deepEqual(
      notices.map((n) => n.body),
      ["Two bold link", "three"],
    );
    assert.equal(notices[0].title, "Ana");
    assert.equal(notices[0].tag, routineThreadId("r1"));
    assert.equal(notices[0].threadId, routineThreadId("r1"));
    assert.equal(notices[0].botId, "bot-a");
    assert.ok(second < third);
  }));

test("nothingNew, not-in-thread, failed and empty runs are skipped", () =>
  withDb((db) => {
    saveRoutine(db, routine({ id: "in", runInThread: true }), T0);
    saveRoutine(db, routine({ id: "out", runInThread: false }), T0);
    const base = run(db, "in", said("base"));
    run(db, "in", { status: "succeeded", nothingNew: true, output: "" });
    run(db, "out", said("not in thread"));
    run(db, "in", { status: "failed", reason: "boom", reported: true });
    run(db, "in", said("   "));
    const kept = run(db, "in", said("kept"));
    const { cursor, notices } = routineNewsSince(db, base, 5, T0);
    assert.deepEqual(
      notices.map((n) => n.body),
      ["kept"],
    );
    assert.equal(cursor, kept);
  }));

test("the limit stops at the last notice returned", () =>
  withDb((db) => {
    saveRoutine(db, routine({ runInThread: true }), T0);
    const base = run(db, "r1", said("base"));
    const a = run(db, "r1", said("a"));
    run(db, "r1", said("b"));
    const page = routineNewsSince(db, base, 1, T0);
    assert.equal(page.cursor, a);
    assert.deepEqual(
      routineNewsSince(db, page.cursor, 5, T0).notices.map((n) => n.body),
      ["b"],
    );
  }));

test("long replies are trimmed and an unknown bot falls back", () =>
  withDb((db) => {
    saveRoutine(db, routine({ runInThread: true }), T0);
    const base = run(db, "r1", said("base"));
    run(db, "r1", said("x".repeat(500)));
    const [notice] = routineNewsSince(db, base, 5, T0).notices;
    assert.equal(Array.from(notice.body).length, 120);
    assert.ok(notice.body.endsWith("…"));
    assert.equal(notice.title, "Open Bot");
  }));

test("a run still in flight holds the cursor back until it finishes", () =>
  withDb((db) => {
    saveRoutine(db, routine({ id: "a", runInThread: true }), T0);
    saveRoutine(db, routine({ id: "b", runInThread: true }), T0);
    const base = run(db, "a", said("base"));
    const slow = startRun(db, "a", "schedule", T0);
    const fast = run(db, "b", said("fast"));
    const first = routineNewsSince(db, base, 5, T0 + 1000);
    assert.deepEqual(first, { cursor: base, notices: [] });
    finishRun(db, slow, "a", said("slow"), T0 + 2000);
    const second = routineNewsSince(db, base, 5, T0 + 3000);
    assert.deepEqual(
      second.notices.map((n) => n.body),
      ["slow", "fast"],
    );
    assert.equal(second.cursor, fast);
  }));
