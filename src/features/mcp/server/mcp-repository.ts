import type { DatabaseSync } from "node:sqlite";
import {
  migrate,
  type MigrationStep,
} from "../../../shared/local-store/migrate.ts";
import { deleteOAuthSession } from "../../key-vault/oauth-session-repository.ts";
import {
  deleteProviderKey,
  saveProviderKey,
} from "../../key-vault/provider-key-repository.ts";
import type { HostLookup } from "../../server-guard/guarded-fetch.ts";
import { MCP_MAX_SERVERS } from "../mcp-config.ts";
import {
  MCP_AUTH_MODES,
  MCP_NAME_RE,
  mcpProviderKey,
  validateMcpAuthMode,
  validateMcpName,
  validateMcpToken,
  validateMcpUrl,
  type McpAuthMode,
  type McpRepoResult,
  type McpServerSource,
} from "./mcp-validation.ts";

export {
  mcpProviderKey,
  validateMcpToken,
  validateMcpUrl,
  type McpAuthMode,
  type McpRepoResult,
  type McpServerSource,
};

export const MCP_DOMAIN = "mcp";

export type StoredMcpServer = {
  name: string;
  url: string;
  allowPrivate: boolean;
  enabled: boolean;
  authMode: McpAuthMode;
  updatedAt: number;
};

export type UpsertMcpServerInput = {
  name: unknown;
  url: unknown;
  allowPrivate?: unknown;
  enabled?: unknown;
  authMode?: unknown;
  token?: unknown;
};

export type UpdateMcpServerInput = {
  url?: unknown;
  allowPrivate?: unknown;
  enabled?: unknown;
  authMode?: unknown;
  token?: unknown;
};

type Row = {
  name: string;
  url: string;
  allow_private: number;
  enabled: number;
  auth_mode: string;
  updated_at: number;
};

export const MCP_MIGRATIONS: readonly MigrationStep[] = [
  `CREATE TABLE mcp_servers (
    name TEXT PRIMARY KEY,
    url TEXT NOT NULL,
    allow_private INTEGER NOT NULL DEFAULT 0,
    enabled INTEGER NOT NULL DEFAULT 1,
    auth_mode TEXT NOT NULL DEFAULT 'none',
    updated_at INTEGER NOT NULL
  )`,
];

export function migrateMcp(db: DatabaseSync): void {
  migrate(db, MCP_DOMAIN, MCP_MIGRATIONS);
}

function toStored(row: Row): StoredMcpServer {
  const authMode = (MCP_AUTH_MODES as readonly string[]).includes(row.auth_mode)
    ? (row.auth_mode as McpAuthMode)
    : "none";
  return {
    name: row.name,
    url: row.url,
    allowPrivate: Boolean(row.allow_private),
    enabled: Boolean(row.enabled),
    authMode,
    updatedAt: row.updated_at,
  };
}

export function listMcpServers(db: DatabaseSync): StoredMcpServer[] {
  const rows = db
    .prepare("SELECT * FROM mcp_servers ORDER BY name")
    .all() as Row[];
  return rows.map(toStored);
}

export function getMcpServer(
  db: DatabaseSync,
  name: string,
): StoredMcpServer | undefined {
  const row = db
    .prepare("SELECT * FROM mcp_servers WHERE name = ?")
    .get(name) as Row | undefined;
  return row ? toStored(row) : undefined;
}

function cleanupAuthArtifacts(
  db: DatabaseSync,
  name: string,
  nextAuthMode: McpAuthMode,
): void {
  const provider = mcpProviderKey(name);
  if (nextAuthMode !== "bearer") deleteProviderKey(db, provider);
  if (nextAuthMode !== "oauth") deleteOAuthSession(db, provider);
}

export async function upsertMcpServer(
  db: DatabaseSync,
  masterKey: Buffer,
  input: UpsertMcpServerInput,
  options: {
    envServerCount?: number;
    envNames?: ReadonlySet<string>;
    now?: number;
    lookup?: HostLookup;
  } = {},
): Promise<McpRepoResult<StoredMcpServer>> {
  const name = validateMcpName(input.name);
  if (!name.ok) return name;
  if (options.envNames?.has(name.value)) {
    return { ok: false, code: "env_server_conflict" };
  }
  const allowPrivate = input.allowPrivate === true;
  const enabled = input.enabled !== false;
  const authMode = validateMcpAuthMode(input.authMode);
  if (!authMode.ok) return authMode;

  const url = await validateMcpUrl(input.url, allowPrivate, options.lookup);
  if (!url.ok) return url;

  let validatedToken: string | undefined;
  if (authMode.value === "bearer" && input.token !== undefined) {
    const token = validateMcpToken(input.token);
    if (!token.ok) return token;
    validatedToken = token.value;
  }

  const existing = getMcpServer(db, name.value);
  if (!existing) {
    const countRow = db
      .prepare("SELECT COUNT(*) AS count FROM mcp_servers")
      .get() as { count: number };
    const total = (options.envServerCount ?? 0) + countRow.count;
    if (total >= MCP_MAX_SERVERS) {
      return { ok: false, code: "max_servers_reached" };
    }
  }

  const now = options.now ?? Date.now();
  if (validatedToken !== undefined) {
    saveProviderKey(
      db,
      masterKey,
      {
        provider: mcpProviderKey(name.value),
        origin: url.value.origin,
        key: validatedToken,
      },
      now,
    );
  }
  cleanupAuthArtifacts(db, name.value, authMode.value);

  db.prepare(
    `INSERT INTO mcp_servers (name, url, allow_private, enabled, auth_mode, updated_at)
     VALUES (?, ?, ?, ?, ?, ?)
     ON CONFLICT(name) DO UPDATE SET
       url = excluded.url, allow_private = excluded.allow_private,
       enabled = excluded.enabled, auth_mode = excluded.auth_mode,
       updated_at = excluded.updated_at`,
  ).run(
    name.value,
    url.value.url,
    allowPrivate ? 1 : 0,
    enabled ? 1 : 0,
    authMode.value,
    now,
  );

  return {
    ok: true,
    value: {
      name: name.value,
      url: url.value.url,
      allowPrivate,
      enabled,
      authMode: authMode.value,
      updatedAt: now,
    },
  };
}

export async function updateMcpServer(
  db: DatabaseSync,
  masterKey: Buffer,
  rawName: string,
  patch: UpdateMcpServerInput,
  options: { now?: number; lookup?: HostLookup } = {},
): Promise<McpRepoResult<StoredMcpServer>> {
  const name = validateMcpName(rawName);
  if (!name.ok) return name;
  const existing = getMcpServer(db, name.value);
  if (!existing) return { ok: false, code: "not_found" };

  const allowPrivate =
    patch.allowPrivate !== undefined
      ? patch.allowPrivate === true
      : existing.allowPrivate;
  const enabled =
    patch.enabled !== undefined ? patch.enabled === true : existing.enabled;
  const authMode =
    patch.authMode !== undefined
      ? validateMcpAuthMode(patch.authMode)
      : { ok: true as const, value: existing.authMode };
  if (!authMode.ok) return authMode;

  const url = await validateMcpUrl(
    patch.url !== undefined ? patch.url : existing.url,
    allowPrivate,
    options.lookup,
  );
  if (!url.ok) return url;

  let validatedToken: string | undefined;
  if (authMode.value === "bearer" && patch.token !== undefined) {
    const token = validateMcpToken(patch.token);
    if (!token.ok) return token;
    validatedToken = token.value;
  }

  const now = options.now ?? Date.now();
  if (validatedToken !== undefined) {
    saveProviderKey(
      db,
      masterKey,
      {
        provider: mcpProviderKey(name.value),
        origin: url.value.origin,
        key: validatedToken,
      },
      now,
    );
  }
  cleanupAuthArtifacts(db, name.value, authMode.value);

  db.prepare(
    `UPDATE mcp_servers SET url = ?, allow_private = ?, enabled = ?, auth_mode = ?, updated_at = ? WHERE name = ?`,
  ).run(
    url.value.url,
    allowPrivate ? 1 : 0,
    enabled ? 1 : 0,
    authMode.value,
    now,
    name.value,
  );

  return {
    ok: true,
    value: {
      name: name.value,
      url: url.value.url,
      allowPrivate,
      enabled,
      authMode: authMode.value,
      updatedAt: now,
    },
  };
}

export function deleteMcpServer(db: DatabaseSync, rawName: string): boolean {
  if (!MCP_NAME_RE.test(rawName)) return false;
  const changes = Number(
    db.prepare("DELETE FROM mcp_servers WHERE name = ?").run(rawName).changes,
  );
  const provider = mcpProviderKey(rawName);
  deleteProviderKey(db, provider);
  deleteOAuthSession(db, provider);
  db.prepare("DELETE FROM oauth_client_identities WHERE provider = ?").run(
    provider,
  );
  return changes > 0;
}
