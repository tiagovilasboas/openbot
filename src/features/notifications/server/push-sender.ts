import { createPinnedFetch } from "../../server-guard/pinned-fetch.ts";
import { isAllowedPushEndpoint } from "./push-hosts.ts";
import { buildVapidAuthorization } from "./vapid-authorization.ts";
import type { VapidKeys } from "./vapid-keys.ts";

export type PushOutcome = "sent" | "gone" | "blocked" | "failed";

export type PushSenderDeps = {
  keys: VapidKeys;
  now?: () => number;
  fetchImpl?: typeof fetch;
  lookup?: (hostname: string) => Promise<string[]>;
};

const TIMEOUT_MS = 10_000;
const TTL_SECONDS = "86400";

/**
 * Payload-less "tickle": an empty POST signed with VAPID. The service worker
 * then fetches the notice text from this server. Never follows redirects.
 * "gone" means the subscription is dead and the caller should delete it.
 */
export async function sendPushTickle(
  endpoint: string,
  deps: PushSenderDeps,
): Promise<PushOutcome> {
  if (!isAllowedPushEndpoint(endpoint)) return "blocked";
  // The pinned transport connects only to validated public addresses, so a
  // DNS answer that changes after the allowlist check cannot reach the LAN.
  const fetchImpl =
    deps.fetchImpl ?? createPinnedFetch({ resolve: deps.lookup });
  try {
    const response = await fetchImpl(endpoint, {
      method: "POST",
      redirect: "manual",
      headers: {
        TTL: TTL_SECONDS,
        Urgency: "normal",
        "Content-Length": "0",
        Authorization: buildVapidAuthorization(
          deps.keys,
          endpoint,
          (deps.now ?? Date.now)(),
        ),
      },
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    await response.body?.cancel().catch(() => undefined);
    const { status } = response;
    if (status === 200 || status === 201 || status === 202) return "sent";
    if (status === 404 || status === 410) return "gone";
    return "failed";
  } catch {
    return "failed";
  }
}
