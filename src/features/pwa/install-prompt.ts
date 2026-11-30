export type InstallBannerMode = "hidden" | "prompt" | "ios";

export const INSTALL_DISMISSED_KEY = "openbot:pwa-install-dismissed";

export interface BeforeInstallPromptEvent extends Event {
  prompt(): Promise<void>;
  readonly userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

/** Detects whether the app is already running as an installed standalone PWA. */
export function isStandaloneDisplay(
  win: Pick<Window, "matchMedia"> | undefined,
  nav: { standalone?: boolean } | undefined,
): boolean {
  if (nav?.standalone === true) return true;
  if (!win || typeof win.matchMedia !== "function") return false;
  return win.matchMedia("(display-mode: standalone)").matches;
}

/**
 * Detects iOS / iPadOS Safari, which does not fire `beforeinstallprompt` and
 * requires the Share -> Add to Home Screen flow.
 */
export function isIosSafari(
  nav:
    | { userAgent?: string; platform?: string; maxTouchPoints?: number }
    | undefined,
): boolean {
  if (!nav) return false;
  const ua = nav.userAgent ?? "";
  const isIosDevice =
    /iPad|iPhone|iPod/i.test(ua) ||
    (nav.platform === "MacIntel" && (nav.maxTouchPoints ?? 0) > 1);
  if (!isIosDevice) return false;
  const isSafari = /Safari/i.test(ua);
  const isThirdPartyIosBrowser = /CriOS|FxiOS|EdgiOS|OPiOS/i.test(ua);
  return isSafari && !isThirdPartyIosBrowser;
}

export function readInstallDismissed(
  storage: Pick<Storage, "getItem"> | undefined,
): boolean {
  if (!storage) return false;
  try {
    return storage.getItem(INSTALL_DISMISSED_KEY) === "1";
  } catch {
    return false;
  }
}

export function writeInstallDismissed(
  storage: Pick<Storage, "setItem"> | undefined,
): void {
  if (!storage) return;
  try {
    storage.setItem(INSTALL_DISMISSED_KEY, "1");
  } catch {
    // Private browsing or quota errors must not break the UI.
  }
}

/** Resolves which install UX (native prompt, iOS A2HS hint, or hidden) to show. */
export function resolveInstallBannerMode(options: {
  standalone: boolean;
  dismissed: boolean;
  hasDeferredPrompt: boolean;
  iosSafari: boolean;
}): InstallBannerMode {
  if (options.standalone || options.dismissed) return "hidden";
  if (options.hasDeferredPrompt) return "prompt";
  if (options.iosSafari) return "ios";
  return "hidden";
}
