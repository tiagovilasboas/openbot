"use client";

import type { Language } from "../language/language.ts";
import { connectivityCopy } from "./connectivity-copy.ts";
import type { ConnectivityState } from "./connectivity-store.ts";

/**
 * One quiet line above the conversation: offline, then "syncing" for a
 * moment after the connection is back. The live region stays mounted so
 * screen readers hear both changes.
 */
export function OfflineBanner({
  language,
  state,
}: {
  language: Language;
  state: ConnectivityState;
}) {
  const copy = connectivityCopy[language];
  const message = !state.online
    ? copy.offline
    : state.syncing
      ? copy.syncing
      : null;
  return (
    <div role="status" aria-live="polite" data-testid="offline-banner">
      {message && (
        <div
          className={`border-b border-border bg-surface px-4 py-2 text-[13px] ${
            state.online ? "text-muted" : "text-foreground"
          }`}
        >
          {message}
        </div>
      )}
    </div>
  );
}
