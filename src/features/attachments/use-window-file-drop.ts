"use client";

import { useEffect, useState } from "react";
import { createDragCounter, dragCarriesFiles } from "./file-drag.ts";
import type { AttachableFile } from "./read-attachment.ts";

/**
 * Dropping files anywhere on the window hands them to `onFiles`. Returns
 * true while a file drag is over the window.
 */
export function useWindowFileDrop(
  onFiles: (files: AttachableFile[]) => void,
): boolean {
  const [dragging, setDragging] = useState(false);

  useEffect(() => {
    const counter = createDragCounter();
    const carries = (event: DragEvent) =>
      dragCarriesFiles(event.dataTransfer?.types ?? null);

    const onEnter = (event: DragEvent) => {
      if (!carries(event)) return;
      event.preventDefault();
      counter.enter();
      setDragging(true);
    };
    const onOver = (event: DragEvent) => {
      if (carries(event)) event.preventDefault();
    };
    const onLeave = (event: DragEvent) => {
      if (!carries(event)) return;
      if (!counter.leave()) setDragging(false);
    };
    const onDrop = (event: DragEvent) => {
      if (!carries(event)) return;
      event.preventDefault();
      counter.reset();
      setDragging(false);
      onFiles(Array.from(event.dataTransfer?.files ?? []));
    };
    const onEnd = () => {
      counter.reset();
      setDragging(false);
    };

    window.addEventListener("dragenter", onEnter);
    window.addEventListener("dragover", onOver);
    window.addEventListener("dragleave", onLeave);
    window.addEventListener("drop", onDrop);
    window.addEventListener("dragend", onEnd);
    return () => {
      window.removeEventListener("dragenter", onEnter);
      window.removeEventListener("dragover", onOver);
      window.removeEventListener("dragleave", onLeave);
      window.removeEventListener("drop", onDrop);
      window.removeEventListener("dragend", onEnd);
    };
  }, [onFiles]);

  return dragging;
}
