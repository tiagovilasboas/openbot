import { isValidBotId } from "../bots/bot-id.ts";
import { isUsageDay } from "./usage-day.ts";
import { combineCounts, type ModelUsage } from "./usage-counts.ts";
import { addToModels, normalizeModelId } from "./usage-model.ts";
import {
  capCostUsd,
  capCount,
  capDaysPerBot,
  type UsageRecord,
} from "./usage-record.ts";

/** Hard stop for hostile storage: more bots than anyone keeps. */
const MAX_BOTS = 100;
/** A whole, non-negative count under the ceiling; anything else is 0. */
function count(value: unknown): number {
  if (typeof value !== "number" || !Number.isFinite(value) || value < 0) {
    return 0;
  }
  return capCount(Math.floor(value));
}

function validCostUsd(value: unknown): number | undefined {
  if (typeof value !== "number" || !Number.isFinite(value) || value < 0) {
    return undefined;
  }
  return capCostUsd(value);
}

/** Hostile storage cannot make us walk a huge list of models. */
const MAX_MODEL_ENTRIES = 100;

/** One model entry, clamped to the record it sits in; null if unusable. */
function sanitizeModelEntry(
  value: unknown,
  record: UsageRecord,
): ModelUsage | null {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    return null;
  }
  const raw = value as Record<string, unknown>;
  const model = normalizeModelId(raw.model);
  if (model === undefined) return null;
  const calls = Math.min(count(raw.calls), record.calls);
  const costUsd = validCostUsd(raw.costUsd);
  return {
    model,
    inputTokens: Math.min(count(raw.inputTokens), record.inputTokens),
    outputTokens: Math.min(count(raw.outputTokens), record.outputTokens),
    calls,
    callsWithoutUsage: Math.min(count(raw.callsWithoutUsage), calls),
    ...(raw.callsWithoutCost !== undefined
      ? { callsWithoutCost: Math.min(count(raw.callsWithoutCost), calls) }
      : {}),
    ...(costUsd !== undefined ? { costUsd } : {}),
  };
}

/** The per-model split of a record: old records have none, bad ones lose it. */
function sanitizeModels(
  value: unknown,
  record: UsageRecord,
): ModelUsage[] | undefined {
  if (!Array.isArray(value)) return undefined;
  let models: ModelUsage[] | undefined;
  for (const item of value.slice(0, MAX_MODEL_ENTRIES)) {
    const entry = sanitizeModelEntry(item, record);
    if (entry) models = addToModels(models, entry.model, entry);
  }
  return models;
}

function sanitizeRecord(value: unknown): UsageRecord | null {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    return null;
  }
  const raw = value as Record<string, unknown>;
  if (!isValidBotId(raw.botId) || !isUsageDay(raw.day)) return null;
  const calls = count(raw.calls);
  const costUsd = validCostUsd(raw.costUsd);
  const record: UsageRecord = {
    botId: raw.botId,
    day: raw.day,
    inputTokens: count(raw.inputTokens),
    outputTokens: count(raw.outputTokens),
    calls,
    // Cannot exceed the calls they belong to.
    callsWithoutUsage: Math.min(count(raw.callsWithoutUsage), calls),
    ...(raw.callsWithoutCost !== undefined
      ? { callsWithoutCost: Math.min(count(raw.callsWithoutCost), calls) }
      : {}),
    ...(costUsd !== undefined ? { costUsd } : {}),
  };
  const byModel = sanitizeModels(raw.byModel, record);
  return byModel ? { ...record, byModel } : record;
}

/** Two records of the same bot and day become one. */
function mergeRecords(a: UsageRecord, b: UsageRecord): UsageRecord {
  let byModel = a.byModel;
  for (const entry of b.byModel ?? []) {
    byModel = addToModels(byModel, entry.model, entry);
  }
  return {
    botId: b.botId,
    day: b.day,
    ...combineCounts(a, b),
    ...(byModel ? { byModel } : {}),
  };
}

/**
 * Everything read back from storage goes through here. Bad entries are
 * dropped, counters are clamped, a repeated bot and day is merged, and the
 * days kept per bot and the number of bots are capped.
 */
export function sanitizeUsage(value: unknown): UsageRecord[] {
  if (!Array.isArray(value)) return [];
  const merged = new Map<string, UsageRecord>();
  const bots = new Set<string>();
  for (const item of value) {
    const record = sanitizeRecord(item);
    if (!record) continue;
    if (!bots.has(record.botId)) {
      if (bots.size >= MAX_BOTS) continue;
      bots.add(record.botId);
    }
    // JSON.stringify keeps the key unambiguous for any bot id.
    const key = JSON.stringify([record.botId, record.day]);
    const previous = merged.get(key);
    merged.set(key, previous ? mergeRecords(previous, record) : record);
  }
  return capDaysPerBot([...merged.values()]);
}
