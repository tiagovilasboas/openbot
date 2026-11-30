import { trustsProxy, type ClientKeyEnv } from "./client-key.ts";
import {
  hasUntrustedProxyMarker,
  isLocalHostHeader,
} from "./local-only-request.ts";
import { isLoopbackAddress } from "./loopback-address.ts";

function hasExternalHostHeader(headers: Headers): boolean {
  return headers.has("host") && !isLocalHostHeader(headers.get("host"));
}

/**
 * The address the loopback check looks at, or undefined when unknown.
 *
 * Next fills `X-Forwarded-For` with the socket address only when the header is
 * missing, and exposes no other peer address, so this is the same source the
 * rate limiter uses (see client-key.ts).
 *
 * With OPENBOT_TRUST_PROXY=1 it is the LAST hop, the one your own proxy
 * appended, unless conflicting remote proxy/host signals disagree with a
 * loopback claim. Without it nothing vouches for the header, so multi-hop
 * chains, proxy markers, or a loopback claim paired with an external Host are
 * unknown (refused). A direct browser on this machine sends a single value,
 * the socket address Next wrote (127.0.0.1, ::1 or ::ffff:127.0.0.1). Bind
 * the server to loopback (`next start -H 127.0.0.1`) so remote callers never
 * reach it directly.
 */
export function clientAddress(
  headers: Headers,
  env: ClientKeyEnv,
): string | undefined {
  const hops = (headers.get("x-forwarded-for") ?? "")
    .split(",")
    .map((hop) => hop.trim());
  if (hops.some((hop) => !hop)) return undefined;
  const trustProxy = trustsProxy(env);
  if (trustProxy) {
    const last = hops[hops.length - 1];
    if (
      isLoopbackAddress(last) &&
      (hasUntrustedProxyMarker(headers, true) || hasExternalHostHeader(headers))
    ) {
      return undefined;
    }
    return last;
  }
  if (hops.length !== 1 || hasUntrustedProxyMarker(headers, false)) {
    return undefined;
  }
  const candidate = hops[0];
  if (isLoopbackAddress(candidate) && hasExternalHostHeader(headers)) {
    return undefined;
  }
  return candidate;
}
