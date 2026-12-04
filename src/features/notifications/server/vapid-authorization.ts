import { sign } from "node:crypto";
import type { VapidKeys } from "./vapid-keys.ts";

const TOKEN_LIFETIME_SECONDS = 12 * 60 * 60;
const SUBJECT = "https://github.com/tiagovilasboas/openbot";

function encode(value: object): string {
  return Buffer.from(JSON.stringify(value)).toString("base64url");
}

/** `vapid t=<ES256 JWT>, k=<public key>` for a push-service endpoint. */
export function buildVapidAuthorization(
  keys: VapidKeys,
  endpoint: string,
  now: number = Date.now(),
): string {
  const input = `${encode({ typ: "JWT", alg: "ES256" })}.${encode({
    aud: new URL(endpoint).origin,
    exp: Math.floor(now / 1000) + TOKEN_LIFETIME_SECONDS,
    sub: SUBJECT,
  })}`;
  const signature = sign("sha256", Buffer.from(input), {
    key: keys.privateKey,
    dsaEncoding: "ieee-p1363",
  });
  return `vapid t=${input}.${signature.toString("base64url")}, k=${keys.publicKey}`;
}
