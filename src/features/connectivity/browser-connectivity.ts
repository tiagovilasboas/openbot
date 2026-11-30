import { withApiHeaders } from "../server-guard/api-request-init.ts";
import { createConnectivity } from "./connectivity-store.ts";
import { observeApiFetch } from "./fetch-observer.ts";
import { startReconnectProbe } from "./reconnect-probe.ts";
import { syncAfterReconnect } from "./reconnect-sync.ts";

/** How long the "syncing" line stays, so a fast sync is still readable. */
const SYNCING_MIN_MS = 1500;

export const connectivity = createConnectivity(
  typeof navigator === "undefined" ? true : navigator.onLine,
);

/** Any answer, even a refusal, proves the server is there. */
async function probeServer(): Promise<boolean> {
  try {
    await fetch("/api/settings", withApiHeaders({ cache: "no-store" }));
    return true;
  } catch {
    return false;
  }
}

let started = false;

/** Wires the browser signals once per page; safe to call repeatedly. */
export function startBrowserConnectivity(): void {
  if (started || typeof window === "undefined") return;
  started = true;
  observeApiFetch(connectivity, window);
  window.addEventListener("offline", () =>
    connectivity.setBrowserOnline(false),
  );
  window.addEventListener("online", () => {
    connectivity.setBrowserOnline(true);
    // Not online until the server answers; ask now instead of waiting.
    void probeServer();
  });
  startReconnectProbe({ connectivity, probe: probeServer });
  connectivity.onBackOnline(() => {
    connectivity.setSyncing(true);
    const begun = Date.now();
    void syncAfterReconnect().finally(() => {
      const rest = Math.max(0, SYNCING_MIN_MS - (Date.now() - begun));
      setTimeout(() => connectivity.setSyncing(false), rest);
    });
  });
}
