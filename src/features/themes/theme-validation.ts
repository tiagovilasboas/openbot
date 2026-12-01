import { isSafeColor } from "./color-value.ts";
import {
  isThemeToken,
  type Theme,
  type ThemeBase,
  type ThemeToken,
} from "./theme-types.ts";

const ID = /^[a-z0-9][a-z0-9-]{0,39}$/;
const MAX_NAME = 40;

export type ThemeCheck =
  { ok: true; theme: Theme } | { ok: false; reason: string };

const fail = (reason: string): ThemeCheck => ({ ok: false, reason });

export function isThemeId(value: unknown): value is string {
  return typeof value === "string" && ID.test(value);
}

/**
 * Validates a theme read from a file or a request. Nothing is repaired: one
 * unknown token or one color that is not plain color syntax rejects it all,
 * so only validated values can ever be turned into CSS.
 */
export function validateTheme(raw: unknown): ThemeCheck {
  if (typeof raw !== "object" || raw === null || Array.isArray(raw)) {
    return fail("not_an_object");
  }
  const { id, name, base, colors } = raw as Record<string, unknown>;
  if (!isThemeId(id)) return fail("invalid_id");
  if (typeof name !== "string" || name.trim() === "") {
    return fail("invalid_name");
  }
  if (name.length > MAX_NAME) return fail("invalid_name");
  if (base !== "dark" && base !== "light") return fail("invalid_base");
  if (typeof colors !== "object" || colors === null || Array.isArray(colors)) {
    return fail("invalid_colors");
  }
  const clean: Partial<Record<ThemeToken, string>> = {};
  for (const [token, value] of Object.entries(colors)) {
    if (!isThemeToken(token))
      return fail(`unknown_token:${token.slice(0, 40)}`);
    if (!isSafeColor(value)) return fail(`invalid_color:${token}`);
    clean[token] = value;
  }
  return {
    ok: true,
    theme: { id, name: name.trim(), base: base as ThemeBase, colors: clean },
  };
}
