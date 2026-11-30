import type { VaultContext } from "../../key-vault/keys-handler.ts";
import { createMcpClient, McpError } from "../../mcp/server/mcp-client.ts";
import type {
  McpAuthMode,
  McpServerSource,
} from "../../mcp/server/mcp-repository.ts";
import { resolveMcpServers, type Env } from "../../mcp/server/mcp-runtime.ts";

export type McpServerStatus = {
  name: string;
  host: string;
  source: McpServerSource;
  authMode: McpAuthMode;
  enabled: boolean;
  needsReauth: boolean;
  /** Tools the server lists, or why it could not be reached. */
  result: { ok: true; tools: number } | { ok: false; code: string };
};

export type IntegrationsStatus = {
  mcp: { configError?: string; servers: McpServerStatus[] };
};

/**
 * What the server-side integrations look like right now, for Settings.
 * Names, hosts and counts only: never a URL path or token.
 */
export async function integrationsStatus(
  env: Env,
  fetchImpl?: typeof fetch,
  vault?: VaultContext | null,
): Promise<IntegrationsStatus> {
  const resolved = await resolveMcpServers(env, { vault, fetchImpl });
  const servers = await Promise.all(
    resolved.servers.map(async (server): Promise<McpServerStatus> => {
      const base = {
        name: server.name,
        host: new URL(server.url).host,
        source: server.source,
        authMode: server.authMode,
        enabled: server.enabled,
        needsReauth: server.needsReauth,
      };
      if (!server.enabled) {
        return { ...base, result: { ok: false, code: "mcp_disabled" } };
      }
      if (server.authMode === "oauth" && server.needsReauth) {
        return { ...base, result: { ok: false, code: "mcp_needs_reauth" } };
      }
      const client = createMcpClient(server, {
        token: server.token,
        fetchImpl,
      });
      try {
        const tools = await client.listTools(AbortSignal.timeout(5_000));
        return { ...base, result: { ok: true, tools: tools.length } };
      } catch (error) {
        return {
          ...base,
          result: {
            ok: false,
            code: error instanceof McpError ? error.code : "mcp_failed",
          },
        };
      }
    }),
  );

  return {
    mcp: resolved.configError
      ? { configError: resolved.configError, servers }
      : { servers },
  };
}

/** GET /api/integrations/status */
export async function handleIntegrationsStatus(
  env: Env = process.env,
): Promise<Response> {
  return Response.json(await integrationsStatus(env), {
    headers: { "Cache-Control": "no-store" },
  });
}
