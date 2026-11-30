import {
  callsWithoutCostOf,
  capCostUsd,
  combineCounts,
  NO_COUNTS,
  type ModelUsage,
  type UsageTotals,
} from "./usage-counts.ts";
import { lastDays, type UsageDay } from "./usage-day.ts";
import type { UsageRecord } from "./usage-record.ts";

/** The windows the Usage tab can show, ending today. */
export type UsagePeriod = "today" | "week" | "month" | "all";

export const USAGE_PERIODS: readonly UsagePeriod[] = [
  "today",
  "week",
  "month",
  "all",
];

const PERIOD_DAYS: Record<Exclude<UsagePeriod, "all">, number> = {
  today: 1,
  week: 7,
  month: 30,
};

/** Days the per-day list covers. */
export const DAILY_LIST_DAYS = 14;

/** The model id of the replies whose model was not recorded. */
export const UNKNOWN_MODEL = "";

/** The records inside the period, optionally of one bot only. */
export function recordsInPeriod(
  records: readonly UsageRecord[],
  period: UsagePeriod,
  today: UsageDay,
  botId?: string,
): UsageRecord[] {
  const window =
    period === "all" ? null : new Set(lastDays(today, PERIOD_DAYS[period]));
  return records.filter(
    (r) =>
      (botId === undefined || r.botId === botId) &&
      (window === null || window.has(r.day)),
  );
}

/** Everything the records used, added up. */
export function totalsOf(records: readonly UsageRecord[]): UsageTotals {
  return records.reduce<UsageTotals>(combineCounts, NO_COUNTS);
}

/** What the named models of a record leave out: the replies of unknown model. */
function unknownShare(record: UsageRecord): ModelUsage | null {
  const parts = (record.byModel ?? []).reduce(
    (sum, entry) => ({
      inputTokens: sum.inputTokens + entry.inputTokens,
      outputTokens: sum.outputTokens + entry.outputTokens,
      calls: sum.calls + entry.calls,
      callsWithoutUsage: sum.callsWithoutUsage + entry.callsWithoutUsage,
      callsWithoutCost: sum.callsWithoutCost + callsWithoutCostOf(entry),
      costUsd: sum.costUsd + (entry.costUsd ?? 0),
    }),
    {
      inputTokens: 0,
      outputTokens: 0,
      calls: 0,
      callsWithoutUsage: 0,
      callsWithoutCost: 0,
      costUsd: 0,
    },
  );
  const calls = Math.max(0, record.calls - parts.calls);
  if (calls === 0) return null;
  const callsWithoutCost = Math.min(
    calls,
    Math.max(0, callsWithoutCostOf(record) - parts.callsWithoutCost),
  );
  const costUsd =
    record.costUsd === undefined
      ? 0
      : capCostUsd(Math.max(0, record.costUsd - parts.costUsd));
  // A leftover of zero with replies lacking a figure is "not reported", not $0.
  const reported =
    record.costUsd !== undefined && (costUsd > 0 || callsWithoutCost === 0);
  return {
    model: UNKNOWN_MODEL,
    inputTokens: Math.max(0, record.inputTokens - parts.inputTokens),
    outputTokens: Math.max(0, record.outputTokens - parts.outputTokens),
    calls,
    callsWithoutUsage: Math.min(
      calls,
      Math.max(0, record.callsWithoutUsage - parts.callsWithoutUsage),
    ),
    callsWithoutCost,
    ...(reported ? { costUsd } : {}),
  };
}

/**
 * Per model over the records, most expensive first, then most tokens. Replies
 * without a recorded model (all of the older data) form one `UNKNOWN_MODEL`
 * entry, so the list always adds up to the records' totals.
 */
export function modelBreakdown(records: readonly UsageRecord[]): ModelUsage[] {
  const models = new Map<string, ModelUsage>();
  const add = (entry: ModelUsage) => {
    const previous = models.get(entry.model);
    models.set(entry.model, {
      model: entry.model,
      ...combineCounts(previous ?? NO_COUNTS, entry),
    });
  };
  for (const record of records) {
    (record.byModel ?? []).forEach(add);
    const unknown = unknownShare(record);
    if (unknown) add(unknown);
  }
  return [...models.values()].sort(
    (a, b) =>
      (b.costUsd ?? -1) - (a.costUsd ?? -1) ||
      b.inputTokens + b.outputTokens - (a.inputTokens + a.outputTokens) ||
      (a.model < b.model ? -1 : a.model > b.model ? 1 : 0),
  );
}

export interface DayUsage extends UsageTotals {
  day: UsageDay;
}

/** The days with replies among the last `days`, newest first. */
export function dailyBreakdown(
  records: readonly UsageRecord[],
  today: UsageDay,
  days = DAILY_LIST_DAYS,
): DayUsage[] {
  return lastDays(today, days)
    .map((day) => ({
      day,
      ...totalsOf(records.filter((r) => r.day === day)),
    }))
    .filter((entry) => entry.calls > 0);
}
