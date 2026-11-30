import assert from "node:assert/strict";
import { test } from "node:test";
import type { MessageData } from "../../chat/ChatMessageItem.tsx";
import { createConversationsPutQueue } from "./conversations-put-queue.ts";
import type {
  ConversationsApi,
  WriteResult,
} from "./conversations-sync-types.ts";
import { syncConversationsOnLoad } from "./sync-conversations-on-load.ts";

const msg = (id: number) => ({ id }) as unknown as MessageData;

test("a write that fails on the network stays marked unsynced and goes up on reconnect", async () => {
  let reachable = false;
  let unsynced = true;
  const local = [msg(1), msg(2)];
  const sent: MessageData[][] = [];
  const queue = createConversationsPutQueue({
    delayMs: 0,
    send: async (_bot, op) => {
      if (!reachable) return { ok: false, failure: { kind: "network" } };
      sent.push((op as { messages: MessageData[] }).messages);
      return { ok: true } as WriteResult;
    },
    onResult: (_bot, result, settled) => {
      if (result.ok && settled) unsynced = false;
    },
  });

  queue.put("b", local);
  await queue.flush();
  assert.equal(unsynced, true, "the failed write leaves the marker set");
  assert.equal(sent.length, 0);

  // Back online: the resync finds the marker and delivers the local thread.
  reachable = true;
  const api = {
    get: async () => ({ ok: true, messages: [msg(1)], updatedAt: 5 }),
    put: async (_b: string, messages: MessageData[]) => {
      sent.push(messages);
      return { ok: true };
    },
  } as unknown as ConversationsApi;
  await syncConversationsOnLoad({
    api,
    botIds: () => ["b"],
    readLocal: () => local,
    isUnsynced: () => unsynced,
    setUnsynced: (_id, value) => {
      unsynced = value;
    },
    mirror: () => undefined,
    reportFailure: () => undefined,
  });
  assert.equal(unsynced, false);
  assert.deepEqual(sent, [local]);
});

test("while offline the queue does not retry by itself", async () => {
  let calls = 0;
  const queue = createConversationsPutQueue({
    delayMs: 0,
    send: async () => {
      calls += 1;
      return { ok: false, failure: { kind: "network" } };
    },
  });
  queue.put("b", [msg(1)]);
  await queue.flush();
  await new Promise((resolve) => setTimeout(resolve, 30));
  assert.equal(calls, 1);
});
