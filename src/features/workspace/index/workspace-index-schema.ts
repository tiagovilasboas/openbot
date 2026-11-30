import type { DatabaseSync } from "node:sqlite";
import {
  migrate,
  type MigrationStep,
} from "../../../shared/local-store/migrate.ts";

// Append new steps; never edit or reorder applied ones.
export const WORKSPACE_INDEX_MIGRATIONS: readonly MigrationStep[] = [
  "CREATE TABLE workspace_index_files (bot_id TEXT NOT NULL, path TEXT NOT NULL, bytes INTEGER NOT NULL, modified_ms REAL NOT NULL, PRIMARY KEY (bot_id, path))",
  "CREATE TABLE workspace_index_chunks (bot_id TEXT NOT NULL, path TEXT NOT NULL, ord INTEGER NOT NULL, start_line INTEGER NOT NULL, end_line INTEGER NOT NULL, text TEXT NOT NULL, PRIMARY KEY (bot_id, path, ord))",
];

const migrated = new WeakSet<DatabaseSync>();

export function ensureWorkspaceIndexSchema(db: DatabaseSync): void {
  if (migrated.has(db)) return;
  migrate(db, "workspace_index", WORKSPACE_INDEX_MIGRATIONS);
  migrated.add(db);
}
