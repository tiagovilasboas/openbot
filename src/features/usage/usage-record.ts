import type { TokenUsage } from "../model/token-usage.ts";
import {
  capCostUsd,
  capCount,
  combineCounts,
  NO_COUNTS,
  USAGE_MAX_COUNT,
  type ModelUsage,
  type UsageCounts,
  type UsageTotals,
} from "./usage-counts.ts";
import { lastDays, type UsageDay } from "./usage-day.ts";
import { addToModels, countsOfCall, normalizeModelId } from "./usage-model.ts";

export { capCostUsd, capCount, USAGE_MAX_COUNT };
export type { ModelUsage, UsageCounts, UsageTotals };

/** Most days kept per bot; older days are dropped when a call is added. */
export const USAGE_MAX_DAYS = 90;

/**
 * What one bot used on one local day. `calls` counts every reply that
 * finished. `byModel` splits the same replies by the model that answered; it
 * is optional, because older data has none, and it may cover only part of the
 * record (replies whose model was unknown are in the sums but not in it).
 */
export interface UsageRecord extends UsageCounts {
  botId: string;
  day: UsageDay;
  byModel?: ModelUsage[];
}

/** Keeps the newest days of each bot. Input order does not matter. */
export function capDaysPerBot(records: readonly UsageRecord[]): UsageRecord[] {
  const newestFirst = [...records].sort((a, b) =>
    a.day < b.day ? 1 : a.day > b.day ? -1 : 0,
  );
  const kept = new Map<string, number>();
  return newestFirst.filter((record) => {
    const count = (kept.get(record.botId) ?? 0) + 1;
    kept.set(record.botId, count);
    return count <= USAGE_MAX_DAYS;
  });
}

/**
 * Adds one finished reply to the bot's record for `day`. `usage` is what the
 * provider reported; undefined means it reported nothing, and the call is
 * counted as a call without data. `model` is the model that answered; when it
 * is unknown the reply is in the record's sums only.
 */
export function addCall(
  records: readonly UsageRecord[],
  botId: string,
  usage: TokenUsage | undefined,
  day: UsageDay,
  model?: string,
): UsageRecord[] {
  const current = records.find((r) => r.botId === botId && r.day === day);
  const call = countsOfCall(usage);
  const modelId = normalizeModelId(model);
  const byModel =
    modelId !== undefined
      ? addToModels(current?.byModel, modelId, call)
      : current?.byModel;
  const next: UsageRecord = {
    botId,
    day,
    ...combineCounts(current ?? NO_COUNTS, call),
    ...(byModel ? { byModel } : {}),
  };
  const others = records.filter((r) => r !== current);
  return capDaysPerBot([...others, next]);
}

function sum(records: readonly UsageRecord[]): UsageTotals {
  return records.reduce<UsageTotals>(combineCounts, NO_COUNTS);
}

function sumLastSevenDays(
  records: readonly UsageRecord[],
  today: UsageDay,
  botId?: string,
): UsageTotals {
  const window = new Set(lastDays(today, 7));
  return sum(
    records.filter(
      (r) => (botId === undefined || r.botId === botId) && window.has(r.day),
    ),
  );
}

/** Everything kept for the bot. */
export function totalForBot(
  records: readonly UsageRecord[],
  botId: string,
): UsageTotals {
  return sum(records.filter((r) => r.botId === botId));
}

/** Everything kept across all bots. */
export function totalAcrossBots(records: readonly UsageRecord[]): UsageTotals {
  return sum(records);
}

/** The bot's usage over the 7 local days ending at `today`, today included. */
export function lastSevenDays(
  records: readonly UsageRecord[],
  botId: string,
  today: UsageDay,
): UsageTotals {
  return sumLastSevenDays(records, today, botId);
}

/** Consolidated usage across all bots over the 7 local days ending at `today`. */
export function lastSevenDaysAcrossBots(
  records: readonly UsageRecord[],
  today: UsageDay,
): UsageTotals {
  return sumLastSevenDays(records, today);
}

export function clearBot(
  records: readonly UsageRecord[],
  botId: string,
): UsageRecord[] {
  return records.filter((r) => r.botId !== botId);
}
