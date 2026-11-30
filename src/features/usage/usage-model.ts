import type { TokenUsage } from "../model/token-usage.ts";
import {
  combineCounts,
  NO_COUNTS,
  type ModelUsage,
  type UsageCounts,
} from "./usage-counts.ts";

/** Most named models kept in one record; the rest go to `OTHER_MODEL`. */
export const USAGE_MAX_MODELS = 20;
/** Longest model id kept; longer ones are cut. */
export const USAGE_MAX_MODEL_ID = 120;
/** Where the models past the cap are added up. */
export const OTHER_MODEL = "other";

/** A usable model id, or undefined when absent, blank or not text. */
export function normalizeModelId(value: unknown): string | undefined {
  if (typeof value !== "string") return undefined;
  // Control characters have no place in an id shown in the UI.
  const clean = Array.from(value)
    .filter((char) => char.charCodeAt(0) > 31 && char.charCodeAt(0) !== 127)
    .join("")
    .trim();
  return clean === "" ? undefined : clean.slice(0, USAGE_MAX_MODEL_ID);
}

/** The counts one finished reply adds. */
export function countsOfCall(usage: TokenUsage | undefined): UsageCounts {
  const known =
    usage !== undefined &&
    (usage.inputTokens !== undefined || usage.outputTokens !== undefined);
  return {
    inputTokens: usage?.inputTokens ?? 0,
    outputTokens: usage?.outputTokens ?? 0,
    calls: 1,
    callsWithoutUsage: known ? 0 : 1,
    callsWithoutCost: known && usage.costUsd === undefined ? 1 : 0,
    ...(usage?.costUsd !== undefined ? { costUsd: usage.costUsd } : {}),
  };
}

/**
 * Adds counts to the entry of `model`. Past the cap of named models, a new
 * model is added to the `other` entry instead. Never mutates its input.
 */
export function addToModels(
  models: readonly ModelUsage[] | undefined,
  model: string,
  counts: UsageCounts,
): ModelUsage[] {
  const list = models ?? [];
  const named = list.filter((entry) => entry.model !== OTHER_MODEL).length;
  const target =
    list.some((entry) => entry.model === model) ||
    named < USAGE_MAX_MODELS ||
    model === OTHER_MODEL
      ? model
      : OTHER_MODEL;
  const current = list.find((entry) => entry.model === target);
  const next: ModelUsage = {
    model: target,
    ...combineCounts(current ?? NO_COUNTS, counts),
  };
  return current
    ? list.map((entry) => (entry === current ? next : entry))
    : [...list, next];
}
