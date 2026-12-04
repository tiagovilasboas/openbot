import type { DatabaseSync } from "node:sqlite";
import { resolveMasterKey } from "../../key-vault/master-key.ts";
import {
  deletePushSubscription,
  listPushSubscriptions,
} from "./push-subscriptions-repository.ts";
import { sendPushTickle, type PushOutcome } from "./push-sender.ts";
import { loadVapidKeys, type VapidKeys } from "./vapid-keys.ts";

export type TickleDeps = {
  masterKey?: () => Buffer;
  send?: (endpoint: string, keys: VapidKeys) => Promise<PushOutcome>;
};

export type TickleCounts = Record<PushOutcome, number>;

/**
 * Wakes every subscribed browser so its service worker asks this server for
 * the news. A dead endpoint (404/410) or one off the allowlist is forgotten.
 * With no subscriber, nothing is loaded and nothing leaves the server.
 */
export async function tickleSubscribers(
  db: DatabaseSync,
  deps: TickleDeps = {},
): Promise<TickleCounts> {
  const counts: TickleCounts = { sent: 0, gone: 0, blocked: 0, failed: 0 };
  const endpoints = listPushSubscriptions(db);
  if (endpoints.length === 0) return counts;
  const keys = loadVapidKeys(db, (deps.masterKey ?? resolveMasterKey)());
  const send =
    deps.send ?? ((endpoint: string) => sendPushTickle(endpoint, { keys }));
  const outcomes = await Promise.all(
    endpoints.map(async (endpoint) => ({
      endpoint,
      outcome: await send(endpoint, keys),
    })),
  );
  for (const { endpoint, outcome } of outcomes) {
    counts[outcome] += 1;
    if (outcome === "gone" || outcome === "blocked") {
      deletePushSubscription(db, endpoint);
    }
  }
  return counts;
}

/** For the routine runner: never throws and never holds the run up. */
export function tickleSubscribersInBackground(db: DatabaseSync): void {
  void tickleSubscribers(db).catch((error: unknown) => {
    console.error(
      "push tickle failed:",
      error instanceof Error ? error.message : "unknown",
    );
  });
}
