import assert from "node:assert/strict";
import test from "node:test";
import { CREW_PRESETS } from "../crew-presets.ts";
import { createBotsPutQueue } from "./bots-put-queue.ts";
import type { ApiResult, BotsPayload } from "./bots-sync-types.ts";

const [a, b, c] = CREW_PRESETS;

const payload = (
  bots: BotsPayload["bots"],
  mainBotId: string,
  activeBotId = mainBotId,
): BotsPayload => ({ bots, mainBotId, activeBotId });

function harness(responder?: (p: BotsPayload) => ApiResult) {
  const sent: BotsPayload[] = [];
  const results: ApiResult[] = [];
  const drained: boolean[] = [];
  const queue = createBotsPutQueue({
    delayMs: 5,
    send: async (p) => {
      sent.push(p);
      await Promise.resolve();
      return (
        responder?.(p) ?? {
          ok: true,
          state: {
            bots: p.bots,
            activeBotId: p.activeBotId,
            mainBotId: p.mainBotId,
          },
        }
      );
    },
    onResult: (r) => results.push(r),
    onDrained: (ok) => drained.push(ok),
  });
  queue.noteServerMain(a!.id);
  return { queue, sent, results, drained };
}

test("rapid edits collapse into one request with the last state", async () => {
  const { queue, sent } = harness();
  queue.enqueue(payload([a!], a!.id));
  queue.enqueue(payload([a!, b!], a!.id));
  queue.enqueue(payload([a!, b!, c!], a!.id));
  await queue.flush();
  assert.equal(sent.length, 1);
  assert.equal(sent[0]!.bots.length, 3);
});

test("the debounce sends on its own without a flush", async () => {
  const { queue, sent, drained } = harness();
  queue.enqueue(payload([a!], a!.id));
  await new Promise((resolve) => setTimeout(resolve, 40));
  assert.equal(sent.length, 1);
  assert.deepEqual(drained, [true]);
  void queue;
});

test("edits made while a request is in flight go next, in order", async () => {
  const { queue, sent } = harness();
  queue.enqueue(payload([a!], a!.id));
  const first = queue.flush();
  queue.enqueue(payload([a!, b!], a!.id));
  queue.enqueue(payload([a!, b!, c!], a!.id));
  await first;
  await queue.flush();
  assert.deepEqual(
    sent.map((p) => p.bots.length),
    [1, 3],
  );
});

test("making another bot main then deleting the old main is two requests in order", async () => {
  const { queue, sent } = harness();
  queue.enqueue(payload([a!, b!], b!.id));
  queue.enqueue(payload([b!], b!.id));
  await queue.flush();
  assert.equal(sent.length, 2);
  assert.deepEqual(
    sent.map((p) => p.bots.map((bot) => bot.id)),
    [[a!.id, b!.id], [b!.id]],
  );
});

test("after the main moved, later edits coalesce again", async () => {
  const { queue, sent } = harness();
  queue.enqueue(payload([a!, b!], b!.id));
  queue.enqueue(payload([b!], b!.id));
  queue.enqueue(payload([b!, c!], b!.id));
  await queue.flush();
  assert.equal(sent.length, 2);
  assert.equal(sent[1]!.bots.length, 2);
});

test("a refused request is reported and does not stop the next one", async () => {
  let call = 0;
  const { queue, sent, results, drained } = harness((p) => {
    call += 1;
    return call === 1
      ? {
          ok: false,
          failure: { kind: "http", status: 400, error: "invalid_bot" },
        }
      : {
          ok: true,
          state: { bots: p.bots, activeBotId: null, mainBotId: p.mainBotId },
        };
  });
  queue.enqueue(payload([a!, b!], b!.id));
  queue.enqueue(payload([b!], b!.id));
  await queue.flush();
  assert.equal(sent.length, 2);
  assert.deepEqual(
    results.map((r) => r.ok),
    [false, true],
  );
  assert.deepEqual(drained, [false]);
});

test("flushing an empty queue reports nothing", async () => {
  const { queue, drained } = harness();
  await queue.flush();
  assert.deepEqual(drained, []);
});

test("concurrent enqueue during in-flight PUT completes before flush resolves", async () => {
  let releaseFirst!: () => void;
  const firstGate = new Promise<void>((resolve) => {
    releaseFirst = resolve;
  });
  const sent: BotsPayload[] = [];
  const queue = createBotsPutQueue({
    delayMs: 50,
    send: async (p) => {
      sent.push(p);
      if (sent.length === 1) await firstGate;
      return {
        ok: true,
        state: {
          bots: p.bots,
          activeBotId: p.activeBotId,
          mainBotId: p.mainBotId,
        },
      };
    },
  });
  queue.noteServerMain(a!.id);
  queue.enqueue(payload([a!], a!.id));
  const firstFlush = queue.flush();
  await Promise.resolve();
  queue.enqueue(payload([a!, b!], a!.id));
  releaseFirst();
  await firstFlush;
  // A second flush immediately after or the original flush when enqueued mid-flight must have sent both.
  assert.deepEqual(
    sent.map((p) => p.bots.length),
    [1, 2],
  );
});

test("flush waits for writes enqueued right as the in-flight PUT finishes", async () => {
  const sent: BotsPayload[] = [];
  let triggerConcurrent = true;
  const queue = createBotsPutQueue({
    delayMs: 50,
    send: async (p) => {
      sent.push(p);
      await Promise.resolve();
      return {
        ok: true,
        state: {
          bots: p.bots,
          activeBotId: p.activeBotId,
          mainBotId: p.mainBotId,
        },
      };
    },
    onResult: () => {
      if (triggerConcurrent) {
        triggerConcurrent = false;
        queue.enqueue(payload([a!, b!], a!.id));
      }
    },
  });
  queue.noteServerMain(a!.id);
  queue.enqueue(payload([a!], a!.id));
  await queue.flush();
  assert.deepEqual(
    sent.map((p) => p.bots.length),
    [1, 2],
  );
});

test("send rejection clears inFlight so subsequent writes still coalesce properly", async () => {
  let attempt = 0;
  const sent: BotsPayload[] = [];
  const queue = createBotsPutQueue({
    delayMs: 5,
    send: async (p) => {
      attempt += 1;
      sent.push(p);
      if (attempt === 1) throw new Error("network down");
      return {
        ok: true,
        state: {
          bots: p.bots,
          activeBotId: p.activeBotId,
          mainBotId: p.mainBotId,
        },
      };
    },
  });
  queue.noteServerMain(a!.id);
  queue.enqueue(payload([a!], a!.id));
  await assert.rejects(() => queue.flush(), /network down/);

  queue.enqueue(payload([a!, b!], a!.id));
  queue.enqueue(payload([a!, b!, c!], a!.id));
  await queue.flush();
  assert.equal(sent.length, 2);
  assert.equal(sent[1]!.bots.length, 3);
});
