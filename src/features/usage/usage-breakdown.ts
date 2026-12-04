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
  /** Bot view: the models a bot used, when it used two or more. */
  children?: BreakdownRow[];
  /** Bot view: the label of the only model a bot used, when it used one. */
  soleModel?: string;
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

/** One row per model, in `modelBreakdown` order (the cost rule). */
function modelRows(
  copy: UsageCopy,
  records: readonly UsageRecord[],
): BreakdownRow[] {
  return modelBreakdown(records).map((entry) => ({
    key: entry.model === "" ? "unknown" : entry.model,
    label: modelLabel(copy, entry.model),
    counts: { ...entry, callsWithoutCost: callsWithoutCostOf(entry) },
  }));
}

/** A bot's total, with its models under it or the one model it used. */
function botRow(
  copy: UsageCopy,
  bot: BotProfile,
  records: readonly UsageRecord[],
  period: UsagePeriod,
  today: UsageDay,
): BreakdownRow {
  const own = recordsInPeriod(records, period, today, bot.id);
  const models = modelRows(copy, own);
  return {
    key: bot.id,
    label: bot.name,
    counts: totalsOf(own),
    ...(models.length >= 2 ? { children: models } : {}),
    ...(models.length === 1 ? { soleModel: models[0].label } : {}),
  };
}

/** The rows of the chosen view; bots most replies first, the rest as ranked. */
export function breakdownRows(
  view: UsageView,
  input: BreakdownInput,
): BreakdownRow[] {
  const { copy, bots, records, local, serverRows, period, today } = input;
  if (view === "bot") {
    return bots
      .map((bot) => botRow(copy, bot, records, period, today))
      .sort(byReplies);
  }
  if (view === "model") {
    return modelRows(copy, recordsInPeriod(records, period, today));
  }
  return originBreakdown(local, serverRows, period, today).map((entry) => ({
    key: entry.origin,
    label: copy.originLabel[entry.origin],
    counts: entry.totals,
  }));
}

/** Lines with replies, and the names of the ones without (bots shown as one list). */
export function splitIdleRows(rows: readonly BreakdownRow[]): {
  active: BreakdownRow[];
  idleLabels: string[];
} {
  return {
    active: rows.filter((row) => row.counts.calls > 0),
    idleLabels: rows
      .filter((row) => row.counts.calls === 0)
      .map((row) => row.label),
  };
}
