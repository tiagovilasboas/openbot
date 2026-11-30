import type { Thread } from "./thread-model.ts";

/**
 * What the thread list tells whoever mirrors it to the server. The list stays
 * synchronous; the sync is injected so rendering never waits on it.
 */
export interface ThreadsSyncPort {
  /** The bot's list was saved locally; the server copy is now behind. */
  saved(botId: string, threads: readonly Thread[]): void;
}

let port: ThreadsSyncPort | null = null;

export function connectThreadsSync(next: ThreadsSyncPort | null): void {
  port = next;
}

export function currentThreadsSync(): ThreadsSyncPort | null {
  return port;
}
