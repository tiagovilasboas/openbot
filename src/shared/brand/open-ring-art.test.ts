import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

import {
  RING,
  STATIC_ICON,
  isDetailed,
  openRingLayers,
  openRingSvg,
  outlineFor,
} from "./open-ring-art.ts";

const small = { detail: false, outline: 4.8, clipId: "c" };

test("public/openbot-icon.svg matches the drawn mark", () => {
  const onDisk = readFileSync(
    new URL("../../../public/openbot-icon.svg", import.meta.url),
    "utf8",
  );
  assert.equal(
    onDisk,
    openRingSvg(STATIC_ICON),
    "run `npm run brand:draw` after changing the mark",
  );
});

test("the mark is a ring body, a spark and two pill eyes", () => {
  const layers = openRingLayers(STATIC_ICON);
  const ring = layers.filter(
    (n) => n.tag === "path" && n.attrs.fill === RING.body,
  );
  assert.equal(ring.length, 1);
  const sparks = layers.filter(
    (n) => n.tag === "circle" && n.attrs.fill === RING.spark,
  );
  assert.equal(sparks.length, 1);
  assert.equal(sparks[0]!.tag, "circle");
  const eyes = layers.filter(
    (n) => n.tag === "rect" && n.attrs.fill === RING.eyes,
  );
  assert.equal(eyes.length, 2);
  for (const eye of eyes) {
    assert.equal(Number(eye.attrs.rx), Number(eye.attrs.width) / 2);
    assert.ok(Number(eye.attrs.height) > Number(eye.attrs.width));
  }
});

test("the ring is open at the top right", () => {
  const body = openRingLayers(STATIC_ICON).find(
    (n) => n.attrs.fill === RING.body,
  );
  const numbers = String(body?.attrs.d)
    .match(/-?\d+(?:\.\d+)?/g)!
    .map(Number);
  const points: [number, number][] = [];
  for (let i = 0; i + 1 < numbers.length; i += 2) {
    points.push([numbers[i]!, numbers[i + 1]!]);
  }
  // The gap's middle, on the ring's own radius at 50 degrees.
  const [gx, gy] = [50 + 36 * Math.cos(0.873), 50 - 36 * Math.sin(0.873)];
  assert.ok(points.every(([x, y]) => Math.hypot(x - gx, y - gy) > 4));
});

test("small sizes are a clean outline and fill, no hatches or second pass", () => {
  const full = openRingLayers({ ...small, detail: true });
  const clean = openRingLayers(small);
  assert.ok(clean.length < full.length);
  assert.equal(isDetailed(32), false);
  assert.equal(isDetailed(64), true);
  assert.equal(isDetailed("var(--brand-avatar)"), true);
  assert.ok(outlineFor(16) > outlineFor(192));
});

test("the static icon carries no tile and stays on the 100 box", () => {
  const svg = openRingSvg(STATIC_ICON);
  assert.doesNotMatch(svg, /<rect width="100"/);
  assert.match(svg, /viewBox="0 0 100 100"/);
  assert.match(
    openRingSvg({ ...STATIC_ICON, tile: true }),
    /<rect width="100"/,
  );
});
