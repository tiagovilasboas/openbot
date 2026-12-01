import type { AttachmentSummary } from "./attachment-summary.ts";

/** More files than this, or more bytes than the long limit, start folded. */
export const COLLAPSE_AFTER_FILES = 3;
export const LONG_ATTACHMENTS_BYTES = 20 * 1024;

/** Whether a sent message's attachment list starts folded away. */
export function shouldCollapseAttachments(
  files: readonly AttachmentSummary[],
): boolean {
  if (files.length > COLLAPSE_AFTER_FILES) return true;
  const total = files.reduce((sum, file) => sum + file.size, 0);
  return total > LONG_ATTACHMENTS_BYTES;
}
