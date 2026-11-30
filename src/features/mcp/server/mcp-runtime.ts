import type { VaultContext } from "../../key-vault/keys-handler.ts";
import { readProviderKey } from "../../key-vault/provider-key-repository.ts";
import { getVaultContext } from "../../key-vault/vault-context.ts";
import { resolveVaultOAuthToken } from "../../key-vault/vault-key-lookup.ts";
import {
  MCP_MAX_SERVERS,
  parseMcpConfig,
  type McpServerConfig,
} from "../mcp-config.ts";
import {
  listMcpServers,
  mcpProviderKey,
  migrateMcp,
  type McpAuthMode,
  type McpServerSource,
} from "./mcp-repository.ts";

export type Env = Readonly<Record<string, string | undefined>>;

export type ResolvedMcpServer = McpServerConfig & {
  source: McpServerSource;
  authMode: McpAuthMode;
  enabled: boolean;
  token?: string;
  needsReauth: boolean;
  updatedAt?: number;
};

export type ResolveMcpDeps = {
  vault?: VaultContext | null;
  now?: () => number;
  fetchImpl?: typeof fetch;
};

function resolveVault(explicit?: VaultContext | null): VaultContext | null {
  if (explicit !== undefined) return explicit;
  try {
    return getVaultContext();
  } catch {
    return null;
  }
}

export async function resolveMcpServers(
  env: Env,
  deps: ResolveMcpDeps = {},
): Promise<{ configError?: string; servers: ResolvedMcpServer[] }> {
  const config = parseMcpConfig(env.OPENBOT_MCP_SERVERS);
  const envServers: ResolvedMcpServer[] = config.ok
    ? config.servers.map((server) => ({
        ...server,
        source: "env" as const,
        authMode: server.tokenEnv ? ("bearer" as const) : ("none" as const),
        enabled: true,
        token: server.tokenEnv ? env[server.tokenEnv] : undefined,
        needsReauth: false,
      }))
    : [];

  const vault = resolveVault(deps.vault);
  if (!vault) {
    return config.ok
      ? { servers: envServers }
      : { configError: config.error, servers: envServers };
  }

  migrateMcp(vault.db);
  const envNames = new Set(envServers.map((s) => s.name));
  const stored = listMcpServers(vault.db).filter((s) => !envNames.has(s.name));
  const remaining = Math.max(0, MCP_MAX_SERVERS - envServers.length);

  const uiServers = await Promise.all(
    stored
      .slice(0, remaining)
      .map(async (server): Promise<ResolvedMcpServer> => {
        const origin = new URL(server.url).origin;
        const provider = mcpProviderKey(server.name);
        let token: string | undefined;
        let needsReauth = false;

        if (server.authMode === "bearer") {
          token = readProviderKey(vault.db, vault.masterKey, provider, origin);
        } else if (server.authMode === "oauth") {
          const oauth = await resolveVaultOAuthToken(
            vault.db,
            provider,
            origin,
            {
              masterKey: vault.masterKey,
              now: deps.now,
              fetchImpl: deps.fetchImpl,
            },
          );
          if (oauth.ok) {
            token = oauth.accessToken;
          } else {
            needsReauth =
              oauth.reason === "reauth_required" ||
              oauth.reason === "missing_session" ||
              oauth.reason === "unsupported_provider";
          }
        }

        return {
          name: server.name,
          url: server.url,
          allowPrivate: server.allowPrivate,
          source: "ui",
          authMode: server.authMode,
          enabled: server.enabled,
          token,
          needsReauth,
          updatedAt: server.updatedAt,
        };
      }),
  );

  const servers = [...envServers, ...uiServers];
  return config.ok ? { servers } : { configError: config.error, servers };
}
