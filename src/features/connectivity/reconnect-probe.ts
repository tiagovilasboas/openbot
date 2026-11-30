import type { Connectivity } from "./connectivity-store.ts";

export const PROBE_MIN_MS = 3_000;
export const PROBE_MAX_MS = 60_000;

export interface ReconnectProbeOptions {
  connectivity: Connectivity;
  /** Resolves true when the server answered. */
  probe(): Promise<boolean>;
  setTimer?: (fn: () => void, ms: number) => unknown;
  clearTimer?: (id: unknown) => void;
}

/**
 * While the server is unreachable but the browser claims a network, no
 * `online` event will ever come. This asks the server again with a doubling
 * pause (3s up to 60s), so a long outage is a slow trickle, never a loop.
 * Returns the stop function.
 */
export function startReconnectProbe(
  options: ReconnectProbeOptions,
): () => void {
  const { connectivity, probe } = options;
  const setTimer = options.setTimer ?? ((fn, ms) => setTimeout(fn, ms));
  const clearTimer =
    options.clearTimer ??
    ((id) => clearTimeout(id as ReturnType<typeof setTimeout>));
  let timer: unknown = null;
  let delay = PROBE_MIN_MS;
  let stopped = false;

  function cancel(): void {
    if (timer !== null) clearTimer(timer);
    timer = null;
  }

  function schedule(): void {
    if (timer !== null || stopped) return;
    timer = setTimer(async () => {
      timer = null;
      let ok = false;
      try {
        ok = await probe();
      } catch {
        ok = false;
      }
      if (stopped) return;
      if (ok) connectivity.markReachable();
      else {
        delay = Math.min(delay * 2, PROBE_MAX_MS);
        evaluate();
      }
    }, delay);
  }

  function evaluate(): void {
    const { online, browserOnline } = connectivity.getState();
    if (online) {
      cancel();
      delay = PROBE_MIN_MS;
    } else if (browserOnline) schedule();
    else cancel(); // the browser's `online` event wakes us
  }

  const unsubscribe = connectivity.subscribe(evaluate);
  evaluate();
  return () => {
    stopped = true;
    cancel();
    unsubscribe();
  };
}
