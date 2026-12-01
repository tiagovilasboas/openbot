/**
 * The color tokens a theme may set: an explicit allowlist, never a pattern.
 * Tokens that only alias another one (surface-foreground, field-foreground...)
 * follow `foreground` on their own and are not themeable.
 */
export const THEME_TOKENS = [
  "background",
  "foreground",
  "surface",
  "surface-secondary",
  "surface-tertiary",
  "overlay",
  "muted",
  "subtle",
  "default",
  "field-background",
  "accent",
  "accent-foreground",
  "success",
  "success-foreground",
  "warning",
  "warning-foreground",
  "danger",
  "danger-foreground",
  "segment",
  "border",
  "separator",
  "backdrop",
  "sidebar",
] as const;

export type ThemeToken = (typeof THEME_TOKENS)[number];

export type ThemeBase = "dark" | "light";

export interface Theme {
  id: string;
  name: string;
  base: ThemeBase;
  colors: Partial<Record<ThemeToken, string>>;
}

/** A theme as listed to the UI: where it came from and whether it reads well. */
export interface ThemeEntry extends Theme {
  source: "builtin" | "user";
  /** A required text/background pair misses WCAG AA (4.5:1). */
  lowContrast: boolean;
}

export const DEFAULT_THEME_ID = "true-black";

export function isThemeToken(value: string): value is ThemeToken {
  return (THEME_TOKENS as readonly string[]).includes(value);
}
