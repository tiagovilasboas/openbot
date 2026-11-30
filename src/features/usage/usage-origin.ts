import {
  recordsInPeriod,
  totalsOf,
  type UsagePeriod,
} from "./usage-aggregate.ts";
import type { UsageTotals } from "./usage-counts.ts";
import type { UsageDay } from "./usage-day.ts";
import type {
  ServerUsageRow,
  ServerUsageSource,
} from "./server-usage-merge.ts";
import type { UsageRecord } from "./usage-record.ts";

/** Where a model call ran: the browser chat, or one of the server's callers. */
export type UsageOrigin = "chat" | ServerUsageSource;

export const USAGE_ORIGINS: readonly UsageOrigin[] = [
  "chat",
  "routine",
  "group",
  "automation",
];

export interface OriginUsage {
  origin: UsageOrigin;
  totals: UsageTotals;
}

/**
 * What each origin used in the period. The browser's own records have no
 * source and count as chat. Origins with no calls are left out.
 */
export function originBreakdown(
  local: readonly UsageRecord[],
  serverRows: readonly ServerUsageRow[],
  period: UsagePeriod,
  today: UsageDay,
): OriginUsage[] {
  const inPeriod = (rows: readonly UsageRecord[]) =>
    recordsInPeriod(rows, period, today);
  return USAGE_ORIGINS.map((origin) => ({
    origin,
    totals: totalsOf(
      origin === "chat"
        ? inPeriod(local)
        : inPeriod(serverRows.filter((r) => r.source === origin)),
    ),
  })).filter((entry) => entry.totals.calls > 0);
}
