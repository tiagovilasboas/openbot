import { isDefaultThread, type Thread } from "../../threads/thread-model.ts";

/** One thread as /api/conversations/threads stores it. */
export interface ThreadIndexEntry {
  id: string;
  title: string | null;
  pinned: boolean;
  createdAt: number;
  updatedAt: number;
}

export interface ThreadListMerge {
  threads: Thread[];
  /** True when the server's list lacks something the merged list has. */
  serverStale: boolean;
  /** Local threads the server reports as deleted; they are not in `threads`. */
  dropped: string[];
}

/** A thread the server says was deleted, and when. */
export interface ThreadTombstone {
  id: string;
  deletedAt: number;
}

const sameEntry = (a: ThreadIndexEntry, b: ThreadIndexEntry): boolean =>
  a.title === b.title &&
  a.pinned === b.pinned &&
  a.createdAt === b.createdAt &&
  a.updatedAt === b.updatedAt;

export function toIndexEntry(thread: Thread): ThreadIndexEntry {
  return {
    id: thread.id,
    title: thread.title,
    pinned: thread.pinned === true,
    createdAt: Math.max(0, Math.trunc(thread.createdAt)),
    updatedAt: Math.max(0, Math.trunc(thread.updatedAt)),
  };
}

function fromEntry(botId: string, entry: ThreadIndexEntry): Thread {
  return {
    id: entry.id,
    botId,
    title: entry.title,
    createdAt: entry.createdAt,
    updatedAt: entry.updatedAt,
    ...(entry.pinned ? { pinned: true } : {}),
  };
}

/**
 * Union of the browser's threads and the server's, by thread id. On both
 * sides the entry with the newer updatedAt wins (local on a tie); a local
 * thread is never dropped because the server lacks it. Local-only fields
 * (branch origin) survive a win by the server. A thread the server reports as
 * deleted is dropped unless its updatedAt is newer than the deletion.
 */
export function mergeThreadLists(
  botId: string,
  local: readonly Thread[],
  remote: readonly ThreadIndexEntry[],
  deleted: readonly ThreadTombstone[] = [],
): ThreadListMerge {
  const deletedAt = new Map(deleted.map((d) => [d.id, d.deletedAt]));
  const remoteById = new Map(
    remote.filter((e) => !isDefaultThread(e.id)).map((e) => [e.id, e]),
  );
  let serverStale = false;
  const merged: Thread[] = [];
  const dropped: string[] = [];
  for (const thread of local) {
    if (isDefaultThread(thread.id)) continue;
    const entry = remoteById.get(thread.id);
    remoteById.delete(thread.id);
    const at = deletedAt.get(thread.id);
    if (at !== undefined) {
      if (thread.updatedAt <= at) {
        dropped.push(thread.id);
        continue;
      }
      // Re-created after the deletion: the server clears its tombstone.
      serverStale = true;
    }
    if (!entry) {
      serverStale = true;
      merged.push(thread);
    } else if (entry.updatedAt > thread.updatedAt) {
      const { pinned: _pinned, ...rest } = thread;
      merged.push({ ...rest, ...fromEntry(botId, entry) });
    } else {
      if (!sameEntry(toIndexEntry(thread), entry)) serverStale = true;
      merged.push(thread);
    }
  }
  for (const entry of remoteById.values()) {
    const at = deletedAt.get(entry.id);
    if (at !== undefined && entry.updatedAt <= at) continue;
    merged.push(fromEntry(botId, entry));
  }
  return { threads: merged, serverStale, dropped };
}
