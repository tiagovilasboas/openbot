import {
  checkPublicUrl,
  type HostLookup,
} from "../../server-guard/guarded-fetch.ts";
import {
  MCP_AUTH_MODES,
  MCP_NAME_RE,
  type McpAuthMode,
  type McpServerSource,
} from "../mcp-types.ts";

export { MCP_AUTH_MODES, MCP_NAME_RE, type McpAuthMode, type McpServerSource };
const MAX_TOKEN_LENGTH = 4096;
const CONTROL_OR_SPACE = /[\p{Cc}\s]/u;

export type McpRepoResult<T> =
  { ok: true; value: T } | { ok: false; code: string };

export function mcpProviderKey(name: string): string {
  return `mcp:${name}`;
}

export function validateMcpName(value: unknown): McpRepoResult<string> {
  if (typeof value !== "string" || !MCP_NAME_RE.test(value)) {
    return { ok: false, code: "invalid_name" };
  }
  return { ok: true, value };
}

export function validateMcpAuthMode(
  value: unknown,
): McpRepoResult<McpAuthMode> {
  if (value === undefined) return { ok: true, value: "none" };
  if (
    typeof value === "string" &&
    (MCP_AUTH_MODES as readonly string[]).includes(value)
  ) {
    return { ok: true, value: value as McpAuthMode };
  }
  return { ok: false, code: "invalid_auth_mode" };
}

export function validateMcpToken(value: unknown): McpRepoResult<string> {
  if (typeof value !== "string") return { ok: false, code: "invalid_token" };
  const trimmed = value.trim();
  if (
    trimmed.length < 1 ||
    trimmed.length > MAX_TOKEN_LENGTH ||
    CONTROL_OR_SPACE.test(trimmed)
  ) {
    return { ok: false, code: "invalid_token" };
  }
  return { ok: true, value: trimmed };
}

export async function validateMcpUrl(
  raw: unknown,
  allowPrivate: boolean,
  lookup?: HostLookup,
): Promise<McpRepoResult<{ url: string; origin: string }>> {
  if (typeof raw !== "string") return { ok: false, code: "bad_url" };
  let parsed: URL;
  try {
    parsed = new URL(raw.trim());
  } catch {
    return { ok: false, code: "bad_url" };
  }
  if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
    return { ok: false, code: "bad_url" };
  }
  if (parsed.username || parsed.password) {
    return { ok: false, code: "bad_url" };
  }
  if (!allowPrivate) {
    const checked = await checkPublicUrl(parsed.href, lookup);
    if (!checked.ok) return { ok: false, code: checked.code };
    return {
      ok: true,
      value: { url: checked.url.href, origin: checked.url.origin },
    };
  }
  return { ok: true, value: { url: parsed.href, origin: parsed.origin } };
}
