import { DEFAULT_THEME_ID, THEME_TOKENS, type Theme } from "./theme-types.ts";
import { themeVariables } from "./theme-vars.ts";

/** What the boot script reads back before the first paint. */
export const THEME_CACHE_KEY = "openbot_theme_cache";

/**
 * Puts a validated theme on the root element: the base (`data-theme`, the
 * `dark` class, `color-scheme`) and the overridden tokens as inline custom
 * properties. The default theme clears every override, so it renders from the
 * stylesheet exactly as before. The last result is cached so the boot script
 * can repeat it before React hydrates, without a flash.
 */
export function applyTheme(
  theme: Theme,
  root: HTMLElement = document.documentElement,
  storage:
    Pick<Storage, "setItem" | "removeItem"> | undefined = browserStorage(),
): void {
  for (const token of THEME_TOKENS) root.style.removeProperty(`--${token}`);
  const vars = themeVariables(theme);
  for (const [name, value] of Object.entries(vars)) {
    root.style.setProperty(name, value);
  }
  root.setAttribute("data-theme", theme.base);
  root.classList.toggle("dark", theme.base === "dark");
  root.style.colorScheme = theme.base;
  try {
    if (theme.id === DEFAULT_THEME_ID) storage?.removeItem(THEME_CACHE_KEY);
    else {
      storage?.setItem(
        THEME_CACHE_KEY,
        JSON.stringify({ base: theme.base, vars }),
      );
    }
  } catch {
    // Without storage the next load paints the default, then the app fixes it.
  }
}

function browserStorage(): Storage | undefined {
  try {
    return typeof window !== "undefined" ? window.localStorage : undefined;
  } catch {
    return undefined;
  }
}
