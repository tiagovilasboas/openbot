export const MCP_NAME_RE = /^[a-z0-9_-]{1,24}$/;
export const MCP_AUTH_MODES = ["none", "bearer", "oauth"] as const;

export type McpAuthMode = (typeof MCP_AUTH_MODES)[number];
export type McpServerSource = "env" | "ui";
