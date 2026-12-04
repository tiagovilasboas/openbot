import assert from "node:assert/strict";
import { test } from "node:test";
import { readThread } from "../../conversations/server/conversations-repository.ts";
import { readThreadIndex } from "../../conversations/server/thread-index-repository.ts";
import { routineThreadId } from "../routine-thread-id.ts";
import { claimRoutine, listRuns } from "./routine-runs-repository.ts";
import {
  announceAfterWrite,
  type RoutineThreadPort,
} from "./routine-thread-writer.ts";
import { saveRoutine } from "./routines-repository.ts";
import { routine, withDb } from "./routines-test-db.ts";
import { runClaimedRoutine, type RoutineRunner } from "./run-routines.ts";

const T0 = Date.parse("2026-11-18T10:00:00Z");
const clock = () => T0;
const replies =
  (text: string): RoutineRunner =>
  async () => ({ kind: "replied", text });

test("a succeeded run lands once in the routine's thread and index", () =>
  withDb(async (db) => {
    saveRoutine(db, routine({ runInThread: true }), T0);
    const claimed = claimRoutine(db, "r1", T0)!;
    await runClaimedRoutine(db, claimed, "schedule", replies("  Olá  "), clock);
    const thread = readThread(db, "bot-a", routineThreadId("r1"));
    assert.equal(thread.messages.length, 1);
    assert.deepEqual(thread.messages[0], {
      id: 1,
      language: "pt",
      role: "assistant",
      text: "Olá",
    });
    const index = readThreadIndex(db, "bot-a");
    assert.deepEqual(
      index.map((e) => [e.id, e.title]),
      [[routineThreadId("r1"), "Resumo"]],
    );
  }));

test("failed, silent, empty and not-in-thread runs write nothing", () =>
  withDb(async (db) => {
    const calls: string[] = [];
    const port: RoutineThreadPort = (_r, output) => void calls.push(output);
    const run = async (id: string, runner: RoutineRunner, extra = {}) => {
      saveRoutine(db, routine({ id, runInThread: true, ...extra }), T0);
      const claimed = claimRoutine(db, id, T0)!;
      await runClaimedRoutine(db, claimed, "schedule", runner, clock, {
        threadPort: port,
      });
    };
    await run("failed", async () => ({ kind: "failed", reason: "x" }));
    await run("silent", replies("[SILENT]"), { silentWhenNothingNew: true });
    await run("empty", replies("   "));
    await run("off", replies("hi"), { runInThread: false });
    assert.deepEqual(calls, []);
    await run("ok", replies("hi"));
    assert.deepEqual(calls, ["hi"]);
  }));

test("a thread write failure leaves the run recorded and chains going", () =>
  withDb(async (db) => {
    saveRoutine(db, routine({ id: "a", runInThread: true }), T0);
    saveRoutine(db, routine({ id: "b", afterRoutineId: "a" }), T0);
    const failing: RoutineThreadPort = () => {
      throw new Error("disk full");
    };
    const original = console.error;
    console.error = () => {};
    try {
      const claimed = claimRoutine(db, "a", T0)!;
      const end = await runClaimedRoutine(
        db,
        claimed,
        "manual",
        replies("done"),
        clock,
        { threadPort: failing },
      );
      assert.equal(end.status, "succeeded");
    } finally {
      console.error = original;
    }
    assert.equal(listRuns(db, "a")[0].status, "succeeded");
    assert.equal(listRuns(db, "b").length, 1);
  }));

test("a reported failure is a failed run and its reason reaches the thread", () =>
  withDb(async (db) => {
    const calls: string[] = [];
    const port: RoutineThreadPort = (_r, output) => void calls.push(output);
    saveRoutine(db, routine({ id: "rf", runInThread: true }), T0);
    const claimed = claimRoutine(db, "rf", T0)!;
    const end = await runClaimedRoutine(
      db,
      claimed,
      "schedule",
      async () => ({ kind: "failed", reason: "Token expired", reported: true }),
      clock,
      { threadPort: port },
    );
    assert.equal(end.status, "failed");
    assert.deepEqual(calls, ["Token expired"]);
    assert.equal(listRuns(db, "rf")[0]?.status, "failed");
  }));

test("announceAfterWrite announces each written reply, never a failed write", () => {
  const announced: string[] = [];
  const written: string[] = [];
  const ok = announceAfterWrite(
    (_r, output) => void written.push(output),
    () => void announced.push("news"),
  );
  const broken = announceAfterWrite(
    () => {
      throw new Error("disk full");
    },
    () => void announced.push("never"),
  );
  const r = routine({ runInThread: true });
  ok({ ...r, updatedAt: T0 } as never, "hi");
  assert.throws(() => broken({ ...r, updatedAt: T0 } as never, "hi"));
  assert.deepEqual(written, ["hi"]);
  assert.deepEqual(announced, ["news"]);
});
