import type { Clock } from "../core/index.ts";
import { supportedAlg, verifyJwsWithJwks } from "./jwks-verify.ts";
import type { HttpClient } from "./oauth-provider.ts";

/** Validates an OpenAI SIWC OIDC ID token (JWS signature + required claims). */

export { CHATGPT_JWKS_URL, clearJwksCache } from "./jwks-verify.ts";
export const CHATGPT_ISSUER = "https://auth.openai.com";

const CLOCK_SKEW_SECONDS = 60;
const BASE64URL_RE = /^[A-Za-z0-9_-]+$/;

export type VerifyIdTokenInput = {
  token: string;
  http: HttpClient;
  clock: Clock;
  expectedClientId: string;
  expectedNonce?: string;
};

export type VerifyIdTokenResult =
  | { ok: true; claims: Record<string, unknown> }
  | { ok: false; reason: "invalid_key" | "network" };

function decodeBase64Url(segment: string): Uint8Array<ArrayBuffer> | null {
  if (!segment || !BASE64URL_RE.test(segment)) return null;
  try {
    const base64 = segment.replace(/-/g, "+").replace(/_/g, "/");
    const padded = base64.padEnd(Math.ceil(base64.length / 4) * 4, "=");
    const binary = atob(padded);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
    return bytes;
  } catch {
    return null;
  }
}

function parseJsonObject(bytes: Uint8Array): Record<string, unknown> | null {
  try {
    const parsed: unknown = JSON.parse(new TextDecoder().decode(bytes));
    return typeof parsed === "object" &&
      parsed !== null &&
      !Array.isArray(parsed)
      ? (parsed as Record<string, unknown>)
      : null;
  } catch {
    return null;
  }
}

function validAudience(
  aud: unknown,
  expectedClientId: string,
  azp: unknown,
): boolean {
  if (typeof aud === "string") return aud === expectedClientId;
  if (!Array.isArray(aud) || aud.some((item) => typeof item !== "string")) {
    return false;
  }
  if (!aud.includes(expectedClientId)) return false;
  return aud.length > 1 && azp !== undefined ? azp === expectedClientId : true;
}

function validClaims(
  claims: Record<string, unknown>,
  nowSeconds: number,
  expectedClientId: string,
  expectedNonce?: string,
): boolean {
  if (claims.iss !== CHATGPT_ISSUER) return false;
  if (!validAudience(claims.aud, expectedClientId, claims.azp)) return false;
  if (
    typeof claims.exp !== "number" ||
    !Number.isFinite(claims.exp) ||
    claims.exp <= nowSeconds - CLOCK_SKEW_SECONDS
  ) {
    return false;
  }
  if (
    claims.nbf !== undefined &&
    (typeof claims.nbf !== "number" ||
      !Number.isFinite(claims.nbf) ||
      claims.nbf > nowSeconds + CLOCK_SKEW_SECONDS)
  ) {
    return false;
  }
  return expectedNonce === undefined || claims.nonce === expectedNonce;
}

export async function verifyChatgptIdToken({
  token,
  http,
  clock,
  expectedClientId,
  expectedNonce,
}: VerifyIdTokenInput): Promise<VerifyIdTokenResult> {
  const parts = token.split(".");
  if (parts.length !== 3) return { ok: false, reason: "invalid_key" };
  const [headerPart, payloadPart, signaturePart] = parts;
  const headerBytes = decodeBase64Url(headerPart);
  const payloadBytes = decodeBase64Url(payloadPart);
  const signature = decodeBase64Url(signaturePart);
  if (!headerBytes || !payloadBytes || !signature) {
    return { ok: false, reason: "invalid_key" };
  }

  const header = parseJsonObject(headerBytes);
  const claims = parseJsonObject(payloadBytes);
  const alg = header ? supportedAlg(header.alg) : null;
  if (!header || !claims || !alg || header.crit !== undefined) {
    return { ok: false, reason: "invalid_key" };
  }
  if (
    header.kid !== undefined &&
    (typeof header.kid !== "string" || !header.kid)
  ) {
    return { ok: false, reason: "invalid_key" };
  }

  const now = clock();
  const sigResult = await verifyJwsWithJwks({
    http,
    now,
    alg,
    kid: typeof header.kid === "string" ? header.kid : undefined,
    signature,
    signingInput: new TextEncoder().encode(`${headerPart}.${payloadPart}`),
  });
  if (!sigResult.ok) return sigResult;

  return validClaims(claims, now / 1000, expectedClientId, expectedNonce)
    ? { ok: true, claims }
    : { ok: false, reason: "invalid_key" };
}
