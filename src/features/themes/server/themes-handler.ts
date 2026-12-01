import { loadUserThemes } from "./user-themes.ts";

/**
 * GET /api/themes: the user's theme files, validated, plus the files that were
 * skipped and why, and the folder they are read from. Built-in themes ship
 * with the app and are not listed here.
 */
export function handleListThemes(dir: string): Response {
  return Response.json(
    { ...loadUserThemes(dir), directory: dir },
    { headers: { "Cache-Control": "no-store" } },
  );
}
