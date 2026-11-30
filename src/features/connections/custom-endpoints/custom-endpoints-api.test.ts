import assert from "node:assert/strict";
import { test } from "node:test";
import {
  createCustomEndpoint,
  fetchCustomEndpoints,
  normalizeEndpointUrl,
  removeCustomEndpoint,
  resolveCustomEndpointPreset,
} from "./custom-endpoints-api.ts";

test("fetchCustomEndpoints returns parsed endpoints and handles errors", async () => {
  const sample = {
    id: "ep-1",
    name: "Together AI",
    baseUrl: "https://api.together.xyz/v1",
    defaultModel: "meta-llama/Llama-3-70b-chat-hf",
    createdAt: 1000,
    updatedAt: 1000,
  };

  const okList = await fetchCustomEndpoints(
    async () =>
      new Response(JSON.stringify({ endpoints: [sample, { bad: true }] }), {
        status: 200,
      }),
  );
  assert.deepEqual(okList, [sample]);

  const badStatus = await fetchCustomEndpoints(
    async () => new Response("error", { status: 500 }),
  );
  assert.equal(badStatus, null);

  const networkError = await fetchCustomEndpoints(async () => {
    throw new Error("offline");
  });
  assert.equal(networkError, null);
});

test("createCustomEndpoint posts payload and maps success and error responses", async () => {
  let seenUrl = "";
  let seenMethod = "";
  let seenBody = "";

  const created = {
    id: "ep-2",
    name: "LM Studio",
    baseUrl: "http://localhost:1234/v1",
    defaultModel: null,
    createdAt: 2000,
    updatedAt: 2000,
  };

  const ok = await createCustomEndpoint(
    { name: "LM Studio", baseUrl: "http://localhost:1234/v1" },
    async (input, init) => {
      seenUrl = String(input);
      seenMethod = init?.method ?? "";
      seenBody = String(init?.body ?? "");
      return new Response(JSON.stringify(created), { status: 200 });
    },
  );
  assert.equal(seenUrl, "/api/connections/custom-endpoints");
  assert.equal(seenMethod, "POST");
  assert.deepEqual(JSON.parse(seenBody), {
    name: "LM Studio",
    baseUrl: "http://localhost:1234/v1",
  });
  assert.deepEqual(ok, { ok: true, endpoint: created });

  const validationError = await createCustomEndpoint(
    { name: "", baseUrl: "http://localhost:1234/v1" },
    async () =>
      new Response(JSON.stringify({ error: "invalid_name" }), { status: 400 }),
  );
  assert.deepEqual(validationError, { ok: false, error: "invalid_name" });

  const networkError = await createCustomEndpoint(
    { name: "X", baseUrl: "http://localhost:1234/v1" },
    async () => {
      throw new Error("offline");
    },
  );
  assert.deepEqual(networkError, { ok: false, error: "network_error" });
});

test("removeCustomEndpoint calls DELETE and returns boolean outcome", async () => {
  let seenUrl = "";
  let seenMethod = "";

  const deleted = await removeCustomEndpoint("ep/1", async (input, init) => {
    seenUrl = String(input);
    seenMethod = init?.method ?? "";
    return new Response(null, { status: 204 });
  });
  assert.equal(seenUrl, "/api/connections/custom-endpoints/ep%2F1");
  assert.equal(seenMethod, "DELETE");
  assert.equal(deleted, true);

  const missing = await removeCustomEndpoint(
    "ep-missing",
    async () => new Response(null, { status: 404 }),
  );
  assert.equal(missing, false);
});

test("resolveCustomEndpointPreset fills router provider, baseUrl, and optional defaultModel", () => {
  assert.deepEqual(
    resolveCustomEndpointPreset(
      {
        baseUrl: "https://api.together.xyz/v1",
        defaultModel: "meta-llama/Llama-3-70b-chat-hf",
      },
      "openrouter/free",
    ),
    {
      provider: "router",
      baseUrl: "https://api.together.xyz/v1",
      model: "meta-llama/Llama-3-70b-chat-hf",
    },
  );

  assert.deepEqual(
    resolveCustomEndpointPreset(
      {
        baseUrl: "http://localhost:1234/v1",
        defaultModel: null,
      },
      "current-model",
    ),
    {
      provider: "router",
      baseUrl: "http://localhost:1234/v1",
      model: "current-model",
    },
  );

  assert.equal(
    normalizeEndpointUrl(" https://api.together.xyz/v1/// "),
    "https://api.together.xyz/v1",
  );
});
