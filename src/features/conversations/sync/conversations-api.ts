import { DEFAULT_THREAD_ID } from "../../threads/thread-model.ts";
import { withApiHeaders } from "../../server-guard/api-request-init.ts";
import { sanitizeStoredMessages } from "../../chat/stored-message.ts";
import type { MessageData } from "../../chat/ChatMessageItem.tsx";
import type {
  ConversationsApi,
  SyncFailure,
  ThreadResult,
  WriteResult,
} from "./conversations-sync-types.ts";

const URL_BASE = "/api/conversations";

/** The default thread keeps the bare URL, as before there were threads. */
const urlFor = (botId: string, threadId: string) =>
  `${URL_BASE}?botId=${encodeURIComponent(botId)}` +
  (threadId === DEFAULT_THREAD_ID
    ? ""
    : `&threadId=${encodeURIComponent(threadId)}`);

async function request(
  fetchFn: typeof fetch,
  botId: string,
  threadId: string,
  init: RequestInit,
): Promise<{ ok: true; data: unknown } | { ok: false; failure: SyncFailure }> {
  let response: Response;
  try {
    response = await fetchFn(urlFor(botId, threadId), withApiHeaders(init));
  } catch {
    return { ok: false, failure: { kind: "network" } };
  }
  let data: unknown = null;
  try {
    data = await response.json();
  } catch {
    // A 204 or a body that is not JSON carries nothing to read.
  }
  if (response.ok) return { ok: true, data };
  const error = (data as { error?: unknown } | null)?.error;
  return {
    ok: false,
    failure: {
      kind: "http",
      status: response.status,
      ...(typeof error === "string" && { error }),
    },
  };
}

/** The server's `updatedAt`; null when the body has none (no such thread). */
function readVersion(data: unknown): number | null {
  const value = (data as { updatedAt?: unknown } | null)?.updatedAt;
  return typeof value === "number" ? value : null;
}

/** The HTTP client for /api/conversations; fetch is injected for tests. */
export function createConversationsApi(
  fetchFn: typeof fetch = (...args) => fetch(...args),
): ConversationsApi {
  return {
    async get(botId, threadId = DEFAULT_THREAD_ID): Promise<ThreadResult> {
      const result = await request(fetchFn, botId, threadId, { method: "GET" });
      if (!result.ok) return result;
      const messages = (result.data as { messages?: unknown } | null)?.messages;
      // The client sanitizes what the server already validated.
      if (!Array.isArray(messages)) {
        return { ok: false, failure: { kind: "network" } };
      }
      return {
        ok: true,
        messages: sanitizeStoredMessages(messages),
        updatedAt: readVersion(result.data),
      };
    },
    async put(
      botId,
      messages: MessageData[],
      threadId = DEFAULT_THREAD_ID,
      baseUpdatedAt?: number | null,
    ): Promise<WriteResult> {
      const result = await request(fetchFn, botId, threadId, {
        method: "PUT",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(
          baseUpdatedAt === undefined
            ? { messages }
            : { messages, baseUpdatedAt },
        ),
      });
      return result.ok
        ? { ok: true, updatedAt: readVersion(result.data) }
        : result;
    },
    async remove(botId, threadId = DEFAULT_THREAD_ID): Promise<WriteResult> {
      const result = await request(fetchFn, botId, threadId, {
        method: "DELETE",
      });
      return result.ok ? { ok: true } : result;
    },
  };
}
