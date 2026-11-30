import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import type { DatabaseSync } from "node:sqlite";
import { openLocalStore } from "../../../shared/local-store/local-store.ts";
import {
  THREADS_MAX,
  appendToThread,
  readThread,
  replaceThread,
} from "./conversations-repository.ts";

function withDb(run: (db: DatabaseSync) => void) {
  const dir = mkdtempSync(join(tmpdir(), "openbot-append-"));
  const db = openLocalStore(dir);
  try {
    run(db);
  } finally {
    db.close();
    rmSync(dir, { recursive: true, force: true });
  }
}

const reply = (text: string) => ({
  language: "en" as const,
  role: "assistant" as const,
  text,
});

test("appending creates the thread with id 1", () => {
  withDb((db) => {
    const result = appendToThread(db, "a", "t1", reply("hello"));
    assert.equal(result.ok && result.count, 1);
    const thread = readThread(db, "a", "t1");
    assert.deepEqual(thread.messages, [{ id: 1, ...reply("hello") }]);
    assert.equal(thread.updatedAt, result.ok ? result.updatedAt : null);
  });
});

test("appending numbers after the highest id and bumps updated_at", () => {
  withDb((db) => {
    replaceThread(
      db,
      "a",
      [
        { id: 4, role: "user", text: "q", language: "en" },
        { id: 9, role: "assistant", text: "a", language: "en" },
      ],
      "t1",
    );
    const before = readThread(db, "a", "t1").updatedAt!;
    const result = appendToThread(db, "a", "t1", reply("new"));
    assert.ok(result.ok && result.updatedAt > before);
    const ids = readThread(db, "a", "t1").messages.map((m) => m.id);
    assert.deepEqual(ids, [4, 9, 10]);
  });
});

test("appending leaves other bots and threads alone", () => {
  withDb((db) => {
    appendToThread(db, "a", "t1", reply("x"));
    appendToThread(db, "b", "t1", reply("y"));
    appendToThread(db, "a", "t2", reply("z"));
    assert.equal(readThread(db, "a", "t1").messages.length, 1);
    assert.equal(readThread(db, "b", "t1").messages[0].text, "y");
  });
});

test("a new thread beyond the cap is refused, an existing one still grows", () => {
  withDb((db) => {
    for (let i = 0; i < THREADS_MAX; i++) {
      assert.ok(appendToThread(db, "a", `t${i}`, reply("x")).ok);
    }
    const refused = appendToThread(db, "a", "extra", reply("x"));
    assert.deepEqual(refused, { ok: false, error: "too_many_threads" });
    assert.equal(readThread(db, "a", "extra").messages.length, 0);
    assert.ok(appendToThread(db, "a", "t0", reply("again")).ok);
    assert.equal(readThread(db, "a", "t0").messages.length, 2);
  });
});
