import assert from "node:assert/strict";
import { test } from "node:test";
import type {
  ConnectionId,
  OAuthClientIdentityStore,
  PendingAuth,
} from "../core/index.ts";
import {
  CHATGPT_AGENT_NAME_HINT,
  CHATGPT_AUTHORIZE_URL,
  CHATGPT_DYNAMIC_CLIENT_ID,
  CHATGPT_RESOURCE,
  CHATGPT_SIWC_SCOPE,
  CHATGPT_TOKEN_URL,
  chatgptSiwcOAuthProvider,
} from "./chatgpt-siwc-oauth.ts";
import type { HttpClient } from "./oauth-provider.ts";
import { CHATGPT_ISSUER, CHATGPT_JWKS_URL } from "./verify-id-token.ts";

const NOW = 1_700_000_000_000;
const EXP = Math.floor(NOW / 1000) + 300;
const detRand = (size: number) =>
  Uint8Array.from({ length: size }, (_, i) => (i + 1) & 0xff);
const enc = (v: unknown) =>
  Buffer.from(JSON.stringify(v)).toString("base64url");
const unsignedJwt = (c: Record<string, unknown>) =>
  `${enc({ alg: "RS256" })}.${enc(c)}.sig`;
const mkPending = (overrides: Partial<PendingAuth> = {}): PendingAuth => ({
  id: "chatgpt",
  verifier: "verifier-secret",
  redirectUri: "http://localhost:3000/?connect=chatgpt",
  nonce: "expected-nonce",
  clientId: CHATGPT_DYNAMIC_CLIENT_ID,
  createdAt: NOW,
  ...overrides,
});
type ExchangeExtra = {
  clientId?: string;
  clientIdentities?: OAuthClientIdentityStore;
};
const exchange = (
  http: HttpClient,
  pending = mkPending(),
  extra: ExchangeExtra = {},
) =>
  chatgptSiwcOAuthProvider.exchangeCode({
    id: "chatgpt",
    http,
    clock: () => NOW,
    code: "c1",
    pending,
    ...extra,
  });

function fakeIdentities(initial: string | null = null) {
  let clientId = initial;
  const savedCalls: Array<{ id: ConnectionId; clientId: string }> = [];
  const store: OAuthClientIdentityStore = {
    readOrCreateHostId: () => "host-uuid-99",
    saveClientId: (id, next) =>
      void ((clientId = next), savedCalls.push({ id, clientId: next })),
    readClientId: () => clientId,
  };
  return { store, savedCalls, getClientId: () => clientId };
}

async function createRsaFixture(kid = "siwc-test-1") {
  const gen = {
    name: "RSASSA-PKCS1-v1_5",
    modulusLength: 2048,
    publicExponent: new Uint8Array([1, 0, 1]),
    hash: "SHA-256",
  };
  const pair = (await crypto.subtle.generateKey(gen, true, [
    "sign",
    "verify",
  ])) as CryptoKeyPair;
  const jwk = (await crypto.subtle.exportKey(
    "jwk",
    pair.publicKey,
  )) as JsonWebKey & { kid?: string };
  Object.assign(jwk, { kid, use: "sig", alg: "RS256" });
  const signIdToken = async (claims: Record<string, unknown>) => {
    const input = `${enc({ alg: "RS256", typ: "JWT", kid })}.${enc(claims)}`;
    const sig = await crypto.subtle.sign(
      { name: "RSASSA-PKCS1-v1_5" },
      pair.privateKey,
      new TextEncoder().encode(input),
    );
    return `${input}.${Buffer.from(sig).toString("base64url")}`;
  };
  return { jwk, signIdToken };
}

test("buildAuthorizeUrl includes SIWC params and tracks dynamic vs saved clientId", () => {
  const build = (origin: string, savedId: string | null = null) =>
    chatgptSiwcOAuthProvider.buildAuthorizeUrl({
      id: "chatgpt",
      origin,
      state: "s1",
      challenge: "c1",
      random: detRand,
      clientIdentities: fakeIdentities(savedId).store,
    });
  const dyn = build("http://localhost:3000");
  assert.ok(dyn);
  assert.equal(dyn.clientId, CHATGPT_DYNAMIC_CLIENT_ID);
  assert.equal(dyn.redirectUri, "http://localhost:3000/?connect=chatgpt");
  assert.ok(dyn.nonce);
  const u = new URL(dyn.authorizeUrl);
  assert.equal(u.origin + u.pathname, CHATGPT_AUTHORIZE_URL);
  assert.equal(u.searchParams.get("client_id"), CHATGPT_DYNAMIC_CLIENT_ID);
  assert.equal(u.searchParams.get("agent_name_hint"), CHATGPT_AGENT_NAME_HINT);
  assert.equal(u.searchParams.get("ext_agent_host_id"), "host-uuid-99");
  assert.equal(u.searchParams.get("scope"), CHATGPT_SIWC_SCOPE);
  assert.equal(u.searchParams.get("resource"), CHATGPT_RESOURCE);
  assert.equal(u.searchParams.get("nonce"), dyn.nonce);

  const saved = build("http://127.0.0.1:3801", "oaiapp_saved_1");
  assert.equal(saved?.clientId, "oaiapp_saved_1");
  assert.equal(
    new URL(saved!.authorizeUrl).searchParams.get("client_id"),
    "oaiapp_saved_1",
  );
});

test("exchangeCode verifies id_token, prefers payload.client_id, and saves dynamic client_id after aud validation", async () => {
  const rsa = await createRsaFixture("kid-dyn");
  const { store, savedCalls, getClientId } = fakeIdentities(null);
  const captured: Array<{ url: string; init: RequestInit }> = [];
  const http: HttpClient = async (url, init) => {
    captured.push({ url, init });
    if (url === CHATGPT_JWKS_URL) return Response.json({ keys: [rsa.jwk] });
    return Response.json({
      access_token: "at_openai_123",
      refresh_token: "rt_openai_456",
      expires_in: 3600,
      client_id: "oaiapp_from_token",
      id_token: await rsa.signIdToken({
        iss: CHATGPT_ISSUER,
        aud: "oaiapp_from_token",
        exp: EXP,
        nonce: "expected-nonce",
        email: "tiago@example.com",
      }),
    });
  };
  const res = await exchange(http, mkPending(), {
    clientId: "oaiapp_from_callback",
    clientIdentities: store,
  });
  assert.equal(captured[0].url, CHATGPT_TOKEN_URL);
  assert.equal(captured[0].init.redirect, "error");
  assert.ok(captured[0].init.signal instanceof AbortSignal);
  assert.equal(
    new URLSearchParams(String(captured[0].init.body)).get("client_id"),
    "oaiapp_from_callback",
  );
  assert.deepEqual(savedCalls, [
    { id: "chatgpt", clientId: "oaiapp_from_token" },
  ]);
  assert.equal(getClientId(), "oaiapp_from_token");
  assert.equal(res.ok, true);
  if (res.ok) {
    assert.deepEqual(res.credential, {
      kind: "oauth-session",
      accessToken: "at_openai_123",
      refreshToken: "rt_openai_456",
      expiresAt: NOW + 3_600_000,
      clientId: "oaiapp_from_token",
      hostId: "host-uuid-99",
      accountLabel: "tiago@example.com",
    });
  }
});

test("exchangeCode blocks callback client_id overwrite on registered flow and rejects malformed dynamic client_id", async () => {
  const rsa = await createRsaFixture("kid-reg");
  const { store, savedCalls, getClientId } = fakeIdentities("oaiapp_saved_1");
  const bodies: string[] = [];
  const http: HttpClient = async (url, init) => {
    if (url === CHATGPT_JWKS_URL) return Response.json({ keys: [rsa.jwk] });
    bodies.push(String(init.body));
    return Response.json({
      access_token: "at_reg",
      id_token: await rsa.signIdToken({
        iss: CHATGPT_ISSUER,
        aud: "oaiapp_saved_1",
        exp: EXP,
        nonce: "expected-nonce",
        "https://api.openai.com/auth": { chatgpt_plan_type: "Plus" },
      }),
    });
  };
  const regResult = await exchange(
    http,
    mkPending({ clientId: "oaiapp_saved_1" }),
    {
      clientId: "oaiapp_attacker_99",
      clientIdentities: store,
    },
  );
  assert.equal(regResult.ok, true);
  if (regResult.ok && regResult.credential.kind === "oauth-session") {
    assert.equal(regResult.credential.clientId, "oaiapp_saved_1");
    assert.equal(regResult.credential.accountLabel, "Plus");
  }
  assert.equal(
    new URLSearchParams(bodies[0]).get("client_id"),
    "oaiapp_saved_1",
  );
  assert.deepEqual(savedCalls, []);
  assert.equal(getClientId(), "oaiapp_saved_1");

  for (const badId of [
    "evil_client",
    "oaiapp_abc",
    "oaiapp_bad/char",
    "oaiapp_a b",
  ]) {
    const dyn = fakeIdentities(null);
    let called = false;
    const res = await exchange(
      async () => ((called = true), Response.json({})),
      mkPending(),
      { clientId: badId, clientIdentities: dyn.store },
    );
    assert.deepEqual(res, { ok: false, reason: "invalid_key" });
    assert.equal(called, false);
    assert.deepEqual(dyn.savedCalls, []);
  }
});

test("exchangeCode enforces id_token when nonce exists, withholds saveClientId on aud fail, and ignores unverified access_token claims", async () => {
  const rsa = await createRsaFixture("kid-fail");
  const dyn = fakeIdentities(null);
  const opts = { clientId: "oaiapp_issued_1", clientIdentities: dyn.store };
  const missing = await exchange(
    async () =>
      Response.json({ access_token: unsignedJwt({ email: "evil@x.com" }) }),
    mkPending(),
    opts,
  );
  assert.deepEqual(missing, { ok: false, reason: "invalid_key" });
  assert.deepEqual(dyn.savedCalls, []);

  const tokenWithAud =
    (aud: string): HttpClient =>
    async (url) =>
      url === CHATGPT_JWKS_URL
        ? Response.json({ keys: [rsa.jwk] })
        : Response.json({
            access_token: unsignedJwt({ email: "unverified@evil.com" }),
            id_token: await rsa.signIdToken({
              iss: CHATGPT_ISSUER,
              aud,
              exp: EXP,
              nonce: "expected-nonce",
            }),
          });

  const fail = { ok: false, reason: "invalid_key" } as const;
  assert.deepEqual(
    await exchange(tokenWithAud("oaiapp_other"), mkPending(), opts),
    fail,
  );
  assert.deepEqual(dyn.savedCalls, []);
  const ok = await exchange(tokenWithAud("oaiapp_issued_1"), mkPending(), opts);
  assert.equal(ok.ok, true);
  if (ok.ok && ok.credential.kind === "oauth-session")
    assert.equal(ok.credential.accountLabel, null);
});

test("exchangeCode maps 4xx/malformed to invalid_key and 5xx/throws to network", async () => {
  const pending = mkPending({ nonce: undefined, clientId: undefined });
  const badRes: HttpClient[] = [
    async () => Response.json({ error: "invalid_grant" }, { status: 400 }),
    async () => Response.json({ token_type: "Bearer" }),
    async () => new Response("not-json", { status: 200 }),
  ];
  const netErr: HttpClient[] = [
    async () => new Response("down", { status: 503 }),
    async () => Promise.reject(new Error("socket closed")),
  ];
  for (const http of badRes) {
    assert.deepEqual(await exchange(http, pending), {
      ok: false,
      reason: "invalid_key",
    });
  }
  for (const http of netErr) {
    assert.deepEqual(await exchange(http, pending), {
      ok: false,
      reason: "network",
    });
  }
});
