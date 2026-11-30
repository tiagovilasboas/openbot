/**
 * The last version (`updatedAt`) of each thread this browser saw from the
 * server, as a JSON object keyed like the messages. It is the base of every
 * write: the server refuses a write whose base is no longer current.
 * Absent means the browser never saw the thread on the server.
 */
import {
  DEFAULT_THREAD_ID,
  messageStorageId,
} from "../../threads/thread-model.ts";

export const MESSAGES_VERSIONS_KEY = "openbot_conversations_versions";

type VersionStorage = Pick<Storage, "getItem" | "setItem" | "removeItem">;

function readAll(storage: VersionStorage): Record<string, number> {
  try {
    const parsed: unknown = JSON.parse(
      storage.getItem(MESSAGES_VERSIONS_KEY) ?? "{}",
    );
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      return {};
    }
    return Object.fromEntries(
      Object.entries(parsed).filter(
        (entry): entry is [string, number] => typeof entry[1] === "number",
      ),
    );
  } catch {
    return {};
  }
}

/** The version this browser last saw; null when it never saw the thread. */
export function readThreadVersion(
  storage: VersionStorage,
  botId: string,
  threadId: string = DEFAULT_THREAD_ID,
): number | null {
  return readAll(storage)[messageStorageId(botId, threadId)] ?? null;
}

/** Records the server's version; null forgets it (the thread is gone). */
export function writeThreadVersion(
  storage: VersionStorage,
  botId: string,
  value: number | null,
  threadId: string = DEFAULT_THREAD_ID,
): void {
  try {
    const all = readAll(storage);
    const id = messageStorageId(botId, threadId);
    if (value === null) delete all[id];
    else all[id] = value;
    if (Object.keys(all).length > 0) {
      storage.setItem(MESSAGES_VERSIONS_KEY, JSON.stringify(all));
    } else {
      storage.removeItem(MESSAGES_VERSIONS_KEY);
    }
  } catch {
    // Without storage the next write goes out as "new" and resolves on 409.
  }
}
