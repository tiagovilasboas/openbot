import { withApiHeaders } from "../../server-guard/api-request-init.ts";
import {
  sanitizeServerUsage,
  type ServerUsageRow,
} from "../server-usage-merge.ts";

const URL_BASE = "/api/usage";

/**
 * Reads the calls the server made itself (routines, groups). Read only: these
 * rows never travel back through the PUT of the browser's own log.
 */
export async function fetchServerUsage(
  fetchFn: typeof fetch = (...args) => fetch(...args),
): Promise<ServerUsageRow[]> {
  try {
    const response = await fetchFn(URL_BASE, withApiHeaders({ method: "GET" }));
    if (!response.ok) return [];
    const data = (await response.json()) as { server?: unknown } | null;
    return sanitizeServerUsage(data?.server);
  } catch {
    return [];
  }
}

/** Forgets the server rows of one bot, or of all bots; best effort. */
export async function clearServerUsageRows(
  botId?: string,
  fetchFn: typeof fetch = (...args) => fetch(...args),
): Promise<void> {
  const url = botId
    ? `${URL_BASE}?botId=${encodeURIComponent(botId)}`
    : URL_BASE;
  try {
    await fetchFn(url, withApiHeaders({ method: "DELETE" }));
  } catch {
    // Offline: the rows stay until the next reset.
  }
}
