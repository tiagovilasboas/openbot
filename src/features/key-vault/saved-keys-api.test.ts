import assert from "node:assert/strict";
import test from "node:test";
import {
  deleteAllSavedKeys,
  deleteSavedKey,
  fetchSavedKeys,
  fetchVaultStatus,
  hasSavedKeyFor,
  putSavedKey,
} from "./saved-keys-api.ts";

type Call = { url: string; init: RequestInit };

function stubFetch(status: number, body?: unknown) {
  const calls: Call[] = [];
  const impl = (async (url: string, init: RequestInit = {}) => {
    calls.push({ url, init });
    if (status === 204) return new Response(null, { status });
    return Response.json(body ?? {}, { status });
  }) as unknown as typeof fetch;
  return { calls, impl };
}

test("saving sends the key once to /api/keys and reports 200", async () => {
  const { calls, impl } = stubFetch(200, {});
  const input = {
    provider: "router" as const,
    origin: "https://openrouter.ai",
    key: "sk-or-1",
  };
  assert.equal(await putSavedKey(input, impl), true);
  assert.equal(calls[0].url, "/api/keys");
  assert.equal(calls[0].init.method, "PUT");
  assert.deepEqual(JSON.parse(String(calls[0].init.body)), input);
});

test("a rejected or unreachable save reports false", async () => {
  assert.equal(
    await putSavedKey(
      { provider: "router", origin: "https://openrouter.ai", key: "k" },
      stubFetch(400).impl,
    ),
    false,
  );
  const broken = (async () => {
    throw new Error("down");
  }) as unknown as typeof fetch;
  assert.equal(
    await putSavedKey(
      { provider: "router", origin: "https://openrouter.ai", key: "k" },
      broken,
    ),
    false,
  );
});

test("the saved list is read by provider and never has a value", async () => {
  const { impl } = stubFetch(200, {
    keys: [
      { provider: "router", origin: "https://openrouter.ai", updatedAt: 5 },
      { provider: "bogus", origin: "https://x.test", updatedAt: 1 },
    ],
    oauthSessions: [
      {
        provider: "chatgpt",
        origin: "https://api.openai.com",
        updatedAt: 10,
        expiresAt: 20,
        needsReauth: true,
        accountLabel: "Plus",
      },
      {
        provider: "unknown",
        origin: "https://x.test",
        updatedAt: 1,
        expiresAt: null,
        needsReauth: false,
        accountLabel: null,
      },
    ],
  });
  const saved = await fetchSavedKeys(impl);
  assert.deepEqual(Object.keys(saved ?? {}), ["router"]);
  const snapshot = await fetchVaultStatus(impl);
  assert.equal(snapshot?.oauthSessions.chatgpt?.accountLabel, "Plus");
  assert.equal(snapshot?.oauthSessions.chatgpt?.needsReauth, true);
  assert.equal(Object.keys(snapshot?.oauthSessions ?? {}).length, 1);
  assert.equal(await fetchSavedKeys(stubFetch(500).impl), null);
});

test("a key counts only for the exact origin it was saved for", () => {
  const saved = {
    router: {
      provider: "router" as const,
      origin: "https://openrouter.ai",
      updatedAt: 1,
    },
  };
  assert.equal(hasSavedKeyFor(saved, "router", "https://openrouter.ai"), true);
  assert.equal(hasSavedKeyFor(saved, "router", "https://other.test"), false);
  assert.equal(hasSavedKeyFor(saved, "router", null), false);
  assert.equal(
    hasSavedKeyFor(saved, "anthropic", "https://openrouter.ai"),
    false,
  );
});

test("forgetting everything deletes each provider's key", async () => {
  const { calls, impl } = stubFetch(204);
  await deleteAllSavedKeys(impl);
  assert.deepEqual(calls.map((call) => call.url).sort(), [
    "/api/keys?provider=anthropic",
    "/api/keys?provider=router",
  ]);
  assert.ok(calls.every((call) => call.init.method === "DELETE"));
});

test("multi-origin keys are preserved in keyList and deleted by origin", async () => {
  const { impl } = stubFetch(200, {
    keys: [
      { provider: "router", origin: "https://openrouter.ai", updatedAt: 5 },
      {
        provider: "router",
        origin: "https://custom.example.com",
        updatedAt: 6,
      },
    ],
  });
  const snapshot = await fetchVaultStatus(impl);
  assert.equal(snapshot?.keyList.length, 2);
  assert.equal(
    hasSavedKeyFor(snapshot?.keyList ?? [], "router", "https://openrouter.ai"),
    true,
  );
  assert.equal(
    hasSavedKeyFor(
      snapshot?.keyList ?? [],
      "router",
      "https://custom.example.com",
    ),
    true,
  );

  const del = stubFetch(204);
  assert.equal(
    await deleteSavedKey("router", del.impl, "https://custom.example.com"),
    true,
  );
  assert.equal(
    del.calls[0].url,
    "/api/keys?provider=router&origin=https%3A%2F%2Fcustom.example.com",
  );
});
