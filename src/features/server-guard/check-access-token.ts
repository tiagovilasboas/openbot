import { timingSafeEqual } from "node:crypto";
import { trustsProxy, type ClientKeyEnv } from "./client-key.ts";
import type { GuardDecision } from "./guard-types.ts";
import {
  hasUntrustedProxyMarker,
  isLocalHostHeader,
} from "./local-only-request.ts";
import { isLoopbackAddress } from "./loopback-address.ts";

/** Constant-time string comparison that does not leak the length either. */
export function safeEqual(a: string, b: string): boolean {
  const left = Buffer.from(a);
  const right = Buffer.from(b);
  const length = Math.max(left.length, right.length, 1);
  const paddedLeft = Buffer.alloc(length);
  const paddedRight = Buffer.alloc(length);
  left.copy(paddedLeft);
  right.copy(paddedRight);
  return (
    timingSafeEqual(paddedLeft, paddedRight) && left.length === right.length
  );
}

function effectiveHost(
  headers: Headers,
  requestUrl: string | undefined,
): string | null {
  const host = headers.get("host");
  if (host !== null) return host;
  if (!requestUrl) return null;
  try {
    return new URL(requestUrl).host;
  } catch {
    return null;
  }
}

/**
 * Without a token only a loopback caller reaching a literal local Host without
 * untrusted proxy markers is served; anyone else (including DNS rebinding
 * hosts or unknown addresses) gets a 403 that says the token is required. With
 * a token every caller must present it.
 */
export function checkAccessToken(
  headers: Headers,
  expectedToken: string | undefined,
  address: string | undefined,
  env: ClientKeyEnv = {},
  requestUrl?: string,
): GuardDecision {
  if (!expectedToken) {
    const allowedLocal =
      isLoopbackAddress(address) &&
      isLocalHostHeader(effectiveHost(headers, requestUrl)) &&
      !hasUntrustedProxyMarker(headers, trustsProxy(env));
    return allowedLocal
      ? { ok: true }
      : { ok: false, status: 403, error: "access_token_required" };
  }
  const match = /^Bearer (.+)$/.exec(headers.get("authorization") ?? "");
  if (!match || !safeEqual(match[1], expectedToken)) {
    return { ok: false, status: 401, error: "unauthorized" };
  }
  return { ok: true };
}
