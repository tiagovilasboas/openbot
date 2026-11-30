"use client";

import { useEffect } from "react";

/** Keeps `--vvh` on `<html>` synced to `visualViewport.height` for iOS keyboards. */
export function useVisualViewport(): void {
  useEffect(() => {
    const viewport = window.visualViewport;
    if (!viewport) return;

    const sync = () => {
      document.documentElement.style.setProperty(
        "--vvh",
        `${viewport.height}px`,
      );
    };

    sync();
    viewport.addEventListener("resize", sync);
    viewport.addEventListener("scroll", sync);
    return () => {
      viewport.removeEventListener("resize", sync);
      viewport.removeEventListener("scroll", sync);
    };
  }, []);
}
