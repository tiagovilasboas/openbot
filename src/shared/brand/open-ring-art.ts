/*
 * The Open Bot mark: an "O" open at the top right, a spark in the gap and two
 * pill eyes inside. It is drawn like a crew avatar (colour body, graphite
 * pencil outline with a second pass, hatches on the shade side at the bottom
 * right, catchlight eyes), so it belongs to the same set. Pure geometry on a
 * 0 0 100 100 viewBox, shared by the React mark, the static icon and the PNGs.
 * The wobble is seeded, so the drawing is the same on every run.
 */

export interface SvgNode {
  tag: "rect" | "path" | "circle" | "ellipse" | "clipPath" | "g";
  attrs: Record<string, string | number>;
  children?: SvgNode[];
}

export const RING = {
  body: "#5FD4E8",
  spark: "#F4F5F7",
  eyes: "#F4F5F7",
  pencil: "#24242B",
  tile: "#0B0C0E",
} as const;

// Below this size the hatching and the second pencil pass turn to noise.
export const DETAIL_FROM = 48;

const CENTER = 50;
const RADIUS = 36;
const BAND = 9.6;
// The gap sits between these two angles (degrees, counter-clockwise from the
// right), which puts it at the top right.
const GAP_FROM = 33;
const GAP_TO = 67;
const SPARK = { x: 76.4, y: 18.8, r: 4.2 };
const EYES = { gap: 16, width: 8.4, height: 17, y: 49.4 };

function seeded(seed: number): () => number {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const fixed = (v: number) => Math.round(v * 10) / 10;
const polar = (angle: number, radius: number): [number, number] => {
  const a = (angle * Math.PI) / 180;
  return [CENTER + radius * Math.cos(a), CENTER - radius * Math.sin(a)];
};

/** The ring as one closed contour of lightly wobbled points, smoothed. */
function ringBody(): string {
  const random = seeded(20261204);
  const wobble = () => (random() * 2 - 1) * 0.55;
  const outer = RADIUS + BAND / 2;
  const inner = RADIUS - BAND / 2;
  const sweep = 360 - (GAP_TO - GAP_FROM);
  const steps = 30;
  const points: [number, number][] = [];
  const arc = (radius: number, from: number, to: number) => {
    for (let i = 0; i <= steps; i++) {
      points.push(polar(from + ((to - from) * i) / steps, radius + wobble()));
    }
  };
  // A round cap: a half circle of the band's width around the arc's end.
  const cap = (angle: number, facing: number) => {
    const [cx, cy] = polar(angle, RADIUS);
    for (let i = 1; i < 6; i++) {
      const a = ((facing + 90 - (180 * i) / 6) * Math.PI) / 180;
      points.push([
        cx + (BAND / 2) * Math.cos(a),
        cy - (BAND / 2) * Math.sin(a),
      ]);
    }
  };
  const end = GAP_FROM - sweep;
  arc(outer, GAP_FROM, end);
  cap(end, end - 90);
  arc(inner, end, GAP_FROM);
  cap(GAP_FROM, GAP_FROM + 90);
  const at = (i: number) => points[(i + points.length) % points.length]!;
  const mid = (i: number): [number, number] => [
    (at(i)[0] + at(i + 1)[0]) / 2,
    (at(i)[1] + at(i + 1)[1]) / 2,
  ];
  const first = mid(-1);
  let d = `M${fixed(first[0])} ${fixed(first[1])}`;
  for (let i = 0; i < points.length; i++) {
    const m = mid(i);
    d += `Q${fixed(at(i)[0])} ${fixed(at(i)[1])} ${fixed(m[0])} ${fixed(m[1])}`;
  }
  return `${d}Z`;
}

/** Pencil hatches up and to the right, on the lower-right shade side. */
function hatches(): string {
  const random = seeded(20261205);
  const bow = () => (random() * 2 - 1) * 0.7;
  let d = "";
  for (let c = 110; c <= 158; c += 6.5) {
    const from = [c - 96 + bow(), 96 + bow()] as const;
    const to = [c - 4 + bow(), 4 + bow()] as const;
    const mx = (from[0] + to[0]) / 2 + bow();
    const my = (from[1] + to[1]) / 2 + bow();
    d += `M${fixed(from[0])} ${fixed(from[1])}Q${fixed(mx)} ${fixed(my)} ${fixed(to[0])} ${fixed(to[1])}`;
  }
  return d;
}

export const RING_BODY = ringBody();
const RING_HATCHES = hatches();

export interface OpenRingOptions {
  /** Hatching and the second pencil pass; off for favicon sizes. */
  detail: boolean;
  /** Pencil outline width in viewBox units; thicker keeps ~1 px when small. */
  outline: number;
  /** Id for the clip that keeps the shading on the ring. */
  clipId: string;
  /** Draw the rounded app tile behind the mark. */
  tile?: boolean;
}

/** The outline width that stays about 1 px wide at a given rendered size. */
export function outlineFor(size?: number | string): number {
  if (typeof size !== "number") return 4;
  return 2 * Math.min(2.4, Math.max(1.2, 100 / Math.max(size, 1)));
}

export function isDetailed(size?: number | string): boolean {
  return typeof size !== "number" || size >= DETAIL_FROM;
}

export function openRingLayers(options: OpenRingOptions): SvgNode[] {
  const { detail, outline, clipId } = options;
  const pencil = {
    fill: "none",
    stroke: RING.pencil,
    strokeLinejoin: "round",
    strokeLinecap: "round",
  };
  const nodes: SvgNode[] = [];
  if (options.tile) {
    nodes.push({
      tag: "rect",
      attrs: { width: 100, height: 100, rx: 22, fill: RING.tile },
    });
  }
  nodes.push({
    tag: "clipPath",
    attrs: { id: clipId },
    children: [{ tag: "path", attrs: { d: RING_BODY } }],
  });
  nodes.push({ tag: "path", attrs: { d: RING_BODY, fill: RING.body } });
  const shade: SvgNode[] = [
    {
      tag: "ellipse",
      attrs: { cx: 70, cy: 88, rx: 44, ry: 26, fill: "#000", opacity: 0.14 },
    },
  ];
  if (detail) {
    shade.push({
      tag: "path",
      attrs: {
        d: RING_HATCHES,
        ...pencil,
        strokeWidth: 1.1,
        strokeOpacity: 0.32,
      },
    });
  }
  shade.push({
    tag: "ellipse",
    attrs: {
      cx: 21.5,
      cy: 30,
      rx: 9,
      ry: 4.2,
      transform: "rotate(-55 21.5 30)",
      fill: "#fff",
      opacity: 0.42,
    },
  });
  nodes.push({
    tag: "g",
    attrs: { clipPath: `url(#${clipId})` },
    children: shade,
  });
  nodes.push({
    tag: "path",
    attrs: { d: RING_BODY, ...pencil, strokeWidth: outline },
  });
  if (detail) {
    nodes.push({
      tag: "path",
      attrs: {
        d: RING_BODY,
        ...pencil,
        strokeWidth: 1.1,
        strokeOpacity: 0.35,
        transform: "translate(1.4 -1)",
      },
    });
  }
  nodes.push({
    tag: "circle",
    attrs: {
      cx: SPARK.x,
      cy: SPARK.y,
      r: SPARK.r,
      fill: RING.spark,
      stroke: RING.pencil,
      strokeWidth: outline * 0.7,
    },
  });
  for (const sign of [-1, 1]) {
    const x = CENTER + (sign * EYES.gap) / 2;
    nodes.push({
      tag: "rect",
      attrs: {
        x: x - EYES.width / 2,
        y: EYES.y - EYES.height / 2,
        width: EYES.width,
        height: EYES.height,
        rx: EYES.width / 2,
        fill: RING.eyes,
        stroke: RING.pencil,
        strokeWidth: outline * 0.45,
      },
    });
    nodes.push({
      tag: "circle",
      attrs: {
        cx: x - 0.6,
        cy: EYES.y - EYES.height / 2 + 4,
        r: 2,
        fill: RING.pencil,
      },
    });
  }
  return nodes;
}

const attributeName = (key: string) =>
  key.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`);

function serialize({ tag, attrs, children }: SvgNode): string {
  const list = Object.entries(attrs)
    .map(([key, value]) => `${attributeName(key)}="${value}"`)
    .join(" ");
  if (!children) return `<${tag} ${list}/>`;
  return `<${tag} ${list}>${children.map(serialize).join("")}</${tag}>`;
}

/** A standalone SVG document of the mark. */
export function openRingSvg(options: OpenRingOptions): string {
  const body = openRingLayers(options)
    .map((node) => `  ${serialize(node)}`)
    .join("\n");
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100">\n${body}\n</svg>\n`;
}

/** The static icon in public/: full pencil treatment on a clear ground. */
export const STATIC_ICON: OpenRingOptions = {
  detail: true,
  outline: 2.4,
  clipId: "open-ring-clip",
};
