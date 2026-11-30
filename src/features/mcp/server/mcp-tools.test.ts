import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { openLocalStore } from "../../../shared/local-store/local-store.ts";
import { saveOAuthSession } from "../../key-vault/oauth-session-repository.ts";
import { migrateKeyVault } from "../../key-vault/provider-key-repository.ts";
import type { McpServerConfig } from "../mcp-config.ts";
import { createMcpClient, findRpcMessage } from "./mcp-client.ts";
import {
  mcpProviderKey,
  migrateMcp,
  upsertMcpServer,
} from "./mcp-repository.ts";
import { clearMcpToolCache, loadMcpToolCatalog } from "./mcp-tools.ts";

type Seen = { headers: Headers; body: Record<string, unknown> };

/** A fake MCP server: initialize, tools/list and tools/call. */
function fakeServer(options: { sse?: boolean; failList?: boolean } = {}) {
  const seen: Seen[] = [];
  const fetchImpl = (async (_url: string, init: RequestInit) => {
    const body = JSON.parse(String(init.body)) as Record<string, unknown>;
    seen.push({ headers: new Headers(init.headers), body });
    if (body.id === undefined) return new Response(null, { status: 202 });
    let result: unknown;
    if (body.method === "initialize")
      result = { protocolVersion: "2025-06-18" };
    else if (body.method === "tools/list") {
      if (options.failList) return new Response("no", { status: 500 });
      result = {
        tools: [
          {
            name: "create.issue",
            description: "Create an issue",
            inputSchema: {
              type: "object",
              properties: { title: { type: "string" } },
              required: ["title"],
            },
          },
          { name: "boom", inputSchema: { type: "object" } },
        ],
      };
    } else {
      const params = body.params as {
        name: string;
        arguments: { title?: string };
      };
      result =
        params.name === "boom"
          ? { isError: true, content: [{ type: "text", text: "nope" }] }
          : {
              content: [
                { type: "text", text: `made ${params.arguments.title}` },
              ],
            };
    }
    const message = JSON.stringify({ jsonrpc: "2.0", id: body.id, result });
    return options.sse
      ? new Response(`event: message\ndata: ${message}\n\n`, {
          headers: {
            "content-type": "text/event-stream",
            "mcp-session-id": "s1",
          },
        })
      : new Response(message, {
          headers: {
            "content-type": "application/json",
            "mcp-session-id": "s1",
          },
        });
  }) as typeof fetch;
  return { seen, fetchImpl };
}

const env = (extra: Record<string, string> = {}) => ({
  OPENBOT_MCP_SERVERS: JSON.stringify([
    {
      name: "tracker",
      url: "https://mcp.example/mcp",
      tokenEnv: "TRACKER_TOKEN",
    },
  ]),
  TRACKER_TOKEN: "secret-token",
  ...extra,
});

const ctx = { botId: "b", signal: new AbortController().signal };

test("tools load, ask first and return the server's text", async () => {
  clearMcpToolCache();
  const server = fakeServer();
  const tools = await loadMcpToolCatalog(env(), {
    fetchImpl: server.fetchImpl,
    vault: null,
  });
  assert.deepEqual(
    tools.map((t) => t.name),
    ["mcp__tracker__create_issue", "mcp__tracker__boom"],
  );
  const [create, boom] = tools;
  assert.equal(create.policy, "ask");
  assert.match(create.description, /^\[tracker\] Create an issue/);
  const result = await create.run({ title: "Bug" }, ctx);
  assert.ok(result.ok);
  assert.equal(result.text, "made Bug");
  assert.deepEqual(await boom.run({}, ctx), {
    ok: false,
    code: "mcp_tool_error",
  });
  const call = server.seen.find((s) => s.body.method === "tools/call")!;
  assert.equal(call.headers.get("authorization"), "Bearer secret-token");
  assert.equal(call.headers.get("mcp-session-id"), "s1");
  assert.equal((call.body.params as { name: string }).name, "create.issue");
});

test("an SSE answer works the same", async () => {
  clearMcpToolCache();
  const server = fakeServer({ sse: true });
  const tools = await loadMcpToolCatalog(env(), {
    fetchImpl: server.fetchImpl,
  });
  const result = await tools[0].run({ title: "X" }, ctx);
  assert.ok(result.ok && result.text.includes("made X"));
});

test("a failing server only drops its own tools", async () => {
  clearMcpToolCache();
  const server = fakeServer({ failList: true });
  assert.deepEqual(
    await loadMcpToolCatalog(env(), { fetchImpl: server.fetchImpl }),
    [],
  );
  assert.deepEqual(await loadMcpToolCatalog({ OPENBOT_MCP_SERVERS: "{" }), []);
});

test("the tool list is cached for five minutes", async () => {
  clearMcpToolCache();
  const server = fakeServer();
  let now = 0;
  await loadMcpToolCatalog(env(), {
    fetchImpl: server.fetchImpl,
    now: () => now,
  });
  now = 60_000;
  await loadMcpToolCatalog(env(), {
    fetchImpl: server.fetchImpl,
    now: () => now,
  });
  const lists = () =>
    server.seen.filter((s) => s.body.method === "tools/list").length;
  assert.equal(lists(), 1);
  now = 6 * 60_000;
  await loadMcpToolCatalog(env(), {
    fetchImpl: server.fetchImpl,
    now: () => now,
  });
  assert.equal(lists(), 2);
});

test("a public server on a private address is refused", async () => {
  const server: McpServerConfig = {
    name: "x",
    url: "http://127.0.0.1:1/mcp",
    allowPrivate: false,
  };
  const client = createMcpClient(server, {});
  await assert.rejects(client.listTools(), { code: "mcp_blocked_address" });
});

test("rpc messages are found by id in JSON and SSE bodies", () => {
  assert.deepEqual(
    findRpcMessage('{"id":2,"result":{}}', "application/json", 2),
    { id: 2, result: {} },
  );
  assert.equal(findRpcMessage('{"id":1}', "application/json", 2), null);
  assert.deepEqual(
    findRpcMessage(
      'data: {"id":9}\n\ndata: {"id":3,"result":1}\n\n',
      "text/event-stream",
      3,
    ),
    { id: 3, result: 1 },
  );
});

test("loadMcpToolCatalog merges env and enabled DB servers with bearer and oauth tokens", async () => {
  clearMcpToolCache();
  const dir = mkdtempSync(join(tmpdir(), "openbot-mcp-tools-"));
  const db = openLocalStore(dir);
  migrateKeyVault(db);
  migrateMcp(db);
  const masterKey = randomBytes(32);
  try {
    await upsertMcpServer(
      db,
      masterKey,
      {
        name: "ui_bearer",
        url: "https://bearer.example/mcp",
        authMode: "bearer",
        token: "ui-bearer-tok",
      },
      { lookup: async () => ["93.184.216.34"] },
    );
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
        name: "ui_disabled",
        url: "https://disabled.example/mcp",
        enabled: false,
      },
      { lookup: async () => ["93.184.216.34"] },
    );
    saveOAuthSession(db, masterKey, {
      provider: mcpProviderKey("ui_oauth"),
      origin: "https://oauth.example",
      session: { accessToken: "ui-oauth-tok", expiresAt: null },
    });

    const seenAuth = new Map<string, string | null>();
    const fetchImpl = (async (url: string, init: RequestInit) => {
      const body = JSON.parse(String(init.body)) as {
        id?: number;
        method: string;
      };
      if (body.id === undefined) return new Response(null, { status: 202 });
      seenAuth.set(url, new Headers(init.headers).get("authorization"));
      const result =
        body.method === "tools/list"
          ? { tools: [{ name: "ping" }] }
          : { protocolVersion: "2025-06-18" };
      return Response.json({ jsonrpc: "2.0", id: body.id, result });
    }) as typeof fetch;

    const tools = await loadMcpToolCatalog(env(), {
      fetchImpl,
      vault: { db, masterKey },
    });
    assert.deepEqual(
      tools.map((t) => t.name),
      ["mcp__tracker__ping", "mcp__ui_bearer__ping", "mcp__ui_oauth__ping"],
    );
    assert.equal(
      seenAuth.get("https://mcp.example/mcp"),
      "Bearer secret-token",
    );
    assert.equal(
      seenAuth.get("https://bearer.example/mcp"),
      "Bearer ui-bearer-tok",
    );
    assert.equal(
      seenAuth.get("https://oauth.example/mcp"),
      "Bearer ui-oauth-tok",
    );
    assert.equal(seenAuth.has("https://disabled.example/mcp"), false);
  } finally {
    db.close();
    rmSync(dir, { recursive: true, force: true });
  }
});
