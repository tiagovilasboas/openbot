"use client";

import { useSyncExternalStore } from "react";

const getServerOnlineStatus = (): boolean => true;

const getClientOnlineStatus = (): boolean =>
  typeof navigator === "undefined" ? true : navigator.onLine;

function subscribeOnlineStatus(onStoreChange: () => void): () => void {
  if (typeof window === "undefined") return () => {};
  window.addEventListener("online", onStoreChange);
  window.addEventListener("offline", onStoreChange);
  return () => {
    window.removeEventListener("online", onStoreChange);
    window.removeEventListener("offline", onStoreChange);
  };
}

/** Tracks `navigator.onLine` reactively; assumes online during SSR. */
export function useOnlineStatus(): boolean {
  return useSyncExternalStore(
    subscribeOnlineStatus,
    getClientOnlineStatus,
    getServerOnlineStatus,
  );
}
