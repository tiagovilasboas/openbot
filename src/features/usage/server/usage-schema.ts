import type { DatabaseSync } from "node:sqlite";
import {
  migrate,
  type MigrationStep,
} from "../../../shared/local-store/migrate.ts";

// Append new steps; never edit or reorder applied ones. One row (id 1) holds
// the whole log, because usage is a single global list replaced as a whole.
export const USAGE_MIGRATIONS: readonly MigrationStep[] = [
  "CREATE TABLE usage_log (id INTEGER PRIMARY KEY CHECK (id = 1), data TEXT NOT NULL, count INTEGER NOT NULL, updated_at INTEGER NOT NULL)",
  // Model calls made on the server (routines, groups). Kept apart from
  // usage_log: the browser replaces that blob wholesale and would erase them.
  "CREATE TABLE server_usage (bot_id TEXT NOT NULL, day TEXT NOT NULL, model TEXT NOT NULL, source TEXT NOT NULL, calls INTEGER NOT NULL, input_tokens INTEGER NOT NULL, output_tokens INTEGER NOT NULL, cost_usd REAL, calls_without_usage INTEGER NOT NULL, calls_without_cost INTEGER NOT NULL, PRIMARY KEY (bot_id, day, model, source))",
];

const migrated = new WeakSet<DatabaseSync>();

// Runs the usage migrations once per database handle.
export function ensureUsageSchema(db: DatabaseSync): void {
  if (migrated.has(db)) return;
  migrate(db, "usage", USAGE_MIGRATIONS);
  migrated.add(db);
}
