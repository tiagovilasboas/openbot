/** A thread a clicked notification asks the app to open. */
export interface OpenThreadRequest {
  botId: string;
  threadId: string;
}

const BOT_PARAM = "notifyBot";
const THREAD_PARAM = "notifyThread";

function asRequest(
  botId: unknown,
  threadId: unknown,
): OpenThreadRequest | null {
  if (typeof botId !== "string" || typeof threadId !== "string") return null;
  if (botId === "" || threadId === "") return null;
  return { botId, threadId };
}

/** A message the service worker posts to an already open page. */
export function openThreadFromMessage(data: unknown): OpenThreadRequest | null {
  if (typeof data !== "object" || data === null) return null;
  const message = data as Record<string, unknown>;
  if (message.type !== "OPEN_THREAD") return null;
  return asRequest(message.botId, message.threadId);
}

/** The address the worker opens when no page is open. */
export function openThreadFromSearch(search: string): OpenThreadRequest | null {
  const params = new URLSearchParams(search);
  return asRequest(params.get(BOT_PARAM), params.get(THREAD_PARAM));
}

/** The same address without the request, so a reload does not repeat it. */
export function searchWithoutOpenThread(search: string): string {
  const params = new URLSearchParams(search);
  params.delete(BOT_PARAM);
  params.delete(THREAD_PARAM);
  const rest = params.toString();
  return rest === "" ? "" : `?${rest}`;
}
