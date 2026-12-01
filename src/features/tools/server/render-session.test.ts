import assert from "node:assert/strict";
import test from "node:test";
import { createRenderSession, type RenderBrowser } from "./render-session.ts";

function fakeBrowser(state: { closed: number }): RenderBrowser {
  let connected = true;
  return {
    newContext: async () => {
      throw new Error("unused");
    },
    close: async () => {
      connected = false;
      state.closed += 1;
    },
    isConnected: () => connected,
  };
}

const gate = () => {
  let open!: () => void;
  const promise = new Promise<void>((resolve) => {
    open = resolve;
  });
  return { promise, open };
};

test("one render at a time: a second caller gets null after the wait", async () => {
  const state = { closed: 0 };
  let launches = 0;
  const session = createRenderSession({
    launch: async () => {
      launches += 1;
      return fakeBrowser(state);
    },
    busyWaitMs: 20,
    idleMs: 10_000,
  });
  const hold = gate();
  const first = session.run(async () => {
    await hold.promise;
    return "first";
  });
  await new Promise((r) => setTimeout(r, 5));
  assert.equal(await session.run(async () => "second"), null);
  hold.open();
  assert.equal(await first, "first");
  assert.equal(launches, 1);
  await session.close();
  assert.equal(state.closed, 1);
});

test("a waiter takes the slot as soon as it frees, reusing the browser", async () => {
  const state = { closed: 0 };
  let launches = 0;
  const session = createRenderSession({
    launch: async () => {
      launches += 1;
      return fakeBrowser(state);
    },
    busyWaitMs: 1_000,
    idleMs: 10_000,
  });
  const hold = gate();
  const order: string[] = [];
  const first = session.run(async () => {
    await hold.promise;
    order.push("first");
  });
  await new Promise((r) => setTimeout(r, 5));
  const second = session.run(async () => {
    order.push("second");
    return "ok";
  });
  hold.open();
  await first;
  assert.equal(await second, "ok");
  assert.deepEqual(order, ["first", "second"]);
  assert.equal(launches, 1);
  await session.close();
});

test("the slot is released when the work throws", async () => {
  const session = createRenderSession({
    launch: async () => fakeBrowser({ closed: 0 }),
    busyWaitMs: 20,
    idleMs: 10_000,
  });
  await assert.rejects(
    session.run(async () => {
      throw new Error("boom");
    }),
  );
  assert.equal(await session.run(async () => "after"), "after");
  await session.close();
});

test("the browser closes after the idle timeout and relaunches on demand", async () => {
  const state = { closed: 0 };
  let launches = 0;
  const session = createRenderSession({
    launch: async () => {
      launches += 1;
      return fakeBrowser(state);
    },
    idleMs: 10,
  });
  await session.run(async () => undefined);
  await new Promise((r) => setTimeout(r, 40));
  assert.equal(state.closed, 1);
  await session.run(async () => undefined);
  assert.equal(launches, 2);
  await session.close();
});

test("a launch failure propagates and leaves the slot free", async () => {
  let fail = true;
  const session = createRenderSession({
    launch: async () => {
      if (fail) throw new Error("no chromium");
      return fakeBrowser({ closed: 0 });
    },
    busyWaitMs: 20,
    idleMs: 10_000,
  });
  await assert.rejects(
    session.run(async () => undefined),
    /no chromium/,
  );
  fail = false;
  assert.equal(await session.run(async () => "up"), "up");
  await session.close();
});
