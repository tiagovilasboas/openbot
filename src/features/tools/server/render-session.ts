// The single headless Chromium behind render_page. Structural types keep the
// Playwright package out of the unit tests: a test injects a fake launcher.

export type RenderRoute = {
  request(): {
    url(): string;
    method(): string;
    resourceType(): string;
    headers(): Record<string, string>;
  };
  abort(): Promise<void>;
  continue(): Promise<void>;
  fulfill(response: {
    status: number;
    headers: Record<string, string>;
    body: Buffer;
  }): Promise<void>;
};

export type RenderPage = {
  goto(
    url: string,
    options: { waitUntil: "domcontentloaded"; timeout: number },
  ): Promise<{ status(): number } | null>;
  waitForLoadState(
    state: "networkidle",
    options: { timeout: number },
  ): Promise<void>;
  content(): Promise<string>;
  url(): string;
  close(): Promise<void>;
};

export type RenderContext = {
  route(
    pattern: string,
    handler: (route: RenderRoute) => Promise<void> | void,
  ): Promise<void>;
  routeWebSocket(
    pattern: string,
    handler: (ws: { close(): Promise<void> | void }) => void,
  ): Promise<void>;
  newPage(): Promise<RenderPage>;
  close(): Promise<void>;
};

export type RenderContextOptions = {
  javaScriptEnabled: true;
  acceptDownloads: false;
  serviceWorkers: "block";
  permissions: string[];
};

export type RenderBrowser = {
  newContext(options: RenderContextOptions): Promise<RenderContext>;
  close(): Promise<void>;
  isConnected(): boolean;
};

export type RenderLauncher = () => Promise<RenderBrowser>;

export const RENDER_SESSION_DEFAULTS = {
  idleMs: 60_000,
  busyWaitMs: 5_000,
} as const;

/** Launches Chromium headless, loading Playwright only when first needed. */
export const launchChromium: RenderLauncher = async () => {
  const { chromium } = await import("playwright-core");
  const browser = await chromium.launch({ headless: true });
  return browser as unknown as RenderBrowser;
};

export type RenderSession = {
  /** Runs fn with the one browser; null when another render holds the slot. */
  run<T>(fn: (browser: RenderBrowser) => Promise<T>): Promise<T | null>;
  close(): Promise<void>;
};

export type RenderSessionOptions = {
  launch?: RenderLauncher;
  idleMs?: number;
  busyWaitMs?: number;
};

/**
 * One browser, one render at a time. A second caller waits up to busyWaitMs
 * for the slot, then gets null. The browser closes after idleMs without use.
 */
export function createRenderSession(
  options: RenderSessionOptions = {},
): RenderSession {
  const launch = options.launch ?? launchChromium;
  const idleMs = options.idleMs ?? RENDER_SESSION_DEFAULTS.idleMs;
  const busyWaitMs = options.busyWaitMs ?? RENDER_SESSION_DEFAULTS.busyWaitMs;

  let holder: Promise<void> | null = null;
  let browser: RenderBrowser | null = null;
  let idleTimer: ReturnType<typeof setTimeout> | null = null;

  const stopIdle = () => {
    if (idleTimer) clearTimeout(idleTimer);
    idleTimer = null;
  };

  async function closeBrowser() {
    stopIdle();
    const current = browser;
    browser = null;
    await current?.close().catch(() => undefined);
  }

  async function acquire(): Promise<(() => void) | null> {
    const deadline = Date.now() + busyWaitMs;
    while (holder) {
      const left = deadline - Date.now();
      if (left <= 0) return null;
      let timer: ReturnType<typeof setTimeout> | undefined;
      await Promise.race([
        holder,
        new Promise<void>((resolve) => {
          timer = setTimeout(resolve, left);
        }),
      ]);
      clearTimeout(timer);
    }
    let release!: () => void;
    holder = new Promise<void>((resolve) => {
      release = () => {
        holder = null;
        resolve();
      };
    });
    return release;
  }

  return {
    async run(fn) {
      const release = await acquire();
      if (!release) return null;
      stopIdle();
      try {
        if (!browser || !browser.isConnected()) {
          await closeBrowser();
          browser = await launch();
        }
        return await fn(browser);
      } finally {
        if (browser) {
          idleTimer = setTimeout(() => void closeBrowser(), idleMs);
          idleTimer.unref?.();
        }
        release();
      }
    },
    async close() {
      await closeBrowser();
    },
  };
}

/** The server-wide session: every render_page call shares this one slot. */
export const sharedRenderSession: RenderSession = createRenderSession();
