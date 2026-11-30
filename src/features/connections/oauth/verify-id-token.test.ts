import assert from "node:assert/strict";
import { test } from "node:test";
import type { HttpClient } from "./oauth-provider.ts";
import {
  CHATGPT_ISSUER,
  CHATGPT_JWKS_URL,
  clearJwksCache,
  verifyChatgptIdToken,
} from "./verify-id-token.ts";

const NOW = 1_700_000_000_000;
const NOW_SEC = Math.floor(NOW / 1000);
const CLIENT_ID = "oaiapp_test_client";

type TestAlg = "RS256" | "ES256" | "PS256";

async function generateSigningFixture(alg: TestAlg, kid = `kid-${alg}`) {
  const genAlg =
    alg === "ES256"
      ? { name: "ECDSA", namedCurve: "P-256" }
      : alg === "PS256"
        ? {
            name: "RSA-PSS",
            modulusLength: 2048,
            publicExponent: new Uint8Array([1, 0, 1]),
            hash: "SHA-256",
          }
        : {
            name: "RSASSA-PKCS1-v1_5",
            modulusLength: 2048,
            publicExponent: new Uint8Array([1, 0, 1]),
            hash: "SHA-256",
          };
  const pair = (await crypto.subtle.generateKey(genAlg, true, [
    "sign",
    "verify",
  ])) as CryptoKeyPair;
  const publicJwk = (await crypto.subtle.exportKey(
    "jwk",
    pair.publicKey,
  )) as JsonWebKey & { kid?: string };
  publicJwk.kid = kid;
  publicJwk.use = "sig";
  publicJwk.alg = alg;

  const signJwt = async (
    claims: Record<string, unknown>,
    headerOverrides: Record<string, unknown> = {},
  ) => {
    const header = { alg, typ: "JWT", kid, ...headerOverrides };
    const encode = (obj: unknown) =>
      Buffer.from(JSON.stringify(obj)).toString("base64url");
    const signingInput = `${encode(header)}.${encode(claims)}`;
    const signParams =
      alg === "ES256"
        ? { name: "ECDSA", hash: "SHA-256" }
        : alg === "PS256"
          ? { name: "RSA-PSS", saltLength: 32 }
          : { name: "RSASSA-PKCS1-v1_5" };
    const sig = await crypto.subtle.sign(
      signParams,
      pair.privateKey,
      new TextEncoder().encode(signingInput),
    );
    return `${signingInput}.${Buffer.from(sig).toString("base64url")}`;
  };

  return { pair, publicJwk, signJwt };
}

function baseClaims(overrides: Record<string, unknown> = {}) {
  return {
    iss: CHATGPT_ISSUER,
    aud: CLIENT_ID,
    exp: NOW_SEC + 300,
    nonce: "nonce-1",
    email: "user@example.com",
    ...overrides,
  };
}

test("verifies RS256, ES256, and PS256 tokens and caches JWKS by kid", async () => {
  clearJwksCache();
  for (const alg of ["RS256", "ES256", "PS256"] as const) {
    const fixture = await generateSigningFixture(alg);
    let jwksCalls = 0;
    const seenInits: RequestInit[] = [];
    const http: HttpClient = async (url, init) => {
      assert.equal(url, CHATGPT_JWKS_URL);
      seenInits.push(init);
      jwksCalls += 1;
      return Response.json({ keys: [fixture.publicJwk] });
    };
    const token = await fixture.signJwt(baseClaims());
    const first = await verifyChatgptIdToken({
      token,
      http,
      clock: () => NOW,
      expectedClientId: CLIENT_ID,
      expectedNonce: "nonce-1",
    });
    assert.equal(first.ok, true);
    if (first.ok) assert.equal(first.claims.email, "user@example.com");
    assert.equal(seenInits[0].redirect, "error");
    assert.ok(seenInits[0].signal instanceof AbortSignal);

    const second = await verifyChatgptIdToken({
      token,
      http,
      clock: () => NOW + 1_000,
      expectedClientId: CLIENT_ID,
      expectedNonce: "nonce-1",
    });
    assert.equal(second.ok, true);
    assert.equal(jwksCalls, 1);
  }
});

test("rejects alg=none, HS256, tampered signatures, crit header, and missing kid mismatch", async () => {
  const fixture = await generateSigningFixture("RS256", "k1");
  const other = await generateSigningFixture("RS256", "k1");
  const http: HttpClient = async () =>
    Response.json({ keys: [fixture.publicJwk] });

  const b64 = (obj: unknown) =>
    Buffer.from(JSON.stringify(obj)).toString("base64url");
  const noneJwt = `${b64({ alg: "none" })}.${b64(baseClaims())}.sig`;
  const hsJwt = `${b64({ alg: "HS256", kid: "k1" })}.${b64(baseClaims())}.sig`;
  const critJwt = await fixture.signJwt(baseClaims(), { crit: ["exp"] });
  const wrongKeyJwt = await other.signJwt(baseClaims());
  const validJwt = await fixture.signJwt(baseClaims());
  const parts = validJwt.split(".");
  const tamperedJwt = `${parts[0]}.${b64(baseClaims({ email: "evil@x.com" }))}.${parts[2]}`;

  for (const token of [
    noneJwt,
    hsJwt,
    critJwt,
    wrongKeyJwt,
    tamperedJwt,
    "not.a.jwt!",
  ]) {
    const res = await verifyChatgptIdToken({
      token,
      http,
      clock: () => NOW,
      expectedClientId: CLIENT_ID,
      expectedNonce: "nonce-1",
    });
    assert.deepEqual(res, { ok: false, reason: "invalid_key" });
  }
});

test("enforces iss, aud, exp with 60s skew, and nonce claims", async () => {
  const fixture = await generateSigningFixture("ES256", "ec-1");
  const http: HttpClient = async () =>
    Response.json({ keys: [fixture.publicJwk] });

  const validArrayAud = await fixture.signJwt(
    baseClaims({ aud: ["other", CLIENT_ID], exp: NOW_SEC - 30 }),
  );
  const ok = await verifyChatgptIdToken({
    token: validArrayAud,
    http,
    clock: () => NOW,
    expectedClientId: CLIENT_ID,
    expectedNonce: "nonce-1",
  });
  assert.equal(ok.ok, true);

  for (const badClaims of [
    baseClaims({ iss: "https://evil.example" }),
    baseClaims({ aud: "oaiapp_other" }),
    baseClaims({ aud: ["oaiapp_other"] }),
    baseClaims({ aud: ["other", CLIENT_ID], azp: "oaiapp_other" }),
    baseClaims({ exp: NOW_SEC - 61 }),
    baseClaims({ exp: "9999999999" }),
    baseClaims({ nonce: "wrong-nonce" }),
  ]) {
    const token = await fixture.signJwt(badClaims);
    const res = await verifyChatgptIdToken({
      token,
      http,
      clock: () => NOW,
      expectedClientId: CLIENT_ID,
      expectedNonce: "nonce-1",
    });
    assert.deepEqual(res, { ok: false, reason: "invalid_key" });
  }
});

test("maps JWKS fetch errors to network and malformed JWKS to invalid_key", async () => {
  const fixture = await generateSigningFixture("RS256", "k-net");
  const token = await fixture.signJwt(baseClaims());

  const downHttp: HttpClient = async () =>
    new Response("down", { status: 503 });
  assert.deepEqual(
    await verifyChatgptIdToken({
      token,
      http: downHttp,
      clock: () => NOW,
      expectedClientId: CLIENT_ID,
    }),
    { ok: false, reason: "network" },
  );

  const badJwksHttp: HttpClient = async () => Response.json({ invalid: true });
  assert.deepEqual(
    await verifyChatgptIdToken({
      token,
      http: badJwksHttp,
      clock: () => NOW,
      expectedClientId: CLIENT_ID,
    }),
    { ok: false, reason: "invalid_key" },
  );
});
