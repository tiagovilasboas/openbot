import assert from "node:assert/strict";
import { test } from "node:test";
import { createConnectivity } from "./connectivity-store.ts";
import { observeApiFetch } from "./fetch-observer.ts";

const ORIGIN = "http://localhost:3000";

function host(impl: () => Promise<Response>) {
  return {
    fetch: impl as unknown as typeof fetch,
    location: { origin: ORIGIN },
  };
}

test("a network failure on an api call marks offline, a later answer online", async () => {
  const c = createConnectivity(true);
  let fail = true;
  const h = host(async () => {
    if (fail) throw new TypeError("Failed to fetch");
    return new Response("{}", { status: 500 });
  });
  observeApiFetch(c, h);
  await assert.rejects(h.fetch("/api/bots"), TypeError);
  assert.equal(c.getState().online, false);
  fail = false;
  await h.fetch("/api/bots");
  assert.equal(c.getState().online, true);
});

test("other origins, other paths and aborts leave the state alone", async () => {
  const c = createConnectivity(true);
  const h = host(async (): Promise<Response> => {
    throw new TypeError("x");
  });
  observeApiFetch(c, h);
  await assert.rejects(h.fetch("https://api.example.com/api/x"));
  await assert.rejects(h.fetch("/_next/static/a.js"));
  assert.equal(c.getState().online, true);
  const aborting = host(async (): Promise<Response> => {
    throw new DOMException("aborted", "AbortError");
  });
  observeApiFetch(c, aborting);
  await assert.rejects(aborting.fetch("/api/chat"));
  assert.equal(c.getState().online, true);
});

test("the undo restores the original fetch", () => {
  const h = host(async () => new Response("{}"));
  const original = h.fetch;
  const undo = observeApiFetch(createConnectivity(true), h);
  assert.notEqual(h.fetch, original);
  undo();
  assert.equal(h.fetch, original);
});
