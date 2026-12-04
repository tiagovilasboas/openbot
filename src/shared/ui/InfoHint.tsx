"use client";

import { useId, useState, type ReactNode } from "react";

interface InfoHintProps {
  /** Accessible name of the button, e.g. "More about the cost". */
  label: string;
  /** The explanation shown when the button is opened. */
  children: ReactNode;
  /** Which edge of the button the bubble lines up with. */
  align?: "start" | "end";
}

/**
 * A small "i" button that keeps a long explanation out of the way. It opens
 * on tap, Enter or Space, and closes on Escape or when focus leaves, so it
 * works without a mouse.
 */
export function InfoHint({ label, children, align = "start" }: InfoHintProps) {
  const [open, setOpen] = useState(false);
  const id = useId();
  return (
    <span
      className="relative inline-flex"
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) setOpen(false);
      }}
      onKeyDown={(event) => {
        if (event.key === "Escape" && open) {
          event.stopPropagation();
          setOpen(false);
        }
      }}
    >
      <button
        type="button"
        aria-label={label}
        aria-expanded={open}
        aria-controls={id}
        onClick={() => setOpen((value) => !value)}
        className="inline-flex size-6 items-center justify-center rounded-full text-subtle transition-colors hover:text-foreground"
      >
        <svg
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth={1.75}
          strokeLinecap="round"
          strokeLinejoin="round"
          className="size-4"
          aria-hidden="true"
        >
          <circle cx="12" cy="12" r="9" />
          <path d="M12 11v5.5" />
          <path d="M12 7.6h.01" />
        </svg>
      </button>
      <span
        id={id}
        role="note"
        hidden={!open}
        className={`absolute top-full z-30 mt-1 w-64 max-w-[calc(100vw-3rem)] rounded-xl border border-border bg-surface px-3 py-2 text-xs font-normal leading-snug text-muted shadow-lg ${
          align === "end" ? "right-0" : "left-0"
        }`}
      >
        {children}
      </span>
    </span>
  );
}
