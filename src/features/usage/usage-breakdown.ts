import type { BotProfile } from "../bots/bot-types.ts";
import {
  modelBreakdown,
  recordsInPeriod,
  totalsOf,
  type UsagePeriod,
} from "./usage-aggregate.ts";
import type { UsageCopy, UsageView } from "./usage-copy.ts";
import { callsWithoutCostOf, type UsageTotals } from "./usage-counts.ts";
import type { UsageDay } from "./usage-day.ts";
import { modelLabel } from "./usage-format.ts";
import { originBreakdown } from "./usage-origin.ts";
import type { UsageRecord } from "./usage-record.ts";
import type { ServerUsageRow } from "./server-usage-merge.ts";

/** One line of the breakdown table. */
export interface BreakdownRow {
  key: string;
  label: string;
  counts: UsageTotals;
}

export interface BreakdownInput {
  copy: UsageCopy;
  bots: readonly BotProfile[];
  /** Local and server records together. */
  records: readonly UsageRecord[];
  local: readonly UsageRecord[];
  serverRows: readonly ServerUsageRow[];
  period: UsagePeriod;
  today: UsageDay;
}

const byReplies = (a: BreakdownRow, b: BreakdownRow) =>
  b.counts.calls - a.counts.calls || a.label.localeCompare(b.label);

/** The rows of the chosen view; bots most replies first, the rest as ranked. */
export function breakdownRows(
  view: UsageView,
  input: BreakdownInput,
): BreakdownRow[] {
  const { copy, bots, records, local, serverRows, period, today } = input;
  if (view === "bot") {
    return bots
      .map((bot) => ({
        key: bot.id,
        label: bot.name,
        counts: totalsOf(recordsInPeriod(records, period, today, bot.id)),
      }))
      .sort(byReplies);
  }
  if (view === "model") {
    return modelBreakdown(recordsInPeriod(records, period, today)).map(
      (entry) => ({
        key: entry.model === "" ? "unknown" : entry.model,
        label: modelLabel(copy, entry.model),
        counts: { ...entry, callsWithoutCost: callsWithoutCostOf(entry) },
      }),
    );
  }
  return originBreakdown(local, serverRows, period, today).map((entry) => ({
    key: entry.origin,
    label: copy.originLabel[entry.origin],
    counts: entry.totals,
  }));
}
