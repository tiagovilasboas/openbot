import type { DatabaseSync } from "node:sqlite";
import type { TokenUsage } from "../../model/token-usage.ts";
import {
  parseServerUsageSource,
  type ServerUsageRow,
  type ServerUsageSource,
} from "../server-usage-merge.ts";
import { capCostUsd, capCount } from "../usage-counts.ts";
import { lastDays, localDay } from "../usage-day.ts";
import { countsOfCall, normalizeModelId } from "../usage-model.ts";
import { USAGE_MAX_DAYS } from "../usage-record.ts";
import { ensureUsageSchema } from "./usage-schema.ts";

export type { ServerUsageRow, ServerUsageSource };

export interface ServerUsageCall {
  botId: string;
  model: string | undefined;
  source: ServerUsageSource;
  usage: TokenUsage | undefined;
  now?: number;
}

const UPSERT = [
  "INSERT INTO server_usage (bot_id, day, model, source, calls, input_tokens, output_tokens, cost_usd, calls_without_usage, calls_without_cost)",
  "VALUES (?, ?, ?, ?, 1, ?, ?, ?, ?, ?)",
  "ON CONFLICT(bot_id, day, model, source) DO UPDATE SET",
  "calls = calls + 1,",
  "input_tokens = input_tokens + excluded.input_tokens,",
  "output_tokens = output_tokens + excluded.output_tokens,",
  "cost_usd = CASE WHEN cost_usd IS NULL AND excluded.cost_usd IS NULL THEN NULL ELSE COALESCE(cost_usd, 0) + COALESCE(excluded.cost_usd, 0) END,",
  "calls_without_usage = calls_without_usage + excluded.calls_without_usage,",
  "calls_without_cost = calls_without_cost + excluded.calls_without_cost",
].join(" ");

/**
 * Adds one finished server-side call to today's row. Never throws: a failure
 * to record must not break the model call that already succeeded.
 */
export function recordServerUsage(
  db: DatabaseSync,
  call: ServerUsageCall,
): void {
  try {
    ensureUsageSchema(db);
    const day = localDay(new Date(call.now ?? Date.now()));
    const counts = countsOfCall(call.usage);
    db.prepare(UPSERT).run(
      call.botId,
      day,
      normalizeModelId(call.model) ?? "",
      call.source,
      counts.inputTokens,
      counts.outputTokens,
      counts.costUsd ?? null,
      counts.callsWithoutUsage,
      counts.callsWithoutCost ?? 0,
    );
    const oldest = lastDays(day, USAGE_MAX_DAYS).at(-1) ?? day;
    db.prepare("DELETE FROM server_usage WHERE day < ?").run(oldest);
  } catch {
    // Best effort by design.
  }
}

type Stored = {
  bot_id: string;
  day: string;
  model: string;
  source: string;
  calls: number;
  input_tokens: number;
  output_tokens: number;
  cost_usd: number | null;
  calls_without_usage: number;
  calls_without_cost: number;
};

export function readServerUsage(db: DatabaseSync): ServerUsageRow[] {
  ensureUsageSchema(db);
  const rows = db
    .prepare("SELECT * FROM server_usage ORDER BY day, bot_id")
    .all() as Stored[];
  return rows.map((row) => ({
    botId: row.bot_id,
    day: row.day,
    model: row.model,
    source: parseServerUsageSource(row.source),
    calls: capCount(row.calls),
    inputTokens: capCount(row.input_tokens),
    outputTokens: capCount(row.output_tokens),
    callsWithoutUsage: row.calls_without_usage,
    callsWithoutCost: row.calls_without_cost,
    ...(row.cost_usd !== null ? { costUsd: capCostUsd(row.cost_usd) } : {}),
  }));
}

/** Forgets the server rows of one bot, or all of them. */
export function clearServerUsage(db: DatabaseSync, botId?: string): void {
  ensureUsageSchema(db);
  if (botId === undefined) {
    db.prepare("DELETE FROM server_usage WHERE bot_id IS NOT NULL").run();
  } else {
    db.prepare("DELETE FROM server_usage WHERE bot_id = ?").run(botId);
  }
}
