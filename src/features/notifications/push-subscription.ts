import {
  ACCESS_TOKEN_STORAGE_KEY,
  withApiHeaders,
} from "../server-guard/api-request-init.ts";

interface SubscriptionLike {
  endpoint: string;
  options?: { applicationServerKey?: ArrayBuffer | null };
  unsubscribe(): Promise<boolean>;
}

interface PushRegistrationLike {
  pushManager?: {
    getSubscription(): Promise<SubscriptionLike | null>;
    subscribe(options: {
      userVisibleOnly: boolean;
      applicationServerKey: Uint8Array<ArrayBuffer>;
    }): Promise<SubscriptionLike>;
  };
  active?: { postMessage(message: unknown): void } | null;
}

/** The browser behind a port, so the sync can be tested without one. */
export interface PushEnv {
  registration(): Promise<PushRegistrationLike | undefined>;
  fetch(url: string, init: RequestInit): Promise<Response>;
  readToken(): string | null;
}

export type PushSyncResult =
  "subscribed" | "unsubscribed" | "unsupported" | "failed";

function browserPushEnv(): PushEnv {
  return {
    registration: async () =>
      typeof navigator !== "undefined" && "serviceWorker" in navigator
        ? ((await navigator.serviceWorker.getRegistration()) as
            PushRegistrationLike | undefined)
        : undefined,
    fetch: (url, init) => fetch(url, init),
    readToken: () => {
      try {
        return localStorage.getItem(ACCESS_TOKEN_STORAGE_KEY)?.trim() || null;
      } catch {
        return null;
      }
    },
  };
}

/** A VAPID key as browsers take it: base64url text to raw bytes. */
export function base64UrlToBytes(value: string): Uint8Array<ArrayBuffer> {
  const base64 = value.replace(/-/g, "+").replace(/_/g, "/");
  const binary = atob(base64.padEnd(Math.ceil(base64.length / 4) * 4, "="));
  const bytes = new Uint8Array(new ArrayBuffer(binary.length));
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

function sameKey(subscription: SubscriptionLike, key: Uint8Array): boolean {
  const current = subscription.options?.applicationServerKey;
  if (!current) return true;
  const bytes = new Uint8Array(current);
  return bytes.length === key.length && bytes.every((b, i) => b === key[i]);
}

function endpointCall(
  env: PushEnv,
  method: "POST" | "DELETE",
  endpoint: string,
) {
  return env.fetch(
    "/api/notifications/subscription",
    withApiHeaders(
      {
        method,
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ endpoint }),
      },
      env.readToken,
    ),
  );
}

async function serverKey(
  env: PushEnv,
): Promise<Uint8Array<ArrayBuffer> | null> {
  const response = await env.fetch(
    "/api/notifications/push-key",
    withApiHeaders({}, env.readToken),
  );
  if (!response.ok) return null;
  const { publicKey } = (await response.json()) as { publicKey?: unknown };
  return typeof publicKey === "string" ? base64UrlToBytes(publicKey) : null;
}

/**
 * Keeps this browser's push subscription in step with the routine-news
 * setting: on subscribes (or re-registers) with this server and hands the
 * service worker the access token; off unsubscribes and forgets it. A
 * subscription made for another server key is replaced.
 */
export async function syncPushSubscription(
  on: boolean,
  env: PushEnv = browserPushEnv(),
): Promise<PushSyncResult> {
  try {
    const registration = await env.registration();
    const manager = registration?.pushManager;
    if (!registration || !manager) return "unsupported";
    let subscription = await manager.getSubscription();
    if (!on) {
      if (subscription) {
        await endpointCall(env, "DELETE", subscription.endpoint);
        await subscription.unsubscribe();
      }
      return "unsubscribed";
    }
    const key = await serverKey(env);
    if (!key) return "failed";
    if (subscription && !sameKey(subscription, key)) {
      await subscription.unsubscribe();
      subscription = null;
    }
    subscription ??= await manager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: key,
    });
    const saved = await endpointCall(env, "POST", subscription.endpoint);
    if (!saved.ok) {
      await subscription.unsubscribe();
      return "failed";
    }
    registration.active?.postMessage({
      type: "PUSH_CONTEXT",
      token: env.readToken(),
    });
    return "subscribed";
  } catch {
    // No push service, a refusal, offline: the in-page check still works.
    return "failed";
  }
}
