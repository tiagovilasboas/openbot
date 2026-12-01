"use client";

import { useEffect, useSyncExternalStore } from "react";
import { applyTheme } from "./apply-theme.ts";
import { BUILTIN_THEMES, isBuiltinThemeId } from "./presets.ts";
import { DEFAULT_THEME_ID } from "./theme-types.ts";
import { loadThemeId, subscribeThemeId } from "./theme-preference.ts";
import { useUserThemes } from "./use-user-themes.ts";

/**
 * Keeps the document in step with the chosen theme. A user theme waits for
 * the folder to load; until then the boot script's cached copy stays on, and
 * a theme that no longer exists falls back to the default.
 */
export function ThemeApplier() {
  const themeId = useSyncExternalStore(
    subscribeThemeId,
    loadThemeId,
    () => DEFAULT_THEME_ID,
  );
  const builtin = isBuiltinThemeId(themeId);
  const user = useUserThemes(!builtin);

  useEffect(() => {
    const found = builtin
      ? BUILTIN_THEMES.find((theme) => theme.id === themeId)
      : user.themes.find((theme) => theme.id === themeId);
    if (found) applyTheme(found);
    else if (!builtin && user.status === "ready") {
      applyTheme(BUILTIN_THEMES[0]);
    }
  }, [builtin, themeId, user]);

  return null;
}
