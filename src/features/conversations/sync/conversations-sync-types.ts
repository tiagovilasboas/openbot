import type { MessageData } from "../../chat/ChatMessageItem.tsx";

/** Why a call to /api/conversations failed: no answer, or status and code. */
export type SyncFailure =
  { kind: "network" } | { kind: "http"; status: number; error?: string };

/** `updatedAt` is the server's version of the thread; null = no such thread. */
export type ThreadResult =
  | { ok: true; messages: MessageData[]; updatedAt?: number | null }
  | { ok: false; failure: SyncFailure };

/** On a write, `updatedAt` is the thread's new version (null once deleted). */
export type WriteResult =
  { ok: true; updatedAt?: number | null } | { ok: false; failure: SyncFailure };

export interface ConversationsApi {
  get(botId: string, threadId?: string): Promise<ThreadResult>;
  /** Replaces the whole thread; an empty list deletes it. */
  put(
    botId: string,
    messages: MessageData[],
    threadId?: string,
    /** The version this write builds on; null = the thread was never seen. */
    baseUpdatedAt?: number | null,
  ): Promise<WriteResult>;
  remove(botId: string, threadId?: string): Promise<WriteResult>;
}

/** One write to a bot's thread on the server. */
export type ThreadOp =
  { kind: "put"; messages: MessageData[] } | { kind: "delete" };
