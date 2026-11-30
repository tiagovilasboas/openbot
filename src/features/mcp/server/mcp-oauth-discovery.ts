import type { DatabaseSync } from "node:sqlite";
import {
  readOrCreateOAuthHostIdentity,
  saveOAuthClientId,
} from "../../key-vault/oauth-session-repository.ts";
import {
  checkPublicUrl,
  type HostLookup,
} from "../../server-guard/guarded-fetch.ts";
import { createPinnedFetch } from "../../server-guard/pinned-fetch.ts";
import { mcpProviderKey, validateMcpUrl } from "./mcp-repository.ts";

const DISCOVERY_TIMEOUT_MS = 10_000;

export type McpOAuthMetadata = {
  issuer: string;
  authorizationEndpoint: string;
  tokenEndpoint: string;
  registrationEndpoint?: string;
  scopesSupported?: string[];
};

export type DiscoveryDeps = {
  fetchImpl?: typeof fetch;
  lookup?: HostLookup;
  signal?: AbortSignal;
};

function selectTransport(
  allowPrivate: boolean,
  deps: DiscoveryDeps,
): typeof fetch {
  if (deps.fetchImpl) return deps.fetchImpl;
  if (allowPrivate) return fetch;
  return createPinnedFetch(deps.lookup ? { resolve: deps.lookup } : undefined);
}

async function guardedJsonFetch(
  url: string,
  allowPrivate: boolean,
  deps: DiscoveryDeps,
  init: RequestInit = {},
): Promise<
  | { ok: true; status: number; json: Record<string, unknown> }
  | { ok: false; code: string }
> {
  const checked = await validateMcpUrl(url, allowPrivate, deps.lookup);
  if (!checked.ok) return checked;
  const transport = selectTransport(allowPrivate, deps);
  const signal = deps.signal
    ? AbortSignal.any([AbortSignal.timeout(DISCOVERY_TIMEOUT_MS), deps.signal])
    : AbortSignal.timeout(DISCOVERY_TIMEOUT_MS);
  let response: Response;
  try {
    response = await transport(checked.value.url, {
      ...init,
      redirect: "manual",
      signal,
    });
  } catch {
    return { ok: false, code: "oauth_discovery_unreachable" };
  }
  if (response.status >= 300 && response.status < 400) {
    await response.body?.cancel().catch(() => undefined);
    return { ok: false, code: "oauth_redirect_blocked" };
  }
  if (!response.ok) {
    await response.body?.cancel().catch(() => undefined);
    return { ok: false, code: `http_${response.status}` };
  }
  const parsed: unknown = await response.json().catch(() => null);
  if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) {
    return { ok: false, code: "invalid_metadata" };
  }
  return {
    ok: true,
    status: response.status,
    json: parsed as Record<string, unknown>,
  };
}

function wellKnownUrls(baseUrl: string, suffix: string): string[] {
  const url = new URL(baseUrl);
  const path = url.pathname.replace(/\/+$/, "");
  if (path && path !== "/") {
    return [
      `${url.origin}/.well-known/${suffix}${path}`,
      `${url.origin}/.well-known/${suffix}`,
    ];
  }
  return [`${url.origin}/.well-known/${suffix}`];
}

function stringArray(raw: unknown): string[] | undefined {
  if (!Array.isArray(raw)) return undefined;
  const items = raw.filter(
    (entry): entry is string => typeof entry === "string" && entry.length > 0,
  );
  return items.length > 0 ? items : undefined;
}

async function fetchProtectedResource(
  serverUrl: string,
  allowPrivate: boolean,
  deps: DiscoveryDeps,
): Promise<{ issuer: string; scopesSupported?: string[] }> {
  const fallback = { issuer: new URL(serverUrl).origin };
  for (const candidate of wellKnownUrls(
    serverUrl,
    "oauth-protected-resource",
  )) {
    const res = await guardedJsonFetch(candidate, allowPrivate, deps, {
      headers: { accept: "application/json" },
    });
    if (!res.ok) continue;
    const servers = stringArray(res.json.authorization_servers);
    if (!servers) continue;
    const checked = await validateMcpUrl(servers[0], allowPrivate, deps.lookup);
    if (!checked.ok) continue;
    return {
      issuer: checked.value.url,
      scopesSupported: stringArray(res.json.scopes_supported),
    };
  }
  return fallback;
}

export async function discoverMcpOAuthMetadata(
  serverUrl: string,
  allowPrivate: boolean,
  deps: DiscoveryDeps = {},
): Promise<
  { ok: true; value: McpOAuthMetadata } | { ok: false; code: string }
> {
  const validServer = await validateMcpUrl(
    serverUrl,
    allowPrivate,
    deps.lookup,
  );
  if (!validServer.ok) return validServer;

  const resource = await fetchProtectedResource(
    validServer.value.url,
    allowPrivate,
    deps,
  );
  for (const candidate of wellKnownUrls(
    resource.issuer,
    "oauth-authorization-server",
  )) {
    const res = await guardedJsonFetch(candidate, allowPrivate, deps, {
      headers: { accept: "application/json" },
    });
    if (!res.ok) {
      if (res.code === "http_404") continue;
      return { ok: false, code: res.code };
    }
    const authUrl = await validateMcpUrl(
      res.json.authorization_endpoint,
      allowPrivate,
      deps.lookup,
    );
    if (!authUrl.ok)
      return { ok: false, code: "invalid_authorization_endpoint" };

    const tokenUrl = await validateMcpUrl(
      res.json.token_endpoint,
      allowPrivate,
      deps.lookup,
    );
    if (!tokenUrl.ok) return { ok: false, code: "invalid_token_endpoint" };

    const methods = stringArray(res.json.code_challenge_methods_supported);
    if (methods && !methods.includes("S256")) {
      return { ok: false, code: "pkce_s256_unsupported" };
    }

    let registrationEndpoint: string | undefined;
    if (res.json.registration_endpoint !== undefined) {
      const regUrl = await validateMcpUrl(
        res.json.registration_endpoint,
        allowPrivate,
        deps.lookup,
      );
      if (regUrl.ok) registrationEndpoint = regUrl.value.url;
    }

    return {
      ok: true,
      value: {
        issuer: resource.issuer,
        authorizationEndpoint: authUrl.value.url,
        tokenEndpoint: tokenUrl.value.url,
        ...(registrationEndpoint ? { registrationEndpoint } : {}),
        scopesSupported:
          resource.scopesSupported ?? stringArray(res.json.scopes_supported),
      },
    };
  }
  return { ok: false, code: "oauth_metadata_not_found" };
}

export async function resolveOrRegisterMcpClient(
  db: DatabaseSync,
  name: string,
  metadata: McpOAuthMetadata,
  redirectUri: string,
  allowPrivate: boolean,
  options: DiscoveryDeps & { clientId?: string; now?: number } = {},
): Promise<{ ok: true; clientId: string } | { ok: false; code: string }> {
  const provider = mcpProviderKey(name);
  const now = options.now ?? Date.now();
  if (options.clientId?.trim()) {
    const saved = saveOAuthClientId(db, provider, options.clientId.trim(), now);
    return { ok: true, clientId: saved.clientId! };
  }
  const existing = readOrCreateOAuthHostIdentity(db, provider, now);
  if (existing.clientId) return { ok: true, clientId: existing.clientId };

  if (!metadata.registrationEndpoint) {
    return { ok: false, code: "client_id_required" };
  }
  if (!allowPrivate) {
    const checked = await checkPublicUrl(
      metadata.registrationEndpoint,
      options.lookup,
    );
    if (!checked.ok) return { ok: false, code: checked.code };
  }

  const res = await guardedJsonFetch(
    metadata.registrationEndpoint,
    allowPrivate,
    options,
    {
      method: "POST",
      headers: {
        "content-type": "application/json",
        accept: "application/json",
      },
      body: JSON.stringify({
        client_name: "Open Bot",
        redirect_uris: [redirectUri],
        grant_types: ["authorization_code", "refresh_token"],
        response_types: ["code"],
        token_endpoint_auth_method: "none",
      }),
    },
  );
  if (!res.ok) return { ok: false, code: "client_registration_failed" };
  const clientId =
    typeof res.json.client_id === "string" ? res.json.client_id.trim() : "";
  if (!clientId) return { ok: false, code: "client_registration_failed" };
  saveOAuthClientId(db, provider, clientId, now);
  return { ok: true, clientId };
}
