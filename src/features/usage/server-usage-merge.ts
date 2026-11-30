import { isUsageDay } from "./usage-day.ts";
import {
  capCostUsd,
  capCount,
  combineCounts,
  NO_COUNTS,
  type UsageCounts,
} from "./usage-counts.ts";
import { addToModels } from "./usage-model.ts";
import { capDaysPerBot, type UsageRecord } from "./usage-record.ts";

export type ServerUsageSource = "routine" | "group" | "automation";

/** A stored or received source; anything unknown counts as a routine. */
export function parseServerUsageSource(value: unknown): ServerUsageSource {
  return value === "group" || value === "automation" ? value : "routine";
}

/** One bot's calls made on the server: a day, a model and a source. */
export interface ServerUsageRow extends UsageCounts {
  botId: string;
  day: string;
  /** Empty when the model that answered is unknown. */
  model: string;
  source: ServerUsageSource;
}

function count(value: unknown): number {
  return typeof value === "number" && Number.isFinite(value) && value >= 0
    ? capCount(Math.floor(value))
    : 0;
}

/** Keeps the rows the server sent that are well formed; drops the rest. */
export function sanitizeServerUsage(value: unknown): ServerUsageRow[] {
  if (!Array.isArray(value)) return [];
  const rows: ServerUsageRow[] = [];
  for (const raw of value) {
    const row = (raw ?? {}) as Record<string, unknown>;
    if (typeof row.botId !== "string" || row.botId === "") continue;
    if (!isUsageDay(row.day) || typeof row.model !== "string") continue;
    const calls = count(row.calls);
    if (calls === 0) continue;
    rows.push({
      botId: row.botId,
      day: row.day,
      model: row.model,
      source: parseServerUsageSource(row.source),
      calls,
      inputTokens: count(row.inputTokens),
      outputTokens: count(row.outputTokens),
      callsWithoutUsage: Math.min(count(row.callsWithoutUsage), calls),
      callsWithoutCost: Math.min(count(row.callsWithoutCost), calls),
      ...(typeof row.costUsd === "number" && Number.isFinite(row.costUsd)
        ? { costUsd: capCostUsd(row.costUsd) }
        : {}),
    });
  }
  return rows;
}

/**
 * Adds the server's rows to the browser's records, per bot and day, so every
 * view (totals, models, periods, bots) counts them with no further change.
 */
export function mergeServerUsage(
  records: readonly UsageRecord[],
  rows: readonly ServerUsageRow[],
): UsageRecord[] {
  if (rows.length === 0) return records as UsageRecord[];
  const merged = new Map<string, UsageRecord>();
  const key = (r: { botId: string; day: string }) => `${r.botId}|${r.day}`;
  for (const record of records) merged.set(key(record), record);
  for (const row of rows) {
    const current = merged.get(key(row));
    const counts: UsageCounts = row;
    const byModel =
      row.model === ""
        ? current?.byModel
        : addToModels(current?.byModel, row.model, counts);
    merged.set(key(row), {
      botId: row.botId,
      day: row.day,
      ...combineCounts(current ?? NO_COUNTS, counts),
      ...(byModel ? { byModel } : {}),
    });
  }
  return capDaysPerBot([...merged.values()]);
}
