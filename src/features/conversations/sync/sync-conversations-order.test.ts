import assert from "node:assert/strict";
import test from "node:test";
import { syncConversationsOnLoad } from "./sync-conversations-on-load.ts";

test("the thread list is merged before the messages of its threads load", async () => {
  const threadIds = ["t1"];
  const loaded: string[] = [];
  await syncConversationsOnLoad({
    api: {
      get: async (_botId, threadId = "default") => {
        loaded.push(threadId);
        return { ok: true, messages: [] };
      },
      put: async () => ({ ok: true }),
      remove: async () => ({ ok: true }),
    },
    botIds: () => ["a"],
    threadIds: () => threadIds,
    syncThreadList: async () => void threadIds.push("t2"),
    readLocal: () => [],
    isUnsynced: () => false,
    setUnsynced: () => {},
    mirror: () => {},
    reportFailure: () => {},
  });
  assert.deepEqual(loaded.sort(), ["default", "t1", "t2"]);
});
