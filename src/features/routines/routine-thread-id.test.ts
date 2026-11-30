import assert from "node:assert/strict";
import { test } from "node:test";
import { isRoutineThreadId, routineThreadId } from "./routine-thread-id.ts";

test("isRoutineThreadId tells a routine's thread from the others", () => {
  assert.equal(isRoutineThreadId(routineThreadId("abc")), true);
  assert.equal(isRoutineThreadId("main"), false);
});

test("the thread id is stable and fits a thread id", () => {
  assert.equal(routineThreadId("r_abc"), "routine-r_abc");
  const long = routineThreadId("x".repeat(64));
  assert.ok(/^[A-Za-z0-9_-]{1,40}$/.test(long));
  assert.equal(long, routineThreadId("x".repeat(64)));
  assert.notEqual(long, routineThreadId("x".repeat(63) + "y"));
});
