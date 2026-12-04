"use client";

import { createElement, useId, type ReactElement } from "react";
import {
  isDetailed,
  openRingLayers,
  outlineFor,
  type SvgNode,
} from "./open-ring-art.ts";

function render(node: SvgNode, key: number): ReactElement {
  return createElement(
    node.tag,
    { key, ...node.attrs },
    node.children?.map(render),
  );
}

/** The Open Bot mark in the app: drawn like a crew avatar, same pencil rules. */
export function OpenRingMark({
  size,
  className = "",
}: {
  size?: number | string;
  className?: string;
}) {
  const clipId = `open-ring-${useId().replace(/:/g, "")}`;
  const dimension = typeof size === "number" ? `${size}px` : size;
  const layers = openRingLayers({
    detail: isDetailed(size),
    outline: outlineFor(size),
    clipId,
  });
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 100 100"
      overflow="visible"
      style={dimension ? { width: dimension, height: dimension } : undefined}
      className={`shrink-0 select-none ${className}`}
    >
      {layers.map(render)}
    </svg>
  );
}
