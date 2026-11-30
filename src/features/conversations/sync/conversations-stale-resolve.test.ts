import assert from "node:assert/strict";
import test from "node:test";
import type { MessageData } from "../../chat/ChatMessageItem.tsx";
import { createThreadSender } from "./conversations-stale-resolve.ts";
import type {
  ConversationsApi,
  ThreadResult,
  WriteResult,
} from "./conversations-sync-types.ts";

const m = (
  id: number,
  role: "user" | "assistant",
  text: string,
): MessageData => ({ id, language: "en", role, text });

const STALE: WriteResult = {
  ok: false,
  failure: { kind: "http", status: 409, error: "stale" },
};

function setup(options: {
  puts: WriteResult[];
  server: ThreadResult;
  local: MessageData[];
  version?: number | null;
  maxAttempts?: number;
}) {
  let local = options.local;
  let version = options.version ?? null;
  const putCalls: { messages: MessageData[]; base?: number | null }[] = [];
  let gets = 0;
  const mirrored: MessageData[][] = [];
  const api: ConversationsApi = {
    async get() {
      gets++;
      return options.server;
    },
    async put(_bot, messages, _thread, base) {
      putCalls.push({ messages, base });
      return options.puts.shift() ?? STALE;
    },
    async remove() {
      return { ok: true };
    },
  };
  const sender = createThreadSender({
    api,
    readLocal: () => local,
    mirror: (_bot, messages) => {
      mirrored.push(messages);
      local = messages;
    },
    getVersion: () => version,
    setVersion: (_bot, next) => {
      version = next;
    },
    maxAttempts: options.maxAttempts,
  });
  return {
    sender,
    putCalls,
    mirrored,
    gets: () => gets,
    version: () => version,
    setLocal: (next: MessageData[]) => {
      local = next;
    },
  };
}

const serverThread = (
  messages: MessageData[],
  updatedAt: number,
): ThreadResult => ({ ok: true, messages, updatedAt });

test("a put sends the known version and records the new one", async () => {
  const s = setup({
    puts: [{ ok: true, updatedAt: 11 }],
    server: serverThread([], 0),
    local: [m(1, "assistant", "a")],
    version: 10,
  });
  const result = await s.sender.put("b", [], "default");
  assert.deepEqual(result, { ok: true, updatedAt: 11 });
  assert.equal(s.putCalls[0]!.base, 10);
  assert.equal(s.version(), 11);
  assert.equal(s.gets(), 0);
});

test("a put of a thread never seen sends a null base", async () => {
  const s = setup({
    puts: [{ ok: true, updatedAt: 1 }],
    server: serverThread([], 0),
    local: [m(1, "assistant", "a")],
  });
  await s.sender.put("b", [], "default");
  assert.equal(s.putCalls[0]!.base, null);
});

test("409: fetch, merge, save locally and put the resolved thread", async () => {
  const server = [
    m(1, "user", "q"),
    m(2, "assistant", "a"),
    m(3, "assistant", "routine"),
  ];
  const local = [
    m(1, "user", "q"),
    m(2, "assistant", "a"),
    m(3, "user", "mine"),
    m(4, "assistant", "reply"),
  ];
  const s = setup({
    puts: [STALE, { ok: true, updatedAt: 30 }],
    server: serverThread(server, 20),
    local,
    version: 10,
  });
  const result = await s.sender.send("b", { kind: "put", messages: local });
  assert.equal(result.ok, true);
  assert.equal(s.gets(), 1);
  assert.deepEqual(
    s.mirrored[0]!.map((x) => [x.id, x.text]),
    [
      [1, "q"],
      [2, "a"],
      [3, "routine"],
      [4, "mine"],
      [5, "reply"],
    ],
  );
  assert.equal(s.putCalls.length, 2);
  assert.equal(s.putCalls[1]!.base, 20);
  assert.equal(s.putCalls[1]!.messages.length, 5);
  assert.equal(s.version(), 30);
});

test("409 with nothing to keep adopts the server thread without a put", async () => {
  const server = [m(1, "user", "q"), m(2, "assistant", "a")];
  const s = setup({
    puts: [STALE],
    server: serverThread(server, 20),
    local: [m(2, "assistant", "a")],
    version: 10,
  });
  const result = await s.sender.put("b", [], "default");
  assert.equal(result.ok, true);
  assert.equal(s.putCalls.length, 1);
  assert.equal(s.mirrored.length, 1);
  assert.equal(s.version(), 20);
});

test("the retries are bounded and the failure is reported", async () => {
  const s = setup({
    puts: [],
    server: serverThread([m(1, "assistant", "s")], 20),
    local: [m(1, "assistant", "x")],
    maxAttempts: 3,
  });
  const result = await s.sender.put("b", [], "default");
  assert.equal(s.putCalls.length, 3);
  assert.deepEqual(result, {
    ok: false,
    failure: { kind: "http", status: 409, error: "stale" },
  });
});

test("a thread ending on the user's message is left alone (turn running)", async () => {
  const s = setup({
    puts: [STALE],
    server: serverThread([m(1, "assistant", "s")], 20),
    local: [m(2, "user", "asking")],
  });
  const result = await s.sender.put("b", [], "default");
  assert.deepEqual(result, { ok: false, failure: { kind: "network" } });
  assert.equal(s.gets(), 0);
  assert.equal(s.mirrored.length, 0);
  assert.equal(s.version(), null);
});

test("a save while the server thread loads defers the resolve", async () => {
  const s = setup({
    puts: [STALE],
    server: serverThread([m(1, "assistant", "s")], 20),
    local: [m(2, "assistant", "x")],
  });
  const sender = createThreadSender({
    api: {
      async get() {
        s.setLocal([m(2, "assistant", "x"), m(3, "assistant", "newer")]);
        return serverThread([m(1, "assistant", "s")], 20);
      },
      async put() {
        return STALE;
      },
      async remove() {
        return { ok: true };
      },
    },
    readLocal: (() => {
      let local = [m(2, "assistant", "x")];
      let reads = 0;
      return () => {
        reads++;
        if (reads === 3) local = [...local, m(3, "assistant", "newer")];
        return local;
      };
    })(),
    mirror: () => assert.fail("must not overwrite the newer save"),
    getVersion: () => null,
    setVersion: () => undefined,
  });
  const result = await sender.put("b", [], "default");
  assert.deepEqual(result, { ok: false, failure: { kind: "network" } });
});

test("a non-stale failure is returned as it is", async () => {
  const failure: WriteResult = {
    ok: false,
    failure: { kind: "http", status: 413, error: "payload_too_large" },
  };
  const s = setup({
    puts: [failure],
    server: serverThread([], 0),
    local: [m(1, "assistant", "a")],
  });
  assert.deepEqual(await s.sender.put("b", [], "default"), failure);
  assert.equal(s.gets(), 0);
});

test("deleting forgets the version", async () => {
  const s = setup({
    puts: [],
    server: serverThread([], 0),
    local: [],
    version: 5,
  });
  await s.sender.send("b", { kind: "delete" });
  assert.equal(s.version(), null);
});
