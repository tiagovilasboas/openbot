export interface ConnectivityState {
  /** What the browser reports (navigator.onLine). */
  browserOnline: boolean;
  /** Online means the browser has a network and the server answered last. */
  online: boolean;
  /** True from "back online" until the queued writes have been delivered. */
  syncing: boolean;
}

export interface Connectivity {
  getState(): ConnectivityState;
  subscribe(listener: () => void): () => void;
  /** Called when the state goes from offline to online. */
  onBackOnline(listener: () => void): () => void;
  setBrowserOnline(online: boolean): void;
  /** A request to the server got an answer (any status). */
  markReachable(): void;
  /** A request to the server failed before any answer. */
  markUnreachable(): void;
  setSyncing(syncing: boolean): void;
}

/**
 * The online/offline state machine. Two signals feed it: the browser's own
 * flag and the real outcome of requests, so a server that is off while the
 * wifi is on counts as offline too.
 */
export function createConnectivity(browserOnline = true): Connectivity {
  let serverReachable = true;
  let syncing = false;
  let browser = browserOnline;
  const listeners = new Set<() => void>();
  const backOnline = new Set<() => void>();

  function compute(): ConnectivityState {
    const online = browser && serverReachable;
    return { browserOnline: browser, online, syncing: syncing && online };
  }
  let state = compute();

  function update(): void {
    const next = compute();
    if (
      next.online === state.online &&
      next.syncing === state.syncing &&
      next.browserOnline === state.browserOnline
    ) {
      return;
    }
    const wasOnline = state.online;
    state = next;
    listeners.forEach((listener) => listener());
    if (!wasOnline && next.online) backOnline.forEach((l) => l());
  }

  return {
    getState: () => state,
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    onBackOnline(listener) {
      backOnline.add(listener);
      return () => backOnline.delete(listener);
    },
    setBrowserOnline(online) {
      browser = online;
      update();
    },
    markReachable() {
      serverReachable = true;
      update();
    },
    markUnreachable() {
      serverReachable = false;
      update();
    },
    setSyncing(value) {
      syncing = value;
      update();
    },
  };
}
