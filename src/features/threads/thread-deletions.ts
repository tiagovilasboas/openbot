import { isValidThreadId } from "./thread-model.ts";

/**
 * The thread ids this browser deleted and the server has not heard about yet.
 * They ride on the next thread-list PUT and are cleared once it succeeds.
 */
const KEY_PREFIX = "openbot_threads_deleted_";

type Store = Pick<Storage, "getItem" | "setItem" | "removeItem">;

function browserStorage(): Storage | undefined {
  try {
    return typeof window === "undefined" ? undefined : window.localStorage;
  } catch {
    return undefined;
  }
}

export function loadThreadDeletions(
  botId: string,
  storage: Pick<Storage, "getItem"> | undefined = browserStorage(),
): string[] {
  try {
    const parsed: unknown = JSON.parse(
      storage?.getItem(KEY_PREFIX + botId) ?? "[]",
    );
    return Array.isArray(parsed) ? parsed.filter(isValidThreadId) : [];
  } catch {
    return [];
  }
}

function save(
  botId: string,
  ids: readonly string[],
  storage: Store | undefined,
): void {
  try {
    if (ids.length === 0) storage?.removeItem(KEY_PREFIX + botId);
    else storage?.setItem(KEY_PREFIX + botId, JSON.stringify(ids));
  } catch {
    // Blocked storage: the server learns of the deletion only this session.
  }
}

export function recordThreadDeletion(
  botId: string,
  threadId: string,
  storage: Store | undefined = browserStorage(),
): void {
  const ids = loadThreadDeletions(botId, storage);
  if (!ids.includes(threadId)) save(botId, [...ids, threadId], storage);
}

/** Forgets deletions the server has applied, or that an undo reverted. */
export function clearThreadDeletions(
  botId: string,
  threadIds: readonly string[],
  storage: Store | undefined = browserStorage(),
): void {
  const ids = loadThreadDeletions(botId, storage);
  save(
    botId,
    ids.filter((id) => !threadIds.includes(id)),
    storage,
  );
}
