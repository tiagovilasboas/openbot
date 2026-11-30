import { trustsProxy, type ClientKeyEnv } from "./client-key.ts";
import { isLoopbackAddress } from "./loopback-address.ts";

const LOCAL_HOST_HEADER =
  /^(localhost\.?|127\.0\.0\.1|\[::1\])(?::(\d{1,5}))?$/;

/**
 * Headers a reverse proxy or tunnel adds; any of them means "not direct".
 *
 * `X-Forwarded-Host`, `-Proto` and `-Port` are not on the list: Next's own
 * server fills them on every request (`??=` in base-server.js), so their mere
 * presence proves nothing. A forwarded host that differs from Host is still
 * refused, below.
 */
const PROXY_MARKERS = [
  "forwarded",
  "x-real-ip",
  "via",
  "cf-connecting-ip",
] as const;

/**
 * True when the Host header names this machine: localhost, 127.0.0.1 or [::1],
 * optional numeric port (1..65535), case ignored, one trailing dot allowed on
 * localhost. A rebinding domain or comma-joined multi-host header is refused.
 */
export function isLocalHostHeader(host: string | null): boolean {
  if (!host) return false;
  const match = LOCAL_HOST_HEADER.exec(host.trim().toLowerCase());
  if (!match) return false;
  if (match[2] !== undefined) {
    const port = Number(match[2]);
    if (port < 1 || port > 65535) return false;
  }
  return true;
}

/**
 * True when a proxy left its mark: one of the markers above, a multi-hop
 * `X-Forwarded-For` chain, or an `X-Forwarded-Host` that is not the Host this
 * server received (Next copies Host into it when missing, so only a proxy
 * makes them differ).
 */
export function hasProxyMarker(headers: Headers): boolean {
  if (PROXY_MARKERS.some((name) => headers.has(name))) return true;
  const xff = headers.get("x-forwarded-for");
  if (xff !== null && xff.includes(",")) return true;
  const forwardedHost = headers.get("x-forwarded-host");
  if (forwardedHost === null) return false;
  const host = headers.get("host") ?? "";
  return forwardedHost.trim().toLowerCase() !== host.trim().toLowerCase();
}

/**
 * Proxy markers that cannot be vouched for when deciding whether a request
 * truly came from loopback. Without trustProxy every proxy marker is untrusted;
 * with trustProxy, multi-hop X-Forwarded-For is expected while remote edge/host
 * signals (CF-Connecting-IP, Forwarded, Via, non-loopback X-Real-IP, or a
 * non-local/mismatched X-Forwarded-Host) still disqualify loopback claims.
 */
export function hasUntrustedProxyMarker(
  headers: Headers,
  trustProxy: boolean,
): boolean {
  if (!trustProxy) return hasProxyMarker(headers);
  if (
    headers.has("cf-connecting-ip") ||
    headers.has("forwarded") ||
    headers.has("via")
  ) {
    return true;
  }
  const realIp = headers.get("x-real-ip");
  if (realIp !== null && !isLoopbackAddress(realIp)) return true;
  const forwardedHost = headers.get("x-forwarded-host");
  if (forwardedHost === null) return false;
  const host = headers.get("host") ?? "";
  return (
    forwardedHost.trim().toLowerCase() !== host.trim().toLowerCase() ||
    !isLocalHostHeader(forwardedHost)
  );
}

export type LocalOnlyRefusal = "loopback_only";

/**
 * For routes that hand out or use a local secret: the caller must be a direct
 * loopback connection to a local host name, with no proxy in between and no
 * OPENBOT_TRUST_PROXY (which would make the address a proxy's claim).
 */
export function isDirectLocalRequest(
  headers: Headers,
  address: string | undefined,
  env: ClientKeyEnv,
): boolean {
  const xff = headers.get("x-forwarded-for");
  if (xff !== null && !isLoopbackAddress(xff.trim())) return false;
  return (
    isLoopbackAddress(address) &&
    isLocalHostHeader(headers.get("host")) &&
    !hasProxyMarker(headers) &&
    !trustsProxy(env)
  );
}
