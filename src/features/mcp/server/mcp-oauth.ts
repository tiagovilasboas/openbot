import type { DatabaseSync } from "node:sqlite";
import {
  createMemoryPendingAuthStore,
  createPkce,
  createState,
  PENDING_TTL_MS,
  type Clock,
  type PendingAuthStore,
  type RandomBytes,
} from "../../connections/oauth-primitives.ts";
import { saveOAuthSession } from "../../key-vault/oauth-session-repository.ts";
import type { HostLookup } from "../../server-guard/guarded-fetch.ts";
import { createPinnedFetch } from "../../server-guard/pinned-fetch.ts";
import {
  discoverMcpOAuthMetadata,
  resolveOrRegisterMcpClient,
} from "./mcp-oauth-discovery.ts";
import {
  getMcpServer,
  mcpProviderKey,
  validateMcpUrl,
} from "./mcp-repository.ts";

const EXCHANGE_TIMEOUT_MS = 15_000;

export type McpOAuthMeta = {
  name: string;
  serverOrigin: string;
  tokenEndpoint: string;
  allowPrivate: boolean;
};

export type McpPendingStore = {
  auth: PendingAuthStore;
  meta: Map<string, McpOAuthMeta>;
};

export type McpOAuthDeps = {
  db: DatabaseSync;
  masterKey: Buffer;
  pending: McpPendingStore;
  clock?: Clock;
  random?: RandomBytes;
  fetchImpl?: typeof fetch;
  lookup?: HostLookup;
};

export type StartMcpOAuthInput = {
  name: string;
  appOrigin: string;
  clientId?: string;
  scope?: string;
};

export type StartMcpOAuthResult =
  | { ok: true; authorizeUrl: string; state: string }
  | { ok: false; code: string; status: number };

export type FinishMcpOAuthInput = {
  name: string;
  state: string | null;
  code: string | null;
  error: string | null;
};

export type FinishMcpOAuthResult =
  { ok: true } | { ok: false; code: string; status: number };

const STORE_KEY = Symbol.for("openbot.mcpPendingOAuth");
type Holder = { [STORE_KEY]?: McpPendingStore };

export function createMcpPendingStore(
  clock: Clock = Date.now,
): McpPendingStore {
  return {
    auth: createMemoryPendingAuthStore(clock, PENDING_TTL_MS * 2),
    meta: new Map(),
  };
}

export function getMcpPendingStore(): McpPendingStore {
  const holder = globalThis as Holder;
  holder[STORE_KEY] ??= createMcpPendingStore(Date.now);
  return holder[STORE_KEY];
}

export async function startMcpOAuth(
  deps: McpOAuthDeps,
  input: StartMcpOAuthInput,
): Promise<StartMcpOAuthResult> {
  const server = getMcpServer(deps.db, input.name);
  if (!server) return { ok: false, code: "not_found", status: 404 };

  const clock = deps.clock ?? Date.now;
  const discovery = await discoverMcpOAuthMetadata(
    server.url,
    server.allowPrivate,
    { fetchImpl: deps.fetchImpl, lookup: deps.lookup },
  );
  if (!discovery.ok) {
    return { ok: false, code: discovery.code, status: 502 };
  }

  const redirectUri = `${input.appOrigin.replace(/\/+$/, "")}/api/integrations/mcp/${encodeURIComponent(server.name)}/oauth/callback`;
  const client = await resolveOrRegisterMcpClient(
    deps.db,
    server.name,
    discovery.value,
    redirectUri,
    server.allowPrivate,
    {
      clientId: input.clientId,
      fetchImpl: deps.fetchImpl,
      lookup: deps.lookup,
      now: clock(),
    },
  );
  if (!client.ok) {
    return {
      ok: false,
      code: client.code,
      status: client.code === "client_id_required" ? 400 : 502,
    };
  }

  const { verifier, challenge } = await createPkce(deps.random);
  const state = createState(deps.random);
  deps.pending.auth.put(state, {
    id: "router",
    verifier,
    redirectUri,
    clientId: client.clientId,
    createdAt: clock(),
  });
  deps.pending.meta.set(state, {
    name: server.name,
    serverOrigin: new URL(server.url).origin,
    tokenEndpoint: discovery.value.tokenEndpoint,
    allowPrivate: server.allowPrivate,
  });

  const authorize = new URL(discovery.value.authorizationEndpoint);
  authorize.searchParams.set("response_type", "code");
  authorize.searchParams.set("client_id", client.clientId);
  authorize.searchParams.set("redirect_uri", redirectUri);
  authorize.searchParams.set("state", state);
  authorize.searchParams.set("code_challenge", challenge);
  authorize.searchParams.set("code_challenge_method", "S256");
  const scope =
    input.scope?.trim() || discovery.value.scopesSupported?.join(" ");
  if (scope) authorize.searchParams.set("scope", scope);

  return { ok: true, authorizeUrl: authorize.href, state };
}

export async function finishMcpOAuth(
  deps: McpOAuthDeps,
  input: FinishMcpOAuthInput,
): Promise<FinishMcpOAuthResult> {
  const clock = deps.clock ?? Date.now;
  const pending = input.state ? deps.pending.auth.take(input.state) : null;
  const meta = input.state ? deps.pending.meta.get(input.state) : undefined;
  if (input.state) deps.pending.meta.delete(input.state);

  if (!pending || !meta || meta.name !== input.name) {
    return { ok: false, code: "state_mismatch", status: 400 };
  }
  if (clock() - pending.createdAt > PENDING_TTL_MS) {
    return { ok: false, code: "expired", status: 410 };
  }
  if (input.error || !input.code) {
    return { ok: false, code: "denied", status: 400 };
  }

  const checkedTokenUrl = await validateMcpUrl(
    meta.tokenEndpoint,
    meta.allowPrivate,
    deps.lookup,
  );
  if (!checkedTokenUrl.ok) {
    return { ok: false, code: checkedTokenUrl.code, status: 400 };
  }

  const transport =
    deps.fetchImpl ??
    (meta.allowPrivate
      ? fetch
      : createPinnedFetch(deps.lookup ? { resolve: deps.lookup } : undefined));
  const body = new URLSearchParams({
    grant_type: "authorization_code",
    code: input.code,
    redirect_uri: pending.redirectUri,
    code_verifier: pending.verifier,
  });
  if (pending.clientId) body.set("client_id", pending.clientId);

  let response: Response;
  try {
    response = await transport(checkedTokenUrl.value.url, {
      method: "POST",
      headers: {
        "content-type": "application/x-www-form-urlencoded",
        accept: "application/json",
      },
      body: body.toString(),
      redirect: "manual",
      signal: AbortSignal.timeout(EXCHANGE_TIMEOUT_MS),
    });
  } catch {
    return { ok: false, code: "oauth_exchange_failed", status: 502 };
  }
  if (!response.ok) {
    await response.body?.cancel().catch(() => undefined);
    return { ok: false, code: "oauth_exchange_failed", status: 502 };
  }

  const payload: unknown = await response.json().catch(() => null);
  if (
    typeof payload !== "object" ||
    payload === null ||
    Array.isArray(payload)
  ) {
    return { ok: false, code: "invalid_token_response", status: 502 };
  }
  const obj = payload as Record<string, unknown>;
  if (typeof obj.access_token !== "string" || !obj.access_token) {
    return { ok: false, code: "invalid_token_response", status: 502 };
  }
  const now = clock();
  const expiresAt =
    typeof obj.expires_in === "number" &&
    Number.isFinite(obj.expires_in) &&
    obj.expires_in > 0
      ? now + Math.floor(obj.expires_in * 1000)
      : null;

  saveOAuthSession(
    deps.db,
    deps.masterKey,
    {
      provider: mcpProviderKey(meta.name),
      origin: meta.serverOrigin,
      session: {
        accessToken: obj.access_token,
        ...(typeof obj.refresh_token === "string" && obj.refresh_token
          ? { refreshToken: obj.refresh_token }
          : {}),
        expiresAt,
        ...(pending.clientId ? { clientId: pending.clientId } : {}),
        needsReauth: false,
      },
    },
    now,
  );
  return { ok: true };
}
