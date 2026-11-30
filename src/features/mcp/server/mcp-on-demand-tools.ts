import { MAX_TOOL_ARGS_CHARS } from "../../model/tool-wire.ts";
import type { ToolDefinition } from "../../tools/tool-definition.ts";
import type { McpClientDeps } from "./mcp-client.ts";
import { loadMcpToolCatalog } from "./mcp-tools.ts";
import {
  resolveMcpServers,
  type Env,
  type ResolveMcpDeps,
} from "./mcp-runtime.ts";

type Deps = Pick<McpClientDeps, "fetchImpl"> & ResolveMcpDeps;
type Catalog = ToolDefinition<Record<string, unknown>>[];

export const MCP_SEARCH_TOOL = "mcp_search";
export const MCP_CALL_TOOL = "mcp_call";
export const MCP_SEARCH_LIMIT = 20;
const LINE_DESCRIPTION_MAX = 160;

const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

/** One catalog line: name(args, * = required) and a short description. */
function describeTool(tool: Catalog[number]): string {
  const props = Object.keys(tool.parameters.properties ?? {});
  const required = new Set(tool.parameters.required ?? []);
  const args = props.map((p) => (required.has(p) ? `${p}*` : p)).join(", ");
  return `${tool.name}(${args}) ${tool.description.slice(0, LINE_DESCRIPTION_MAX)}`.trim();
}

/** Every term of the query must appear in the tool's name or description. */
function matches(tool: Catalog[number], query: string): boolean {
  const haystack = `${tool.name} ${tool.description}`.toLowerCase();
  return query
    .toLowerCase()
    .split(/\s+/)
    .filter(Boolean)
    .every((term) => haystack.includes(term));
}

/**
 * The two fixed tools that stand in for every MCP tool: the model searches the
 * catalog, then calls one tool by name. The catalog is read on first use and
 * kept for the turn, so a turn that never touches MCP never contacts a server.
 */
export function createMcpOnDemandTools(
  loadCatalog: () => Promise<Catalog>,
): ToolDefinition<any>[] {
  let catalog: Promise<Catalog> | undefined;
  const turnCatalog = () => (catalog ??= loadCatalog());

  const search: ToolDefinition<{ query: string }> = {
    name: MCP_SEARCH_TOOL,
    description:
      "Lists tools of the connected MCP servers (name, arguments, short description). Use it before mcp_call; an empty query lists the first ones.",
    parameters: {
      type: "object",
      properties: {
        query: {
          type: "string",
          description: "Words to look for in tool names and descriptions.",
          maxLength: 200,
        },
      },
    },
    policy: "auto",
    allowAlways: false,
    timeoutMs: 30_000,
    maxResultChars: 6_000,
    parseArgs(raw) {
      if (raw === undefined || raw === null)
        return { ok: true, args: { query: "" } };
      if (!isObject(raw)) return { ok: false };
      const query = raw.query ?? "";
      return typeof query === "string" && query.length <= 200
        ? { ok: true, args: { query } }
        : { ok: false };
    },
    async run({ query }) {
      const found = (await turnCatalog()).filter((t) => matches(t, query));
      if (found.length === 0) return { ok: true, text: "(no matching tools)" };
      const lines = found.slice(0, MCP_SEARCH_LIMIT).map(describeTool);
      if (found.length > MCP_SEARCH_LIMIT) {
        lines.push(
          `(${found.length - MCP_SEARCH_LIMIT} more; narrow the query)`,
        );
      }
      return { ok: true, text: lines.join("\n") };
    },
  };

  const call: ToolDefinition<{
    tool: string;
    arguments: Record<string, unknown>;
  }> = {
    name: MCP_CALL_TOOL,
    description:
      "Calls one MCP tool found with mcp_search, by its exact name, with an arguments object. Always asks the user first.",
    parameters: {
      type: "object",
      properties: {
        tool: {
          type: "string",
          description: "Exact tool name.",
          maxLength: 64,
        },
        arguments: { type: "object", properties: {} },
      },
      required: ["tool"],
    },
    // One approval covers one call: never an always-allow for every MCP tool.
    policy: "ask",
    allowAlways: false,
    timeoutMs: 30_000,
    maxResultChars: 8_000,
    parseArgs(raw) {
      if (!isObject(raw) || typeof raw.tool !== "string" || !raw.tool) {
        return { ok: false };
      }
      const args = raw.arguments ?? {};
      if (!isObject(args)) return { ok: false };
      return JSON.stringify(args).length <= MAX_TOOL_ARGS_CHARS
        ? { ok: true, args: { tool: raw.tool, arguments: args } }
        : { ok: false };
    },
    async run({ tool, arguments: args }, ctx) {
      const target = (await turnCatalog()).find((t) => t.name === tool);
      if (!target) return { ok: false, code: "mcp_unknown_tool" };
      const missing = (target.parameters.required ?? []).some(
        (key) => !(key in args),
      );
      if (missing) return { ok: false, code: "mcp_bad_args" };
      return target.run(args, ctx);
    },
  };

  return [search, call];
}

/** The search and call pair when any MCP server is enabled; none otherwise. */
export async function loadMcpTools(
  env: Env,
  deps: Deps = {},
): Promise<ToolDefinition<any>[]> {
  const resolved = await resolveMcpServers(env, deps);
  const anyActive = resolved.servers.some(
    (s) => s.enabled && !(s.authMode === "oauth" && s.needsReauth),
  );
  if (!anyActive) return [];
  return createMcpOnDemandTools(() => loadMcpToolCatalog(env, deps));
}
