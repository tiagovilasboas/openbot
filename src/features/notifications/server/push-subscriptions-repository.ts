import type { DatabaseSync } from "node:sqlite";
import {
  migrate,
  type MigrationStep,
} from "../../../shared/local-store/migrate.ts";
import { newsCeiling } from "./routine-news-feed.ts";

// Append new steps; never edit or reorder applied ones.
export const PUSH_MIGRATIONS: readonly MigrationStep[] = [
  // cursor: the highest routine run id this subscriber was already told about.
  "CREATE TABLE push_subscriptions (endpoint TEXT PRIMARY KEY, created_at TEXT NOT NULL, cursor INTEGER NOT NULL)",
];

/** The most subscriptions kept; the oldest go first. */
export const MAX_PUSH_SUBSCRIPTIONS = 20;

const migrated = new WeakSet<DatabaseSync>();

export function ensurePushSchema(db: DatabaseSync): void {
  if (migrated.has(db)) return;
  migrate(db, "push", PUSH_MIGRATIONS);
  migrated.add(db);
}

/**
 * Stores an endpoint and drops the oldest over the cap. A new subscriber
 * starts at the current run id, so it gets no history; a known endpoint only
 * refreshes its date and keeps its cursor.
 */
export function savePushSubscription(
  db: DatabaseSync,
  endpoint: string,
  now: number,
): void {
  ensurePushSchema(db);
  db.prepare(
    "INSERT INTO push_subscriptions (endpoint, created_at, cursor) VALUES (?, ?, ?) ON CONFLICT(endpoint) DO UPDATE SET created_at = excluded.created_at",
  ).run(endpoint, new Date(now).toISOString(), newsCeiling(db, now));
  db.prepare(
    "DELETE FROM push_subscriptions WHERE endpoint NOT IN (SELECT endpoint FROM push_subscriptions ORDER BY created_at DESC, rowid DESC LIMIT ?)",
  ).run(MAX_PUSH_SUBSCRIPTIONS);
}

export function deletePushSubscription(
  db: DatabaseSync,
  endpoint: string,
): void {
  ensurePushSchema(db);
  db.prepare("DELETE FROM push_subscriptions WHERE endpoint = ?").run(endpoint);
}

/** Every stored endpoint, oldest first. */
export function listPushSubscriptions(db: DatabaseSync): string[] {
  ensurePushSchema(db);
  const rows = db
    .prepare(
      "SELECT endpoint FROM push_subscriptions ORDER BY created_at, rowid",
    )
    .all() as { endpoint: string }[];
  return rows.map((row) => row.endpoint);
}
