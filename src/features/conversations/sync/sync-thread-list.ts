import { isDefaultThread, type Thread } from "../../threads/thread-model.ts";
import type { ThreadIndexApi } from "./thread-index-api.ts";
import { mergeThreadLists } from "./thread-index-merge.ts";

export interface ThreadListDeps {
  api: Pick<ThreadIndexApi, "get">;
  loadLocal(botId: string): readonly Thread[];
  /** Stores the merged list without telling the server again. */
  saveLocal(botId: string, threads: readonly Thread[]): void;
  /** Queues a PUT of the bot's list. */
  pushToServer(botId: string, threads: readonly Thread[]): void;
  /** Lets list changes still waiting reach the server before it is read. */
  flushPending(): Promise<void>;
}

/**
 * Merges the server's thread list into the browser's, so threads known only
 * to the server show up. An unreachable server leaves the local list alone.
 */
export async function syncThreadList(
  deps: ThreadListDeps,
  botId: string,
): Promise<void> {
  await deps.flushPending();
  const remote = await deps.api.get(botId);
  if (!remote.ok) return;
  const local = deps.loadLocal(botId).filter((t) => !isDefaultThread(t.id));
  const { threads, serverStale } = mergeThreadLists(
    botId,
    local,
    remote.entries,
  );
  // Local threads come back as the same objects unless the server won.
  const changed =
    threads.length !== local.length || threads.some((t, i) => t !== local[i]);
  if (changed) deps.saveLocal(botId, threads);
  if (serverStale) deps.pushToServer(botId, threads);
}
