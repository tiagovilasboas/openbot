import type { MessageData } from "../../chat/ChatMessageItem.tsx";
import { DEFAULT_THREAD_ID } from "../../threads/thread-model.ts";
import { mergeStaleThread } from "./conversations-stale-merge.ts";
import type {
  ConversationsApi,
  SyncFailure,
  ThreadOp,
  WriteResult,
} from "./conversations-sync-types.ts";

export const STALE_MAX_ATTEMPTS = 3;

export interface StaleResolveDeps {
  api: ConversationsApi;
  /** The cached thread; the same array while it has not changed. */
  readLocal(botId: string, threadId: string): MessageData[];
  /** Makes the cache match `messages` without sending anything back. */
  mirror(botId: string, messages: MessageData[], threadId: string): void;
  /** The server version this browser last saw; null = never saw it. */
  getVersion(botId: string, threadId: string): number | null;
  setVersion(botId: string, version: number | null, threadId: string): void;
  maxAttempts?: number;
}

const STALE: SyncFailure = { kind: "http", status: 409, error: "stale" };
/** A quiet failure: nothing is shown and the next save tries again. */
const DEFERRED: WriteResult = { ok: false, failure: { kind: "network" } };

export const isStaleFailure = (failure: SyncFailure): boolean =>
  failure.kind === "http" &&
  failure.status === 409 &&
  failure.error === "stale";

/**
 * A turn is waiting for its reply while the thread ends on the user's
 * message. Its ids are held by the running turn, so the thread is left
 * alone until the reply is saved.
 */
const turnInFlight = (thread: readonly MessageData[]): boolean =>
  thread.length > 0 && thread[thread.length - 1].role === "user";

type Resolution =
  | { kind: "send"; messages: MessageData[] }
  | { kind: "done" }
  | { kind: "stop"; result: WriteResult };

/** The write to the server, with the stale refusal resolved on the way. */
export function createThreadSender(deps: StaleResolveDeps) {
  const { api, readLocal, mirror, getVersion, setVersion } = deps;
  const maxAttempts = deps.maxAttempts ?? STALE_MAX_ATTEMPTS;

  /** Server wins, keep mine: see mergeStaleThread. Never rejects. */
  async function resolve(botId: string, threadId: string): Promise<Resolution> {
    const before = readLocal(botId, threadId);
    if (turnInFlight(before)) return { kind: "stop", result: DEFERRED };
    const server = await api.get(botId, threadId);
    if (!server.ok) return { kind: "stop", result: server };
    // The user saved while the request was out: that newer thread is already
    // queued, and resolving against the older one would overwrite it.
    if (readLocal(botId, threadId) !== before) {
      return { kind: "stop", result: DEFERRED };
    }
    const merged = mergeStaleThread(server.messages, before);
    if (JSON.stringify(merged.messages) !== JSON.stringify(before)) {
      mirror(botId, merged.messages, threadId);
    }
    setVersion(botId, server.updatedAt ?? null, threadId);
    return merged.appended === 0
      ? { kind: "done" }
      : { kind: "send", messages: merged.messages };
  }

  async function put(
    botId: string,
    messages: MessageData[],
    threadId: string,
  ): Promise<WriteResult> {
    // Always the latest thread: a resolve may have changed it while this
    // write waited. An empty cache never wipes a thread the caller holds.
    const latest = readLocal(botId, threadId);
    let body = latest.length > 0 || messages.length === 0 ? latest : messages;
    for (let attempt = 0; attempt < maxAttempts; attempt++) {
      const result = await api.put(
        botId,
        body,
        threadId,
        getVersion(botId, threadId),
      );
      if (result.ok) {
        setVersion(botId, result.updatedAt ?? null, threadId);
        return result;
      }
      if (!isStaleFailure(result.failure)) return result;
      const resolution = await resolve(botId, threadId);
      if (resolution.kind === "stop") return resolution.result;
      if (resolution.kind === "done") return { ok: true };
      body = resolution.messages;
    }
    return { ok: false, failure: STALE };
  }

  return {
    /** The queue's `send`. */
    send(
      botId: string,
      op: ThreadOp,
      threadId: string = DEFAULT_THREAD_ID,
    ): Promise<WriteResult> {
      if (op.kind === "put") return put(botId, op.messages, threadId);
      return api.remove(botId, threadId).then((result) => {
        if (result.ok) setVersion(botId, null, threadId);
        return result;
      });
    },
    put,
  };
}
