import { withApiHeaders } from "../../server-guard/api-request-init.ts";

export type CustomEndpoint = {
  id: string;
  name: string;
  baseUrl: string;
  defaultModel: string | null;
  createdAt: number;
  updatedAt: number;
};

export type SaveCustomEndpointInput = {
  id?: string;
  name: string;
  baseUrl: string;
  defaultModel?: string | null;
  apiKey?: string;
};

export type SaveCustomEndpointOutcome =
  { ok: true; endpoint: CustomEndpoint } | { ok: false; error: string };

type FetchLike = typeof fetch;

const BASE_URL = "/api/connections/custom-endpoints";
const JSON_HEADERS = { "content-type": "application/json" };

function isCustomEndpoint(value: unknown): value is CustomEndpoint {
  if (typeof value !== "object" || value === null) return false;
  const item = value as Record<string, unknown>;
  return (
    typeof item.id === "string" &&
    typeof item.name === "string" &&
    typeof item.baseUrl === "string" &&
    (item.defaultModel === null || typeof item.defaultModel === "string") &&
    typeof item.createdAt === "number" &&
    typeof item.updatedAt === "number"
  );
}

/** Lists saved OpenAI-compatible endpoints, or null when the server failed. */
export async function fetchCustomEndpoints(
  fetchImpl: FetchLike = fetch,
): Promise<CustomEndpoint[] | null> {
  try {
    const response = await fetchImpl(BASE_URL, withApiHeaders());
    if (!response.ok) return null;
    const body = (await response.json().catch(() => null)) as {
      endpoints?: unknown;
    } | null;
    if (!Array.isArray(body?.endpoints)) return null;
    return body.endpoints.filter(isCustomEndpoint);
  } catch {
    return null;
  }
}

/** Creates or updates a named OpenAI-compatible endpoint on the server. */
export async function createCustomEndpoint(
  input: SaveCustomEndpointInput,
  fetchImpl: FetchLike = fetch,
): Promise<SaveCustomEndpointOutcome> {
  try {
    const response = await fetchImpl(
      BASE_URL,
      withApiHeaders({
        method: "POST",
        headers: JSON_HEADERS,
        body: JSON.stringify(input),
      }),
    );
    const body = (await response.json().catch(() => null)) as
      { error?: unknown } | CustomEndpoint | null;
    if (!response.ok) {
      const error =
        body && "error" in body && typeof body.error === "string"
          ? body.error
          : "save_failed";
      return { ok: false, error };
    }
    if (!isCustomEndpoint(body)) {
      return { ok: false, error: "invalid_response" };
    }
    return { ok: true, endpoint: body };
  } catch {
    return { ok: false, error: "network_error" };
  }
}

/** Removes a saved custom endpoint by id. False when the request failed. */
export async function removeCustomEndpoint(
  id: string,
  fetchImpl: FetchLike = fetch,
): Promise<boolean> {
  try {
    const response = await fetchImpl(
      `${BASE_URL}/${encodeURIComponent(id)}`,
      withApiHeaders({ method: "DELETE" }),
    );
    return response.ok;
  } catch {
    return false;
  }
}

/** Normalizes a base URL for comparison (trims whitespace and trailing slashes). */
export function normalizeEndpointUrl(url: string): string {
  return url.trim().replace(/\/+$/, "");
}

/** Computes the router config fields when selecting a custom endpoint preset. */
export function resolveCustomEndpointPreset(
  endpoint: Pick<CustomEndpoint, "baseUrl" | "defaultModel">,
  currentModel: string,
): { provider: "router"; baseUrl: string; model: string } {
  const defaultModel = endpoint.defaultModel?.trim();
  return {
    provider: "router",
    baseUrl: endpoint.baseUrl,
    model: defaultModel || currentModel,
  };
}
