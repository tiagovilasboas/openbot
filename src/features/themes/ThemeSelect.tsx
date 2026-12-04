"use client";

import { useId, useSyncExternalStore } from "react";
import type { Language } from "@/features/language/language.ts";
import { InfoHint } from "@/shared/ui/InfoHint.tsx";
import { OptionSelect, type SelectOption } from "@/shared/ui/OptionSelect.tsx";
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

function Swatches({ theme }: { theme: ThemeEntry }) {
  const colors = effectiveColors(theme);
  return (
    <span aria-hidden="true" className="flex shrink-0">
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
  );
}

function toOption(
  theme: ThemeEntry,
  name: string,
  copy: ThemesCopy,
): SelectOption {
  return {
    id: theme.id,
    name,
    description:
      theme.source === "user" && theme.lowContrast
        ? copy.lowContrast
        : undefined,
    leading: <Swatches theme={theme} />,
  };
}

/** The color theme as a select menu: swatches in the trigger and each option. */
export function ThemeSelect({ language }: { language: Language }) {
  const copy = getThemesCopy(language);
  const labelId = useId();
  const themeId = useSyncExternalStore(
    subscribeThemeId,
    loadThemeId,
    () => DEFAULT_THEME_ID,
  );
  const user = useUserThemes(true);
  const path = user.directory ?? "<data dir>/themes";
  const options = [
    ...BUILTIN_THEMES.map((theme) =>
      toOption(theme, copy.builtinNames[theme.id] ?? theme.name, copy),
    ),
    ...user.themes.map((theme) => toOption(theme, theme.name, copy)),
  ];
  return (
    <section className="flex min-w-0 flex-col gap-1.5">
      <div className="flex items-center gap-1">
        <h3 id={labelId} className="text-sm font-semibold text-foreground">
          {copy.shortTitle}
        </h3>
        <InfoHint label={copy.folderSummary}>
          {copy.folderHint.replace("{path}", path)}
        </InfoHint>
      </div>
      <OptionSelect
        labelledBy={labelId}
        placeholder={copy.shortTitle}
        options={options}
        selectedId={options.some((o) => o.id === themeId) ? themeId : null}
        onSelect={saveThemeId}
      />
      {user.skipped.length > 0 && (
        <p role="status" className="text-[13px] text-muted">
          {copy.skipped.replace("{count}", String(user.skipped.length))}
        </p>
      )}
      {user.status === "error" && (
        <p role="status" className="text-[13px] text-muted">
          {copy.loadError}
        </p>
      )}
    </section>
  );
}
