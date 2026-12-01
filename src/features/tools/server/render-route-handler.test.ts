import assert from "node:assert/strict";
import test from "node:test";
import {
  createRenderRouteHandler,
  RENDER_ROUTE_LIMITS,
} from "./render-route-handler.ts";
import type { RenderRoute } from "./render-session.ts";

const lookup = async () => ["93.184.216.34"];

type Outcome = {
  aborted: boolean;
  continued: boolean;
  fulfilled?: { status: number; headers: Record<string, string>; body: Buffer };
};

async function drive(
  handler: ReturnType<typeof createRenderRouteHandler>,
  req: {
    url: string;
    method?: string;
    type?: string;
    headers?: Record<string, string>;
  },
): Promise<Outcome> {
  const out: Outcome = { aborted: false, continued: false };
  const route: RenderRoute = {
    request: () => ({
      url: () => req.url,
      method: () => req.method ?? "GET",
      resourceType: () => req.type ?? "xhr",
      headers: () => req.headers ?? {},
    }),
    abort: async () => {
      out.aborted = true;
    },
    continue: async () => {
      out.continued = true;
    },
    fulfill: async (response) => {
      out.fulfilled = response;
    },
  };
  await handler(route);
  return out;
}

function fetcher(respond: (url: string) => Response) {
  const calls: { url: string; init: RequestInit }[] = [];
  const fetchImpl = (async (url: string, init: RequestInit) => {
    calls.push({ url, init });
    return respond(url);
  }) as unknown as typeof fetch;
  return { fetchImpl, calls };
}

test("a redirect to a private address is aborted, not followed", async () => {
  const { fetchImpl, calls } = fetcher(
    () =>
      new Response(null, {
        status: 302,
        headers: { location: "http://127.0.0.1:8080/" },
      }),
  );
  const handler = createRenderRouteHandler({ fetchImpl, lookup });
  const out = await drive(handler, { url: "https://a.test/go" });
  assert.equal(out.aborted, true);
  assert.equal(out.fulfilled, undefined);
  assert.equal(out.continued, false);
  assert.equal(calls.length, 1);
});

test("a 200 is fulfilled with filtered headers and only safe forwarded ones", async () => {
  const { fetchImpl, calls } = fetcher(
    () =>
      new Response("hello", {
        status: 200,
        headers: {
          "content-type": "text/html",
          "set-cookie": "a=b",
          "content-encoding": "gzip",
          "x-keep": "1",
        },
      }),
  );
  const handler = createRenderRouteHandler({ fetchImpl, lookup });
  const out = await drive(handler, {
    url: "https://a.test/",
    headers: {
      accept: "text/html",
      cookie: "secret=1",
      authorization: "Bearer x",
      "user-agent": "UA",
    },
  });
  assert.equal(out.continued, false);
  assert.equal(out.fulfilled?.status, 200);
  assert.equal(out.fulfilled?.body.toString(), "hello");
  assert.equal(out.fulfilled?.headers["content-type"], "text/html");
  assert.equal(out.fulfilled?.headers["x-keep"], "1");
  assert.equal(out.fulfilled?.headers["set-cookie"], undefined);
  assert.equal(out.fulfilled?.headers["content-encoding"], undefined);
  assert.deepEqual(calls[0].init.headers, {
    accept: "text/html",
    "user-agent": "UA",
  });
});

test("a public redirect is followed in Node and the final body fulfilled", async () => {
  const { fetchImpl, calls } = fetcher((url) =>
    url.endsWith("/go")
      ? new Response(null, { status: 301, headers: { location: "/final" } })
      : new Response("done"),
  );
  const handler = createRenderRouteHandler({ fetchImpl, lookup });
  const out = await drive(handler, { url: "https://a.test/go" });
  assert.equal(out.fulfilled?.body.toString(), "done");
  assert.equal(calls.length, 2);
});

test("POST and other methods are aborted without a fetch", async () => {
  const { fetchImpl, calls } = fetcher(() => new Response("x"));
  const handler = createRenderRouteHandler({ fetchImpl, lookup });
  for (const method of ["POST", "PUT", "DELETE", "HEAD"]) {
    const out = await drive(handler, { url: "https://a.test/", method });
    assert.equal(out.aborted, true, method);
  }
  assert.equal(calls.length, 0);
});

test("a body over the cap is aborted", async () => {
  const { fetchImpl } = fetcher(
    () => new Response(Buffer.alloc(RENDER_ROUTE_LIMITS.maxBodyBytes + 1)),
  );
  const handler = createRenderRouteHandler({ fetchImpl, lookup });
  const out = await drive(handler, { url: "https://a.test/big" });
  assert.equal(out.aborted, true);
  assert.equal(out.fulfilled, undefined);
});

test("a fetch failure aborts the request", async () => {
  const fetchImpl = (async () => {
    throw new Error("down");
  }) as unknown as typeof fetch;
  const handler = createRenderRouteHandler({ fetchImpl, lookup });
  const out = await drive(handler, { url: "https://a.test/" });
  assert.equal(out.aborted, true);
});

test("private hosts, other schemes and heavy resources never reach fetch", async () => {
  const { fetchImpl, calls } = fetcher(() => new Response("x"));
  const handler = createRenderRouteHandler({ fetchImpl, lookup });
  for (const url of [
    "http://127.0.0.1/",
    "http://localhost/",
    "http://169.254.169.254/",
    "file:///etc/passwd",
    "ftp://a.test/",
    "ws://a.test/",
  ]) {
    assert.equal((await drive(handler, { url })).aborted, true, url);
  }
  for (const type of ["image", "media", "font"]) {
    const out = await drive(handler, { url: "https://a.test/x", type });
    assert.equal(out.aborted, true, type);
  }
  assert.equal(calls.length, 0);
});

test("data:, blob: and about: stay inside the page", async () => {
  const { fetchImpl, calls } = fetcher(() => new Response("x"));
  const handler = createRenderRouteHandler({ fetchImpl, lookup });
  for (const url of [
    "data:text/plain,hi",
    "blob:https://a.test/u",
    "about:blank",
  ]) {
    assert.equal((await drive(handler, { url })).continued, true, url);
  }
  assert.equal(calls.length, 0);
});
