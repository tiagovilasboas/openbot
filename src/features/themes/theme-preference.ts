import { notifySettingsChanged } from "../settings/settings-sync-port.ts";
import { DEFAULT_THEME_ID } from "./theme-types.ts";
import { isThemeId } from "./theme-validation.ts";

/** The chosen theme id survives reloads; true black is the default. */

const THEME_STORAGE_KEY = "openbot_theme";
let listeners: Array<() => void> = [];

function browserStorage(): Storage | undefined {
  return typeof window !== "undefined" ? window.localStorage : undefined;
}

export function loadThemeId(storage = browserStorage()): string {
  return loadStoredThemeId(storage) ?? DEFAULT_THEME_ID;
}

/** The saved choice; undefined when the user never made one. */
export function loadStoredThemeId(
  storage = browserStorage(),
): string | undefined {
  try {
    const stored = storage?.getItem(THEME_STORAGE_KEY);
    return isThemeId(stored) ? stored : undefined;
  } catch {
    return undefined;
  }
}

/**
 * Saves the choice and queues it for the server. The load passes
 * `sync: false` to mirror what the server holds without sending it back.
 */
export function saveThemeId(
  themeId: string,
  storage = browserStorage(),
  options: { sync?: boolean } = {},
): void {
  try {
    storage?.setItem(THEME_STORAGE_KEY, themeId);
    listeners.forEach((listener) => listener());
  } catch {
    // Storage can be blocked; the choice then lasts only until reload.
  }
  if (options.sync !== false) notifySettingsChanged({ themeId });
}

export function subscribeThemeId(listener: () => void): () => void {
  listeners.push(listener);
  return () => {
    listeners = listeners.filter((l) => l !== listener);
  };
}
