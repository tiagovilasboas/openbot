import { parseColor, type Rgb } from "./color-value.ts";
import { DEFAULT_COLORS } from "./default-colors.ts";
import type { Theme, ThemeToken } from "./theme-types.ts";

export const AA_RATIO = 4.5;

/** The text/ground pairs every theme has to keep readable. */
export const REQUIRED_PAIRS: ReadonlyArray<[ThemeToken, ThemeToken]> = [
  ["foreground", "background"],
  ["muted", "background"],
  ["accent-foreground", "accent"],
  ["danger-foreground", "danger"],
];

const linear = (c: number) =>
  c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;

function luminance([r, g, b]: Rgb): number {
  return 0.2126 * linear(r) + 0.7152 * linear(g) + 0.0722 * linear(b);
}

/** WCAG 2 contrast ratio between two colors, 1 to 21. */
export function contrastRatio(a: Rgb, b: Rgb): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

/** The pairs of a theme that miss AA, as "text/ground" labels. */
export function failingPairs(theme: Theme): string[] {
  const colors = { ...DEFAULT_COLORS[theme.base], ...theme.colors };
  return REQUIRED_PAIRS.filter(([text, ground]) => {
    const a = parseColor(colors[text]);
    const b = parseColor(colors[ground]);
    return !a || !b || contrastRatio(a, b) < AA_RATIO;
  }).map(([text, ground]) => `${text}/${ground}`);
}

export const isLowContrast = (theme: Theme): boolean =>
  failingPairs(theme).length > 0;
