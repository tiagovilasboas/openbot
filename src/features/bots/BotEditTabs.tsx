"use client";

import { useEffect, useId, useRef, useState, type ReactNode } from "react";

export interface BotEditTabItem {
  id: string;
  title: string;
  /** A short "· value" read-out beside the title; see SummaryText. */
  summary?: ReactNode;
  content: ReactNode;
}

interface BotEditTabsProps {
  items: readonly BotEditTabItem[];
  label: string;
  /** The panel that starts open, if any. */
  initialOpenId?: string | null;
}

/**
 * The editor's secondary settings as a strip of chips, one panel open at a
 * time. Closed panels stay mounted, so typed values and pending saves
 * survive switching between them.
 */
export function BotEditTabs({
  items,
  label,
  initialOpenId = null,
}: BotEditTabsProps) {
  const base = useId();
  const [openId, setOpenId] = useState<string | null>(initialOpenId);
  const panelRefs = useRef(new Map<string, HTMLElement>());
  const userOpened = useRef(false);

  // A panel opened by the user may start below the fold: bring it in.
  useEffect(() => {
    if (!userOpened.current || !openId) return;
    panelRefs.current.get(openId)?.scrollIntoView?.({ block: "nearest" });
  }, [openId]);

  function toggle(id: string) {
    userOpened.current = true;
    setOpenId((current) => (current === id ? null : id));
  }

  return (
    <div className="flex flex-col gap-2">
      <div role="group" aria-label={label} className="flex flex-wrap gap-1.5">
        {items.map((item) => {
          const open = item.id === openId;
          return (
            <button
              key={item.id}
              id={`${base}-tab-${item.id}`}
              type="button"
              aria-expanded={open}
              aria-controls={`${base}-panel-${item.id}`}
              onClick={() => toggle(item.id)}
              className={`flex min-h-9 items-center rounded-full border px-3 text-[13px] font-medium transition-colors active:scale-[0.97] ${
                open
                  ? "border-foreground bg-foreground text-background"
                  : "border-border bg-surface text-foreground hover:bg-surface-secondary"
              }`}
            >
              <span>{item.title}</span>
              {item.summary}
            </button>
          );
        })}
      </div>
      {items.map((item) => {
        const open = item.id === openId;
        return (
          <div
            key={item.id}
            ref={(el) => {
              if (el) panelRefs.current.set(item.id, el);
              else panelRefs.current.delete(item.id);
            }}
            id={`${base}-panel-${item.id}`}
            role="group"
            aria-labelledby={`${base}-tab-${item.id}`}
            hidden={!open}
            className={`${open ? "flex" : "hidden"} flex-col gap-3 rounded-xl border border-separator p-3`}
          >
            {item.content}
          </div>
        );
      })}
    </div>
  );
}

/** The "· value" part of a chip. Pass `tone="danger"` for a problem. */
export function SummaryText({
  children,
  tone,
}: {
  children: ReactNode;
  tone?: "danger";
}) {
  return (
    <span
      className={`ms-1 ${tone === "danger" ? "text-danger" : "opacity-70"}`}
    >
      <span aria-hidden="true">· </span>
      {children}
    </span>
  );
}
