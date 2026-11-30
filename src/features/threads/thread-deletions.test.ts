import assert from "node:assert/strict";
import test from "node:test";
import {
  clearThreadDeletions,
  loadThreadDeletions,
  recordThreadDeletion,
} from "./thread-deletions.ts";

function memory() {
  const map = new Map<string, string>();
  return {
    getItem: (k: string) => map.get(k) ?? null,
    setItem: (k: string, v: string) => void map.set(k, v),
    removeItem: (k: string) => void map.delete(k),
  };
}

test("deletions are recorded once per bot and cleared selectively", () => {
  const s = memory();
  recordThreadDeletion("b", "a", s);
  recordThreadDeletion("b", "a", s);
  recordThreadDeletion("b", "x", s);
  recordThreadDeletion("other", "z", s);
  assert.deepEqual(loadThreadDeletions("b", s), ["a", "x"]);
  clearThreadDeletions("b", ["a"], s);
  assert.deepEqual(loadThreadDeletions("b", s), ["x"]);
  clearThreadDeletions("b", ["x"], s);
  assert.deepEqual(loadThreadDeletions("b", s), []);
  assert.deepEqual(loadThreadDeletions("other", s), ["z"]);
});

test("damaged storage reads as no deletions", () => {
  const s = memory();
  s.setItem("openbot_threads_deleted_b", "{nope");
  assert.deepEqual(loadThreadDeletions("b", s), []);
  s.setItem("openbot_threads_deleted_b", JSON.stringify(["ok", 3, "a~b"]));
  assert.deepEqual(loadThreadDeletions("b", s), ["ok"]);
});
