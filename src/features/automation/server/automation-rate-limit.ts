/** Triggered runs allowed per sliding hour through the automation endpoint. */
export const AUTOMATION_RUNS_PER_HOUR = 30;
const WINDOW_MS = 60 * 60_000;

export type AutomationRateLimiter = {
  /** Records a run when under the cap; otherwise says when to retry. */
  take(now: number): { ok: true } | { ok: false; retryAfterSeconds: number };
};

/**
 * Sliding window over the run timestamps. There is a single automation token,
 * so one window covers every caller. It lives in memory on purpose: it also
 * counts the bot/prompt path, which leaves no routine run row, and a restart
 * only forgives the current hour on a loopback-only endpoint.
 */
export function createAutomationRateLimiter(
  limit = AUTOMATION_RUNS_PER_HOUR,
): AutomationRateLimiter {
  let hits: number[] = [];
  return {
    take(now) {
      hits = hits.filter((at) => now - at < WINDOW_MS);
      if (hits.length >= limit) {
        const retry = Math.ceil((hits[0] + WINDOW_MS - now) / 1000);
        return { ok: false, retryAfterSeconds: Math.max(1, retry) };
      }
      hits.push(now);
      return { ok: true };
    },
  };
}

export const sharedAutomationRateLimiter = createAutomationRateLimiter();
