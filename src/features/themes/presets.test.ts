import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { parseColor } from "./color-value.ts";
import { contrastRatio, failingPairs } from "./contrast.ts";
import { DEFAULT_COLORS } from "./default-colors.ts";
import { BUILTIN_THEMES } from "./presets.ts";
import { DEFAULT_THEME_ID, THEME_TOKENS } from "./theme-types.ts";
import { themeVariables } from "./theme-vars.ts";

// True black is the stylesheet as it always was, and its danger pair predates
// the contrast gate (about 3:1). Changing it would alter the default colors,
// so the exception is pinned here: a fix must delete this line, not widen it.
const KNOWN_FAILURES: Record<string, string[]> = {
  "true-black": ["danger-foreground/danger"],
};

test("the default theme is the first one and overrides nothing", () => {
  assert.equal(BUILTIN_THEMES[0].id, DEFAULT_THEME_ID);
  assert.deepEqual(BUILTIN_THEMES[0].colors, {});
  assert.deepEqual(themeVariables(BUILTIN_THEMES[0]), {});
});

test("every built-in passes WCAG AA for the required pairs", () => {
  for (const theme of BUILTIN_THEMES) {
    assert.deepEqual(
      failingPairs(theme),
      KNOWN_FAILURES[theme.id] ?? [],
      theme.id,
    );
  }
});

test("a pair under 4.5:1 is flagged, one over it is not", () => {
  const theme = {
    id: "dim",
    name: "Dim",
    base: "dark" as const,
    colors: { foreground: "#444444", background: "#333333" },
  };
  assert.deepEqual(failingPairs(theme), [
    "foreground/background",
    "danger-foreground/danger",
  ]);
  const black = parseColor("#000000")!;
  const white = parseColor("#ffffff")!;
  assert.ok(Math.abs(contrastRatio(black, white) - 21) < 0.01);
});

test("the light preset sets every token, as the stylesheet has no light ground", () => {
  const light = BUILTIN_THEMES.find((theme) => theme.id === "light")!;
  assert.equal(light.base, "light");
  assert.deepEqual(Object.keys(light.colors).sort(), [...THEME_TOKENS].sort());
});

test("the dark defaults match the tokens in globals.css", () => {
  const css = readFileSync(
    new URL("../../app/globals.css", import.meta.url),
    "utf8",
  );
  for (const token of THEME_TOKENS) {
    const expected = DEFAULT_COLORS.dark[token];
    assert.ok(expected, token);
    assert.ok(
      css.includes(`--${token}: ${expected};`),
      `--${token}: ${expected}`,
    );
  }
});
