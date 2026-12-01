/**
 * Parses the only color syntaxes a theme may use. A value is accepted when it
 * parses here, so the validator and the contrast math cannot disagree and
 * nothing else (a `;`, a `url(`, a `var(`) ever reaches a style declaration.
 */
export type Rgb = [number, number, number]; // sRGB channels, 0 to 1

const MAX_LENGTH = 64;
const HEX = /^#([0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})$/i;
const FUNCTION = /^(rgba?|hsla?|oklch)\(([0-9a-z.%,/\s+-]*)\)$/i;
const NUMBER = /^[+-]?(\d+\.?\d*|\.\d+)(%|deg)?$/;

const clamp01 = (n: number) => Math.min(1, Math.max(0, n));

function parseHex(value: string): Rgb | null {
  const match = HEX.exec(value);
  if (!match) return null;
  let digits = match[1];
  if (digits.length <= 4) digits = [...digits].map((d) => d + d).join("");
  const channel = (i: number) => parseInt(digits.slice(i, i + 2), 16) / 255;
  return [channel(0), channel(2), channel(4)];
}

const gamma = (c: number) =>
  c <= 0.0031308 ? 12.92 * c : 1.055 * Math.abs(c) ** (1 / 2.4) - 0.055;

function oklchToRgb(l: number, c: number, hue: number): Rgb {
  const h = (hue * Math.PI) / 180;
  const a = c * Math.cos(h);
  const b = c * Math.sin(h);
  const l_ = (l + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const m_ = (l - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const s_ = (l - 0.0894841775 * a - 1.291485548 * b) ** 3;
  const r = 4.0767416621 * l_ - 3.3077115913 * m_ + 0.2309699292 * s_;
  const g = -1.2684380046 * l_ + 2.6097574011 * m_ - 0.3413193965 * s_;
  const bl = -0.0041960863 * l_ - 0.7034186147 * m_ + 1.707614701 * s_;
  return [clamp01(gamma(r)), clamp01(gamma(g)), clamp01(gamma(bl))];
}

function hslToRgb(h: number, s: number, l: number): Rgb {
  const k = (n: number) => (n + h / 30) % 12;
  const a = s * Math.min(l, 1 - l);
  const f = (n: number) =>
    l - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1)));
  return [clamp01(f(0)), clamp01(f(8)), clamp01(f(4))];
}

function parseFunction(value: string): Rgb | null {
  const match = FUNCTION.exec(value);
  if (!match) return null;
  const name = match[1].toLowerCase().replace(/a$/, "");
  const args = match[2].split(/[\s,/]+/).filter(Boolean);
  if (args.length < 3 || args.length > 4) return null;
  if (!args.every((arg) => NUMBER.test(arg))) return null;
  const n = args.map((arg) => parseFloat(arg));
  const pct = args.map((arg) => arg.endsWith("%"));
  const deg = args.map((arg) => arg.endsWith("deg"));
  if (name === "rgb") {
    if (deg.some(Boolean)) return null;
    return [0, 1, 2].map((i) =>
      clamp01(pct[i] ? n[i] / 100 : n[i] / 255),
    ) as Rgb;
  }
  if (name === "hsl") {
    if (!pct[1] || !pct[2] || pct[0]) return null;
    const hue = ((n[0] % 360) + 360) % 360;
    return hslToRgb(hue, clamp01(n[1] / 100), clamp01(n[2] / 100));
  }
  // oklch: L is a number or a percentage; chroma is a plain number and the
  // hue a number or degrees. Percent chroma or hue is legal CSS, not worth it.
  if (pct[1] || pct[2] || deg[0] || deg[1]) return null;
  const lightness = clamp01(pct[0] ? n[0] / 100 : n[0]);
  return oklchToRgb(lightness, Math.max(0, n[1]), n[2]);
}

/** The color as sRGB, or null when the value is not an accepted color. */
export function parseColor(value: unknown): Rgb | null {
  if (typeof value !== "string") return null;
  if (value.length === 0 || value.length > MAX_LENGTH) return null;
  return value.startsWith("#") ? parseHex(value) : parseFunction(value);
}

export function isSafeColor(value: unknown): value is string {
  return parseColor(value) !== null;
}
