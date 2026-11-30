import type { DatabaseSync } from "node:sqlite";
import { isValidThreadId } from "../../threads/thread-model.ts";
import { DEFAULT_THREAD_ID, deleteThread } from "./conversations-repository.ts";
import { ensureConversationsSchema } from "./conversations-schema.ts";
import { ensureThreadIndexSchema } from "./thread-index-schema.ts";
import {
  clearTombstone,
  pruneTombstones,
  putTombstone,
  readTombstones,
} from "./thread-index-tombstones.ts";

export { isValidThreadId, readTombstones };

/** Threads kept per bot; a PUT with more is refused. */
export const THREAD_INDEX_MAX_PER_BOT = 200;
export const THREAD_INDEX_TITLE_MAX = 80;

export type ThreadIndexEntry = {
  id: string;
  title: string | null;
  pinned: boolean;
  createdAt: number;
  updatedAt: number;
};

export type ThreadIndexError =
  "too_many_threads" | "invalid_thread" | "duplicate_thread";

export type ReplaceIndexResult =
  { ok: true } | { ok: false; error: ThreadIndexError };

const isTimestamp = (v: unknown): v is number =>
  typeof v === "number" && Number.isSafeInteger(v) && v >= 0;

/** Returns a clean entry, or null when the value is not a valid one. */
export function sanitizeEntry(value: unknown): ThreadIndexEntry | null {
  if (typeof value !== "object" || value === null) return null;
  const e = value as Record<string, unknown>;
  if (!isValidThreadId(e.id)) return null;
  const title = e.title ?? null;
  if (
    title !== null &&
    (typeof title !== "string" || title.length > THREAD_INDEX_TITLE_MAX)
  ) {
    return null;
  }
  if (e.pinned !== undefined && typeof e.pinned !== "boolean") return null;
  if (!isTimestamp(e.createdAt) || !isTimestamp(e.updatedAt)) return null;
  return {
    id: e.id,
    title,
    pinned: e.pinned === true,
    createdAt: e.createdAt,
    updatedAt: e.updatedAt,
  };
}

/** The bot's threads in the order they were stored. */
export function readThreadIndex(
  db: DatabaseSync,
  botId: string,
): ThreadIndexEntry[] {
  ensureThreadIndexSchema(db);
  const rows = db
    .prepare(
      "SELECT thread_id, title, pinned, created_at, updated_at FROM thread_index WHERE bot_id = ? ORDER BY position",
    )
    .all(botId) as {
    thread_id: string;
    title: string | null;
    pinned: number;
    created_at: number;
    updated_at: number;
  }[];
  return rows.map((r) => ({
    id: r.thread_id,
    title: r.title,
    pinned: r.pinned === 1,
    createdAt: r.created_at,
    updatedAt: r.updated_at,
  }));
}

/**
 * Adds the thread to the bot's list when it is not there; an existing entry is
 * never touched. The title is truncated to the index limit. A tombstone for
 * the id is cleared: a routine run is new content, so a routine thread the
 * user deleted comes back on its next run.
 */
export function ensureThreadIndexEntry(
  db: DatabaseSync,
  botId: string,
  entry: { id: string; title: string },
  now: number = Date.now(),
): ReplaceIndexResult {
  const current = readThreadIndex(db, botId);
  if (current.some((e) => e.id === entry.id)) return { ok: true };
  if (current.length >= THREAD_INDEX_MAX_PER_BOT) {
    return { ok: false, error: "too_many_threads" };
  }
  const title = entry.title.trim().slice(0, THREAD_INDEX_TITLE_MAX);
  db.exec("BEGIN IMMEDIATE");
  try {
    insertEntry(
      db,
      botId,
      {
        id: entry.id,
        title: title || null,
        pinned: false,
        createdAt: now,
        updatedAt: now,
      },
      current.length,
    );
    clearTombstone(db, botId, entry.id);
    db.exec("COMMIT");
  } catch (error) {
    db.exec("ROLLBACK");
    throw error;
  }
  return { ok: true };
}

function insertEntry(
  db: DatabaseSync,
  botId: string,
  e: ThreadIndexEntry,
  position: number,
): void {
  db.prepare(
    "INSERT INTO thread_index (bot_id, thread_id, title, pinned, created_at, updated_at, position) VALUES (?, ?, ?, ?, ?, ?, ?)",
  ).run(
    botId,
    e.id,
    e.title,
    e.pinned ? 1 : 0,
    e.createdAt,
    e.updatedAt,
    position,
  );
}

function sanitizeAll(
  entries: unknown[],
): ThreadIndexEntry[] | ThreadIndexError {
  const clean: ThreadIndexEntry[] = [];
  const seen = new Set<string>();
  for (const raw of entries) {
    const entry = sanitizeEntry(raw);
    if (!entry) return "invalid_thread";
    if (seen.has(entry.id)) return "duplicate_thread";
    seen.add(entry.id);
    clean.push(entry);
  }
  return clean;
}

/**
 * Applies a browser's PUT in one transaction; other bots are untouched.
 * `deleted` ids are removed (with their stored messages) and tombstoned. An
 * incoming entry is ignored when its id was deleted and its updatedAt is not
 * newer than the tombstone; otherwise the newer updatedAt wins per id. Server
 * entries the browser did not mention are kept.
 */
export function mergeThreadIndex(
  db: DatabaseSync,
  botId: string,
  entries: unknown[],
  deleted: readonly string[] = [],
  now: number = Date.now(),
): ReplaceIndexResult {
  ensureThreadIndexSchema(db);
  // Migrations cannot run inside the transaction below.
  ensureConversationsSchema(db);
  if (entries.length > THREAD_INDEX_MAX_PER_BOT) {
    return { ok: false, error: "too_many_threads" };
  }
  const incoming = sanitizeAll(entries);
  if (typeof incoming === "string") return { ok: false, error: incoming };
  const gone = new Set(deleted.filter((id) => id !== DEFAULT_THREAD_ID));
  db.exec("BEGIN IMMEDIATE");
  try {
    const tombstones = new Map(
      readTombstones(db, botId).map((t) => [t.id, t.deletedAt]),
    );
    const list = readThreadIndex(db, botId).filter((e) => !gone.has(e.id));
    for (const id of gone) {
      deleteThread(db, botId, id);
      putTombstone(db, botId, id, now);
      tombstones.set(id, now);
    }
    const indexById = new Map(list.map((e, i) => [e.id, i]));
    for (const e of incoming) {
      if (gone.has(e.id)) continue;
      const deletedAt = tombstones.get(e.id);
      if (deletedAt !== undefined) {
        if (e.updatedAt <= deletedAt) continue;
        clearTombstone(db, botId, e.id);
      }
      const at = indexById.get(e.id);
      if (at === undefined) {
        indexById.set(e.id, list.length);
        list.push(e);
      } else if (e.updatedAt > list[at].updatedAt) {
        list[at] = e;
      }
    }
    if (list.length > THREAD_INDEX_MAX_PER_BOT) {
      db.exec("ROLLBACK");
      return { ok: false, error: "too_many_threads" };
    }
    db.prepare("DELETE FROM thread_index WHERE bot_id = ?").run(botId);
    list.forEach((e, i) => insertEntry(db, botId, e, i));
    pruneTombstones(db, botId, now);
    db.exec("COMMIT");
  } catch (error) {
    db.exec("ROLLBACK");
    throw error;
  }
  return { ok: true };
}
