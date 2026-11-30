import type { HttpClient } from "./oauth-provider.ts";

/**
 * Fetches and caches OpenAI JWKS keys by `kid` and verifies JWS signatures
 * using WebCrypto (`RS256`, `ES256`, `PS256`).
 */

export const CHATGPT_JWKS_URL = "https://auth.openai.com/.well-known/jwks.json";

const JWKS_TIMEOUT_MS = 15_000;
const JWKS_CACHE_TTL_MS = 5 * 60_000;
const MAX_CACHED_KEYS = 64;

export type SupportedAlg = "RS256" | "ES256" | "PS256";
type CachedEntry = {
  jwk: JsonWebKey;
  expiresAt: number;
  keys: Partial<Record<SupportedAlg, CryptoKey>>;
};

let jwksCache = new WeakMap<HttpClient, Map<string, CachedEntry>>();

export function clearJwksCache(): void {
  jwksCache = new WeakMap<HttpClient, Map<string, CachedEntry>>();
}

export function supportedAlg(value: unknown): SupportedAlg | null {
  return value === "RS256" || value === "ES256" || value === "PS256"
    ? value
    : null;
}

function jwkMatchesAlg(jwk: JsonWebKey, alg: SupportedAlg): boolean {
  if (jwk.use !== undefined && jwk.use !== "sig") return false;
  if (Array.isArray(jwk.key_ops) && !jwk.key_ops.includes("verify"))
    return false;
  if (jwk.alg !== undefined && jwk.alg !== alg) return false;
  if (alg === "ES256") {
    return (
      jwk.kty === "EC" &&
      jwk.crv === "P-256" &&
      typeof jwk.x === "string" &&
      typeof jwk.y === "string"
    );
  }
  return (
    jwk.kty === "RSA" && typeof jwk.n === "string" && typeof jwk.e === "string"
  );
}

function publicJwkFor(jwk: JsonWebKey): JsonWebKey {
  const base: JsonWebKey = {
    kty: jwk.kty,
    ...(jwk.use ? { use: jwk.use } : {}),
    ...(jwk.key_ops ? { key_ops: jwk.key_ops } : {}),
    ...(jwk.alg ? { alg: jwk.alg } : {}),
  };
  return jwk.kty === "EC"
    ? { ...base, crv: jwk.crv, x: jwk.x, y: jwk.y }
    : { ...base, n: jwk.n, e: jwk.e };
}

function algorithmFor(alg: SupportedAlg): {
  importParams: RsaHashedImportParams | EcKeyImportParams;
  verifyParams: AlgorithmIdentifier | RsaPssParams | EcdsaParams;
} {
  if (alg === "ES256") {
    return {
      importParams: { name: "ECDSA", namedCurve: "P-256" },
      verifyParams: { name: "ECDSA", hash: "SHA-256" },
    };
  }
  if (alg === "PS256") {
    return {
      importParams: { name: "RSA-PSS", hash: "SHA-256" },
      verifyParams: { name: "RSA-PSS", saltLength: 32 },
    };
  }
  return {
    importParams: { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" },
    verifyParams: { name: "RSASSA-PKCS1-v1_5" },
  };
}

async function verifyWithJwk(
  jwk: JsonWebKey,
  alg: SupportedAlg,
  signature: Uint8Array<ArrayBuffer>,
  signingInput: Uint8Array<ArrayBuffer>,
  cached?: CachedEntry,
): Promise<boolean> {
  if (!jwkMatchesAlg(jwk, alg)) return false;
  const { importParams, verifyParams } = algorithmFor(alg);
  try {
    const key =
      cached?.keys[alg] ??
      (await globalThis.crypto.subtle.importKey(
        "jwk",
        publicJwkFor(jwk),
        importParams,
        false,
        ["verify"],
      ));
    if (cached) cached.keys[alg] = key;
    return await globalThis.crypto.subtle.verify(
      verifyParams,
      key,
      signature,
      signingInput,
    );
  } catch {
    return false;
  }
}

async function fetchJwks(
  http: HttpClient,
): Promise<
  | { ok: true; keys: JsonWebKey[] }
  | { ok: false; reason: "invalid_key" | "network" }
> {
  let response: Response;
  try {
    response = await http(CHATGPT_JWKS_URL, {
      method: "GET",
      headers: { accept: "application/json" },
      redirect: "error",
      signal: AbortSignal.timeout(JWKS_TIMEOUT_MS),
    });
  } catch {
    return { ok: false, reason: "network" };
  }
  if (!response.ok) return { ok: false, reason: "network" };
  const body: unknown = await response.json().catch(() => null);
  const rawKeys = (body as { keys?: unknown } | null)?.keys;
  if (typeof body !== "object" || body === null || !Array.isArray(rawKeys)) {
    return { ok: false, reason: "invalid_key" };
  }
  const keys = rawKeys.filter(
    (item): item is JsonWebKey =>
      typeof item === "object" && item !== null && !Array.isArray(item),
  );
  return { ok: true, keys };
}

function cacheJwksEntries(
  http: HttpClient,
  keys: JsonWebKey[],
  now: number,
): Map<string, CachedEntry> {
  let cache = jwksCache.get(http);
  if (!cache) {
    cache = new Map<string, CachedEntry>();
    jwksCache.set(http, cache);
  }
  const expiresAt = now + JWKS_CACHE_TTL_MS;
  for (const jwk of keys) {
    const kid = (jwk as { kid?: unknown }).kid;
    if (typeof kid !== "string" || !kid) continue;
    if (jwk.use !== undefined && jwk.use !== "sig") continue;
    if (jwk.kty !== "RSA" && jwk.kty !== "EC") continue;
    if (!cache.has(kid) && cache.size >= MAX_CACHED_KEYS) {
      const oldest = cache.keys().next().value;
      if (oldest !== undefined) cache.delete(oldest);
    }
    cache.set(kid, { jwk, expiresAt, keys: {} });
  }
  return cache;
}

export async function verifyJwsWithJwks(params: {
  http: HttpClient;
  now: number;
  alg: SupportedAlg;
  kid?: string;
  signature: Uint8Array<ArrayBuffer>;
  signingInput: Uint8Array<ArrayBuffer>;
}): Promise<{ ok: true } | { ok: false; reason: "invalid_key" | "network" }> {
  const { http, now, alg, kid, signature, signingInput } = params;
  if (kid) {
    let cache = jwksCache.get(http);
    let entry = cache?.get(kid);
    if (!entry || entry.expiresAt <= now) {
      const fetched = await fetchJwks(http);
      if (!fetched.ok) return fetched;
      cache = cacheJwksEntries(http, fetched.keys, now);
      entry = cache.get(kid);
    }
    const ok = entry
      ? await verifyWithJwk(entry.jwk, alg, signature, signingInput, entry)
      : false;
    return ok ? { ok: true } : { ok: false, reason: "invalid_key" };
  }
  const fetched = await fetchJwks(http);
  if (!fetched.ok) return fetched;
  for (const jwk of fetched.keys) {
    if (await verifyWithJwk(jwk, alg, signature, signingInput)) {
      return { ok: true };
    }
  }
  return { ok: false, reason: "invalid_key" };
}
