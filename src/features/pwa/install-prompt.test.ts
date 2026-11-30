import assert from "node:assert/strict";
import test from "node:test";
import { LANGUAGES } from "../language/language.ts";
import {
  INSTALL_DISMISSED_KEY,
  isIosSafari,
  isStandaloneDisplay,
  readInstallDismissed,
  resolveInstallBannerMode,
  writeInstallDismissed,
} from "./install-prompt.ts";
import { getPwaStatusCopy } from "./pwa-status-copy.ts";

test("isStandaloneDisplay detects navigator.standalone and display-mode media query", () => {
  assert.equal(isStandaloneDisplay(undefined, { standalone: true }), true);
  assert.equal(
    isStandaloneDisplay(
      { matchMedia: () => ({ matches: true }) as MediaQueryList },
      { standalone: false },
    ),
    true,
  );
  assert.equal(
    isStandaloneDisplay(
      { matchMedia: () => ({ matches: false }) as MediaQueryList },
      {},
    ),
    false,
  );
});

test("isIosSafari matches iOS/iPadOS Safari and excludes third-party iOS browsers", () => {
  const iphoneSafari =
    "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1";
  const iphoneChrome =
    "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/130.0.0.0 Mobile/15E148 Safari/604.1";
  const desktopChrome =
    "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36";

  assert.equal(isIosSafari({ userAgent: iphoneSafari }), true);
  assert.equal(
    isIosSafari({
      userAgent:
        "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Safari/605.1.15",
      platform: "MacIntel",
      maxTouchPoints: 5,
    }),
    true,
  );
  assert.equal(isIosSafari({ userAgent: iphoneChrome }), false);
  assert.equal(isIosSafari({ userAgent: desktopChrome }), false);
});

test("install dismissal reads and writes safely", () => {
  const store = new Map<string, string>();
  const storage = {
    getItem: (key: string) => store.get(key) ?? null,
    setItem: (key: string, value: string) => {
      store.set(key, value);
    },
  };
  assert.equal(readInstallDismissed(storage), false);
  writeInstallDismissed(storage);
  assert.equal(store.get(INSTALL_DISMISSED_KEY), "1");
  assert.equal(readInstallDismissed(storage), true);

  const throwing = {
    getItem: () => {
      throw new Error("blocked");
    },
    setItem: () => {
      throw new Error("blocked");
    },
  };
  assert.equal(readInstallDismissed(throwing), false);
  assert.doesNotThrow(() => writeInstallDismissed(throwing));
});

test("resolveInstallBannerMode respects standalone, dismissal, prompt, and iOS Safari", () => {
  assert.equal(
    resolveInstallBannerMode({
      standalone: true,
      dismissed: false,
      hasDeferredPrompt: true,
      iosSafari: true,
    }),
    "hidden",
  );
  assert.equal(
    resolveInstallBannerMode({
      standalone: false,
      dismissed: true,
      hasDeferredPrompt: true,
      iosSafari: true,
    }),
    "hidden",
  );
  assert.equal(
    resolveInstallBannerMode({
      standalone: false,
      dismissed: false,
      hasDeferredPrompt: true,
      iosSafari: false,
    }),
    "prompt",
  );
  assert.equal(
    resolveInstallBannerMode({
      standalone: false,
      dismissed: false,
      hasDeferredPrompt: false,
      iosSafari: true,
    }),
    "ios",
  );
  assert.equal(
    resolveInstallBannerMode({
      standalone: false,
      dismissed: false,
      hasDeferredPrompt: false,
      iosSafari: false,
    }),
    "hidden",
  );
});

test("PWA status copy is non-empty for PT, EN, and ES", () => {
  for (const lang of LANGUAGES) {
    const copy = getPwaStatusCopy(lang);
    assert.ok(copy.offline.length > 0);
    assert.ok(copy.installTitle.length > 0);
    assert.ok(copy.installAction.length > 0);
    assert.ok(copy.iosHint.length > 0);
    assert.ok(copy.dismiss.length > 0);
  }
});
