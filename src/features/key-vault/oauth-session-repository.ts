import { randomUUID } from "node:crypto";
import type { DatabaseSync } from "node:sqlite";
import { openKey, sealKey } from "./vault-crypto.ts";
import { validateOrigin } from "./vault-validation.ts";

export const OAUTH_SESSION_AAD_PREFIX = "openbot-oauth-session:v1";
export const MAX_OAUTH_SESSION_BYTES = 16 * 1024;

export type OAuthSessionSecret = {
  accessToken: string;
  refreshToken?: string;
  expiresAt: number | null;
  clientId?: string;
  hostId?: string;
  accountLabel?: string | null;
  needsReauth?: boolean;
};
export type OAuthSessionRecord = {
  session: OAuthSessionSecret;
  updatedAt: number;
};
export type OAuthSessionSummary = {
  provider: string;
  origin: string;
  updatedAt: number;
  expiresAt: number | null;
  needsReauth: boolean;
  accountLabel: string | null;
};
export type OAuthSessionInput = {
  provider: string;
  origin: string;
  session: OAuthSessionSecret;
};
export type OAuthClientIdentity = {
  provider: string;
  hostId: string;
  clientId: string | null;
  updatedAt: number;
};

type SessionRow = {
  provider: string;
  origin: string;
  iv: Uint8Array;
  tag: Uint8Array;
  ciphertext: Uint8Array;
  expires_at: number | null;
  needs_reauth: number;
  account_label: string | null;
  updated_at: number;
};
type IdentityRow = {
  provider: string;
  host_id: string;
  client_id: string | null;
  updated_at: number;
};

const mutationListeners = new Set<(provider: string) => void>();
export function onOAuthSessionMutated(
  listener: (provider: string) => void,
): () => void {
  mutationListeners.add(listener);
  return () => mutationListeners.delete(listener);
}
const notifyMutated = (provider: string) =>
  mutationListeners.forEach((fn) => fn(provider));

function requireProvider(provider: string): string {
  const trimmed = provider.trim();
  if (!trimmed || /[\p{Cc}\s]/u.test(trimmed))
    throw new Error("invalid_provider");
  return trimmed;
}

const finiteOrNull = (v: unknown) =>
  typeof v === "number" && Number.isFinite(v) ? v : null;
const nonEmpty = (v: unknown) => (typeof v === "string" && v ? v : undefined);

function normalizeSecret(
  raw: Record<string, unknown>,
): OAuthSessionSecret | undefined {
  const accessToken = nonEmpty(raw.accessToken);
  if (!accessToken) return undefined;
  const [rt, cid, hid] = [
    nonEmpty(raw.refreshToken),
    nonEmpty(raw.clientId),
    nonEmpty(raw.hostId),
  ];
  return {
    accessToken,
    ...(rt ? { refreshToken: rt } : {}),
    expiresAt: finiteOrNull(raw.expiresAt),
    ...(cid ? { clientId: cid } : {}),
    ...(hid ? { hostId: hid } : {}),
    accountLabel:
      typeof raw.accountLabel === "string" ? raw.accountLabel : null,
    needsReauth: raw.needsReauth === true,
  };
}

function parseSessionSecret(plaintext: string): OAuthSessionSecret | undefined {
  try {
    const parsed: unknown = JSON.parse(plaintext);
    if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed))
      return undefined;
    return normalizeSecret(parsed as Record<string, unknown>);
  } catch {
    return undefined;
  }
}

const toIdentity = (r: IdentityRow): OAuthClientIdentity => ({
  provider: r.provider,
  hostId: r.host_id,
  clientId: r.client_id ?? null,
  updatedAt: r.updated_at,
});

function prepareSealed(
  masterKey: Buffer,
  input: OAuthSessionInput,
  now: number,
) {
  const provider = requireProvider(input.provider);
  const origin = validateOrigin(input.origin);
  if (!origin.ok) throw new Error(origin.code);
  const payload = normalizeSecret(input.session as Record<string, unknown>);
  if (!payload) throw new Error("invalid_access_token");
  const serialized = JSON.stringify(payload);
  if (Buffer.byteLength(serialized, "utf8") > MAX_OAUTH_SESSION_BYTES) {
    throw new Error("oauth_session_too_large");
  }
  const s = sealKey(
    masterKey,
    provider,
    origin.value,
    serialized,
    OAUTH_SESSION_AAD_PREFIX,
  );
  const [accountLabel, needsReauth] = [
    payload.accountLabel ?? null,
    payload.needsReauth === true,
  ];
  const summary: OAuthSessionSummary = {
    provider,
    origin: origin.value,
    updatedAt: now,
    expiresAt: payload.expiresAt,
    needsReauth,
    accountLabel,
  };
  const cols = [
    origin.value,
    s.iv,
    s.tag,
    s.ciphertext,
    payload.expiresAt,
    needsReauth ? 1 : 0,
    accountLabel,
    now,
  ] as const;
  return { provider, summary, cols };
}

export function saveOAuthSession(
  db: DatabaseSync,
  masterKey: Buffer,
  input: OAuthSessionInput,
  now = Date.now(),
): OAuthSessionSummary {
  const p = prepareSealed(masterKey, input, now);
  const sql =
    "INSERT INTO oauth_sessions (provider, origin, iv, tag, ciphertext, expires_at, needs_reauth, account_label, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?) ON CONFLICT(provider) DO UPDATE SET origin=excluded.origin, iv=excluded.iv, tag=excluded.tag, ciphertext=excluded.ciphertext, expires_at=excluded.expires_at, needs_reauth=excluded.needs_reauth, account_label=excluded.account_label, updated_at=excluded.updated_at";
  db.prepare(sql).run(p.provider, ...p.cols);
  notifyMutated(p.provider);
  return p.summary;
}

export function updateOAuthSessionIfUnchanged(
  db: DatabaseSync,
  masterKey: Buffer,
  input: OAuthSessionInput,
  expectedUpdatedAt: number,
  now = Date.now(),
): boolean {
  const p = prepareSealed(masterKey, input, now);
  const sql =
    "UPDATE oauth_sessions SET origin=?, iv=?, tag=?, ciphertext=?, expires_at=?, needs_reauth=?, account_label=?, updated_at=? WHERE provider = ? AND updated_at = ?";
  return (
    Number(
      db.prepare(sql).run(...p.cols, p.provider, expectedUpdatedAt).changes,
    ) > 0
  );
}

export function readOAuthSessionRecord(
  db: DatabaseSync,
  masterKey: Buffer,
  provider: string,
  origin: string,
): OAuthSessionRecord | undefined {
  const requested = validateOrigin(origin);
  if (!requested.ok) return undefined;
  const row = db
    .prepare("SELECT * FROM oauth_sessions WHERE provider = ?")
    .get(provider) as SessionRow | undefined;
  if (!row || row.origin !== requested.value) return undefined;
  const sealed = {
    iv: Buffer.from(row.iv),
    tag: Buffer.from(row.tag),
    ciphertext: Buffer.from(row.ciphertext),
  };
  const plaintext = openKey(
    masterKey,
    row.provider,
    row.origin,
    sealed,
    OAUTH_SESSION_AAD_PREFIX,
  );
  const parsed = plaintext ? parseSessionSecret(plaintext) : undefined;
  if (!parsed) return undefined;
  return {
    session: {
      ...parsed,
      needsReauth: Boolean(row.needs_reauth) || Boolean(parsed.needsReauth),
      accountLabel: row.account_label ?? parsed.accountLabel ?? null,
      expiresAt: parsed.expiresAt ?? row.expires_at ?? null,
    },
    updatedAt: row.updated_at,
  };
}

export const readOAuthSession = (
  db: DatabaseSync,
  mk: Buffer,
  provider: string,
  origin: string,
) => readOAuthSessionRecord(db, mk, provider, origin)?.session;

// Never selects iv, tag, or ciphertext.
export function listOAuthSessionSummaries(
  db: DatabaseSync,
): OAuthSessionSummary[] {
  const sql =
    "SELECT provider, origin, expires_at, needs_reauth, account_label, updated_at FROM oauth_sessions ORDER BY provider";
  return (
    db.prepare(sql).all() as Omit<SessionRow, "iv" | "tag" | "ciphertext">[]
  ).map((r) => ({
    provider: r.provider,
    origin: r.origin,
    updatedAt: r.updated_at,
    expiresAt: r.expires_at ?? null,
    needsReauth: Boolean(r.needs_reauth),
    accountLabel: r.account_label ?? null,
  }));
}

export function deleteOAuthSession(db: DatabaseSync, provider: string): void {
  db.prepare("DELETE FROM oauth_sessions WHERE provider = ?").run(provider);
  notifyMutated(provider);
}

export function markOAuthSessionNeedsReauth(
  db: DatabaseSync,
  provider: string,
  now = Date.now(),
): void {
  db.prepare(
    "UPDATE oauth_sessions SET needs_reauth = 1, updated_at = ? WHERE provider = ?",
  ).run(now, provider);
}

export function markOAuthSessionNeedsReauthIfUnchanged(
  db: DatabaseSync,
  provider: string,
  expectedUpdatedAt: number,
  now = Date.now(),
): boolean {
  const sql =
    "UPDATE oauth_sessions SET needs_reauth = 1, updated_at = ? WHERE provider = ? AND updated_at = ?";
  return (
    Number(db.prepare(sql).run(now, provider, expectedUpdatedAt).changes) > 0
  );
}

export function readOrCreateOAuthHostIdentity(
  db: DatabaseSync,
  provider: string,
  now = Date.now(),
): OAuthClientIdentity {
  const p = requireProvider(provider);
  const existing = db
    .prepare("SELECT * FROM oauth_client_identities WHERE provider = ?")
    .get(p) as IdentityRow | undefined;
  if (existing) return toIdentity(existing);
  const ins =
    "INSERT INTO oauth_client_identities (provider, host_id, client_id, updated_at) VALUES (?, ?, NULL, ?) ON CONFLICT(provider) DO NOTHING";
  db.prepare(ins).run(p, randomUUID(), now);
  return toIdentity(
    db
      .prepare("SELECT * FROM oauth_client_identities WHERE provider = ?")
      .get(p) as IdentityRow,
  );
}

export function saveOAuthClientId(
  db: DatabaseSync,
  provider: string,
  clientId: string,
  now = Date.now(),
): OAuthClientIdentity {
  const p = requireProvider(provider);
  const trimmed = clientId.trim();
  if (!trimmed) throw new Error("invalid_client_id");
  const current = readOrCreateOAuthHostIdentity(db, p, now);
  db.prepare(
    "UPDATE oauth_client_identities SET client_id = ?, updated_at = ? WHERE provider = ?",
  ).run(trimmed, now, p);
  return { ...current, clientId: trimmed, updatedAt: now };
}
