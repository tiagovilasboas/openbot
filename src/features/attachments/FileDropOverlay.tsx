"use client";

import { attachmentCopy, type AttachmentLanguage } from "./attachment-copy.ts";
import { PaperclipIcon } from "./PaperclipIcon.tsx";
import type { AttachableFile } from "./read-attachment.ts";
import { useWindowFileDrop } from "./use-window-file-drop.ts";

/** A full-window cue shown while files are dragged over the chat. */
export function FileDropOverlay({
  language,
  onFiles,
}: {
  language: AttachmentLanguage;
  onFiles: (files: AttachableFile[]) => void;
}) {
  const dragging = useWindowFileDrop(onFiles);
  if (!dragging) return null;

  return (
    <div
      aria-hidden="true"
      data-testid="file-drop-overlay"
      className="pointer-events-none fixed inset-0 z-50 flex items-center justify-center bg-background/80 p-6 backdrop-blur-sm"
    >
      <div className="flex flex-col items-center gap-3 rounded-2xl border-2 border-dashed border-bot-accent px-10 py-12 text-lg font-medium">
        <PaperclipIcon className="size-8" />
        {attachmentCopy[language].dropHint}
      </div>
    </div>
  );
}
