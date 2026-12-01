"use client";

import { useId, useState } from "react";
import { attachmentCopy, type AttachmentLanguage } from "./attachment-copy.ts";
import {
  formatFileSize,
  type AttachmentSummary,
} from "./attachment-summary.ts";
import { shouldCollapseAttachments } from "./collapse-attachments.ts";
import { PaperclipIcon } from "./PaperclipIcon.tsx";

/** The names of the files a sent message carried; the text is not kept. */
export function SentAttachments({
  language,
  files,
}: {
  language: AttachmentLanguage;
  files: AttachmentSummary[];
}) {
  const copy = attachmentCopy[language];
  const collapsible = shouldCollapseAttachments(files);
  const [expanded, setExpanded] = useState(false);
  const listId = useId();
  const total = files.reduce((sum, file) => sum + file.size, 0);

  return (
    <div className="mt-2 text-[13px] text-muted">
      {collapsible && (
        <button
          type="button"
          aria-expanded={expanded}
          aria-controls={listId}
          onClick={() => setExpanded((value) => !value)}
          className="flex items-center gap-1.5 rounded-md py-0.5 hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-bot-accent"
        >
          <PaperclipIcon className="size-4 shrink-0" />
          <span>
            {expanded
              ? copy.collapseHide
              : copy.collapseShow(
                  files.length,
                  formatFileSize(total, language),
                )}
          </span>
        </button>
      )}
      <ul
        id={listId}
        hidden={collapsible && !expanded}
        aria-label={copy.sentLabel}
        className={`${collapsible ? "mt-1 " : ""}flex flex-col gap-1`}
      >
        {files.map((file, index) => (
          <li
            key={`${file.name}-${index}`}
            className="flex items-center gap-1.5"
          >
            <PaperclipIcon className="size-4 shrink-0" />
            <span className="min-w-0 truncate">{file.name}</span>
            <span className="shrink-0 text-xs">
              {formatFileSize(file.size, language)}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}
