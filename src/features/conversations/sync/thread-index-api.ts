import { withApiHeaders } from "../../server-guard/api-request-init.ts";
import { isValidThreadId, type Thread } from "../../threads/thread-model.ts";
import type { SyncFailure, WriteResult } from "./conversations-sync-types.ts";
import {
  toIndexEntry,
  type ThreadIndexEntry,
  type ThreadTombstone,
} from "./thread-index-merge.ts";

const PATH = "/api/conversations/threads";

export type ThreadIndexResult =
  | { ok: true; entries: ThreadIndexEntry[]; deleted: ThreadTombstone[] }
  | { ok: false; failure: SyncFailure };

export interface ThreadIndexApi {
  get(botId: string): Promise<ThreadIndexResult>;
  /** Merges the list into the server one and reports the ids deleted here. */
  put(
    botId: string,
    threads: readonly Thread[],
    deleted?: readonly string[],
  ): Promise<WriteResult>;
}

export const threadIndexUrl = (botId: string): string =>
  `${PATH}?botId=${encodeURIComponent(botId)}`;

/** The shape the server's PUT expects. */
export const threadIndexBody = (
  threads: readonly Thread[],
  deleted: readonly string[] = [],
): string => JSON.stringify({ threads: threads.map(toIndexEntry), deleted });

/** Keeps the valid tombstones of a server answer; the rest is ignored. */
export function parseTombstones(value: unknown): ThreadTombstone[] {
  if (!Array.isArray(value)) return [];
  const out: ThreadTombstone[] = [];
  for (const item of value as Record<string, unknown>[]) {
    if (typeof item !== "object" || item === null) continue;
    if (!isValidThreadId(item.id) || !isTime(item.deletedAt)) continue;
    out.push({ id: item.id, deletedAt: item.deletedAt });
  }
  return out;
}

const isTime = (v: unknown): v is number =>
  typeof v === "number" && Number.isFinite(v) && v >= 0;

/** Keeps the valid entries of a server answer; the rest is ignored. */
export function parseThreadIndex(value: unknown): ThreadIndexEntry[] {
  if (!Array.isArray(value)) return [];
  const entries: ThreadIndexEntry[] = [];
  for (const item of value as Record<string, unknown>[]) {
    if (typeof item !== "object" || item === null) continue;
    if (!isValidThreadId(item.id)) continue;
    if (!isTime(item.createdAt) || !isTime(item.updatedAt)) continue;
    entries.push({
      id: item.id,
      title: typeof item.title === "string" ? item.title : null,
      pinned: item.pinned === true,
      createdAt: item.createdAt,
      updatedAt: item.updatedAt,
    });
  }
  return entries;
}

async function request(
  fetchFn: typeof fetch,
  botId: string,
  init: RequestInit,
): Promise<{ ok: true; data: unknown } | { ok: false; failure: SyncFailure }> {
  let response: Response;
  try {
    response = await fetchFn(threadIndexUrl(botId), withApiHeaders(init));
  } catch {
    return { ok: false, failure: { kind: "network" } };
  }
  let data: unknown = null;
  try {
    data = await response.json();
  } catch {
    // A body that is not JSON carries nothing to read.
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

/** The HTTP client for /api/conversations/threads; fetch is injected. */
export function createThreadIndexApi(
  fetchFn: typeof fetch = (...args) => fetch(...args),
): ThreadIndexApi {
  return {
    async get(botId) {
      const result = await request(fetchFn, botId, { method: "GET" });
      if (!result.ok) return result;
      const data = result.data as {
        threads?: unknown;
        deleted?: unknown;
      } | null;
      return Array.isArray(data?.threads)
        ? {
            ok: true,
            entries: parseThreadIndex(data.threads),
            deleted: parseTombstones(data.deleted),
          }
        : { ok: false, failure: { kind: "network" } };
    },
    async put(botId, threads, deleted = []) {
      const result = await request(fetchFn, botId, {
        method: "PUT",
        headers: { "content-type": "application/json" },
        body: threadIndexBody(threads, deleted),
      });
      return result.ok ? { ok: true } : result;
    },
  };
}
