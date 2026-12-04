import assert from "node:assert/strict";
import { createPublicKey, generateKeyPairSync, verify } from "node:crypto";
import test from "node:test";
import { buildVapidAuthorization } from "./vapid-authorization.ts";
import type { VapidKeys } from "./vapid-keys.ts";

function makeKeys(): VapidKeys {
  const { privateKey, publicKey } = generateKeyPairSync("ec", {
    namedCurve: "prime256v1",
  });
  const jwk = publicKey.export({ format: "jwk" });
  const point = Buffer.concat([
    Buffer.from([4]),
    Buffer.from(jwk.x ?? "", "base64url"),
    Buffer.from(jwk.y ?? "", "base64url"),
  ]);
  return { privateKey, publicKey: point.toString("base64url") };
}

test("the header carries an ES256 JWT that verifies against the public key", () => {
  const keys = makeKeys();
  const now = 1_700_000_000_000;
  const header = buildVapidAuthorization(
    keys,
    "https://fcm.googleapis.com/fcm/send/abc?x=1",
    now,
  );
  const match = /^vapid t=([^,]+), k=(.+)$/.exec(header);
  assert.ok(match);
  const [, token, k] = match;
  assert.equal(k, keys.publicKey);

  const [h, c, s] = token.split(".");
  assert.deepEqual(JSON.parse(Buffer.from(h, "base64url").toString()), {
    typ: "JWT",
    alg: "ES256",
  });
  assert.deepEqual(JSON.parse(Buffer.from(c, "base64url").toString()), {
    aud: "https://fcm.googleapis.com",
    exp: 1_700_000_000 + 12 * 3600,
    sub: "https://github.com/tiagovilasboas/openbot",
  });

  const signature = Buffer.from(s, "base64url");
  assert.equal(signature.length, 64);
  const publicKey = createPublicKey({
    key: {
      kty: "EC",
      crv: "P-256",
      x: Buffer.from(k, "base64url").subarray(1, 33).toString("base64url"),
      y: Buffer.from(k, "base64url").subarray(33).toString("base64url"),
    },
    format: "jwk",
  });
  const ok = verify(
    "sha256",
    Buffer.from(`${h}.${c}`),
    { key: publicKey, dsaEncoding: "ieee-p1363" },
    signature,
  );
  assert.equal(ok, true);
});
