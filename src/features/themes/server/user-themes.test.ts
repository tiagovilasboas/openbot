import assert from "node:assert/strict";
import {
  mkdirSync,
  mkdtempSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { handleListThemes } from "./themes-handler.ts";
import {
  MAX_THEME_BYTES,
  MAX_THEME_FILES,
  loadUserThemes,
  userThemesDir,
} from "./user-themes.ts";

function withDir(run: (dir: string) => void) {
  const dir = mkdtempSync(join(tmpdir(), "openbot-themes-"));
  try {
    run(dir);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

const theme = (id: string, colors: object = {}) =>
  JSON.stringify({ id, name: id, base: "dark", colors });

test("a missing folder is an empty list", () => {
  withDir((dir) => {
    assert.deepEqual(loadUserThemes(join(dir, "nope")), {
      themes: [],
      skipped: [],
    });
  });
});

test("loads valid files in name order and flags low contrast", () => {
  withDir((dir) => {
    writeFileSync(join(dir, "b.json"), theme("bee", { accent: "#ff8800" }));
    writeFileSync(
      join(dir, "a.json"),
      theme("aye", { foreground: "#444444", background: "#333333" }),
    );
    writeFileSync(join(dir, "notes.txt"), "ignored");
    const { themes, skipped } = loadUserThemes(dir);
    assert.deepEqual(
      themes.map((t) => [t.id, t.source]),
      [
        ["aye", "user"],
        ["bee", "user"],
      ],
    );
    assert.equal(themes[0].lowContrast, true);
    assert.deepEqual(skipped, []);
  });
});

test("skips invalid files with a reason", () => {
  withDir((dir) => {
    writeFileSync(join(dir, "bad-json.json"), "{nope");
    writeFileSync(
      join(dir, "inject.json"),
      theme("inject", { accent: "red;}" }),
    );
    writeFileSync(join(dir, "builtin.json"), theme("light"));
    writeFileSync(join(dir, "one.json"), theme("same"));
    writeFileSync(join(dir, "two.json"), theme("same"));
    mkdirSync(join(dir, "folder.json"));
    const { themes, skipped } = loadUserThemes(dir);
    assert.deepEqual(
      themes.map((t) => t.id),
      ["same"],
    );
    assert.deepEqual(
      Object.fromEntries(skipped.map((s) => [s.file, s.reason])),
      {
        "bad-json.json": "invalid_json",
        "inject.json": "invalid_color:accent",
        "builtin.json": "duplicate_id",
        "two.json": "duplicate_id",
        "folder.json": "not_a_file",
      },
    );
  });
});

test("a file over 16 KB is skipped without being parsed", () => {
  withDir((dir) => {
    const padding = " ".repeat(MAX_THEME_BYTES);
    writeFileSync(join(dir, "big.json"), theme("big") + padding);
    writeFileSync(join(dir, "ok.json"), theme("ok"));
    const { themes, skipped } = loadUserThemes(dir);
    assert.deepEqual(
      themes.map((t) => t.id),
      ["ok"],
    );
    assert.deepEqual(skipped, [{ file: "big.json", reason: "too_large" }]);
  });
});

test("only the first 20 files are read", () => {
  withDir((dir) => {
    for (let i = 0; i < MAX_THEME_FILES + 3; i++) {
      const id = `t${String(i).padStart(2, "0")}`;
      writeFileSync(join(dir, `${id}.json`), theme(id));
    }
    const { themes, skipped } = loadUserThemes(dir);
    assert.equal(themes.length, MAX_THEME_FILES);
    assert.deepEqual(
      skipped.map((s) => s.reason),
      ["too_many_files", "too_many_files", "too_many_files"],
    );
  });
});

test("a symlink is not followed", () => {
  withDir((dir) => {
    writeFileSync(join(dir, "real.txt"), theme("linked"));
    symlinkSync(join(dir, "real.txt"), join(dir, "link.json"));
    const { themes, skipped } = loadUserThemes(dir);
    assert.deepEqual(themes, []);
    assert.deepEqual(skipped, [{ file: "link.json", reason: "not_a_file" }]);
  });
});

test("the folder is `themes` inside the data dir override", () => {
  const before = process.env.OPENBOT_DATA_DIR;
  process.env.OPENBOT_DATA_DIR = join(tmpdir(), "openbot-data-x");
  try {
    assert.equal(userThemesDir(), join(tmpdir(), "openbot-data-x", "themes"));
  } finally {
    if (before === undefined) delete process.env.OPENBOT_DATA_DIR;
    else process.env.OPENBOT_DATA_DIR = before;
  }
});

test("GET /api/themes returns the themes, the skipped files and the folder", async () => {
  await withDirAsync(async (dir) => {
    writeFileSync(join(dir, "ok.json"), theme("ok"));
    writeFileSync(join(dir, "bad.json"), "[]");
    const response = handleListThemes(dir);
    assert.equal(response.headers.get("cache-control"), "no-store");
    const body = (await response.json()) as {
      themes: { id: string }[];
      skipped: { file: string }[];
      directory: string;
    };
    assert.deepEqual(
      body.themes.map((t) => t.id),
      ["ok"],
    );
    assert.deepEqual(
      body.skipped.map((s) => s.file),
      ["bad.json"],
    );
    assert.equal(body.directory, dir);
  });
});

async function withDirAsync(run: (dir: string) => Promise<void>) {
  const dir = mkdtempSync(join(tmpdir(), "openbot-themes-"));
  try {
    await run(dir);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}
