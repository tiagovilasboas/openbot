import assert from "node:assert/strict";
import test from "node:test";
import {
  deleteMcpServer,
  fetchIntegrationsStatus,
  listMcpServers,
  mcpOAuthStartUrl,
  startMcpOAuth,
  testMcpServer,
  updateMcpServer,
  upsertMcpServer,
} from "./integrations-api.ts";
import { INTEGRATIONS_COPY } from "./integrations-copy.ts";

test("PT, EN and ES integrations copy have full key parity", () => {
  const ptKeys = Object.keys(INTEGRATIONS_COPY.pt).sort();
  const enKeys = Object.keys(INTEGRATIONS_COPY.en).sort();
  const esKeys = Object.keys(INTEGRATIONS_COPY.es).sort();
  assert.deepEqual(enKeys, ptKeys);
  assert.deepEqual(esKeys, ptKeys);

  for (const lang of ["pt", "en", "es"] as const) {
    const copy = INTEGRATIONS_COPY[lang];
    assert.deepEqual(Object.keys(copy.authModes).sort(), [
      "bearer",
      "none",
      "oauth",
    ]);
    assert.ok(copy.mcpTools(1).length > 0);
    assert.ok(copy.mcpTools(3).includes("3"));
    assert.ok(copy.testOk(2).includes("2"));
    assert.ok(copy.testFailed("bad_url").includes("bad_url"));
    assert.ok(copy.actionFailed("err").includes("err"));
  }
});

test("mcpOAuthStartUrl encodes server names", () => {
  assert.equal(
    mcpOAuthStartUrl("my-mcp_1"),
    "/api/integrations/mcp/my-mcp_1/oauth/start",
  );
});

test("integrations-api wraps list, status, upsert, test, patch, delete and oauth", async () => {
  const calls: Array<{ url: string; method: string; body?: string }> = [];
  const fakeFetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    const method = init?.method ?? "GET";
    const body = typeof init?.body === "string" ? init.body : undefined;
    calls.push({ url, method, body });

    if (url === "/api/integrations/status") {
      return Response.json({ mcp: { servers: [] } });
    }
    if (url === "/api/integrations/mcp" && method === "GET") {
      return Response.json({ servers: [] });
    }
    if (url === "/api/integrations/mcp" && method === "POST") {
      const parsed = JSON.parse(body ?? "{}") as { action?: string };
      if (parsed.action === "test") {
        return Response.json({ ok: true, tools: 4 });
      }
      return Response.json(
        { ok: true, server: { name: "srv" } },
        { status: 201 },
      );
    }
    if (url === "/api/integrations/mcp/srv" && method === "PATCH") {
      return Response.json({ ok: true, server: { name: "srv" } });
    }
    if (url === "/api/integrations/mcp/srv" && method === "DELETE") {
      return new Response(null, { status: 204 });
    }
    if (url === "/api/integrations/mcp/srv/oauth/start" && method === "POST") {
      return Response.json({ authorizeUrl: "https://auth.example/authorize" });
    }
    return new Response("not found", { status: 404 });
  }) as typeof fetch;

  const status = await fetchIntegrationsStatus(fakeFetch);
  assert.deepEqual(status, { ok: true, data: { mcp: { servers: [] } } });

  const list = await listMcpServers(fakeFetch);
  assert.deepEqual(list, { ok: true, data: { servers: [] } });

  const created = await upsertMcpServer(
    {
      name: "srv",
      url: "https://mcp.example/mcp",
      allowPrivate: false,
      authMode: "bearer",
      token: "tok",
    },
    fakeFetch,
  );
  assert.deepEqual(created, { ok: true, data: { name: "srv" } });

  const tested = await testMcpServer(
    { url: "https://mcp.example/mcp", allowPrivate: false },
    fakeFetch,
  );
  assert.deepEqual(tested, { ok: true, data: { ok: true, tools: 4 } });

  const patched = await updateMcpServer("srv", { enabled: false }, fakeFetch);
  assert.deepEqual(patched, { ok: true, data: { name: "srv" } });

  const oauth = await startMcpOAuth("srv", fakeFetch);
  assert.deepEqual(oauth, {
    ok: true,
    data: { authorizeUrl: "https://auth.example/authorize" },
  });

  const removed = await deleteMcpServer("srv", fakeFetch);
  assert.deepEqual(removed, { ok: true, data: null });

  assert.equal(calls.length, 7);
});

test("integrations-api surfaces server error codes and network failures", async () => {
  const errorFetch = (async () =>
    Response.json(
      { error: "env_server_conflict" },
      { status: 409 },
    )) as typeof fetch;

  const res = await upsertMcpServer(
    {
      name: "env_srv",
      url: "https://mcp.example/mcp",
      allowPrivate: false,
      authMode: "none",
    },
    errorFetch,
  );
  assert.deepEqual(res, { ok: false, error: "env_server_conflict" });

  const netFetch = (async () => {
    throw new Error("offline");
  }) as typeof fetch;
  assert.deepEqual(await listMcpServers(netFetch), {
    ok: false,
    error: "network_error",
  });
});
