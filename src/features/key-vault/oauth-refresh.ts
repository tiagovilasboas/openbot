import type { DatabaseSync } from "node:sqlite";
import {
  markOAuthSessionNeedsReauthIfUnchanged,
  onOAuthSessionMutated,
  readOAuthSessionRecord,
  updateOAuthSessionIfUnchanged,
  type OAuthSessionSecret,
} from "./oauth-session-repository.ts";
import { validateOrigin } from "./vault-validation.ts";

const REFRESH_SKEW_MS = 60_000;
const REFRESH_TIMEOUT_MS = 15_000;

export const OAUTH_REFRESH_ENDPOINTS: Readonly<Record<string, string>> = {
  chatgpt: "https://auth.openai.com/api/accounts/oauth/token",
};

export type OAuthRefreshFailureReason =
  | "missing_session"
  | "reauth_required"
  | "unsupported_provider"
  | "refresh_failed"
  | "vault_unavailable";

export type OAuthRefreshResult =
  | { ok: true; accessToken: string; refreshed: boolean }
  | { ok: false; reason: OAuthRefreshFailureReason };

export type OAuthRefreshOptions = {
  fetchImpl?: typeof fetch;
  now?: () => number;
  forceRefresh?: boolean;
};

type InFlightRefresh = {
  promise: Promise<OAuthRefreshResult>;
  controller: AbortController;
};
type SessionRef = {
  db: DatabaseSync;
  masterKey: Buffer;
  provider: string;
  origin: string;
  sessionUpdatedAt: number;
};
type RefreshContext = SessionRef & {
  session: OAuthSessionSecret;
  refreshToken: string;
  endpoint: string;
  fetchImpl: typeof fetch;
  nowFn: () => number;
  signal: AbortSignal;
};

const inFlightRefreshes = new Map<string, InFlightRefresh>();

function abortFlightKey(key: string): void {
  const entry = inFlightRefreshes.get(key);
  if (!entry) return;
  inFlightRefreshes.delete(key);
  entry.controller.abort();
}

/** Cancels any in-flight refresh entries for `provider` (or one `origin`). */
export function cancelInFlightRefresh(provider: string, origin?: string): void {
  if (origin !== undefined) {
    const validated = validateOrigin(origin);
    if (validated.ok) return abortFlightKey(`${provider}|${validated.value}`);
  }
  const prefix = `${provider}|`;
  for (const key of [...inFlightRefreshes.keys()]) {
    if (key.startsWith(prefix)) abortFlightKey(key);
  }
}

onOAuthSessionMutated((provider) => cancelInFlightRefresh(provider));

const needsRefresh = (expiresAt: number | null, now: number) =>
  expiresAt !== null && now >= expiresAt - REFRESH_SKEW_MS;
const isTransientOAuthError = (code: unknown) =>
  code === "temporarily_unavailable" || code === "server_error";

function readStoredClientId(
  db: DatabaseSync,
  provider: string,
): string | undefined {
  const row = db
    .prepare("SELECT client_id FROM oauth_client_identities WHERE provider = ?")
    .get(provider) as { client_id: string | null } | undefined;
  return row?.client_id ?? undefined;
}

async function readErrorCode(response: Response): Promise<string | undefined> {
  try {
    const parsed = (await response.json()) as { error?: unknown };
    return typeof parsed.error === "string" ? parsed.error : undefined;
  } catch {
    return undefined;
  }
}

function resolveConcurrent({
  db,
  masterKey,
  provider,
  origin,
  sessionUpdatedAt,
}: SessionRef): OAuthRefreshResult {
  const current = readOAuthSessionRecord(db, masterKey, provider, origin);
  if (!current) return { ok: false, reason: "missing_session" };
  if (current.session.needsReauth)
    return { ok: false, reason: "reauth_required" };
  if (current.updatedAt !== sessionUpdatedAt) {
    return {
      ok: true,
      accessToken: current.session.accessToken,
      refreshed: false,
    };
  }
  return { ok: false, reason: "refresh_failed" };
}

function markReauthOrResolve(ref: SessionRef, now: number): OAuthRefreshResult {
  const marked = markOAuthSessionNeedsReauthIfUnchanged(
    ref.db,
    ref.provider,
    ref.sessionUpdatedAt,
    now,
  );
  return marked
    ? { ok: false, reason: "reauth_required" }
    : resolveConcurrent(ref);
}

async function postRefreshRequest(
  ctx: RefreshContext,
): Promise<Response | null> {
  const params = new URLSearchParams({
    grant_type: "refresh_token",
    refresh_token: ctx.refreshToken,
  });
  const clientId =
    ctx.session.clientId ?? readStoredClientId(ctx.db, ctx.provider);
  if (clientId) params.set("client_id", clientId);
  try {
    return await ctx.fetchImpl(ctx.endpoint, {
      method: "POST",
      headers: {
        "content-type": "application/x-www-form-urlencoded",
        accept: "application/json",
      },
      body: params.toString(),
      redirect: "error",
      signal: AbortSignal.any([
        AbortSignal.timeout(REFRESH_TIMEOUT_MS),
        ctx.signal,
      ]),
    });
  } catch {
    return null;
  }
}

async function parseTokenResponse(response: Response) {
  const payload: unknown = await response.json().catch(() => null);
  if (typeof payload !== "object" || payload === null || Array.isArray(payload))
    return null;
  const obj = payload as Record<string, unknown>;
  if (typeof obj.access_token !== "string" || !obj.access_token) return null;
  return {
    accessToken: obj.access_token,
    refreshToken:
      typeof obj.refresh_token === "string" && obj.refresh_token
        ? obj.refresh_token
        : undefined,
    expiresIn:
      typeof obj.expires_in === "number" &&
      Number.isFinite(obj.expires_in) &&
      obj.expires_in > 0
        ? obj.expires_in
        : undefined,
  };
}

async function performRefresh(
  ctx: RefreshContext,
): Promise<OAuthRefreshResult> {
  const response = await postRefreshRequest(ctx);
  if (!response) {
    return ctx.signal.aborted
      ? resolveConcurrent(ctx)
      : { ok: false, reason: "refresh_failed" };
  }
  if (ctx.signal.aborted) return resolveConcurrent(ctx);

  const writeNow = ctx.nowFn();
  if (response.status === 400 || response.status === 401) {
    if (
      response.status === 400 &&
      isTransientOAuthError(await readErrorCode(response))
    ) {
      return { ok: false, reason: "refresh_failed" };
    }
    return markReauthOrResolve(ctx, writeNow);
  }
  if (!response.ok) return { ok: false, reason: "refresh_failed" };

  const token = await parseTokenResponse(response);
  if (!token) return { ok: false, reason: "refresh_failed" };

  const updated = updateOAuthSessionIfUnchanged(
    ctx.db,
    ctx.masterKey,
    {
      provider: ctx.provider,
      origin: ctx.origin,
      session: {
        ...ctx.session,
        accessToken: token.accessToken,
        refreshToken: token.refreshToken ?? ctx.refreshToken,
        expiresAt: token.expiresIn
          ? writeNow + Math.floor(token.expiresIn * 1000)
          : null,
        needsReauth: false,
      },
    },
    ctx.sessionUpdatedAt,
    writeNow,
  );
  return updated
    ? { ok: true, accessToken: token.accessToken, refreshed: true }
    : resolveConcurrent(ctx);
}

export async function resolveOAuthAccessToken(
  db: DatabaseSync,
  masterKey: Buffer,
  provider: string,
  origin: string,
  options: OAuthRefreshOptions = {},
): Promise<OAuthRefreshResult> {
  const validated = validateOrigin(origin);
  if (!validated.ok) return { ok: false, reason: "missing_session" };
  const canonicalOrigin = validated.value;
  const flightKey = `${provider}|${canonicalOrigin}`;

  const existing = inFlightRefreshes.get(flightKey);
  if (existing) return existing.promise;

  const nowFn = options.now ?? (() => Date.now());
  const now = nowFn();
  const record = readOAuthSessionRecord(
    db,
    masterKey,
    provider,
    canonicalOrigin,
  );
  if (!record) return { ok: false, reason: "missing_session" };
  const { session, updatedAt: sessionUpdatedAt } = record;
  if (session.needsReauth) return { ok: false, reason: "reauth_required" };
  if (!options.forceRefresh && !needsRefresh(session.expiresAt, now)) {
    return { ok: true, accessToken: session.accessToken, refreshed: false };
  }

  const ref: SessionRef = {
    db,
    masterKey,
    provider,
    origin: canonicalOrigin,
    sessionUpdatedAt,
  };
  if (!session.refreshToken) {
    const expired = session.expiresAt !== null && now >= session.expiresAt;
    return options.forceRefresh || expired
      ? markReauthOrResolve(ref, now)
      : { ok: true, accessToken: session.accessToken, refreshed: false };
  }
  if (!Object.hasOwn(OAUTH_REFRESH_ENDPOINTS, provider)) {
    return { ok: false, reason: "unsupported_provider" };
  }
  const controller = new AbortController();
  const entry: InFlightRefresh = {
    controller,
    promise: performRefresh({
      ...ref,
      session,
      refreshToken: session.refreshToken,
      endpoint: OAUTH_REFRESH_ENDPOINTS[provider],
      fetchImpl: options.fetchImpl ?? globalThis.fetch,
      nowFn,
      signal: controller.signal,
    }).finally(() => {
      if (inFlightRefreshes.get(flightKey) === entry)
        inFlightRefreshes.delete(flightKey);
    }),
  };
  inFlightRefreshes.set(flightKey, entry);
  return entry.promise;
}
