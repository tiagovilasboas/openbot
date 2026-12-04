"use client";

import { useSyncExternalStore } from "react";
import type { Language } from "@/features/language/language.ts";
import { Disclosure } from "@/shared/ui/Disclosure.tsx";
import { BUILTIN_THEMES } from "./presets.ts";
import { DEFAULT_THEME_ID, type ThemeEntry } from "./theme-types.ts";
import {
  loadThemeId,
  saveThemeId,
  subscribeThemeId,
} from "./theme-preference.ts";
import { effectiveColors } from "./theme-vars.ts";
import { getThemesCopy, type ThemesCopy } from "./themes-copy.ts";
import { useUserThemes } from "./use-user-themes.ts";

function ThemeOption({
  theme,
  label,
  selected,
  copy,
}: {
  theme: ThemeEntry;
  label: string;
  selected: boolean;
  copy: ThemesCopy;
}) {
  const colors = effectiveColors(theme);
  const warn = theme.source === "user" && theme.lowContrast;
  return (
    <button
      type="button"
      role="radio"
      aria-checked={selected}
      aria-describedby={warn ? `theme-warning-${theme.id}` : undefined}
      onClick={() => saveThemeId(theme.id)}
      className={`flex min-h-11 flex-col items-start gap-1 rounded-xl bg-surface px-3 py-2 text-left outline-2 -outline-offset-2 ${selected ? "outline-foreground" : "outline-transparent"}`}
    >
      <span aria-hidden="true" className="flex">
        {[
          colors.background,
          colors.surface,
          colors.accent,
          colors.foreground,
        ].map((color, index) => (
          <span
            key={index}
            className="-ml-1 size-4 rounded-full border border-border first:ml-0"
            style={{ background: color }}
          />
        ))}
      </span>
      <span className="text-[15px] font-medium text-foreground md:text-sm">
        {label}
        {selected && <span className="sr-only"> ({copy.selected})</span>}
      </span>
      {warn && (
        <span
          id={`theme-warning-${theme.id}`}
          className="text-[13px] text-muted"
        >
          {copy.lowContrast}
        </span>
      )}
    </button>
  );
}

/** The color theme choice: the built-in themes and those in the themes folder. */
export function ThemePicker({ language }: { language: Language }) {
  const copy = getThemesCopy(language);
  const themeId = useSyncExternalStore(
    subscribeThemeId,
    loadThemeId,
    () => DEFAULT_THEME_ID,
  );
  const user = useUserThemes(true);
  const path = user.directory ?? "<data dir>/themes";
  const option = (theme: ThemeEntry, label: string) => (
    <ThemeOption
      key={theme.id}
      theme={theme}
      label={label}
      selected={theme.id === themeId}
      copy={copy}
    />
  );
  return (
    <section className="mb-3 md:mb-4">
      <h3 className="mb-1.5 text-sm font-semibold text-foreground">
        {copy.title}
      </h3>
      <div
        role="radiogroup"
        aria-label={copy.groupLabel}
        className="grid grid-cols-3 gap-2"
      >
        {BUILTIN_THEMES.map((theme) =>
          option(theme, copy.builtinNames[theme.id] ?? theme.name),
        )}
        {user.themes.map((theme) => option(theme, theme.name))}
      </div>
      <Disclosure summary={copy.folderSummary}>
        <p className="text-[13px] text-muted">
          {copy.folderHint.replace("{path}", path)}
        </p>
      </Disclosure>
      {user.skipped.length > 0 && (
        <p role="status" className="mt-1 text-[13px] text-muted">
          {copy.skipped.replace("{count}", String(user.skipped.length))}
        </p>
      )}
      {user.status === "error" && (
        <p role="status" className="mt-1 text-[13px] text-muted">
          {copy.loadError}
        </p>
      )}
    </section>
  );
}
