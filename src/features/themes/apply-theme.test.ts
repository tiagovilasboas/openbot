import assert from "node:assert/strict";
import test from "node:test";
import { THEME_CACHE_KEY, applyTheme } from "./apply-theme.ts";
import { BUILTIN_THEMES } from "./presets.ts";
import { themeBootScript } from "./theme-boot-script.ts";

function fakeRoot() {
  const props = new Map<string, string>();
  const attrs = new Map<string, string>();
  const classes = new Set<string>(["dark"]);
  return {
    props,
    attrs,
    classes,
    style: {
      colorScheme: "dark",
      setProperty: (k: string, v: string) => props.set(k, v),
      removeProperty: (k: string) => props.delete(k),
    },
    setAttribute: (k: string, v: string) => attrs.set(k, v),
    classList: {
      toggle: (name: string, on: boolean) =>
        on ? classes.add(name) : classes.delete(name),
    },
  };
}

function fakeStorage(initial: Record<string, string> = {}) {
  const data = new Map(Object.entries(initial));
  return {
    data,
    getItem: (k: string) => data.get(k) ?? null,
    setItem: (k: string, v: string) => void data.set(k, v),
    removeItem: (k: string) => void data.delete(k),
  };
}

const byId = (id: string) => BUILTIN_THEMES.find((t) => t.id === id)!;

test("the light theme sets the base, the class, color-scheme and all tokens", () => {
  const root = fakeRoot();
  const storage = fakeStorage();
  applyTheme(byId("light"), root as unknown as HTMLElement, storage);
  assert.equal(root.attrs.get("data-theme"), "light");
  assert.equal(root.classes.has("dark"), false);
  assert.equal(root.style.colorScheme, "light");
  assert.equal(root.props.get("--background"), "#fafafa");
  assert.ok(storage.data.has(THEME_CACHE_KEY));
});

test("the default theme clears every override and the cache", () => {
  const root = fakeRoot();
  const storage = fakeStorage();
  applyTheme(byId("graphite"), root as unknown as HTMLElement, storage);
  assert.ok(root.props.size > 0);
  applyTheme(byId("true-black"), root as unknown as HTMLElement, storage);
  assert.equal(root.props.size, 0);
  assert.equal(root.attrs.get("data-theme"), "dark");
  assert.equal(root.classes.has("dark"), true);
  assert.equal(storage.data.size, 0);
});

function runBoot(cache: unknown) {
  const root = fakeRoot();
  const storage = fakeStorage(
    cache === undefined ? {} : { [THEME_CACHE_KEY]: JSON.stringify(cache) },
  );
  new Function("document", "localStorage", themeBootScript())(
    { documentElement: root },
    storage,
  );
  return root;
}

test("the boot script repeats the cached theme before paint", () => {
  const cache = { base: "light", vars: { "--background": "#fafafa" } };
  const root = runBoot(cache);
  assert.equal(root.attrs.get("data-theme"), "light");
  assert.equal(root.classes.has("dark"), false);
  assert.equal(root.props.get("--background"), "#fafafa");
});

test("the boot script ignores a missing or damaged cache", () => {
  assert.equal(runBoot(undefined).attrs.size, 0);
  assert.equal(runBoot({ base: "neon", vars: {} }).attrs.size, 0);
  assert.equal(runBoot({ base: "dark", vars: null }).attrs.size, 0);
});

test("the boot script sets only allowlisted tokens with plain color values", () => {
  const root = runBoot({
    base: "dark",
    vars: {
      "--accent": "#ff8800",
      "--evil": "#fff",
      "--background": "url(https://evil.test/x)",
      "--foreground": "var(--accent)",
      "--muted": "red; background: blue",
    },
  });
  assert.deepEqual([...root.props.entries()], [["--accent", "#ff8800"]]);
});
