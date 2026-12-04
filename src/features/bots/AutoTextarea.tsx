"use client";

import { useEffect, useRef } from "react";
import { TEXTAREA_CLASS } from "@/shared/ui/FormField.tsx";

/** Textarea that grows with its content, up to `maxRows` when given. */
export function AutoTextarea({
  value,
  onChange,
  ...rest
}: {
  value: string;
  onChange: (value: string) => void;
  id?: string;
  placeholder?: string;
  "aria-describedby"?: string;
  minRows: number;
  /** Past this height the field scrolls instead of growing. */
  maxRows?: number;
}) {
  const ref = useRef<HTMLTextAreaElement>(null);
  const { minRows, maxRows, ...props } = rest;

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${el.scrollHeight}px`;
  }, [value]);

  return (
    <textarea
      {...props}
      ref={ref}
      rows={minRows}
      value={value}
      onChange={(e) => onChange(e.target.value)}
      className={maxRows ? `${TEXTAREA_CLASS} overflow-y-auto` : TEXTAREA_CLASS}
      style={{
        minHeight: `${minRows * 1.625 + 1.5}rem`,
        ...(maxRows && { maxHeight: `${maxRows * 1.625 + 1.5}rem` }),
      }}
    />
  );
}
