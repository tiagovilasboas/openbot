import assert from "node:assert/strict";
import { test } from "node:test";
import { createConnectivity } from "./connectivity-store.ts";

test("starts online and follows the browser events", () => {
  const c = createConnectivity(true);
  assert.equal(c.getState().online, true);
  c.setBrowserOnline(false);
  assert.equal(c.getState().online, false);
  c.setBrowserOnline(true);
  assert.equal(c.getState().online, true);
});

test("a failed request marks offline even with the browser online", () => {
  const c = createConnectivity(true);
  c.markUnreachable();
  assert.equal(c.getState().online, false);
  assert.equal(c.getState().browserOnline, true);
  c.markReachable();
  assert.equal(c.getState().online, true);
});

test("the browser coming back does not clear an unreachable server", () => {
  const c = createConnectivity(true);
  c.markUnreachable();
  c.setBrowserOnline(false);
  c.setBrowserOnline(true);
  assert.equal(c.getState().online, false);
});

test("back online fires once per offline period", () => {
  const c = createConnectivity(true);
  let fired = 0;
  c.onBackOnline(() => (fired += 1));
  c.markReachable();
  assert.equal(fired, 0);
  c.markUnreachable();
  c.markUnreachable();
  c.markReachable();
  c.markReachable();
  assert.equal(fired, 1);
});

test("subscribers hear only real changes and syncing needs online", () => {
  const c = createConnectivity(true);
  let heard = 0;
  c.subscribe(() => (heard += 1));
  c.markReachable();
  assert.equal(heard, 0);
  c.setSyncing(true);
  assert.equal(c.getState().syncing, true);
  c.markUnreachable();
  assert.equal(c.getState().syncing, false);
});
