import { createElement } from "react";
import { brandMarkLayers } from "./brand-mark-layers.ts";

/* The Open Bot mark inside the app: the ghost as one solid shape in the text
   colour (white on the dark theme, graphite on the light one), eyes punched
   out, on a clear ground. The viewBox hugs the ghost. */
const LAYERS = brandMarkLayers({ tile: "none", cut: "solid" });

export function BrandMark({ className = "size-7" }: { className?: string }) {
  return (
    <svg
      aria-hidden="true"
      viewBox="4 4 56 56"
      className={`shrink-0 text-foreground ${className}`}
    >
      {LAYERS.map((node, index) =>
        createElement(node.tag, { key: index, ...node.attrs }),
      )}
    </svg>
  );
}
