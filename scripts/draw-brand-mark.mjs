// Writes the static Open Bot icon (public/openbot-icon.svg) from the same
// geometry the app draws with, so the file and the in-app mark never drift:
//   npm run brand:draw
import { writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const { openRingSvg, STATIC_ICON } = await import(
  new URL("../src/shared/brand/open-ring-art.ts", import.meta.url).href
);
const iconFile = fileURLToPath(
  new URL("../public/openbot-icon.svg", import.meta.url),
);
writeFileSync(iconFile, openRingSvg(STATIC_ICON));
console.log("wrote", iconFile);
