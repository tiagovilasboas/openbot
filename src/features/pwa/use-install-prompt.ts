"use client";

import { useCallback, useEffect, useState, useSyncExternalStore } from "react";
import {
  type BeforeInstallPromptEvent,
  type InstallBannerMode,
  isIosSafari,
  isStandaloneDisplay,
  readInstallDismissed,
  resolveInstallBannerMode,
  writeInstallDismissed,
} from "./install-prompt.ts";

const DISMISS_EVENT = "openbot:pwa-install-dismissed";
const noopSubscribe = () => () => {};

function subscribeStandalone(onStoreChange: () => void): () => void {
  if (typeof window === "undefined") return () => {};
  const media =
    typeof window.matchMedia === "function"
      ? window.matchMedia("(display-mode: standalone)")
      : null;
  media?.addEventListener("change", onStoreChange);
  window.addEventListener("appinstalled", onStoreChange);
  return () => {
    media?.removeEventListener("change", onStoreChange);
    window.removeEventListener("appinstalled", onStoreChange);
  };
}

function subscribeDismissed(onStoreChange: () => void): () => void {
  if (typeof window === "undefined") return () => {};
  window.addEventListener(DISMISS_EVENT, onStoreChange);
  window.addEventListener("storage", onStoreChange);
  return () => {
    window.removeEventListener(DISMISS_EVENT, onStoreChange);
    window.removeEventListener("storage", onStoreChange);
  };
}

const getServerFalse = (): boolean => false;
const getServerTrue = (): boolean => true;

const getClientStandalone = (): boolean =>
  typeof window === "undefined"
    ? true
    : isStandaloneDisplay(
        window,
        navigator as Navigator & { standalone?: boolean },
      );

const getClientDismissed = (): boolean =>
  typeof window === "undefined"
    ? true
    : readInstallDismissed(window.localStorage);

const getClientIosSafari = (): boolean =>
  typeof navigator === "undefined" ? false : isIosSafari(navigator);

/**
 * Captures `beforeinstallprompt` (Chromium/Android/desktop) or detects
 * non-standalone iOS Safari for an A2HS hint, with persisted dismissal.
 */
export function useInstallPrompt(): {
  mode: InstallBannerMode;
  install: () => Promise<void>;
  dismiss: () => void;
} {
  const [deferredPrompt, setDeferredPrompt] =
    useState<BeforeInstallPromptEvent | null>(null);
  const standalone = useSyncExternalStore(
    subscribeStandalone,
    getClientStandalone,
    getServerTrue,
  );
  const dismissed = useSyncExternalStore(
    subscribeDismissed,
    getClientDismissed,
    getServerTrue,
  );
  const iosSafari = useSyncExternalStore(
    noopSubscribe,
    getClientIosSafari,
    getServerFalse,
  );

  useEffect(() => {
    if (standalone) return;
    const onBeforeInstallPrompt = (event: Event) => {
      event.preventDefault();
      setDeferredPrompt(event as BeforeInstallPromptEvent);
    };
    const onAppInstalled = () => {
      setDeferredPrompt(null);
    };
    window.addEventListener("beforeinstallprompt", onBeforeInstallPrompt);
    window.addEventListener("appinstalled", onAppInstalled);
    return () => {
      window.removeEventListener("beforeinstallprompt", onBeforeInstallPrompt);
      window.removeEventListener("appinstalled", onAppInstalled);
    };
  }, [standalone]);

  const dismiss = useCallback(() => {
    writeInstallDismissed(window.localStorage);
    window.dispatchEvent(new Event(DISMISS_EVENT));
  }, []);

  const install = useCallback(async () => {
    if (!deferredPrompt) return;
    await deferredPrompt.prompt();
    const { outcome } = await deferredPrompt.userChoice;
    setDeferredPrompt(null);
    if (outcome === "dismissed") dismiss();
  }, [deferredPrompt, dismiss]);

  const mode = resolveInstallBannerMode({
    standalone,
    dismissed,
    hasDeferredPrompt: deferredPrompt !== null,
    iosSafari,
  });

  return { mode, install, dismiss };
}
