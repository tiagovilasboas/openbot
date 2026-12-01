import { lstatSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { resolveDataDir } from "../../../shared/local-store/data-dir.ts";
import { isLowContrast } from "../contrast.ts";
import { isBuiltinThemeId } from "../presets.ts";
import type { ThemeEntry } from "../theme-types.ts";
import { validateTheme } from "../theme-validation.ts";

export const MAX_THEME_FILES = 20;
export const MAX_THEME_BYTES = 16 * 1024;

export interface SkippedTheme {
  file: string;
  reason: string;
}

export interface UserThemes {
  themes: ThemeEntry[];
  skipped: SkippedTheme[];
}

/** Where the theme files live: `themes` inside the data directory. */
export function userThemesDir(): string {
  return join(resolveDataDir(), "themes");
}

function listJsonFiles(dir: string): string[] {
  try {
    return readdirSync(dir)
      .filter((name) => name.endsWith(".json"))
      .sort();
  } catch {
    return []; // No folder yet is the normal case.
  }
}

/**
 * Reads the user's theme files. A file that cannot be used is skipped with a
 * reason, never an error: the folder is hand-edited. Only the first
 * MAX_THEME_FILES files (by name) are looked at.
 */
export function loadUserThemes(dir: string): UserThemes {
  const themes: ThemeEntry[] = [];
  const skipped: SkippedTheme[] = [];
  const files = listJsonFiles(dir);
  for (const file of files.slice(MAX_THEME_FILES)) {
    skipped.push({ file, reason: "too_many_files" });
  }
  for (const file of files.slice(0, MAX_THEME_FILES)) {
    const path = join(dir, file);
    let text: string;
    try {
      const stat = lstatSync(path);
      if (!stat.isFile()) throw new Error("not_a_file");
      if (stat.size > MAX_THEME_BYTES) throw new Error("too_large");
      text = readFileSync(path, "utf8");
    } catch (error) {
      const reason = error instanceof Error ? error.message : "unreadable";
      skipped.push({
        file,
        reason: ["not_a_file", "too_large"].includes(reason)
          ? reason
          : "unreadable",
      });
      continue;
    }
    let raw: unknown;
    try {
      raw = JSON.parse(text);
    } catch {
      skipped.push({ file, reason: "invalid_json" });
      continue;
    }
    const check = validateTheme(raw);
    if (!check.ok) {
      skipped.push({ file, reason: check.reason });
      continue;
    }
    const { theme } = check;
    if (
      isBuiltinThemeId(theme.id) ||
      themes.some((known) => known.id === theme.id)
    ) {
      skipped.push({ file, reason: "duplicate_id" });
      continue;
    }
    themes.push({
      ...theme,
      source: "user",
      lowContrast: isLowContrast(theme),
    });
  }
  return { themes, skipped };
}
