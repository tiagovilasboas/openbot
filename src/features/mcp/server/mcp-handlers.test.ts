import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { openLocalStore } from "../../../shared/local-store/local-store.ts";
import { migrateKeyVault } from "../../key-vault/provider-key-repository.ts";
import {
  handleDeleteMcpServer,
  handleListMcpServers,
  handlePatchMcpServer,
  handlePostMcpServer,
} from "./mcp-handlers.ts";

function setup() {
  const dir = mkdtempSync(join(tmpdir(), "openbot-mcp-handlers-"));
  const db = openLocalStore(dir);
  migrateKeyVault(db);
  const masterKey = randomBytes(32);
  return {
    vault: { db, masterKey },
    cleanup: () => {
      db.close();
      rmSync(dir, { recursive: true, force: true });
    },
  };
}

test("mcp API routes stay under 30 lines and are covered by proxy matcher", () => {
  const proxy = readFileSync(
    new URL("../../../proxy.ts", import.meta.url),
    "utf8",
  );
  assert.match(proxy, /matcher:\s*\[\s*"\/api\/:path\*"/);

  for (const rel of [
    "../../../app/api/integrations/mcp/route.ts",
    "../../../app/api/integrations/mcp/[name]/route.ts",
    "../../../app/api/integrations/mcp/[name]/oauth/start/route.ts",
    "../../../app/api/integrations/mcp/[name]/oauth/callback/route.ts",
  ]) {
    const src = readFileSync(new URL(rel, import.meta.url), "utf8");
    assert.ok(src.split("\n").length < 30, `${rel} exceeds 30 lines`);
  }
});

test("CRUD handlers create, list, toggle, test, and delete UI MCP servers", async () => {
  const { vault, cleanup } = setup();
  try {
    const env = {
      OPENBOT_MCP_SERVERS: JSON.stringify([
        { name: "env_srv", url: "https://env.example/mcp" },
      ]),
    };

    const created = await handlePostMcpServer(
      new Request("http://127.0.0.1:3000/api/integrations/mcp", {
        method: "POST",
        body: JSON.stringify({
          name: "local",
          url: "http://127.0.0.1:9123/mcp",
          allowPrivate: true,
          authMode: "bearer",
          token: "secret-123",
        }),
      }),
      { vault, env },
    );
    assert.equal(created.status, 201);

    const listRes = await handleListMcpServers({ vault, env });
    assert.equal(listRes.status, 200);
    const listBody = (await listRes.json()) as {
      servers: {
        name: string;
        source: string;
        hasToken: boolean;
        enabled: boolean;
      }[];
    };
    assert.equal(listBody.servers.length, 2);
    assert.equal(listBody.servers[0].source, "env");
    assert.equal(listBody.servers[1].source, "ui");
    assert.equal(listBody.servers[1].hasToken, true);
    assert.equal(JSON.stringify(listBody).includes("secret-123"), false);

    const toggled = await handlePatchMcpServer(
      new Request("http://127.0.0.1:3000/api/integrations/mcp/local", {
        method: "PATCH",
        body: JSON.stringify({ enabled: false }),
      }),
      "local",
      { vault, env },
    );
    assert.equal(toggled.status, 200);
    const toggledBody = (await toggled.json()) as {
      server: { enabled: boolean };
    };
    assert.equal(toggledBody.server.enabled, false);

    const tested = await handlePostMcpServer(
      new Request("http://127.0.0.1:3000/api/integrations/mcp", {
        method: "POST",
        body: JSON.stringify({
          action: "test",
          url: "http://127.0.0.1:9123/mcp",
          allowPrivate: true,
        }),
      }),
      {
        vault,
        env,
        fetchImpl: (async (_u: string, init: RequestInit) => {
          const b = JSON.parse(String(init.body)) as {
            id?: number;
            method: string;
          };
          if (b.id === undefined) return new Response(null, { status: 202 });
          return Response.json({
            jsonrpc: "2.0",
            id: b.id,
            result: b.method === "tools/list" ? { tools: [{ name: "a" }] } : {},
          });
        }) as typeof fetch,
      },
    );
    assert.deepEqual(await tested.json(), { ok: true, tools: 1 });

    const deleted = await handleDeleteMcpServer("local", { vault, env });
    assert.equal(deleted.status, 204);
  } finally {
    cleanup();
  }
});
