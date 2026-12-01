/** Whether a drag carries files; text selections and links do not. */
export function dragCarriesFiles(types: readonly string[] | null): boolean {
  return types !== null && Array.from(types).includes("Files");
}

/**
 * Counts nested dragenter/dragleave pairs. The browser fires them for every
 * child the pointer crosses, so a bare boolean would flicker.
 */
export function createDragCounter() {
  let depth = 0;
  return {
    enter(): void {
      depth += 1;
    },
    /** Returns whether the drag is still inside the window. */
    leave(): boolean {
      depth = Math.max(0, depth - 1);
      return depth > 0;
    },
    reset(): void {
      depth = 0;
    },
  };
}
