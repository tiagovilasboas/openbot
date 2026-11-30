import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import type { DatabaseSync } from "node:sqlite";
import { openLocalStore } from "../../../shared/local-store/local-store.ts";
import {
  THREAD_INDEX_MAX_PER_BOT,
  THREAD_INDEX_TITLE_MAX,
  ensureThreadIndexEntry,
  readThreadIndex,
  replaceThreadIndex,
} from "./thread-index-repository.ts";

function withDb(run: (db: DatabaseSync) => void) {
  const dir = mkdtempSync(join(tmpdir(), "openbot-index-ensure-"));
  const db = openLocalStore(dir);
  try {
    run(db);
  } finally {
    db.close();
    rmSync(dir, { recursive: true, force: true });
  }
}

const entry = (id: string) => ({
  id,
  title: `t-${id}`,
  pinned: true,
  createdAt: 1,
  updatedAt: 2,
});

test("ensure adds a missing thread once, after the others", () => {
  withDb((db) => {
    replaceThreadIndex(db, "a", [entry("x")]);
    assert.deepEqual(
      ensureThreadIndexEntry(db, "a", { id: "r", title: "Daily" }, 50),
      { ok: true },
    );
    ensureThreadIndexEntry(db, "a", { id: "r", title: "Other" }, 99);
    const list = readThreadIndex(db, "a");
    assert.deepEqual(
      list.map((e) => [e.id, e.title]),
      [
        ["x", "t-x"],
        ["r", "Daily"],
      ],
    );
    assert.deepEqual(list[0], entry("x"));
    assert.deepEqual(list[1], {
      id: "r",
      title: "Daily",
      pinned: false,
      createdAt: 50,
      updatedAt: 50,
    });
  });
});

test("ensure truncates the title and leaves other bots alone", () => {
  withDb((db) => {
    ensureThreadIndexEntry(db, "a", { id: "r", title: "x".repeat(200) });
    assert.equal(
      readThreadIndex(db, "a")[0].title?.length,
      THREAD_INDEX_TITLE_MAX,
    );
    assert.deepEqual(readThreadIndex(db, "b"), []);
  });
});

test("ensure respects the per-bot cap", () => {
  withDb((db) => {
    const full = Array.from({ length: THREAD_INDEX_MAX_PER_BOT }, (_, i) =>
      entry(`t${i}`),
    );
    replaceThreadIndex(db, "a", full);
    const result = ensureThreadIndexEntry(db, "a", { id: "r", title: "R" });
    assert.deepEqual(result, { ok: false, error: "too_many_threads" });
    assert.equal(readThreadIndex(db, "a").length, THREAD_INDEX_MAX_PER_BOT);
    assert.deepEqual(
      ensureThreadIndexEntry(db, "a", { id: "t0", title: "R" }),
      { ok: true },
    );
  });
});
