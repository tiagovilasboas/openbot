import type { DatabaseSync } from "node:sqlite";

/** Tombstones kept per bot, newest first; older ones are pruned. */
export const TOMBSTONES_MAX_PER_BOT = 500;
/** A tombstone older than this is pruned. */
export const TOMBSTONE_MAX_AGE_MS = 90 * 24 * 60 * 60 * 1000;

export type ThreadTombstone = { id: string; deletedAt: number };

/** The bot's deleted threads, newest first. Callers ensure the schema. */
export function readTombstones(
  db: DatabaseSync,
  botId: string,
): ThreadTombstone[] {
  const rows = db
    .prepare(
      "SELECT thread_id, deleted_at FROM thread_tombstones WHERE bot_id = ? ORDER BY deleted_at DESC, thread_id",
    )
    .all(botId) as { thread_id: string; deleted_at: number }[];
  return rows.map((r) => ({ id: r.thread_id, deletedAt: r.deleted_at }));
}

export function putTombstone(
  db: DatabaseSync,
  botId: string,
  threadId: string,
  deletedAt: number,
): void {
  db.prepare(
    "INSERT INTO thread_tombstones (bot_id, thread_id, deleted_at) VALUES (?, ?, ?) ON CONFLICT(bot_id, thread_id) DO UPDATE SET deleted_at = excluded.deleted_at",
  ).run(botId, threadId, deletedAt);
}

export function clearTombstone(
  db: DatabaseSync,
  botId: string,
  threadId: string,
): void {
  db.prepare(
    "DELETE FROM thread_tombstones WHERE bot_id = ? AND thread_id = ?",
  ).run(botId, threadId);
}

/** Drops tombstones past the age limit, then all but the newest per bot. */
export function pruneTombstones(
  db: DatabaseSync,
  botId: string,
  now: number,
): void {
  db.prepare(
    "DELETE FROM thread_tombstones WHERE bot_id = ? AND deleted_at < ?",
  ).run(botId, now - TOMBSTONE_MAX_AGE_MS);
  db.prepare(
    "DELETE FROM thread_tombstones WHERE bot_id = ? AND thread_id NOT IN (SELECT thread_id FROM thread_tombstones WHERE bot_id = ? ORDER BY deleted_at DESC, thread_id LIMIT ?)",
  ).run(botId, botId, TOMBSTONES_MAX_PER_BOT);
}
