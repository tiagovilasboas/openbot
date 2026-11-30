import assert from "node:assert/strict";
import test from "node:test";
import type { ToolDefinition } from "../../tools/tool-definition.ts";
import { decideTool } from "../../tools/tool-policy.ts";
import {
  createMcpOnDemandTools,
  loadMcpTools,
  MCP_SEARCH_LIMIT,
} from "./mcp-on-demand-tools.ts";
import { clearMcpToolCache } from "./mcp-tools.ts";

const ctx = { botId: "b", signal: new AbortController().signal };

function fakeTool(
  name: string,
  description: string,
  ran: unknown[],
  required: string[] = [],
): ToolDefinition<Record<string, unknown>> {
  return {
    name,
    description,
    parameters: {
      type: "object",
      properties: { title: { type: "string" }, body: { type: "string" } },
      required,
    },
    policy: "ask",
    allowAlways: true,
    timeoutMs: 1,
    maxResultChars: 1,
    parseArgs: (raw) => ({ ok: true, args: raw as Record<string, unknown> }),
    async run(args) {
      ran.push({ name, args });
      return { ok: true, text: `ran ${name}` };
    },
  };
}

function setup(tools: ToolDefinition<Record<string, unknown>>[]) {
  let loads = 0;
  const [search, call] = createMcpOnDemandTools(async () => {
    loads += 1;
    return tools;
  });
  return { search, call, loads: () => loads };
}

test("search filters by query, caps the list and loads the catalog once", async () => {
  const ran: unknown[] = [];
  const many = Array.from({ length: MCP_SEARCH_LIMIT + 5 }, (_, i) =>
    fakeTool(`mcp__s__bulk_${i}`, "bulk thing", ran),
  );
  const { search, loads } = setup([
    fakeTool("mcp__s__create_issue", "Create an issue", ran, ["title"]),
    ...many,
  ]);
  const hit = await search.run({ query: "ISSUE" }, ctx);
  assert.ok(hit.ok);
  assert.equal(hit.text, "mcp__s__create_issue(title*, body) Create an issue");
  const capped = await search.run({ query: "bulk" }, ctx);
  assert.ok(capped.ok);
  assert.equal(capped.text.split("\n").length, MCP_SEARCH_LIMIT + 1);
  assert.match(capped.text, /\(5 more; narrow the query\)/);
  const none = await search.run({ query: "zzz" }, ctx);
  assert.ok(none.ok && none.text === "(no matching tools)");
  assert.equal(loads(), 1);
});

test("call runs the named tool; unknown name and missing required args fail", async () => {
  const ran: unknown[] = [];
  const { call } = setup([
    fakeTool("mcp__s__create_issue", "Create", ran, ["title"]),
  ]);
  const ok = await call.run(
    { tool: "mcp__s__create_issue", arguments: { title: "T" } },
    ctx,
  );
  assert.deepEqual(ok, { ok: true, text: "ran mcp__s__create_issue" });
  assert.deepEqual(
    await call.run({ tool: "mcp__s__nope", arguments: {} }, ctx),
    { ok: false, code: "mcp_unknown_tool" },
  );
  assert.deepEqual(
    await call.run({ tool: "mcp__s__create_issue", arguments: {} }, ctx),
    { ok: false, code: "mcp_bad_args" },
  );
  assert.equal(ran.length, 1);
});

test("call validates that arguments is an object", () => {
  const { call } = setup([]);
  assert.deepEqual(call.parseArgs({ tool: "x" }), {
    ok: true,
    args: { tool: "x", arguments: {} },
  });
  for (const bad of [
    null,
    "x",
    { tool: "" },
    { tool: 1 },
    { tool: "x", arguments: "{}" },
    { tool: "x", arguments: [] },
    { tool: "x", arguments: { big: "a".repeat(100_000) } },
  ]) {
    assert.deepEqual(call.parseArgs(bad), { ok: false }, JSON.stringify(bad));
  }
});

test("mcp_call always asks, even with an allow level or a grant", () => {
  const { search, call } = setup([]);
  const grants = [{ botId: "b", toolName: call.name }];
  assert.equal(decideTool(call, "b", grants, { [call.name]: "allow" }), "ask");
  assert.equal(decideTool(call, "b", grants, {}), "ask");
  assert.equal(decideTool(call, "b", [], { [call.name]: "block" }), "block");
  assert.equal(decideTool(search, "b", [], {}), "auto");
});

test("a turn that never searches never contacts a server", async () => {
  clearMcpToolCache();
  let fetches = 0;
  const tools = await loadMcpTools(
    {
      OPENBOT_MCP_SERVERS: JSON.stringify([
        { name: "tracker", url: "https://mcp.example/mcp" },
      ]),
    },
    {
      vault: null,
      fetchImpl: (async () => {
        fetches += 1;
        return new Response("no", { status: 500 });
      }) as typeof fetch,
    },
  );
  assert.deepEqual(
    tools.map((t) => t.name),
    ["mcp_search", "mcp_call"],
  );
  assert.equal(fetches, 0);
  assert.deepEqual(await loadMcpTools({}, { vault: null }), []);
});
