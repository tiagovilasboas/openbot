/** Ceiling for every stored counter, so hostile storage cannot overflow math. */
export const USAGE_MAX_COUNT = 1_000_000_000_000;

/**
 * What a set of replies used. `callsWithoutUsage` is the part the provider
 * gave no counts for; `callsWithoutCost` is the part that came without a USD
 * figure. Neither is ever estimated: those replies are simply not in the sums.
 * Records saved before `callsWithoutCost` existed lack it; use
 * `callsWithoutCostOf`.
 */
export interface UsageCounts {
  inputTokens: number;
  outputTokens: number;
  calls: number;
  callsWithoutUsage: number;
  callsWithoutCost?: number;
  costUsd?: number;
}

/** The counts of one model inside a record or a period. */
export interface ModelUsage extends UsageCounts {
  model: string;
}

export interface UsageTotals extends UsageCounts {
  callsWithoutCost: number;
}

export const NO_COUNTS: UsageTotals = {
  inputTokens: 0,
  outputTokens: 0,
  calls: 0,
  callsWithoutUsage: 0,
  callsWithoutCost: 0,
};

export function capCount(value: number): number {
  return Math.min(value, USAGE_MAX_COUNT);
}

export function capCostUsd(value: number): number {
  const clamped = Math.min(Math.max(0, value), 100_000);
  return Math.round(clamped * 1_000_000) / 1_000_000;
}

/**
 * Replies whose cost is missing. Older data did not track it: with no USD
 * figure at all, every reply that had counts is a gap; with one, none is
 * claimed, because the history cannot say.
 */
export function callsWithoutCostOf(counts: UsageCounts): number {
  if (counts.callsWithoutCost !== undefined) return counts.callsWithoutCost;
  return counts.costUsd === undefined
    ? Math.max(0, counts.calls - counts.callsWithoutUsage)
    : 0;
}

/** Adds two sets of counts, capped; the USD figure exists if either has one. */
export function combineCounts(a: UsageCounts, b: UsageCounts): UsageTotals {
  const calls = capCount(a.calls + b.calls);
  const costUsd =
    a.costUsd !== undefined || b.costUsd !== undefined
      ? capCostUsd((a.costUsd ?? 0) + (b.costUsd ?? 0))
      : undefined;
  return {
    inputTokens: capCount(a.inputTokens + b.inputTokens),
    outputTokens: capCount(a.outputTokens + b.outputTokens),
    calls,
    callsWithoutUsage: Math.min(
      capCount(a.callsWithoutUsage + b.callsWithoutUsage),
      calls,
    ),
    callsWithoutCost: Math.min(
      capCount(callsWithoutCostOf(a) + callsWithoutCostOf(b)),
      calls,
    ),
    ...(costUsd !== undefined ? { costUsd } : {}),
  };
}
