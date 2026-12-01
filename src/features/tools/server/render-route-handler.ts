import {
  guardedFetch,
  type HostLookup,
} from "../../server-guard/guarded-fetch.ts";
import type { RenderRoute } from "./render-session.ts";

export const RENDER_ROUTE_LIMITS = {
  maxBodyBytes: 5 * 1024 * 1024,
  maxRedirects: 5,
} as const;

const BLOCKED_RESOURCES = new Set(["image", "media", "font"]);
// Schemes that never reach the network: the page builds them itself.
const LOCAL_SCHEMES = new Set(["data:", "blob:", "about:"]);
const FORWARDED_HEADERS = [
  "accept",
  "accept-language",
  "user-agent",
  "referer",
];
const DROPPED_RESPONSE_HEADERS = new Set([
  "content-encoding",
  "content-length",
  "transfer-encoding",
  "set-cookie",
  "connection",
]);

export type RenderRouteDeps = {
  fetchImpl?: typeof fetch;
  lookup?: HostLookup;
  signal?: AbortSignal;
};

/** Reads at most maxBytes; null when the body is larger. */
async function readCapped(
  response: Response,
  maxBytes: number,
): Promise<Buffer | null> {
  const reader = response.body?.getReader();
  if (!reader) return Buffer.alloc(0);
  const chunks: Uint8Array[] = [];
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.length;
    if (total > maxBytes) {
      await reader.cancel().catch(() => undefined);
      return null;
    }
    chunks.push(value);
  }
  return Buffer.concat(chunks);
}

function forwardedHeaders(all: Record<string, string>) {
  const out: Record<string, string> = {};
  for (const name of FORWARDED_HEADERS) {
    if (all[name]) out[name] = all[name];
  }
  return out;
}

/**
 * Route handler for the headless context. Playwright does not route the hops
 * of a redirect, so route.continue() would let a public page bounce Chromium
 * to a private address unseen. Network requests are therefore never continued:
 * they are fetched here through guardedFetch (every hop checked, connection
 * pinned to a validated address, which also closes the DNS-rebinding gap) and
 * fulfilled with the final response. Rendering is read-only: only GET goes
 * out; POST and the rest are aborted. Cookies and authorization never leave
 * the browser's side of this function.
 */
export function createRenderRouteHandler(deps: RenderRouteDeps = {}) {
  return async (route: RenderRoute): Promise<void> => {
    const request = route.request();
    try {
      let protocol: string;
      try {
        protocol = new URL(request.url()).protocol;
      } catch {
        return await route.abort();
      }
      if (LOCAL_SCHEMES.has(protocol)) return await route.continue();
      if (
        (protocol !== "http:" && protocol !== "https:") ||
        request.method() !== "GET" ||
        BLOCKED_RESOURCES.has(request.resourceType())
      ) {
        return await route.abort();
      }
      const fetched = await guardedFetch(request.url(), {
        fetchImpl: deps.fetchImpl,
        lookup: deps.lookup,
        signal: deps.signal,
        maxRedirects: RENDER_ROUTE_LIMITS.maxRedirects,
        headers: forwardedHeaders(request.headers()),
      });
      if (!fetched.ok) return await route.abort();
      const { response } = fetched;
      const body = await readCapped(
        response,
        RENDER_ROUTE_LIMITS.maxBodyBytes,
      ).catch(() => null);
      if (!body) return await route.abort();
      const headers: Record<string, string> = {};
      response.headers.forEach((value, name) => {
        if (!DROPPED_RESPONSE_HEADERS.has(name.toLowerCase())) {
          headers[name] = value;
        }
      });
      await route.fulfill({ status: response.status, headers, body });
    } catch {
      await route.abort().catch(() => undefined);
    }
  };
}
