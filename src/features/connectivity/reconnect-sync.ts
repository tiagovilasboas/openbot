import { retryBotsIfUnsynced } from "../bots/sync/browser-bots-sync.ts";
import { resyncConversationsNow } from "../conversations/sync/browser-conversations-sync.ts";
import { retryMemoryIfUnsynced } from "../memory/sync/browser-memory-sync.ts";
import { retrySettingsIfUnsynced } from "../settings/sync/browser-settings-sync.ts";
import { retryUsageIfUnsynced } from "../usage/sync/browser-usage-sync.ts";

/**
 * Runs once when the connection is back. Each domain keeps its own unsynced
 * marker (set on every save, cleared only when the server confirms), so a
 * write that failed offline is still waiting and goes up now. The
 * conversations go through their normal resync, which applies the stale
 * resolve (server wins, local messages re-appended) and the thread-list
 * tombstone merge.
 */
export async function syncAfterReconnect(): Promise<void> {
  await Promise.allSettled([
    retryBotsIfUnsynced(),
    retrySettingsIfUnsynced(),
    retryMemoryIfUnsynced(),
    retryUsageIfUnsynced(),
    resyncConversationsNow(),
  ]);
}
