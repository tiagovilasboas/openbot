"use client";

import { useState } from "react";
import type { ChatLanguage } from "../chat/respond-to-message.ts";
import { clearDeviceCache, hasUnsyncedChanges } from "./clear-device-cache.ts";
import { getDeviceCacheCopy } from "./device-cache-copy.ts";

const BUTTON =
  "min-h-10 w-full rounded-full px-5 text-sm font-semibold transition-opacity active:scale-[0.97] min-[360px]:w-fit";
const OUTLINE = `${BUTTON} border border-border text-foreground`;
const DANGER = `${BUTTON} bg-danger text-white hover:opacity-90`;

export function ClearDeviceSection({ language }: { language: ChatLanguage }) {
  const c = getDeviceCacheCopy(language);
  const [confirming, setConfirming] = useState(false);
  const [unsynced, setUnsynced] = useState(false);

  function ask() {
    setUnsynced(hasUnsyncedChanges(window.localStorage));
    setConfirming(true);
  }

  function wipe() {
    clearDeviceCache(window.localStorage, window.sessionStorage);
    window.location.reload();
  }

  return (
    <section className="flex flex-col gap-3" aria-labelledby="clear-device">
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
        <div className="min-w-0 flex-1 basis-56">
          <h3
            id="clear-device"
            className="text-sm font-semibold text-foreground md:text-[15px]"
          >
            {c.title}
          </h3>
          <p className="text-xs text-subtle md:text-[13px]">{c.description}</p>
        </div>
        {!confirming && (
          <button type="button" onClick={ask} className={OUTLINE}>
            {c.action}
          </button>
        )}
      </div>
      {confirming && (
        <div
          role="alertdialog"
          aria-labelledby="clear-device-confirm"
          aria-describedby="clear-device-body"
          className="flex flex-col gap-3 rounded-xl border border-border p-3.5"
        >
          <p id="clear-device-confirm" className="text-sm font-semibold">
            {c.confirmTitle}
          </p>
          <p id="clear-device-body" className="text-[13px] text-subtle">
            {c.confirmBody}
          </p>
          {unsynced && (
            <p
              role="alert"
              className="rounded-xl bg-danger-soft px-3.5 py-2.5 text-[13px] text-danger"
            >
              {c.unsyncedWarning}
            </p>
          )}
          <div className="flex flex-col gap-2 min-[360px]:flex-row">
            <button
              type="button"
              autoFocus
              onClick={() => setConfirming(false)}
              className={OUTLINE}
            >
              {c.cancel}
            </button>
            <button type="button" onClick={wipe} className={DANGER}>
              {c.confirm}
            </button>
          </div>
        </div>
      )}
    </section>
  );
}
