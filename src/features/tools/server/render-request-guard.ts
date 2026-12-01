import {
  checkPublicUrl,
  type HostLookup,
} from "../../server-guard/guarded-fetch.ts";

// Schemes that never reach the network: the page builds them itself.
const LOCAL_SCHEMES = new Set(["data:", "blob:", "about:"]);

/**
 * Decides whether the headless browser may issue a request. http(s) only to
 * public hosts; data:/blob:/about: stay inside the page; everything else
 * (file:, ftp:, ws:, chrome:, ...) is refused.
 *
 * Residual risk: Chromium resolves DNS itself, after this check, so a host
 * that flips from a public to a private answer between the check and the
 * connection (DNS rebinding) is not caught here. The guard narrows the
 * window; it cannot pin the address like pinned-fetch does for read_page.
 */
export async function shouldAllowRequest(
  rawUrl: string,
  lookup?: HostLookup,
): Promise<boolean> {
  let protocol: string;
  try {
    protocol = new URL(rawUrl).protocol;
  } catch {
    return false;
  }
  if (LOCAL_SCHEMES.has(protocol)) return true;
  if (protocol !== "http:" && protocol !== "https:") return false;
  return (await checkPublicUrl(rawUrl, lookup)).ok;
}

/** One decision per host for the life of a page load, not one per request. */
export function createRequestGuard(
  lookup?: HostLookup,
): (rawUrl: string) => Promise<boolean> {
  const byHost = new Map<string, Promise<boolean>>();
  return (rawUrl) => {
    let key: string;
    try {
      const url = new URL(rawUrl);
      key = `${url.protocol}//${url.host}`;
    } catch {
      return Promise.resolve(false);
    }
    const known = byHost.get(key);
    if (known) return known;
    const decision = shouldAllowRequest(rawUrl, lookup);
    byHost.set(key, decision);
    return decision;
  };
}
