import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { openLocalStore } from "../../../shared/local-store/local-store.ts";
import { readOAuthSession } from "../../key-vault/oauth-session-repository.ts";
import { migrateKeyVault } from "../../key-vault/provider-key-repository.ts";
import { PENDING_TTL_MS } from "../../connections/oauth-primitives.ts";
import { discoverMcpOAuthMetadata } from "./mcp-oauth-discovery.ts";
import {
  createMcpPendingStore,
  finishMcpOAuth,
  startMcpOAuth,
} from "./mcp-oauth.ts";
import {
  mcpProviderKey,
  migrateMcp,
  upsertMcpServer,
} from "./mcp-repository.ts";

const publicLookup = async () => ["93.184.216.34"];

function setup() {
  const dir = mkdtempSync(join(tmpdir(), "openbot-mcp-oauth-"));
  const db = openLocalStore(dir);
  migrateKeyVault(db);
  migrateMcp(db);
  const masterKey = randomBytes(32);
  return {
    db,
    masterKey,
    cleanup: () => {
      db.close();
      rmSync(dir, { recursive: true, force: true });
    },
  };
}

test("discovers RFC 9728 protected resource and RFC 8414 authorization server metadata", async () => {
  const seen: string[] = [];
  const fetchImpl = (async (url: string) => {
    seen.push(url);
    if (
      url === "https://mcp.example/.well-known/oauth-protected-resource/v1/mcp"
    ) {
      return Response.json({
        authorization_servers: ["https://auth.example"],
        scopes_supported: ["mcp:read", "mcp:write"],
      });
    }
    if (url === "https://auth.example/.well-known/oauth-authorization-server") {
      return Response.json({
        authorization_endpoint: "https://auth.example/authorize",
        token_endpoint: "https://auth.example/token",
        registration_endpoint: "https://auth.example/register",
        code_challenge_methods_supported: ["S256"],
      });
    }
    return new Response("not found", { status: 404 });
  }) as typeof fetch;

  const meta = await discoverMcpOAuthMetadata(
    "https://mcp.example/v1/mcp",
    false,
    { fetchImpl, lookup: publicLookup },
  );
  assert.ok(meta.ok);
  assert.equal(
    meta.value.authorizationEndpoint,
    "https://auth.example/authorize",
  );
  assert.equal(meta.value.tokenEndpoint, "https://auth.example/token");
  assert.equal(
    meta.value.registrationEndpoint,
    "https://auth.example/register",
  );
  assert.deepEqual(meta.value.scopesSupported, ["mcp:read", "mcp:write"]);
  assert.equal(seen.length, 2);
});

test("startMcpOAuth runs RFC 7591 registration, PKCE, and finishMcpOAuth saves encrypted session", async () => {
  const { db, masterKey, cleanup } = setup();
  try {
    await upsertMcpServer(
      db,
      masterKey,
      {
        name: "linear",
        url: "https://mcp.example/mcp",
        authMode: "oauth",
      },
      { lookup: publicLookup },
    );

    let registerCount = 0;
    let exchangedBody = "";
    const fetchImpl = (async (url: string, init?: RequestInit) => {
      if (url.includes("oauth-protected-resource")) {
        return new Response("no", { status: 404 });
      }
      if (
        url === "https://mcp.example/.well-known/oauth-authorization-server"
      ) {
        return Response.json({
          authorization_endpoint: "https://mcp.example/oauth/authorize",
          token_endpoint: "https://mcp.example/oauth/token",
          registration_endpoint: "https://mcp.example/oauth/register",
        });
      }
      if (url === "https://mcp.example/oauth/register") {
        registerCount += 1;
        return Response.json({ client_id: "dyn-client-123" }, { status: 201 });
      }
      if (url === "https://mcp.example/oauth/token") {
        exchangedBody = String(init?.body ?? "");
        return Response.json({
          access_token: "mcp-access-xyz",
          refresh_token: "mcp-refresh-xyz",
          expires_in: 3600,
        });
      }
      return new Response("not found", { status: 404 });
    }) as typeof fetch;

    let now = 1_000_000;
    const pending = createMcpPendingStore(() => now);
    const deterministicRandom = (size: number) => new Uint8Array(size).fill(7);

    const started = await startMcpOAuth(
      {
        db,
        masterKey,
        pending,
        clock: () => now,
        random: deterministicRandom,
        fetchImpl,
        lookup: publicLookup,
      },
      { name: "linear", appOrigin: "http://127.0.0.1:3000" },
    );
    assert.ok(started.ok);
    assert.equal(registerCount, 1);

    const authUrl = new URL(started.authorizeUrl);
    assert.equal(authUrl.searchParams.get("client_id"), "dyn-client-123");
    assert.equal(authUrl.searchParams.get("code_challenge_method"), "S256");
    assert.equal(
      authUrl.searchParams.get("redirect_uri"),
      "http://127.0.0.1:3000/api/integrations/mcp/linear/oauth/callback",
    );

    // Reusing startMcpOAuth reuses the stored client_id without re-registering.
    const startedAgain = await startMcpOAuth(
      {
        db,
        masterKey,
        pending,
        clock: () => now,
        fetchImpl,
        lookup: publicLookup,
      },
      { name: "linear", appOrigin: "http://127.0.0.1:3000" },
    );
    assert.ok(startedAgain.ok);
    assert.equal(registerCount, 1);

    const finished = await finishMcpOAuth(
      {
        db,
        masterKey,
        pending,
        clock: () => now,
        fetchImpl,
        lookup: publicLookup,
      },
      {
        name: "linear",
        state: started.state,
        code: "auth-code-1",
        error: null,
      },
    );
    assert.deepEqual(finished, { ok: true });
    assert.match(exchangedBody, /grant_type=authorization_code/);
    assert.match(exchangedBody, /code=auth-code-1/);
    assert.match(exchangedBody, /code_verifier=/);

    const session = readOAuthSession(
      db,
      masterKey,
      mcpProviderKey("linear"),
      "https://mcp.example",
    );
    assert.ok(session);
    assert.equal(session.accessToken, "mcp-access-xyz");
    assert.equal(session.refreshToken, "mcp-refresh-xyz");
    assert.equal(session.clientId, "dyn-client-123");

    // Replayed state is rejected.
    const replay = await finishMcpOAuth(
      { db, masterKey, pending, clock: () => now, fetchImpl },
      {
        name: "linear",
        state: started.state,
        code: "auth-code-1",
        error: null,
      },
    );
    assert.deepEqual(replay, {
      ok: false,
      code: "state_mismatch",
      status: 400,
    });

    // Expired state is rejected with 410.
    now += PENDING_TTL_MS + 1;
    const expired = await finishMcpOAuth(
      { db, masterKey, pending, clock: () => now, fetchImpl },
      {
        name: "linear",
        state: startedAgain.state,
        code: "auth-code-2",
        error: null,
      },
    );
    assert.deepEqual(expired, { ok: false, code: "expired", status: 410 });
  } finally {
    cleanup();
  }
});
