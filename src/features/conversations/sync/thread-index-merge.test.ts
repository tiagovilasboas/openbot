import assert from "node:assert/strict";
import test from "node:test";
import type { Thread } from "../../threads/thread-model.ts";
import {
  mergeThreadLists,
  toIndexEntry,
  type ThreadIndexEntry,
} from "./thread-index-merge.ts";

const local = (id: string, updatedAt: number, extra: Partial<Thread> = {}) =>
  ({
    id,
    botId: "b",
    title: `local-${id}`,
    createdAt: 1,
    updatedAt,
    ...extra,
  }) as Thread;

const remote = (
  id: string,
  updatedAt: number,
  extra: Partial<ThreadIndexEntry> = {},
): ThreadIndexEntry => ({
  id,
  title: `remote-${id}`,
  pinned: false,
  createdAt: 1,
  updatedAt,
  ...extra,
});

test("threads only on the server are added", () => {
  const { threads, serverStale } = mergeThreadLists("b", [], [remote("x", 5)]);
  assert.deepEqual(threads, [
    { id: "x", botId: "b", title: "remote-x", createdAt: 1, updatedAt: 5 },
  ]);
  assert.equal(serverStale, false);
});

test("a local thread the server lacks is kept and marks the server stale", () => {
  const { threads, serverStale } = mergeThreadLists("b", [local("a", 3)], []);
  assert.deepEqual(
    threads.map((t) => t.id),
    ["a"],
  );
  assert.equal(serverStale, true);
});

test("the newer side wins and local wins a tie", () => {
  const older = local("a", 2, { parentThreadId: "p" });
  const win = mergeThreadLists(
    "b",
    [older],
    [remote("a", 9, { pinned: true })],
  );
  assert.equal(win.threads[0].title, "remote-a");
  assert.equal(win.threads[0].pinned, true);
  assert.equal(win.threads[0].updatedAt, 9);
  assert.equal(win.threads[0].parentThreadId, "p");
  assert.equal(win.serverStale, false);

  const tie = mergeThreadLists("b", [older], [remote("a", 2)]);
  assert.equal(tie.threads[0], older);
  assert.equal(tie.serverStale, true);
});

test("the default thread never enters the merge", () => {
  const { threads } = mergeThreadLists("b", [], [remote("default", 1)]);
  assert.deepEqual(threads, []);
});

test("toIndexEntry shapes a thread for the server", () => {
  assert.deepEqual(toIndexEntry(local("a", 2.7, { pinned: true })), {
    id: "a",
    title: "local-a",
    pinned: true,
    createdAt: 1,
    updatedAt: 2,
  });
});

test("a local thread the server deleted is dropped; a newer one stays", () => {
  const th = (id: string, updatedAt: number): Thread => ({
    id,
    botId: "b",
    title: id,
    createdAt: 1,
    updatedAt,
  });
  const result = mergeThreadLists(
    "b",
    [th("old", 5), th("same", 9), th("newer", 20)],
    [],
    [
      { id: "old", deletedAt: 9 },
      { id: "same", deletedAt: 9 },
      { id: "newer", deletedAt: 9 },
    ],
  );
  assert.deepEqual(
    result.threads.map((x) => x.id),
    ["newer"],
  );
  assert.deepEqual(result.dropped, ["old", "same"]);
  assert.equal(result.serverStale, true);
});
