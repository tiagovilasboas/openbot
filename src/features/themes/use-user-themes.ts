import { useEffect, useState } from "react";
import { withApiHeaders } from "../server-guard/api-request-init.ts";
import type { SkippedTheme } from "./server/user-themes.ts";
import type { ThemeEntry } from "./theme-types.ts";
import { validateTheme } from "./theme-validation.ts";
import { isLowContrast } from "./contrast.ts";

export interface UserThemesState {
  status: "loading" | "ready" | "error";
  themes: ThemeEntry[];
  skipped: SkippedTheme[];
  directory: string | null;
}

const LOADING: UserThemesState = {
  status: "loading",
  themes: [],
  skipped: [],
  directory: null,
};

/** The reply is checked again here: the browser never trusts a stored color. */
function parseReply(data: unknown): UserThemesState {
  const reply = data as {
    themes?: unknown;
    skipped?: SkippedTheme[];
    directory?: unknown;
  } | null;
  const themes: ThemeEntry[] = [];
  for (const raw of Array.isArray(reply?.themes) ? reply.themes : []) {
    const check = validateTheme(raw);
    if (check.ok) {
      themes.push({
        ...check.theme,
        source: "user",
        lowContrast: isLowContrast(check.theme),
      });
    }
  }
  return {
    status: "ready",
    themes,
    skipped: Array.isArray(reply?.skipped) ? reply.skipped : [],
    directory: typeof reply?.directory === "string" ? reply.directory : null,
  };
}

/** Loads the theme files once when `enabled` turns on. */
export function useUserThemes(enabled: boolean): UserThemesState {
  const [state, setState] = useState<UserThemesState>(LOADING);
  useEffect(() => {
    if (!enabled) return;
    let cancelled = false;
    fetch("/api/themes", withApiHeaders())
      .then((response) => (response.ok ? response.json() : Promise.reject()))
      .then((data) => !cancelled && setState(parseReply(data)))
      .catch(() => {
        if (!cancelled) setState({ ...LOADING, status: "error" });
      });
    return () => {
      cancelled = true;
    };
  }, [enabled]);
  return state;
}
