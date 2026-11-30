import assert from "node:assert/strict";
import { test } from "node:test";
import { createConnectivity } from "./connectivity-store.ts";
import { startReconnectProbe } from "./reconnect-probe.ts";

function fakeTimers() {
  const pending: Array<{ fn: () => void; ms: number }> = [];
  return {
    pending,
    setTimer: (fn: () => void, ms: number) => {
      const t = { fn, ms };
      pending.push(t);
      return t;
    },
    clearTimer: (id: unknown) => {
      const i = pending.indexOf(id as (typeof pending)[number]);
      if (i >= 0) pending.splice(i, 1);
    },
    fire: async () => {
      pending.shift()!.fn();
      await new Promise((resolve) => setImmediate(resolve));
    },
  };
}

test("probes with a doubling pause and stops once the server answers", async () => {
  const c = createConnectivity(true);
  const timers = fakeTimers();
  const answers = [false, false, true];
  let probes = 0;
  startReconnectProbe({
    connectivity: c,
    probe: async () => answers[probes++]!,
    ...timers,
  });
  assert.equal(timers.pending.length, 0, "online: nothing to probe");
  c.markUnreachable();
  assert.equal(timers.pending[0]!.ms, 3_000);
  await timers.fire();
  assert.equal(timers.pending[0]!.ms, 6_000);
  await timers.fire();
  assert.equal(timers.pending[0]!.ms, 12_000);
  await timers.fire();
  assert.equal(c.getState().online, true);
  assert.equal(timers.pending.length, 0);
  assert.equal(probes, 3);
});

test("caps the pause and waits for the browser event when it is offline", async () => {
  const c = createConnectivity(true);
  const timers = fakeTimers();
  startReconnectProbe({ connectivity: c, probe: async () => false, ...timers });
  c.markUnreachable();
  for (let i = 0; i < 8; i++) await timers.fire();
  assert.equal(timers.pending[0]!.ms, 60_000);
  c.setBrowserOnline(false);
  assert.equal(timers.pending.length, 0);
});
