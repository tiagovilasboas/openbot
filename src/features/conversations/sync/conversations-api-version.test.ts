import assert from "node:assert/strict";
import test from "node:test";
import type { MessageData } from "../../chat/ChatMessageItem.tsx";
import { createConversationsApi } from "./conversations-api.ts";

const msg = (id: number): MessageData => ({
  id,
  language: "en",
  role: "user",
  text: `m${id}`,
});

function fakeFetch(respond: () => Response) {
  const calls: { url: string; init: RequestInit }[] = [];
  const fetchFn = (async (url: string, init: RequestInit) => {
    calls.push({ url, init });
    return respond();
  }) as unknown as typeof fetch;
  return { calls, fetchFn };
}

const bodyOf = (init: RequestInit) => JSON.parse(init.body as string);

test("get returns the server version of the thread", async () => {
  const { fetchFn } = fakeFetch(() =>
    Response.json({ messages: [msg(1)], updatedAt: 42 }),
  );
  const result = await createConversationsApi(fetchFn).get("a");
  assert.ok(result.ok);
  assert.equal(result.updatedAt, 42);
});

test("put carries baseUpdatedAt, null included, and returns the new version", async () => {
  const { calls, fetchFn } = fakeFetch(() =>
    Response.json({ botId: "a", updatedAt: 9, count: 1 }),
  );
  const api = createConversationsApi(fetchFn);
  const result = await api.put("a", [msg(1)], "default", 5);
  assert.deepEqual(result, { ok: true, updatedAt: 9 });
  assert.equal(bodyOf(calls[0]!.init).baseUpdatedAt, 5);
  await api.put("a", [msg(1)], "default", null);
  assert.equal(bodyOf(calls[1]!.init).baseUpdatedAt, null);
  await api.put("a", [msg(1)]);
  assert.equal("baseUpdatedAt" in bodyOf(calls[2]!.init), false);
});

test("a stale 409 reads as an http failure with the stale code", async () => {
  const { fetchFn } = fakeFetch(() =>
    Response.json({ error: "stale", updatedAt: 7 }, { status: 409 }),
  );
  const result = await createConversationsApi(fetchFn).put(
    "a",
    [msg(1)],
    "default",
    1,
  );
  assert.deepEqual(result, {
    ok: false,
    failure: { kind: "http", status: 409, error: "stale" },
  });
});
