import type { ReactElement } from "react";
import {
  RING,
  isDetailed,
  openRingSvg,
  outlineFor,
} from "@/shared/brand/open-ring-art.ts";

// The Open Bot open ring, drawn for raster install icons. Home screens need
// an opaque icon, so the mark sits on the dark app tile. `tile` keeps the
// rounded tile for "any" purpose icons; `bleed` paints the tile color edge to
// edge and shrinks the mark into the maskable safe zone so Android and iOS
// apply their own mask. Small sizes drop the hatching, as the avatars do.
export type AppIconVariant = "tile" | "bleed";

function markDataUri(variant: AppIconVariant, size: number): string {
  const svg = openRingSvg({
    tile: variant === "tile",
    detail: isDetailed(size),
    outline: outlineFor(size),
    clipId: "open-ring-clip",
  });
  return `data:image/svg+xml;base64,${btoa(svg)}`;
}

export function renderAppIcon(
  size: number,
  variant: AppIconVariant,
): ReactElement {
  const mark = variant === "bleed" ? Math.round(size * 0.74) : size;

  return (
    <div
      style={{
        width: size,
        height: size,
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        background: variant === "bleed" ? RING.tile : "transparent",
      }}
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={markDataUri(variant, size)} width={mark} height={mark} alt="" />
    </div>
  );
}
