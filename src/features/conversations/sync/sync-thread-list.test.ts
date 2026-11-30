import assert from "node:assert/strict";
import test from "node:test";
import { defaultThread, type Thread } from "../../threads/thread-model.ts";
import { syncThreadList, type ThreadListDeps } from "./sync-thread-list.ts";
import type { ThreadIndexResult } from "./thread-index-api.ts";

const t = (id: string, updatedAt = 1): Thread => ({
  id,
  botId: "b",
  title: id,
  createdAt: 1,
  updatedAt,
});

function harness(
  local: Thread[],
  server: ThreadIndexResult,
  pendingDeletions: string[] = [],
) {
  const forgotten: string[] = [];
  const saved: Thread[][] = [];
  const pushed: Thread[][] = [];
  const order: string[] = [];
  const deps: ThreadListDeps = {
    api: {
      get: async () => {
        order.push("get");
        return server;
      },
    },
    loadLocal: () => [defaultThread("b"), ...local],
    saveLocal: (_b, threads) => void saved.push([...threads]),
    pushToServer: (_b, threads) => void pushed.push([...threads]),
    flushPending: async () => void order.push("flush"),
    pendingDeletions: () => pendingDeletions,
    forgetThread: (_b, id) => void forgotten.push(id),
  };
  return { deps, saved, pushed, order, forgotten };
}

const entry = (id: string, updatedAt = 1) => ({
  id,
  title: id,
  pinned: false,
  createdAt: 1,
  updatedAt,
});

test("server-only threads are saved locally and nothing is pushed", async () => {
  const h = harness([t("a")], {
    ok: true,
    entries: [entry("a"), entry("x")],
    deleted: [],
  });
  await syncThreadList(h.deps, "b");
  assert.deepEqual(
    h.saved[0].map((th) => th.id),
    ["a", "x"],
  );
  assert.equal(h.pushed.length, 0);
  assert.deepEqual(h.order, ["flush", "get"]);
});

test("local-only threads are pushed and the local list is untouched", async () => {
  const h = harness([t("a")], { ok: true, entries: [], deleted: [] });
  await syncThreadList(h.deps, "b");
  assert.equal(h.saved.length, 0);
  assert.equal(h.pushed.length, 1);
});

test("an unreachable server changes nothing", async () => {
  const h = harness([t("a")], { ok: false, failure: { kind: "network" } });
  await syncThreadList(h.deps, "b");
  assert.equal(h.saved.length + h.pushed.length, 0);
});

test("a thread the server deleted is dropped locally with its messages", async () => {
  const h = harness([t("a", 5), t("b", 5)], {
    ok: true,
    entries: [],
    deleted: [{ id: "a", deletedAt: 9 }],
  });
  await syncThreadList(h.deps, "b");
  assert.deepEqual(
    h.saved[0].map((th) => th.id),
    ["b"],
  );
  assert.deepEqual(h.forgotten, ["a"]);
});

test("an unconfirmed local deletion is not brought back by the server list", async () => {
  const h = harness([], { ok: true, entries: [entry("a")], deleted: [] }, [
    "a",
  ]);
  await syncThreadList(h.deps, "b");
  assert.equal(h.saved.length, 0);
});
