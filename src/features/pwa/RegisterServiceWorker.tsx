"use client";

import { useLanguage } from "../chat/use-language.ts";
import { PwaStatusBanner } from "./PwaStatusBanner.tsx";
import { getSwUpdateCopy } from "./sw-update-copy.ts";
import { useServiceWorkerUpdate } from "./use-sw-update.ts";

function SwUpdateBanner({ update }: { update: () => void }) {
  const [language] = useLanguage();
  const copy = getSwUpdateCopy(language);

  return (
    <div
      role="status"
      aria-live="polite"
      className="pointer-events-none fixed inset-x-0 top-[max(var(--safe-top,0px),1rem)] z-50 flex justify-center px-4"
    >
      <div className="pointer-events-auto flex animate-enter items-center gap-1 rounded-full border border-border bg-surface py-0.5 pr-0.5 pl-4 shadow-lg motion-reduce:animate-none">
        <span className="text-sm text-foreground">{copy.message}</span>
        <button
          type="button"
          onClick={update}
          className="min-h-11 rounded-full px-4 text-sm font-semibold text-foreground transition-colors hover:bg-surface-secondary active:scale-[0.97]"
        >
          {copy.update}
        </button>
      </div>
    </div>
  );
}

/** Registers the worker and renders PWA update, offline, and install banners. */
export function RegisterServiceWorker() {
  const { updateReady, update } = useServiceWorkerUpdate();

  return (
    <>
      {updateReady && <SwUpdateBanner update={update} />}
      <PwaStatusBanner />
    </>
  );
}
