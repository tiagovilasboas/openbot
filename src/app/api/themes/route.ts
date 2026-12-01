import { handleListThemes } from "../../../features/themes/server/themes-handler.ts";
import { userThemesDir } from "../../../features/themes/server/user-themes.ts";

export const dynamic = "force-dynamic";

export function GET() {
  return handleListThemes(userThemesDir());
}
