import assert from "node:assert/strict";
import { createServer, type Server } from "node:http";
import type { AddressInfo, LookupFunction } from "node:net";
import test from "node:test";
import { checkBaseUrl, type HostResolver } from "./base-url-guard.ts";
import { BlockedBaseUrlError, modelFetch } from "./guarded-model-fetch.ts";
import { pinnedDispatcher, pinnedLookup } from "./pinned-dispatcher.ts";

type Lookup = { error: unknown; address: unknown; family?: number };

function runLookup(
  lookup: LookupFunction,
  hostname: string,
  options: { all?: boolean; family?: number } = {},
): Promise<Lookup> {
  return new Promise((resolve) => {
    lookup(hostname, options, (error, address, family) =>
      resolve({ error, address, family }),
    );
  });
}

/** A resolver whose answers change on every call, like a rebinding server. */
function rebindingResolver(...answers: string[][]) {
  const calls: string[] = [];
  const resolver: HostResolver = async (hostname) => {
    calls.push(hostname);
    return answers[Math.min(calls.length, answers.length) - 1];
  };
  return { resolver, calls };
}

async function startServer(
  handler: Parameters<typeof createServer>[1],
): Promise<{ server: Server; port: number; hosts: string[] }> {
  const hosts: string[] = [];
  const server = createServer((req, res) => {
    hosts.push(String(req.headers.host));
    handler?.(req, res);
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  return { server, port: (server.address() as AddressInfo).port, hosts };
}

test("pinnedLookup answers only with the pinned addresses", async () => {
  const lookup = pinnedLookup({
    hostname: "router.example",
    addresses: ["8.8.8.8", "2606:4700::1111"],
  });
  const all = await runLookup(lookup, "ROUTER.example.", { all: true });
  assert.deepEqual(all.address, [
    { address: "8.8.8.8", family: 4 },
    { address: "2606:4700::1111", family: 6 },
  ]);
  const v6 = await runLookup(lookup, "router.example", { family: 6 });
  assert.equal(v6.address, "2606:4700::1111");
  assert.equal(v6.family, 6);
  const other = await runLookup(lookup, "evil.example");
  assert.equal((other.error as { code?: string }).code, "ENOTFOUND");
});

test("an empty pin fails the lookup as not found", async () => {
  const lookup = pinnedLookup({ hostname: "nope.example", addresses: [] });
  const result = await runLookup(lookup, "nope.example", { all: true });
  assert.equal((result.error as { code?: string }).code, "ENOTFOUND");
});

test("public for the check, private afterwards: the connection keeps the public address", async () => {
  const { resolver, calls } = rebindingResolver(["8.8.8.8"], ["10.0.0.1"]);
  const verdict = await checkBaseUrl("https://rebind.example/v1", resolver);
  assert.ok(verdict.ok && verdict.pin);
  // The DNS server now answers with a private address...
  assert.deepEqual(await resolver("rebind.example"), ["10.0.0.1"]);
  // ...but the lookup the socket uses only knows the checked answer.
  const lookup = pinnedLookup(verdict.pin);
  for (let i = 0; i < 3; i++) {
    const result = await runLookup(lookup, "rebind.example", { all: true });
    assert.deepEqual(result.address, [{ address: "8.8.8.8", family: 4 }]);
  }
  assert.equal(calls.length, 2, "the connection path never re-resolves");
});

test("pinnedDispatcher connects to the pinned address with the original Host", async () => {
  const { server, port, hosts } = await startServer((_req, res) =>
    res.end("{}"),
  );
  const url = `http://rebind.test:${port}/v1`;
  try {
    const dispatcher = pinnedDispatcher({
      hostname: "rebind.test",
      addresses: ["127.0.0.1"],
    });
    assert.ok(dispatcher);
    const response = await fetch(url, { dispatcher } as RequestInit);
    assert.equal(await response.text(), "{}");
    assert.deepEqual(hosts, [`rebind.test:${port}`]);

    // An external domain resolving to loopback is blocked by modelFetch before dialing.
    await assert.rejects(
      modelFetch(
        fetch,
        url,
        {},
        { guardUrl: true, resolver: async () => ["127.0.0.1"] },
      ),
      BlockedBaseUrlError,
    );
    assert.equal(hosts.length, 1);

    // Literal localhost works end-to-end through modelFetch + pinnedDispatcher.
    const localResponse = await modelFetch(
      fetch,
      `http://localhost:${port}/v1`,
      {},
      { guardUrl: true },
    );
    assert.equal(await localResponse.text(), "{}");
    assert.deepEqual(hosts, [`rebind.test:${port}`, `localhost:${port}`]);
  } finally {
    server.close();
  }
});

test("modelFetch pins public DNS once and refuses subsequent private rebinding", async () => {
  const { resolver, calls } = rebindingResolver(["8.8.8.8"], ["10.0.0.1"]);
  const seen: Array<RequestInit & { dispatcher?: unknown }> = [];
  const recordingFetch: typeof fetch = async (_url, init) => {
    seen.push((init ?? {}) as RequestInit & { dispatcher?: unknown });
    return new Response("{}");
  };
  const url = "https://rebind.example/v1";
  const response = await modelFetch(
    recordingFetch,
    url,
    {},
    { guardUrl: true, resolver },
  );
  assert.equal(await response.text(), "{}");
  assert.equal(calls.length, 1);
  assert.ok(seen[0]?.dispatcher);

  await assert.rejects(
    modelFetch(recordingFetch, url, {}, { guardUrl: true, resolver }),
    BlockedBaseUrlError,
  );
  assert.equal(seen.length, 1);
});

test("empty DNS fails closed in modelFetch and never dials in pinnedDispatcher", async () => {
  const { resolver } = rebindingResolver([]);
  await assert.rejects(
    modelFetch(
      fetch,
      "http://rebind.test:9/v1",
      {},
      { guardUrl: true, resolver },
    ),
    BlockedBaseUrlError,
  );
  const dispatcher = pinnedDispatcher({
    hostname: "rebind.test",
    addresses: [],
  });
  assert.ok(dispatcher);
  await assert.rejects(
    fetch("http://rebind.test:9/v1", { dispatcher } as RequestInit),
    (error: Error) => !(error instanceof BlockedBaseUrlError),
  );
});

test("modelFetch fails closed when global dispatcher is not undici Agent", async () => {
  const key = Symbol.for("undici.globalDispatcher.1");
  const globals = globalThis as Record<symbol, unknown>;
  // Ensure undici global dispatcher is initialized and populate the pool first.
  const initial = pinnedDispatcher({
    hostname: "a.example",
    addresses: ["8.8.8.8"],
  });
  assert.ok(initial);
  const previous = globals[key];
  class EnvHttpProxyAgent {}
  globals[key] = new EnvHttpProxyAgent();
  let called = false;
  try {
    assert.equal(
      pinnedDispatcher({ hostname: "a.example", addresses: ["8.8.8.8"] }),
      null,
    );
    await assert.rejects(
      modelFetch(
        async () => {
          called = true;
          return new Response("{}");
        },
        "https://a.example/v1",
        {},
        { guardUrl: true, resolver: async () => ["8.8.8.8"] },
      ),
      BlockedBaseUrlError,
    );
    assert.equal(called, false);
  } finally {
    globals[key] = previous;
  }
});

test("guarded fetch refuses to follow a redirect", async () => {
  const { server, port, hosts } = await startServer((_req, res) => {
    res.writeHead(302, { location: "http://10.0.0.1/latest/meta-data" });
    res.end();
  });
  try {
    await assert.rejects(
      modelFetch(fetch, `http://localhost:${port}/v1`, {}, { guardUrl: true }),
    );
    assert.equal(hosts.length, 1);
  } finally {
    server.close();
  }
});

test("dispatchers are reused per pin and replaced when the answer changes", () => {
  const first = pinnedDispatcher({
    hostname: "a.example",
    addresses: ["8.8.8.8"],
  });
  const again = pinnedDispatcher({
    hostname: "a.example",
    addresses: ["8.8.8.8"],
  });
  const moved = pinnedDispatcher({
    hostname: "a.example",
    addresses: ["1.1.1.1"],
  });
  assert.ok(first);
  assert.equal(first, again);
  assert.notEqual(first, moved);
});
