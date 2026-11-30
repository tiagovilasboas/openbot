import type { Thread } from "../../threads/thread-model.ts";
import type { WriteResult } from "./conversations-sync-types.ts";

export interface ThreadIndexPutQueue {
  /** Queues the bot's latest list; rapid calls collapse into one PUT. */
  put(botId: string, threads: readonly Thread[]): void;
  /** Sends what is waiting now and resolves once nothing is left. */
  flush(): Promise<void>;
}

interface Slot {
  pending: readonly Thread[] | null;
  timer: ReturnType<typeof setTimeout> | null;
  running: Promise<void> | null;
}

/**
 * Coalesces PUTs of a bot's thread list: one in flight per bot, always the
 * latest list. It never retries by itself; the next change or load resends.
 */
export function createThreadIndexPutQueue(options: {
  send: (botId: string, threads: readonly Thread[]) => Promise<WriteResult>;
  onResult?: (result: WriteResult) => void;
  delayMs?: number;
}): ThreadIndexPutQueue {
  const { send, onResult, delayMs = 300 } = options;
  const slots = new Map<string, Slot>();

  function run(botId: string, slot: Slot): Promise<void> {
    slot.running ??= (async () => {
      const threads = slot.pending!;
      slot.pending = null;
      try {
        onResult?.(await send(botId, threads));
      } catch {
        onResult?.({ ok: false, failure: { kind: "network" } });
      }
    })().finally(() => {
      slot.running = null;
      if (slot.pending) schedule(botId, slot, delayMs);
      else if (!slot.timer) slots.delete(botId);
    });
    return slot.running;
  }

  function schedule(botId: string, slot: Slot, delay: number): void {
    if (slot.timer) clearTimeout(slot.timer);
    slot.timer = null;
    if (slot.running) return; // its end schedules whatever is pending
    slot.timer = setTimeout(() => {
      slot.timer = null;
      void run(botId, slot);
    }, delay);
  }

  return {
    put(botId, threads) {
      let slot = slots.get(botId);
      if (!slot) {
        slot = { pending: null, timer: null, running: null };
        slots.set(botId, slot);
      }
      slot.pending = threads;
      if (!slot.timer) schedule(botId, slot, delayMs);
    },
    async flush() {
      for (;;) {
        const live = [...slots.entries()];
        if (live.length === 0) return;
        for (const [botId, slot] of live) {
          if (slot.timer) clearTimeout(slot.timer);
          slot.timer = null;
          if (slot.pending) void run(botId, slot);
        }
        await Promise.all(live.map(([, slot]) => slot.running));
        await Promise.resolve();
        if (![...slots.values()].some((s) => s.pending || s.running)) return;
      }
    },
  };
}
