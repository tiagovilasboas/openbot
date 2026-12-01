import type { ThemeBase, ThemeToken } from "./theme-types.ts";
import light from "./presets/light.json" with { type: "json" };

/**
 * The colors a theme starts from. `dark` mirrors the literal tokens in
 * src/app/globals.css (a test keeps them equal); `light` is the full light
 * preset, because the stylesheet only ships a dark ground.
 */
export const DEFAULT_COLORS: Record<
  ThemeBase,
  Partial<Record<ThemeToken, string>>
> = {
  dark: {
    background: "oklch(0.13 0.004 264)",
    foreground: "oklch(0.97 0.003 264)",
    surface: "oklch(0.18 0.005 264)",
    "surface-secondary": "oklch(0.215 0.006 264)",
    "surface-tertiary": "oklch(0.25 0.007 264)",
    overlay: "oklch(0.165 0.005 264)",
    muted: "oklch(0.72 0.01 264)",
    subtle: "oklch(0.6 0.012 264)",
    default: "oklch(0.235 0.006 264)",
    "field-background": "oklch(0.18 0.005 264)",
    accent: "oklch(0.8 0.12 212)",
    "accent-foreground": "oklch(0.2 0.03 220)",
    success: "oklch(0.78 0.15 155)",
    "success-foreground": "oklch(0.2 0.03 155)",
    warning: "oklch(0.84 0.13 80)",
    "warning-foreground": "oklch(0.22 0.03 80)",
    danger: "oklch(0.68 0.19 25)",
    "danger-foreground": "oklch(0.98 0.01 25)",
    segment: "oklch(0.3 0.008 264)",
    border: "oklch(0.27 0.007 264)",
    separator: "oklch(0.21 0.006 264)",
    backdrop: "oklch(0.06 0.004 264 / 0.72)",
    sidebar: "oklch(0.155 0.005 264)",
  },
  light: light.colors,
};
