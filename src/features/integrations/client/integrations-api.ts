import { withApiHeaders } from "../../server-guard/api-request-init.ts";
import type { McpAuthMode, McpServerSource } from "../../mcp/mcp-types.ts";
import type { IntegrationsStatus } from "../server/integrations-status.ts";

export interface McpServerConfig {
  name: string;
  host: string;
  url?: string;
  allowPrivate: boolean;
  enabled: boolean;
  authMode: McpAuthMode;
  source: McpServerSource;
  needsReauth: boolean;
  hasToken: boolean;
  updatedAt?: number;
}

export interface McpListResponse {
  configError?: string;
  servers: McpServerConfig[];
}

export interface McpUpsertPayload {
  name: string;
  url: string;
  allowPrivate: boolean;
  enabled?: boolean;
  authMode: McpAuthMode;
  token?: string;
}

export interface McpUpdatePayload {
  url?: string;
  allowPrivate?: boolean;
  enabled?: boolean;
  authMode?: McpAuthMode;
  token?: string;
}

export interface McpTestPayload {
  url: string;
  allowPrivate: boolean;
  token?: string;
}

export type McpTestResult =
  { ok: true; tools: number } | { ok: false; code: string };

export type ApiResult<T> = { ok: true; data: T } | { ok: false; error: string };

async function readErrorCode(response: Response): Promise<string> {
  try {
    const body = (await response.json()) as { error?: unknown };
    if (typeof body.error === "string" && body.error) return body.error;
  } catch {
    // Ignore non-JSON error bodies.
  }
  return `http_${response.status}`;
}

export function mcpOAuthStartUrl(name: string): string {
  return `/api/integrations/mcp/${encodeURIComponent(name)}/oauth/start`;
}

export async function fetchIntegrationsStatus(
  fetchImpl: typeof fetch = fetch,
): Promise<ApiResult<IntegrationsStatus>> {
  try {
    const res = await fetchImpl("/api/integrations/status", withApiHeaders());
    if (!res.ok) return { ok: false, error: await readErrorCode(res) };
    return { ok: true, data: (await res.json()) as IntegrationsStatus };
  } catch {
    return { ok: false, error: "network_error" };
  }
}

export async function listMcpServers(
  fetchImpl: typeof fetch = fetch,
): Promise<ApiResult<McpListResponse>> {
  try {
    const res = await fetchImpl("/api/integrations/mcp", withApiHeaders());
    if (!res.ok) return { ok: false, error: await readErrorCode(res) };
    return { ok: true, data: (await res.json()) as McpListResponse };
  } catch {
    return { ok: false, error: "network_error" };
  }
}

export async function upsertMcpServer(
  payload: McpUpsertPayload,
  fetchImpl: typeof fetch = fetch,
): Promise<ApiResult<{ name: string }>> {
  try {
    const res = await fetchImpl(
      "/api/integrations/mcp",
      withApiHeaders({
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(payload),
      }),
    );
    if (!res.ok) return { ok: false, error: await readErrorCode(res) };
    const body = (await res.json()) as { server: { name: string } };
    return { ok: true, data: { name: body.server.name } };
  } catch {
    return { ok: false, error: "network_error" };
  }
}

export async function testMcpServer(
  payload: McpTestPayload,
  fetchImpl: typeof fetch = fetch,
): Promise<ApiResult<McpTestResult>> {
  try {
    const res = await fetchImpl(
      "/api/integrations/mcp",
      withApiHeaders({
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ action: "test", ...payload }),
      }),
    );
    if (!res.ok) return { ok: false, error: await readErrorCode(res) };
    return { ok: true, data: (await res.json()) as McpTestResult };
  } catch {
    return { ok: false, error: "network_error" };
  }
}

export async function updateMcpServer(
  name: string,
  payload: McpUpdatePayload,
  fetchImpl: typeof fetch = fetch,
): Promise<ApiResult<{ name: string }>> {
  try {
    const res = await fetchImpl(
      `/api/integrations/mcp/${encodeURIComponent(name)}`,
      withApiHeaders({
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(payload),
      }),
    );
    if (!res.ok) return { ok: false, error: await readErrorCode(res) };
    const body = (await res.json()) as { server: { name: string } };
    return { ok: true, data: { name: body.server.name } };
  } catch {
    return { ok: false, error: "network_error" };
  }
}

export async function deleteMcpServer(
  name: string,
  fetchImpl: typeof fetch = fetch,
): Promise<ApiResult<null>> {
  try {
    const res = await fetchImpl(
      `/api/integrations/mcp/${encodeURIComponent(name)}`,
      withApiHeaders({ method: "DELETE" }),
    );
    if (!res.ok) return { ok: false, error: await readErrorCode(res) };
    return { ok: true, data: null };
  } catch {
    return { ok: false, error: "network_error" };
  }
}

export async function startMcpOAuth(
  name: string,
  fetchImpl: typeof fetch = fetch,
): Promise<ApiResult<{ authorizeUrl: string }>> {
  try {
    const res = await fetchImpl(
      mcpOAuthStartUrl(name),
      withApiHeaders({ method: "POST" }),
    );
    if (!res.ok) return { ok: false, error: await readErrorCode(res) };
    return {
      ok: true,
      data: (await res.json()) as { authorizeUrl: string },
    };
  } catch {
    return { ok: false, error: "network_error" };
  }
}
