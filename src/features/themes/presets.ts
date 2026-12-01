import graphite from "./presets/graphite.json" with { type: "json" };
import light from "./presets/light.json" with { type: "json" };
import trueBlack from "./presets/true-black.json" with { type: "json" };
import { isLowContrast } from "./contrast.ts";
import type { ThemeEntry } from "./theme-types.ts";
import { validateTheme } from "./theme-validation.ts";

/** The themes that ship with the app; the first one is the default. */
export const BUILTIN_THEMES: readonly ThemeEntry[] = [
  trueBlack,
  graphite,
  light,
].map((raw) => {
  const check = validateTheme(raw);
  if (!check.ok) throw new Error(`Built-in theme ${raw.id}: ${check.reason}`);
  return {
    ...check.theme,
    source: "builtin" as const,
    lowContrast: isLowContrast(check.theme),
  };
});

export function isBuiltinThemeId(id: string): boolean {
  return BUILTIN_THEMES.some((theme) => theme.id === id);
}
