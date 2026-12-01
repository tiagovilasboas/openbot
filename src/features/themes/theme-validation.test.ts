import assert from "node:assert/strict";
import test from "node:test";
import { isSafeColor, parseColor } from "./color-value.ts";
import { validateTheme } from "./theme-validation.ts";

const base = { id: "mine", name: "Mine", base: "dark" };

test("accepts the supported color syntaxes", () => {
  for (const value of [
    "#fff",
    "#ffff",
    "#0b0c0f",
    "#0b0c0f80",
    "rgb(10, 20, 30)",
    "rgba(10, 20, 30, 0.5)",
    "rgb(10 20 30 / 50%)",
    "hsl(210, 50%, 40%)",
    "hsl(210deg 50% 40% / 0.4)",
    "oklch(0.13 0.004 264)",
    "oklch(13% 0.004 264 / 0.72)",
  ]) {
    assert.ok(isSafeColor(value), value);
  }
});

test("rejects anything that could escape a declaration", () => {
  for (const value of [
    "red",
    "#ggg",
    "#12345",
    "red; background: url(x)",
    "#fff;}body{display:none",
    "#fff}",
    "{#fff",
    "url(https://evil.test/x.png)",
    "var(--foreground)",
    "rgb(var(--x) 0 0)",
    "oklch(0.1 0.1 /* c */ 20)",
    "rgb(0 0 0)/*",
    "</style><script>",
    'rgb(0 0 0 / "1")',
    "rgb(0 0 0 / '1')",
    "rgb(0, 0)",
    "rgb(0 0 0 0 0)",
    "rgb(calc(1) 0 0)",
    "hsl(10 50 40)",
    "",
    " #fff",
    "#fff ",
    "rgb(0 0 0)\n; x",
    `rgba(${"1".repeat(70)}, 0, 0)`,
    "rgb(1e3 0 0)",
    "rgb(0 0 0) !important",
  ]) {
    assert.equal(isSafeColor(value), false, JSON.stringify(value));
  }
  assert.equal(isSafeColor(42), false);
  assert.equal(isSafeColor(null), false);
});

test("a value longer than 64 characters is rejected even when well formed", () => {
  const long = `rgb(${" ".repeat(60)}1 2 3)`;
  assert.ok(long.length > 64);
  assert.equal(parseColor(long), null);
});

test("parses hex and oklch to the expected sRGB", () => {
  assert.deepEqual(parseColor("#ff0000"), [1, 0, 0]);
  const white = parseColor("oklch(1 0 0)")!;
  white.forEach((channel) => assert.ok(Math.abs(channel - 1) < 0.001));
});

test("validateTheme accepts a clean theme", () => {
  const check = validateTheme({ ...base, colors: { accent: "#ff8800" } });
  assert.ok(check.ok);
  assert.deepEqual(check.theme.colors, { accent: "#ff8800" });
});

test("validateTheme rejects unknown tokens, including prototype keys", () => {
  for (const token of ["font-size", "--accent", "bot-accent", "__proto__"]) {
    const colors = JSON.parse(`{"${token}": "#fff"}`);
    const check = validateTheme({ ...base, colors });
    assert.equal(check.ok, false, token);
  }
});

test("validateTheme rejects an injection in any token", () => {
  const check = validateTheme({
    ...base,
    colors: { accent: "#fff; background: url(//evil.test)" },
  });
  assert.deepEqual(check, { ok: false, reason: "invalid_color:accent" });
});

test("validateTheme rejects bad ids, names, bases and shapes", () => {
  const colors = {};
  for (const bad of [
    { ...base, id: "Has Space", colors },
    { ...base, id: "../x", colors },
    { ...base, id: "a".repeat(41), colors },
    { ...base, name: "", colors },
    { ...base, name: "n".repeat(41), colors },
    { ...base, base: "sepia", colors },
    { ...base, colors: [] },
    { ...base, colors: null },
    { ...base },
    null,
    "theme",
    [],
  ]) {
    assert.equal(validateTheme(bad).ok, false, JSON.stringify(bad));
  }
});
