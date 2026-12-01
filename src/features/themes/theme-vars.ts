import { DEFAULT_COLORS } from "./default-colors.ts";
import { THEME_TOKENS, type Theme, type ThemeToken } from "./theme-types.ts";

/** Every color the theme resolves to, unset tokens taking the base's value. */
export function effectiveColors(
  theme: Theme,
): Partial<Record<ThemeToken, string>> {
  return { ...DEFAULT_COLORS[theme.base], ...theme.colors };
}

/**
 * The CSS custom properties to set on the root element. The dark base only
 * sends what the theme overrides (the stylesheet already is dark); the light
 * base sends every token, as the stylesheet ships no light ground.
 */
export function themeVariables(theme: Theme): Record<string, string> {
  const colors = theme.base === "light" ? effectiveColors(theme) : theme.colors;
  const vars: Record<string, string> = {};
  for (const token of THEME_TOKENS) {
    const value = colors[token];
    if (value !== undefined) vars[`--${token}`] = value;
  }
  return vars;
}
