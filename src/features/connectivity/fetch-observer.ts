import type { Connectivity } from "./connectivity-store.ts";

interface FetchHost {
  fetch: typeof fetch;
  location: { origin: string };
}

function isApiRequest(input: RequestInfo | URL, origin: string): boolean {
  try {
    const raw =
      typeof input === "string" || input instanceof URL ? input : input.url;
    const url = new URL(String(raw), origin);
    return url.origin === origin && url.pathname.startsWith("/api/");
  } catch {
    return false;
  }
}

/**
 * Reports the outcome of every same-origin /api/ request: an answer (any
 * status) means the server is reachable; a network failure means it is not.
 * A request the caller aborted says nothing. Returns the undo function.
 */
export function observeApiFetch(
  connectivity: Connectivity,
  host: FetchHost,
): () => void {
  const original = host.fetch;
  host.fetch = async (input, init) => {
    if (!isApiRequest(input, host.location.origin))
      return original(input, init);
    try {
      const response = await original(input, init);
      connectivity.markReachable();
      return response;
    } catch (error) {
      const aborted =
        error instanceof DOMException && error.name === "AbortError";
      if (!aborted) connectivity.markUnreachable();
      throw error;
    }
  };
  const patched = host.fetch;
  return () => {
    if (host.fetch === patched) host.fetch = original;
  };
}
