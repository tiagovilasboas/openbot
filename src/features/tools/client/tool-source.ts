import type { ToolLevelEntry } from "./levels-api.ts";

/** Where a tool comes from, for grouping the level list. */
export type ToolSource =
  "github" | "web" | "workspace" | "bots" | "mcp" | "general";

/** Display order of the groups. */
export const TOOL_SOURCES: readonly ToolSource[] = [
  "github",
  "web",
  "workspace",
  "bots",
  "mcp",
  "general",
];

export function toolSource(name: string): ToolSource {
  if (name.startsWith("mcp__")) return "mcp";
  if (name.startsWith("github_")) return "github";
  if (name === "read_page" || name === "render_page") return "web";
  if (name.startsWith("workspace_")) return "workspace";
  if (name === "create_bot" || name === "update_bot") return "bots";
  return "general";
}

export interface ToolGroup {
  source: ToolSource;
  tools: ToolLevelEntry[];
}

/** The tools split by source, in display order; empty groups are dropped. */
export function groupTools(tools: ToolLevelEntry[]): ToolGroup[] {
  return TOOL_SOURCES.map((source) => ({
    source,
    tools: tools.filter((tool) => toolSource(tool.name) === source),
  })).filter((group) => group.tools.length > 0);
}

/** Above this many tools the groups start collapsed. */
export const COLLAPSE_ABOVE = 8;

/** Tools the user moved off the default "ask": allowed or blocked. */
export function countChanged(tools: ToolLevelEntry[]) {
  const changed = tools.filter((tool) => tool.canAsk && tool.level !== "ask");
  return {
    allow: changed.filter((tool) => tool.level === "allow").length,
    block: changed.filter((tool) => tool.level === "block").length,
  };
}
