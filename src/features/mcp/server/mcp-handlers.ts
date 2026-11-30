import type { VaultContext } from "../../key-vault/keys-handler.ts";
import { getVaultContext } from "../../key-vault/vault-context.ts";
import { parseMcpConfig } from "../mcp-config.ts";
import { createMcpClient, McpError } from "./mcp-client.ts";
import {
  finishMcpOAuth,
  getMcpPendingStore,
  startMcpOAuth,
  type McpPendingStore,
} from "./mcp-oauth.ts";
import {
  deleteMcpServer,
  migrateMcp,
  updateMcpServer,
  upsertMcpServer,
  validateMcpToken,
  validateMcpUrl,
} from "./mcp-repository.ts";
import { resolveMcpServers, type Env } from "./mcp-runtime.ts";
import { clearMcpToolCache } from "./mcp-tools.ts";

const NO_STORE = { "Cache-Control": "no-store" };
const MAX_BODY_CHARS = 8192;

export type McpHandlerDeps = {
  vault?: VaultContext;
  env?: Env;
  fetchImpl?: typeof fetch;
  pending?: McpPendingStore;
};

const json = (body: unknown, status = 200) =>
  Response.json(body, { status, headers: NO_STORE });
const failure = (error: string, status = 400) => json({ error }, status);

function withVault(
  deps: McpHandlerDeps,
  run: (vault: VaultContext) => Response | Promise<Response>,
): Response | Promise<Response> {
  let vault: VaultContext;
  try {
    vault = deps.vault ?? getVaultContext();
    migrateMcp(vault.db);
  } catch {
    return failure("vault_unavailable", 500);
  }
  return run(vault);
}

async function readJsonBody(
  request: Request,
): Promise<Record<string, unknown> | null> {
  const text = await request.text().catch(() => "");
  if (!text || text.length > MAX_BODY_CHARS) return null;
  try {
    const parsed: unknown = JSON.parse(text);
    return typeof parsed === "object" &&
      parsed !== null &&
      !Array.isArray(parsed)
      ? (parsed as Record<string, unknown>)
      : null;
  } catch {
    return null;
  }
}

export function handleListMcpServers(deps: McpHandlerDeps = {}) {
  return withVault(deps, async (vault) => {
    const env = deps.env ?? process.env;
    const resolved = await resolveMcpServers(env, { vault });
    const servers = resolved.servers.map((s) => ({
      name: s.name,
      host: new URL(s.url).host,
      ...(s.source === "ui" ? { url: s.url } : {}),
      allowPrivate: s.allowPrivate,
      enabled: s.enabled,
      authMode: s.authMode,
      source: s.source,
      needsReauth: s.needsReauth,
      hasToken: Boolean(s.token),
      ...(s.updatedAt !== undefined ? { updatedAt: s.updatedAt } : {}),
    }));
    return json({
      ...(resolved.configError ? { configError: resolved.configError } : {}),
      servers,
    });
  });
}

async function handleTestMcpServer(
  body: Record<string, unknown>,
  deps: McpHandlerDeps,
): Promise<Response> {
  const allowPrivate = body.allowPrivate === true;
  const url = await validateMcpUrl(body.url, allowPrivate);
  if (!url.ok) return failure(url.code, 400);
  let token: string | undefined;
  if (body.token !== undefined && body.token !== "") {
    const valid = validateMcpToken(body.token);
    if (!valid.ok) return failure(valid.code, 400);
    token = valid.value;
  }
  const client = createMcpClient(
    { name: "test", url: url.value.url, allowPrivate },
    { token, fetchImpl: deps.fetchImpl },
  );
  try {
    const tools = await client.listTools(AbortSignal.timeout(5_000));
    return json({ ok: true, tools: tools.length });
  } catch (error) {
    return json({
      ok: false,
      code: error instanceof McpError ? error.code : "mcp_failed",
    });
  }
}

export function handlePostMcpServer(
  request: Request,
  deps: McpHandlerDeps = {},
) {
  return withVault(deps, async (vault) => {
    const body = await readJsonBody(request);
    if (!body) return failure("invalid_body", 400);
    if (body.action === "test") return handleTestMcpServer(body, deps);

    const env = deps.env ?? process.env;
    const parsed = parseMcpConfig(env.OPENBOT_MCP_SERVERS);
    const envServers = parsed.ok ? parsed.servers : [];
    const res = await upsertMcpServer(
      vault.db,
      vault.masterKey,
      {
        name: body.name,
        url: body.url,
        allowPrivate: body.allowPrivate,
        enabled: body.enabled,
        authMode: body.authMode,
        token: body.token,
      },
      {
        envServerCount: envServers.length,
        envNames: new Set(envServers.map((s) => s.name)),
      },
    );
    if (!res.ok) {
      const status =
        res.code === "env_server_conflict" || res.code === "max_servers_reached"
          ? 409
          : 400;
      return failure(res.code, status);
    }
    clearMcpToolCache();
    return json({ ok: true, server: res.value }, 201);
  });
}

export function handlePatchMcpServer(
  request: Request,
  name: string,
  deps: McpHandlerDeps = {},
) {
  return withVault(deps, async (vault) => {
    const body = await readJsonBody(request);
    if (!body) return failure("invalid_body", 400);
    const res = await updateMcpServer(vault.db, vault.masterKey, name, {
      url: body.url,
      allowPrivate: body.allowPrivate,
      enabled: body.enabled,
      authMode: body.authMode,
      token: body.token,
    });
    if (!res.ok) {
      return failure(res.code, res.code === "not_found" ? 404 : 400);
    }
    clearMcpToolCache();
    return json({ ok: true, server: res.value });
  });
}

export function handleDeleteMcpServer(name: string, deps: McpHandlerDeps = {}) {
  return withVault(deps, (vault) => {
    if (!deleteMcpServer(vault.db, name)) return failure("not_found", 404);
    clearMcpToolCache();
    return new Response(null, { status: 204, headers: NO_STORE });
  });
}

export function handleStartMcpOAuth(
  request: Request,
  name: string,
  deps: McpHandlerDeps = {},
) {
  return withVault(deps, async (vault) => {
    const url = new URL(request.url);
    const body =
      request.method === "POST"
        ? await readJsonBody(request).catch(() => null)
        : null;
    const clientId =
      (typeof body?.clientId === "string" ? body.clientId : undefined) ??
      (url.searchParams.get("client_id") || undefined);
    const scope =
      (typeof body?.scope === "string" ? body.scope : undefined) ??
      (url.searchParams.get("scope") || undefined);
    const appOrigin = request.headers.get("origin") ?? url.origin;

    const started = await startMcpOAuth(
      {
        db: vault.db,
        masterKey: vault.masterKey,
        pending: deps.pending ?? getMcpPendingStore(),
        fetchImpl: deps.fetchImpl,
      },
      { name, appOrigin, clientId, scope },
    );
    if (!started.ok) return failure(started.code, started.status);
    if (request.method === "GET" && url.searchParams.get("redirect") === "1") {
      return Response.redirect(started.authorizeUrl, 302);
    }
    return json({ authorizeUrl: started.authorizeUrl });
  });
}

export function handleMcpOAuthCallback(
  request: Request,
  name: string,
  deps: McpHandlerDeps = {},
) {
  return withVault(deps, async (vault) => {
    const params = new URL(request.url).searchParams;
    const outcome = await finishMcpOAuth(
      {
        db: vault.db,
        masterKey: vault.masterKey,
        pending: deps.pending ?? getMcpPendingStore(),
        fetchImpl: deps.fetchImpl,
      },
      {
        name,
        state: params.get("state"),
        code: params.get("code"),
        error: params.get("error"),
      },
    );
    if (!outcome.ok) return failure(outcome.code, outcome.status);
    clearMcpToolCache();
    return json({ status: "connected" });
  });
}
