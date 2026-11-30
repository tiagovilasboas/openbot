import assert from "node:assert/strict";
import test from "node:test";
import type { Thread } from "../../threads/thread-model.ts";
import {
  createThreadIndexApi,
  parseThreadIndex,
  parseTombstones,
  threadIndexBody,
  threadIndexUrl,
} from "./thread-index-api.ts";

const thread: Thread = {
  id: "t1",
  botId: "b",
  title: null,
  createdAt: 1,
  updatedAt: 2,
  parentThreadId: "p",
};

function fakeFetch(respond: () => Response) {
  const calls: { url: string; init: RequestInit }[] = [];
  const fetchFn = (async (url: string, init: RequestInit) => {
    calls.push({ url, init });
    return respond();
  }) as unknown as typeof fetch;
  return { fetchFn, calls };
}

test("the url carries the encoded bot id", () => {
  assert.equal(threadIndexUrl("a b"), "/api/conversations/threads?botId=a%20b");
});

test("the body holds only the fields the server stores", () => {
  assert.deepEqual(JSON.parse(threadIndexBody([thread])), {
    threads: [
      { id: "t1", title: null, pinned: false, createdAt: 1, updatedAt: 2 },
    ],
    deleted: [],
  });
});

test("the body carries the deleted ids", () => {
  assert.deepEqual(JSON.parse(threadIndexBody([], ["a", "b"])), {
    threads: [],
    deleted: ["a", "b"],
  });
});

test("parseTombstones keeps valid tombstones only", () => {
  assert.deepEqual(
    parseTombstones([
      { id: "a", deletedAt: 5 },
      { id: "bad id!", deletedAt: 5 },
      { id: "b", deletedAt: "x" },
      null,
    ]),
    [{ id: "a", deletedAt: 5 }],
  );
  assert.deepEqual(parseTombstones(undefined), []);
});

test("parseThreadIndex drops invalid entries", () => {
  const good = {
    id: "t1",
    title: "x",
    pinned: true,
    createdAt: 1,
    updatedAt: 2,
  };
  assert.deepEqual(
    parseThreadIndex([
      good,
      { id: "bad id!" },
      null,
      { ...good, id: "t2", updatedAt: "x" },
    ]),
    [good],
  );
});

test("get reads the entries and put sends the body", async () => {
  const get = fakeFetch(() =>
    Response.json({
      botId: "b",
      threads: [
        { id: "t1", title: null, pinned: false, createdAt: 1, updatedAt: 2 },
      ],
      deleted: [{ id: "gone", deletedAt: 7 }],
    }),
  );
  const read = await createThreadIndexApi(get.fetchFn).get("b");
  assert.equal(read.ok && read.entries.length, 1);
  assert.deepEqual(read.ok && read.deleted, [{ id: "gone", deletedAt: 7 }]);
  assert.equal(get.calls[0].init.method, "GET");

  const put = fakeFetch(() => Response.json({ botId: "b", count: 1 }));
  const written = await createThreadIndexApi(put.fetchFn).put(
    "b",
    [thread],
    ["gone"],
  );
  assert.deepEqual(written, { ok: true });
  assert.equal(put.calls[0].init.method, "PUT");
  assert.equal(put.calls[0].init.body, threadIndexBody([thread], ["gone"]));
});

test("http and network failures are reported", async () => {
  const bad = fakeFetch(() =>
    Response.json({ error: "too_many_threads" }, { status: 400 }),
  );
  assert.deepEqual(await createThreadIndexApi(bad.fetchFn).put("b", []), {
    ok: false,
    failure: { kind: "http", status: 400, error: "too_many_threads" },
  });
  const down = (async () => {
    throw new Error("offline");
  }) as unknown as typeof fetch;
  assert.deepEqual(await createThreadIndexApi(down).get("b"), {
    ok: false,
    failure: { kind: "network" },
  });
});
