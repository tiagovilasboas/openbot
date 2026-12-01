import assert from "node:assert/strict";
import test from "node:test";
import {
  createRenderPageTool,
  mapRenderError,
  RENDER_PAGE_LIMITS,
} from "./render-page.ts";
import {
  createRenderSession,
  type RenderBrowser,
  type RenderContextOptions,
  type RenderLauncher,
  type RenderRoute,
} from "./render-session.ts";

const lookup = async () => ["93.184.216.34"];
const ctx = () => ({ botId: "b", signal: new AbortController().signal });

type Fake = {
  launcher: RenderLauncher;
  contextOptions: RenderContextOptions[];
  decisions: { url: string; aborted: boolean }[];
  closed: { page: number; context: number };
};

/** Fake Chromium: replays `requests` through the route handler, then renders. */
function fake(opts: {
  html?: string;
  status?: number;
  requests?: { url: string; type?: string }[];
  gotoError?: Error;
  finalUrl?: string;
}): Fake {
  const state: Fake = {
    launcher: async () => browser,
    contextOptions: [],
    decisions: [],
    closed: { page: 0, context: 0 },
  };
  const browser: RenderBrowser = {
    isConnected: () => true,
    close: async () => undefined,
    newContext: async (options) => {
      state.contextOptions.push(options);
      let handler: (route: RenderRoute) => Promise<void> | void = () => {};
      return {
        route: async (_pattern, h) => {
          handler = h;
        },
        routeWebSocket: async () => undefined,
        newPage: async () => ({
          goto: async (url) => {
            if (opts.gotoError) throw opts.gotoError;
            for (const req of [{ url }, ...(opts.requests ?? [])]) {
              let aborted = false;
              await handler({
                request: () => ({
                  url: () => req.url,
                  method: () => "GET",
                  headers: () => ({}),
                  resourceType: () =>
                    (req as { type?: string }).type ?? "document",
                }),
                abort: async () => {
                  aborted = true;
                },
                continue: async () => undefined,
                fulfill: async () => undefined,
              });
              state.decisions.push({ url: req.url, aborted });
            }
            return { status: () => opts.status ?? 200 };
          },
          waitForLoadState: async () => undefined,
          content: async () => opts.html ?? "<p>hi</p>",
          url: () => opts.finalUrl ?? "https://example.com/p",
          close: async () => {
            state.closed.page += 1;
          },
        }),
        close: async () => {
          state.closed.context += 1;
        },
      };
    },
  };
  return state;
}

function toolFor(f: Fake, extra: { busyWaitMs?: number } = {}) {
  const session = createRenderSession({
    launch: f.launcher,
    idleMs: 10_000,
    ...extra,
  });
  const fetchImpl = (async () =>
    new Response("ok", {
      headers: { "content-type": "text/plain" },
    })) as unknown as typeof fetch;
  return {
    tool: createRenderPageTool({ session, lookup, fetchImpl }),
    session,
  };
}

test("parseArgs accepts exactly one url string", () => {
  const { tool, session } = toolFor(fake({}));
  void session.close();
  assert.deepEqual(tool.parseArgs({ url: " https://a.test/ " }), {
    ok: true,
    args: { url: "https://a.test/" },
  });
  for (const bad of [
    null,
    [],
    {},
    { url: 1 },
    { url: "" },
    { url: "https://a.test", extra: 1 },
    { url: "https://a.test/" + "x".repeat(RENDER_PAGE_LIMITS.urlMaxChars) },
  ]) {
    assert.equal(tool.parseArgs(bad).ok, false, JSON.stringify(bad));
  }
});

test("runs remote JavaScript: asks, never always-allow", () => {
  const { tool, session } = toolFor(fake({}));
  void session.close();
  assert.equal(tool.name, "render_page");
  assert.equal(tool.policy, "ask");
  assert.equal(tool.allowAlways, false);
  assert.match(tool.description, /untrusted/);
});

test("renders title and text, labelled untrusted, in a locked-down context", async () => {
  const f = fake({ html: "<title>Hi</title><script>x()</script><p>Body</p>" });
  const { tool, session } = toolFor(f);
  const result = await tool.run({ url: "https://example.com/p" }, ctx());
  assert.equal(result.ok, true);
  if (!result.ok) return;
  assert.match(result.text, /^\[Untrusted web page content/);
  assert.match(result.text, /Title: Hi/);
  assert.match(result.text, /Body/);
  assert.doesNotMatch(result.text, /x\(\)|<p>/);
  assert.deepEqual(f.contextOptions, [
    {
      javaScriptEnabled: true,
      acceptDownloads: false,
      serviceWorkers: "block",
      permissions: [],
    },
  ]);
  assert.deepEqual(f.closed, { page: 1, context: 1 });
  await session.close();
});

test("aborts private sub-requests and heavy resources, lets public ones through", async () => {
  const f = fake({
    requests: [
      { url: "https://cdn.example.com/app.js", type: "script" },
      { url: "http://169.254.169.254/latest/meta-data", type: "fetch" },
      { url: "http://localhost:3000/api", type: "xhr" },
      { url: "https://cdn.example.com/a.png", type: "image" },
      { url: "https://cdn.example.com/f.woff2", type: "font" },
    ],
  });
  const { tool, session } = toolFor(f);
  await tool.run({ url: "https://example.com/p" }, ctx());
  assert.deepEqual(
    f.decisions.map((d) => d.aborted),
    [false, false, true, true, true, true],
  );
  await session.close();
});

test("refuses a private initial URL without launching the browser", async () => {
  const f = fake({});
  let launched = false;
  const session = createRenderSession({
    launch: async () => {
      launched = true;
      return f.launcher();
    },
  });
  const tool = createRenderPageTool({ session, lookup });
  const blocked = await tool.run({ url: "http://127.0.0.1/" }, ctx());
  assert.deepEqual(blocked, { ok: false, code: "render_page_blocked" });
  const bad = await tool.run({ url: "file:///etc/passwd" }, ctx());
  assert.deepEqual(bad, { ok: false, code: "render_page_bad_url" });
  assert.equal(launched, false);
});

test("a missing Chromium maps to render_page_no_browser", async () => {
  const session = createRenderSession({
    launch: async () => {
      throw new Error(
        "browserType.launch: Executable doesn't exist at /x/chrome\nRun npx playwright install",
      );
    },
  });
  const tool = createRenderPageTool({ session, lookup });
  const result = await tool.run({ url: "https://example.com/" }, ctx());
  assert.deepEqual(result, { ok: false, code: "render_page_no_browser" });
});

test("error mapping uses fixed codes only", () => {
  const timeout = new Error("Timeout 15000ms exceeded");
  timeout.name = "TimeoutError";
  assert.equal(mapRenderError(timeout), "render_page_timeout");
  assert.equal(
    mapRenderError(new Error("Cannot find package 'playwright-core'")),
    "render_page_no_browser",
  );
  assert.equal(
    mapRenderError(new Error("net::ERR_CONNECTION_REFUSED at http://x")),
    "render_page_unreachable",
  );
  assert.equal(mapRenderError("weird"), "render_page_unreachable");
});

test("an HTTP error status fails; the context still closes", async () => {
  const f = fake({ status: 503 });
  const { tool, session } = toolFor(f);
  const result = await tool.run({ url: "https://example.com/" }, ctx());
  assert.deepEqual(result, { ok: false, code: "render_page_http_error" });
  assert.deepEqual(f.closed, { page: 1, context: 1 });
  await session.close();
});

test("a navigation failure closes page and context", async () => {
  const f = fake({ gotoError: new Error("net::ERR_FAILED") });
  const { tool, session } = toolFor(f);
  const result = await tool.run({ url: "https://example.com/" }, ctx());
  assert.deepEqual(result, { ok: false, code: "render_page_unreachable" });
  assert.deepEqual(f.closed, { page: 1, context: 1 });
  await session.close();
});

test("a second concurrent call fails with render_page_busy", async () => {
  const f = fake({});
  let release!: () => void;
  const hold = new Promise<void>((resolve) => {
    release = resolve;
  });
  const base = f.launcher;
  f.launcher = async () => {
    const browser = await base();
    return {
      ...browser,
      newContext: async (o) => {
        await hold;
        return browser.newContext(o);
      },
    };
  };
  const { tool, session } = toolFor(f, { busyWaitMs: 20 });
  const first = tool.run({ url: "https://example.com/" }, ctx());
  await new Promise((r) => setTimeout(r, 5));
  const second = await tool.run({ url: "https://example.com/" }, ctx());
  assert.deepEqual(second, { ok: false, code: "render_page_busy" });
  release();
  assert.equal((await first).ok, true);
  await session.close();
});

test("long text is truncated like read_page", async () => {
  const f = fake({
    html: `<p>${"a".repeat(RENDER_PAGE_LIMITS.maxTextChars + 500)}</p>`,
  });
  const { tool, session } = toolFor(f);
  const result = await tool.run({ url: "https://example.com/" }, ctx());
  assert.equal(result.ok, true);
  if (!result.ok) return;
  assert.match(result.text, /\(truncated\)/);
  assert.ok(result.text.length <= RENDER_PAGE_LIMITS.maxTextChars + 1_000);
  await session.close();
});
