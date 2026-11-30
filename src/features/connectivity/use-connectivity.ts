"use client";

import { useEffect, useSyncExternalStore } from "react";
import {
  connectivity,
  startBrowserConnectivity,
} from "./browser-connectivity.ts";
import type { ConnectivityState } from "./connectivity-store.ts";

const SERVER_STATE: ConnectivityState = {
  browserOnline: true,
  online: true,
  syncing: false,
};

/** The online/offline state; starts the browser wiring on first use. */
export function useConnectivity(): ConnectivityState {
  useEffect(() => startBrowserConnectivity(), []);
  return useSyncExternalStore(
    connectivity.subscribe,
    connectivity.getState,
    () => SERVER_STATE,
  );
}
