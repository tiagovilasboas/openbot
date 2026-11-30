import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { openLocalStore } from "../../shared/local-store/local-store.ts";
import { migrateKeyVault } from "../key-vault/provider-key-repository.ts";
import { migrateMcp, upsertMcpServer } from "../mcp/server/mcp-repository.ts";
import { integrationsStatus } from "./server/integrations-status.ts";

test("nothing configured reads as empty", async () => {
  assert.deepEqual(await integrationsStatus({}, undefined, null), {
    mcp: { servers: [] },
  });
});

test("the status names hosts and counts, never secrets", async () => {
  const fetchImpl = (async (_url: string, init: RequestInit) => {
    const body = JSON.parse(String(init.body)) as {
      id?: number;
      method: string;
    };
    if (body.id === undefined) return new Response(null, { status: 202 });
    const result =
      body.method === "tools/list"
        ? { tools: [{ name: "a" }, { name: "b" }] }
        : {};
    return Response.json({ jsonrpc: "2.0", id: body.id, result });
  }) as typeof fetch;
  const env = {
    OPENBOT_MCP_SERVERS: JSON.stringify([
      { name: "ok", url: "https://mcp.example/secret/path", tokenEnv: "T" },
    ]),
    T: "very-secret",
  };
  const status = await integrationsStatus(env, fetchImpl, null);
  assert.deepEqual(status, {
    mcp: {
      servers: [
        {
          name: "ok",
          host: "mcp.example",
          source: "env",
          authMode: "bearer",
          enabled: true,
          needsReauth: false,
          result: { ok: true, tools: 2 },
        },
      ],
    },
  });
  const text = JSON.stringify(status);
  for (const secret of ["very-secret", "secret/path"]) {
    assert.equal(text.includes(secret), false, secret);
  }
});

test("a bad config and a down server are reported, not thrown", async () => {
  const bad = await integrationsStatus(
    { OPENBOT_MCP_SERVERS: "{" },
    undefined,
    null,
  );
  assert.equal(bad.mcp.configError, "OPENBOT_MCP_SERVERS is not JSON");
  const down = await integrationsStatus(
    {
      OPENBOT_MCP_SERVERS: JSON.stringify([
        { name: "x", url: "https://x.example/mcp" },
      ]),
    },
    (async () => new Response("no", { status: 401 })) as typeof fetch,
    null,
  );
  assert.deepEqual(down.mcp.servers[0].result, {
    ok: false,
    code: "mcp_unauthorized",
  });
});

test("surfaces UI-managed servers, disabled state, and oauth needsReauth", async () => {
  const dir = mkdtempSync(join(tmpdir(), "openbot-int-status-"));
  const db = openLocalStore(dir);
  migrateKeyVault(db);
  migrateMcp(db);
  const masterKey = randomBytes(32);
  try {
    await upsertMcpServer(
      db,
      masterKey,
      {
        name: "ui_oauth",
        url: "https://oauth.example/mcp",
        authMode: "oauth",
      },
      { lookup: async () => ["93.184.216.34"] },
    );
    await upsertMcpServer(
      db,
      masterKey,
      {
        name: "ui_off",
        url: "https://off.example/mcp",
        enabled: false,
      },
      { lookup: async () => ["93.184.216.34"] },
    );
    const status = await integrationsStatus({}, undefined, { db, masterKey });
    assert.deepEqual(status.mcp.servers, [
      {
        name: "ui_oauth",
        host: "oauth.example",
        source: "ui",
        authMode: "oauth",
        enabled: true,
        needsReauth: true,
        result: { ok: false, code: "mcp_needs_reauth" },
      },
      {
        name: "ui_off",
        host: "off.example",
        source: "ui",
        authMode: "none",
        enabled: false,
        needsReauth: false,
        result: { ok: false, code: "mcp_disabled" },
      },
    ]);
  } finally {
    db.close();
    rmSync(dir, { recursive: true, force: true });
  }
});
