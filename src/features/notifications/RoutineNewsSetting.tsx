"use client";

import { useId, useState, useSyncExternalStore } from "react";
import { InfoHint } from "@/shared/ui/InfoHint.tsx";
import type { Language } from "@/features/language/language.ts";
import {
  notificationPort,
  type NotificationPermissionState,
} from "./notification-port.ts";
import { getNotificationsCopy } from "./notifications-copy.ts";
import {
  loadRoutineNews,
  saveRoutineNews,
  subscribeRoutineNews,
  turnOnRoutineNews,
} from "./routine-news-setting.ts";

/** The opt-in for system notifications when a routine posts something new. */
export function RoutineNewsSetting({ language }: { language: Language }) {
  const copy = getNotificationsCopy(language);
  const enabled = useSyncExternalStore(
    subscribeRoutineNews,
    loadRoutineNews,
    () => false,
  );
  const [refused, setRefused] = useState<NotificationPermissionState | null>(
    null,
  );
  const labelId = useId();
  const hintId = useId();

  async function toggle() {
    if (enabled) {
      saveRoutineNews(false);
      return;
    }
    const state = await turnOnRoutineNews(notificationPort(), saveRoutineNews);
    setRefused(state === "granted" ? null : state);
  }

  return (
    <section className="mb-3">
      <div className="flex min-h-11 items-center gap-1 rounded-xl bg-surface ps-3.5 pe-1.5">
        <button
          type="button"
          role="switch"
          aria-checked={enabled}
          aria-labelledby={labelId}
          aria-describedby={hintId}
          onClick={() => void toggle()}
          className="flex min-h-11 min-w-0 flex-1 items-center justify-between gap-3 text-left"
        >
          <span
            id={labelId}
            className="min-w-0 overflow-hidden text-ellipsis whitespace-nowrap text-[15px] font-medium text-foreground md:text-sm"
          >
            {copy.label}
          </span>
          <span id={hintId} className="sr-only">
            {copy.hint}
          </span>
          <span
            aria-hidden="true"
            className={`relative h-7 w-12 shrink-0 rounded-full transition-colors ${enabled ? "bg-foreground" : "bg-border"}`}
          >
            <span
              className={`absolute top-0.5 left-0.5 size-6 rounded-full bg-background transition-transform ${enabled ? "translate-x-5" : ""}`}
            />
          </span>
        </button>
        <InfoHint label={copy.hintLabel} align="end">
          {copy.hint}
        </InfoHint>
      </div>
      {refused && (
        <p role="status" className="mt-2 text-[13px] text-muted">
          {refused === "unsupported" ? copy.unsupported : copy.denied}
        </p>
      )}
    </section>
  );
}
