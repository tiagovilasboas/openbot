import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import type { DatabaseSync } from "node:sqlite";
import { openLocalStore } from "../../../shared/local-store/local-store.ts";
import { readThread, replaceThread } from "./conversations-repository.ts";
import {
  ensureThreadIndexEntry,
  mergeThreadIndex,
  readThreadIndex,
  readTombstones,
} from "./thread-index-repository.ts";
import {
  TOMBSTONES_MAX_PER_BOT,
  TOMBSTONE_MAX_AGE_MS,
} from "./thread-index-tombstones.ts";

function withDb(run: (db: DatabaseSync) => void) {
  const dir = mkdtempSync(join(tmpdir(), "openbot-tombstones-"));
  const db = openLocalStore(dir);
  try {
    run(db);
  } finally {
    db.close();
    rmSync(dir, { recursive: true, force: true });
  }
}

const entry = (id: string, updatedAt = 10) => ({
  id,
  title: id,
  pinned: false,
  createdAt: 1,
  updatedAt,
});
const ids = (db: DatabaseSync) => readThreadIndex(db, "b").map((e) => e.id);

test("a deletion removes the entry and its messages and leaves a tombstone", () => {
  withDb((db) => {
    mergeThreadIndex(db, "b", [entry("a"), entry("x")]);
    replaceThread(db, "b", [{ id: 1, role: "user", content: "hi" }], "a");
    assert.deepEqual(mergeThreadIndex(db, "b", [entry("x")], ["a"], 100), {
      ok: true,
    });
    assert.deepEqual(ids(db), ["x"]);
    assert.deepEqual(readTombstones(db, "b"), [{ id: "a", deletedAt: 100 }]);
    assert.deepEqual(readThread(db, "b", "a").messages, []);
  });
});

test("a stale device cannot resurrect a deleted thread", () => {
  withDb((db) => {
    mergeThreadIndex(db, "b", [entry("a", 10)]);
    mergeThreadIndex(db, "b", [], ["a"], 100);
    mergeThreadIndex(db, "b", [entry("a", 50)], [], 200);
    assert.deepEqual(ids(db), []);
    assert.equal(readTombstones(db, "b").length, 1);
  });
});

test("an entry newer than the tombstone re-creates the thread", () => {
  withDb((db) => {
    mergeThreadIndex(db, "b", [entry("a", 10)]);
    mergeThreadIndex(db, "b", [], ["a"], 100);
    mergeThreadIndex(db, "b", [entry("a", 150)], [], 200);
    assert.deepEqual(ids(db), ["a"]);
    assert.deepEqual(readTombstones(db, "b"), []);
  });
});

test("a stale PUT keeps entries the server added meanwhile", () => {
  withDb((db) => {
    ensureThreadIndexEntry(db, "b", { id: "routine-1", title: "R" }, 5);
    mergeThreadIndex(db, "b", [entry("a")]);
    assert.deepEqual(ids(db), ["routine-1", "a"]);
  });
});

test("deleting beats an incoming entry in the same PUT; default is never deleted", () => {
  withDb((db) => {
    mergeThreadIndex(db, "b", [entry("a"), entry("default")], ["a", "default"]);
    assert.deepEqual(ids(db), ["default"]);
    assert.deepEqual(
      readTombstones(db, "b").map((t) => t.id),
      ["a"],
    );
  });
});

test("ensure clears the tombstone: a routine run brings the thread back", () => {
  withDb((db) => {
    ensureThreadIndexEntry(db, "b", { id: "routine-1", title: "R" }, 5);
    mergeThreadIndex(db, "b", [], ["routine-1"], 100);
    assert.deepEqual(ids(db), []);
    ensureThreadIndexEntry(db, "b", { id: "routine-1", title: "R" }, 300);
    assert.deepEqual(ids(db), ["routine-1"]);
    assert.deepEqual(readTombstones(db, "b"), []);
  });
});

test("the cap counts the server entries a merge keeps", () => {
  withDb((db) => {
    mergeThreadIndex(db, "b", [entry("a")]);
    const many = Array.from({ length: 200 }, (_, i) => entry(`t${i}`));
    assert.deepEqual(mergeThreadIndex(db, "b", many, ["a"]), { ok: true });
    assert.deepEqual(mergeThreadIndex(db, "b", [entry("z")]), {
      ok: false,
      error: "too_many_threads",
    });
    assert.equal(readThreadIndex(db, "b").length, 200);
  });
});

test("old and surplus tombstones are pruned", () => {
  withDb((db) => {
    const now = 10 * TOMBSTONE_MAX_AGE_MS;
    mergeThreadIndex(db, "b", [], ["old"], now - TOMBSTONE_MAX_AGE_MS - 1);
    mergeThreadIndex(db, "b", [], ["fresh"], now);
    assert.deepEqual(
      readTombstones(db, "b").map((t) => t.id),
      ["fresh"],
    );
    const batch = Array.from(
      { length: TOMBSTONES_MAX_PER_BOT },
      (_, i) => `d${i}`,
    );
    for (let i = 0; i < batch.length; i += 100) {
      mergeThreadIndex(db, "b", [], batch.slice(i, i + 100), now + 1 + i);
    }
    const kept = readTombstones(db, "b");
    assert.equal(kept.length, TOMBSTONES_MAX_PER_BOT);
    assert.ok(!kept.some((t) => t.id === "fresh"));
  });
});
