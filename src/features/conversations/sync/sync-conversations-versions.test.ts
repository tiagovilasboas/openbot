import assert from "node:assert/strict";
import test from "node:test";
import type { MessageData } from "../../chat/ChatMessageItem.tsx";
import type { ConversationsApi } from "./conversations-sync-types.ts";
import {
  syncConversationsOnLoad,
  type LoadDeps,
} from "./sync-conversations-on-load.ts";

const msg = (id: number, text = `m${id}`): MessageData => ({
  id,
  language: "en",
  role: "assistant",
  text,
});

function run(options: { server: MessageData[]; local: MessageData[] }) {
  const versions: (number | null)[] = [];
  const sent: MessageData[][] = [];
  let local = options.local;
  const api: ConversationsApi = {
    get: async () => ({ ok: true, messages: options.server, updatedAt: 77 }),
    put: async () => assert.fail("a resolving put must be used"),
    remove: async () => ({ ok: true }),
  };
  const deps: LoadDeps = {
    api,
    botIds: () => ["a"],
    readLocal: () => local,
    isUnsynced: () => false,
    setUnsynced: () => undefined,
    mirror: (_bot, messages) => {
      local = messages;
    },
    reportFailure: () => undefined,
    setVersion: (_bot, version) => void versions.push(version),
    put: async (_bot, messages) => {
      sent.push(messages);
      return { ok: true };
    },
  };
  return { deps, versions, sent };
}

test("loading a newer server thread records its version", async () => {
  const r = run({ server: [msg(1), msg(2)], local: [msg(1)] });
  await syncConversationsOnLoad(r.deps);
  assert.deepEqual(r.versions, [77]);
});

test("loading an identical thread records the version too", async () => {
  const r = run({ server: [msg(1)], local: [msg(1)] });
  await syncConversationsOnLoad(r.deps);
  assert.deepEqual(r.versions, [77]);
});

test("importing goes through the resolving put", async () => {
  const r = run({ server: [], local: [msg(1)] });
  await syncConversationsOnLoad(r.deps);
  assert.equal(r.sent.length, 1);
});
