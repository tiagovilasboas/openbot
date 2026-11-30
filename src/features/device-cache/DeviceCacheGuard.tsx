"use client";

import { useEffect } from "react";
import { ACCESS_TOKEN_STORAGE_KEY } from "../server-guard/api-request-init.ts";
import { clearDeviceCache } from "./clear-device-cache.ts";

/**
 * Wipes this device's copy when the access token is removed (another tab or
 * the browser's storage tools signing out), then reloads so the app takes
 * the normal load path without it.
 */
export function DeviceCacheGuard() {
  useEffect(() => {
    function onStorage(event: StorageEvent) {
      if (event.key !== ACCESS_TOKEN_STORAGE_KEY || event.newValue) return;
      clearDeviceCache(window.localStorage, window.sessionStorage);
      window.location.reload();
    }
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, []);
  return null;
}
