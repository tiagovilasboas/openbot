"use client";

import { useLanguage } from "../chat/use-language.ts";
import type { InstallBannerMode } from "./install-prompt.ts";
import { getPwaStatusCopy } from "./pwa-status-copy.ts";
import { useInstallPrompt } from "./use-install-prompt.ts";
import { useOnlineStatus } from "./use-online-status.ts";

function OfflineIndicatorPill() {
  const [language] = useLanguage();
  const copy = getPwaStatusCopy(language);

  return (
    <div
      role="status"
      aria-live="polite"
      className="pointer-events-none fixed inset-x-0 top-[max(var(--safe-top,0px),1rem)] z-40 flex justify-center px-4"
    >
      <div className="pointer-events-auto flex animate-enter items-center gap-2 rounded-full border border-border bg-surface px-4 py-2 text-xs font-medium text-foreground shadow-lg motion-reduce:animate-none">
        <span
          aria-hidden="true"
          className="h-2 w-2 rounded-full bg-amber-400"
        />
        <span>{copy.offline}</span>
      </div>
    </div>
  );
}

function InstallPromptBanner({
  mode,
  onInstall,
  onDismiss,
}: {
  mode: Exclude<InstallBannerMode, "hidden">;
  onInstall: () => void;
  onDismiss: () => void;
}) {
  const [language] = useLanguage();
  const copy = getPwaStatusCopy(language);

  return (
    <div
      role="region"
      aria-label={copy.installTitle}
      className="pointer-events-none fixed inset-x-0 bottom-[max(var(--safe-bottom,0px),1rem)] z-40 flex justify-center px-4"
    >
      <div className="pointer-events-auto flex animate-enter items-center gap-2 rounded-full border border-border bg-surface py-1 pr-1 pl-4 shadow-lg motion-reduce:animate-none">
        <span className="text-xs text-foreground">
          {mode === "ios" ? copy.iosHint : copy.installTitle}
        </span>
        {mode === "prompt" && (
          <button
            type="button"
            onClick={onInstall}
            className="min-h-11 rounded-full px-3 text-xs font-semibold text-foreground transition-colors hover:bg-surface-secondary active:scale-[0.97]"
          >
            {copy.installAction}
          </button>
        )}
        <button
          type="button"
          onClick={onDismiss}
          aria-label={copy.dismiss}
          className="min-h-11 rounded-full px-3 text-xs text-muted transition-colors hover:bg-surface-secondary hover:text-foreground active:scale-[0.97]"
        >
          {copy.dismiss}
        </button>
      </div>
    </div>
  );
}

/**
 * Renders an offline indicator pill and/or a dismissible install prompt.
 * Subscribes to UI copy only when a banner is actually visible.
 */
export function PwaStatusBanner() {
  const online = useOnlineStatus();
  const { mode, install, dismiss } = useInstallPrompt();

  if (online && mode === "hidden") return null;

  return (
    <>
      {!online && <OfflineIndicatorPill />}
      {mode !== "hidden" && (
        <InstallPromptBanner
          mode={mode}
          onInstall={() => void install()}
          onDismiss={dismiss}
        />
      )}
    </>
  );
}
