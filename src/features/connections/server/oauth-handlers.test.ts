import assert from "node:assert/strict";
import { test } from "node:test";
import type {
  ConnectCredential,
  ConnectionId,
  CredentialStore,
  OAuthClientIdentityStore,
} from "../core/index.ts";
import { createMemoryPendingAuthStore } from "../credentials/index.ts";
import { PENDING_TTL_MS, type HttpClient } from "../oauth/index.ts";
import type { ConnectionsDeps } from "./connections-deps.ts";
import { handleCallback, handleStart } from "./oauth-handlers.ts";

const KEY = "sk-or-v1-OAUTH-SECRET-0123456789";
const APP = "http://localhost:3000";
const NOW = 1_700_000_000_000;

async function createIdTokenSigner(kid = "handler-kid-1") {
  const pair = (await crypto.subtle.generateKey(
    {
      name: "RSASSA-PKCS1-v1_5",
      modulusLength: 2048,
      publicExponent: new Uint8Array([1, 0, 1]),
      hash: "SHA-256",
    },
    true,
    ["sign", "verify"],
  )) as CryptoKeyPair;
  const jwk = (await crypto.subtle.exportKey(
    "jwk",
    pair.publicKey,
  )) as JsonWebKey & {
    kid?: string;
  };
  jwk.kid = kid;
  jwk.use = "sig";
  jwk.alg = "RS256";
  const sign = async (claims: Record<string, unknown>) => {
    const enc = (v: unknown) =>
      Buffer.from(JSON.stringify(v)).toString("base64url");
    const input = `${enc({ alg: "RS256", typ: "JWT", kid })}.${enc(claims)}`;
    const sig = await crypto.subtle.sign(
      { name: "RSASSA-PKCS1-v1_5" },
      pair.privateKey,
      new TextEncoder().encode(input),
    );
    return `${input}.${Buffer.from(sig).toString("base64url")}`;
  };
  return { jwk, sign };
}

function setup(
  http: HttpClient = async () => Response.json({ key: KEY, user_id: "u1" }),
  initialClientId: string | null = null,
) {
  let now = NOW;
  const clock = () => now;
  const saved = new Map<ConnectionId, ConnectCredential>();
  const credentials: CredentialStore = {
    save: async (id, credential) => void saved.set(id, credential),
    remove: async (id) => void saved.delete(id),
    status: async () => ({ connected: false, updatedAt: null }),
  };
  let savedClientId = initialClientId;
  const clientIdentities: OAuthClientIdentityStore = {
    readOrCreateHostId: () => "host-uuid-1",
    saveClientId: (_id, clientId) => void (savedClientId = clientId),
    readClientId: () => savedClientId,
  };
  const deps: ConnectionsDeps = {
    clock,
    pending: createMemoryPendingAuthStore(clock, PENDING_TTL_MS * 2),
    http,
    credentials,
    clientIdentities,
  };
  return {
    deps,
    saved,
    advance: (ms: number) => void (now += ms),
    getClientId: () => savedClientId,
  };
}

const post = (path: string, body?: unknown) =>
  new Request(`${APP}${path}`, {
    method: "POST",
    headers: { origin: APP, "content-type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });

async function startRouter(deps: ConnectionsDeps): Promise<string> {
  const response = await handleStart(
    post("/api/connections/router/start"),
    "router",
    deps,
  );
  assert.equal(response.status, 200);
  const { authorizeUrl } = (await response.json()) as { authorizeUrl: string };
  return (
    new URL(
      new URL(authorizeUrl).searchParams.get("callback_url") ?? "",
    ).searchParams.get("state") ?? ""
  );
}

async function startChatgpt(deps: ConnectionsDeps) {
  const started = await handleStart(
    post("/api/connections/chatgpt/start"),
    "chatgpt",
    deps,
  );
  assert.equal(started.status, 200);
  const { authorizeUrl } = (await started.json()) as { authorizeUrl: string };
  const authUrl = new URL(authorizeUrl);
  return {
    state: authUrl.searchParams.get("state") ?? "",
    nonce: authUrl.searchParams.get("nonce") ?? "",
  };
}

const finish = (deps: ConnectionsDeps, body: unknown) =>
  handleCallback(
    post("/api/connections/router/callback", body),
    "router",
    deps,
  );

test("start then callback saves the key and answers without it", async () => {
  const { deps, saved } = setup();
  const state = await startRouter(deps);
  const response = await finish(deps, { state, code: "c1" });
  assert.equal(response.status, 200);
  assert.equal(response.headers.get("cache-control"), "no-store");
  const text = await response.text();
  assert.deepEqual(JSON.parse(text), { status: "connected" });
  assert.ok(!text.includes(KEY));
  assert.deepEqual(saved.get("router"), { kind: "api-key", secret: KEY });
});

test("chatgpt start then callback verifies id_token and persists oauth session and client_id without leaking secrets", async () => {
  const signer = await createIdTokenSigner("handler-dyn-1");
  let expectedNonce = "";
  const { deps, saved, getClientId } = setup(async (url) => {
    if (url.endsWith("/jwks.json"))
      return Response.json({ keys: [signer.jwk] });
    return Response.json({
      access_token: "at_chatgpt_secret",
      refresh_token: "rt_chatgpt_secret",
      expires_in: 3600,
      id_token: await signer.sign({
        iss: "https://auth.openai.com",
        aud: "oaiapp_dynamic_1",
        exp: Math.floor(NOW / 1000) + 300,
        nonce: expectedNonce,
        email: "tiago@example.com",
      }),
    });
  });

  const started = await startChatgpt(deps);
  expectedNonce = started.nonce;
  const response = await handleCallback(
    post("/api/connections/chatgpt/callback", {
      state: started.state,
      code: "c1",
      client_id: "oaiapp_dynamic_1",
    }),
    "chatgpt",
    deps,
  );
  assert.equal(response.status, 200);
  const text = await response.text();
  assert.deepEqual(JSON.parse(text), { status: "connected" });
  assert.ok(
    !text.includes("at_chatgpt_secret") &&
      !text.includes("rt_chatgpt_secret") &&
      !text.includes("oaiapp_dynamic_1"),
  );
  assert.equal(getClientId(), "oaiapp_dynamic_1");
  const session = saved.get("chatgpt");
  assert.equal(session?.kind, "oauth-session");
  if (session?.kind === "oauth-session") {
    assert.equal(session.accessToken, "at_chatgpt_secret");
    assert.equal(session.refreshToken, "rt_chatgpt_secret");
    assert.equal(session.clientId, "oaiapp_dynamic_1");
    assert.equal(session.hostId, "host-uuid-1");
    assert.equal(session.accountLabel, "tiago@example.com");
  }
});

test("chatgpt callback ignores injected client_id on registered flow and rejects missing id_token", async () => {
  const signer = await createIdTokenSigner("handler-reg-1");
  let expectedNonce = "";
  const { deps, getClientId } = setup(async (url) => {
    if (url.endsWith("/jwks.json"))
      return Response.json({ keys: [signer.jwk] });
    return Response.json({
      access_token: "at_reg",
      id_token: await signer.sign({
        iss: "https://auth.openai.com",
        aud: "oaiapp_saved_1",
        exp: Math.floor(NOW / 1000) + 300,
        nonce: expectedNonce,
      }),
    });
  }, "oaiapp_saved_1");

  const started = await startChatgpt(deps);
  expectedNonce = started.nonce;
  const res = await handleCallback(
    post("/api/connections/chatgpt/callback", {
      state: started.state,
      code: "c1",
      client_id: "oaiapp_attacker",
    }),
    "chatgpt",
    deps,
  );
  assert.equal(res.status, 200);
  assert.equal(getClientId(), "oaiapp_saved_1");

  const missingDeps = setup(async () =>
    Response.json({ access_token: "at_only" }),
  );
  const s2 = await startChatgpt(missingDeps.deps);
  const failRes = await handleCallback(
    post("/api/connections/chatgpt/callback", { state: s2.state, code: "c2" }),
    "chatgpt",
    missingDeps.deps,
  );
  assert.equal(failRes.status, 400);
  assert.deepEqual(await failRes.json(), {
    status: "failed",
    reason: "invalid_key",
  });
});

test("start is refused for an origin OAuth cannot call back to", async () => {
  const { deps } = setup();
  for (const [id, origin] of [
    ["router", "http://192.168.0.10:3000"],
    ["chatgpt", "https://bot.example.com"],
  ] as const) {
    const res = await handleStart(
      new Request(`${origin}/api/connections/${id}/start`, {
        method: "POST",
        headers: { origin },
      }),
      id,
      deps,
    );
    assert.equal(res.status, 409);
    assert.deepEqual(await res.json(), { error: "oauth_unavailable" });
  }
});

test("an unknown connection is a 404", async () => {
  const { deps } = setup();
  assert.equal((await handleStart(post("/x"), "dropbox", deps)).status, 404);
  assert.equal(
    (await handleCallback(post("/x", {}), "dropbox", deps)).status,
    404,
  );
});

test("callback failures map to their status codes", async () => {
  const { deps, advance, saved } = setup();
  const mismatch = await finish(deps, { state: "forged", code: "c1" });
  assert.equal(mismatch.status, 400);
  assert.deepEqual(await mismatch.json(), {
    status: "failed",
    reason: "state_mismatch",
  });

  const denied = await finish(deps, {
    state: await startRouter(deps),
    error: "access_denied",
  });
  assert.deepEqual(await denied.json(), { status: "failed", reason: "denied" });

  const late = await startRouter(deps);
  advance(PENDING_TTL_MS + 1);
  const expired = await finish(deps, { state: late, code: "c1" });
  assert.equal(expired.status, 410);
  assert.deepEqual(await expired.json(), { status: "expired" });

  const invalid = await handleCallback(
    new Request(`${APP}/x`, { method: "POST", body: "not json" }),
    "router",
    deps,
  );
  assert.equal(invalid.status, 400);
  assert.equal(saved.size, 0);
});
