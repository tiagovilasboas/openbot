import type { DatabaseSync } from "node:sqlite";
import {
  bodyLimitFor,
  readBodyWithCap,
} from "../../server-guard/body-limits.ts";
import { isAllowedPushEndpoint } from "./push-hosts.ts";
import {
  deletePushSubscription,
  savePushSubscription,
} from "./push-subscriptions-repository.ts";
import { takeRoutineNews } from "./take-routine-news.ts";

export const MAX_ENDPOINT_LENGTH = 1024;
const NO_STORE = { "Cache-Control": "no-store" } as const;

function json(body: unknown, status = 200): Response {
  return Response.json(body, { status, headers: NO_STORE });
}

function isHttpsUrl(value: string): boolean {
  try {
    return new URL(value).protocol === "https:";
  } catch {
    return false;
  }
}

// Reads { endpoint } from the body; a Response when the request is refused.
async function readEndpoint(
  request: Request,
  path: string,
): Promise<string | Response> {
  const text = await readBodyWithCap(
    request,
    bodyLimitFor(request.method, path),
  );
  if (text === null) return json({ error: "payload_too_large" }, 413);
  let body: unknown = null;
  try {
    body = JSON.parse(text);
  } catch {
    // Falls through to the validation error.
  }
  const endpoint = (body as { endpoint?: unknown } | null)?.endpoint;
  if (
    typeof endpoint !== "string" ||
    endpoint.length > MAX_ENDPOINT_LENGTH ||
    !isHttpsUrl(endpoint)
  ) {
    return json({ error: "invalid_endpoint" }, 400);
  }
  return endpoint;
}

const SUBSCRIPTION_PATH = "/api/notifications/subscription";

/** POST /api/notifications/subscription: remembers a push endpoint. */
export async function handleSaveSubscription(
  request: Request,
  db: DatabaseSync,
  now: () => number = Date.now,
): Promise<Response> {
  const endpoint = await readEndpoint(request, SUBSCRIPTION_PATH);
  if (typeof endpoint !== "string") return endpoint;
  // Only the browsers' push services: the server will POST to this URL.
  if (!isAllowedPushEndpoint(endpoint)) {
    return json({ error: "unsupported_push_service" }, 400);
  }
  savePushSubscription(db, endpoint, now());
  return json({ ok: true });
}

/** DELETE /api/notifications/subscription: forgets a push endpoint. */
export async function handleDeleteSubscription(
  request: Request,
  db: DatabaseSync,
): Promise<Response> {
  const endpoint = await readEndpoint(request, SUBSCRIPTION_PATH);
  if (typeof endpoint !== "string") return endpoint;
  deletePushSubscription(db, endpoint);
  return json({ ok: true });
}

/**
 * POST /api/notifications/news { endpoint }: the routine replies this
 * subscriber has not seen. POST because it advances the subscriber's cursor.
 */
export async function handleNews(
  request: Request,
  db: DatabaseSync,
  now: () => number = Date.now,
): Promise<Response> {
  const endpoint = await readEndpoint(request, "/api/notifications/news");
  if (typeof endpoint !== "string") return endpoint;
  const taken = takeRoutineNews(db, endpoint, 5, now());
  if (!taken) return json({ error: "unknown_subscription" }, 404);
  return json(taken);
}
