import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { openLocalStore } from "../../../shared/local-store/local-store.ts";
import {
  migrateKeyVault,
  readProviderKey,
  saveProviderKey,
} from "../../key-vault/provider-key-repository.ts";
import type { HostResolver } from "../../model/base-url-guard.ts";
import {
  deleteCustomEndpoint,
  listCustomEndpoints,
  migrateCustomEndpoints,
  saveCustomEndpoint,
} from "./custom-endpoint-repository.ts";
import {
  validateDefaultModel,
  validateEndpointBaseUrl,
  validateEndpointName,
} from "./custom-endpoint-validation.ts";
import {
  handleDeleteCustomEndpoint,
  handleListCustomEndpoints,
  handleSaveCustomEndpoint,
} from "./custom-endpoints-handler.ts";

const PUBLIC_RESOLVER: HostResolver = async () => ["93.184.216.34"];

async function withStore(
  run: (ctx: {
    db: ReturnType<typeof openLocalStore>;
    masterKey: Buffer;
  }) => void | Promise<void>,
) {
  const dir = mkdtempSync(join(tmpdir(), "openbot-custom-endpoints-"));
  const db = openLocalStore(dir);
  try {
    migrateKeyVault(db);
    migrateCustomEndpoints(db);
    await run({ db, masterKey: randomBytes(32) });
  } finally {
    db.close();
    rmSync(dir, { recursive: true, force: true });
  }
}

test("validation enforces name bounds, defaultModel, and checkBaseUrl", async () => {
  assert.deepEqual(validateEndpointName("  Together AI  "), {
    ok: true,
    value: "Together AI",
  });
  assert.deepEqual(validateEndpointName("   "), {
    ok: false,
    code: "invalid_name",
  });
  assert.deepEqual(validateEndpointName("x".repeat(49)), {
    ok: false,
    code: "invalid_name",
  });

  assert.deepEqual(validateDefaultModel(undefined), { ok: true, value: null });
  assert.deepEqual(validateDefaultModel("  "), { ok: true, value: null });
  assert.deepEqual(validateDefaultModel(" gpt-4o "), {
    ok: true,
    value: "gpt-4o",
  });
  assert.deepEqual(validateDefaultModel(123), {
    ok: false,
    code: "invalid_default_model",
  });

  assert.deepEqual(
    await validateEndpointBaseUrl(
      "https://api.together.xyz/v1/",
      PUBLIC_RESOLVER,
    ),
    { ok: true, value: "https://api.together.xyz/v1" },
  );
  assert.deepEqual(
    await validateEndpointBaseUrl("http://127.0.0.1:8080/v1", PUBLIC_RESOLVER),
    { ok: true, value: "http://127.0.0.1:8080/v1" },
  );
  assert.deepEqual(
    await validateEndpointBaseUrl(
      "http://169.254.169.254/latest",
      PUBLIC_RESOLVER,
    ),
    { ok: false, code: "invalid_base_url" },
  );
});

test("save, list, and delete custom endpoints round-trip", () => {
  withStore(({ db }) => {
    const first = saveCustomEndpoint(
      db,
      {
        name: "Together",
        baseUrl: "https://api.together.xyz/v1",
        defaultModel: "meta-llama/Llama-3-70b",
      },
      100,
    );
    const second = saveCustomEndpoint(
      db,
      { name: "Local vLLM", baseUrl: "http://127.0.0.1:8000/v1" },
      200,
    );
    const listed = listCustomEndpoints(db);
    assert.equal(listed.length, 2);
    assert.equal(listed[0].id, first.id);
    assert.equal(listed[1].id, second.id);
    assert.equal(listed[1].defaultModel, null);

    const updated = saveCustomEndpoint(
      db,
      {
        id: first.id,
        name: "Together Updated",
        baseUrl: "https://api.together.xyz/v1",
        defaultModel: null,
      },
      300,
    );
    assert.equal(updated.createdAt, 100);
    assert.equal(updated.updatedAt, 300);
    assert.equal(updated.name, "Together Updated");

    assert.equal(deleteCustomEndpoint(db, first.id), true);
    assert.equal(deleteCustomEndpoint(db, first.id), false);
    assert.equal(listCustomEndpoints(db).length, 1);
  });
});

test("deleting an endpoint cleans up its provider_keys entry only if unshared", () => {
  withStore(({ db, masterKey }) => {
    saveProviderKey(db, masterKey, {
      provider: "router",
      origin: "https://openrouter.ai",
      key: "sk-or-keep-me",
    });
    saveProviderKey(db, masterKey, {
      provider: "router",
      origin: "https://api.together.xyz",
      key: "sk-together-secret",
    });

    const a = saveCustomEndpoint(db, {
      name: "Together A",
      baseUrl: "https://api.together.xyz/v1",
    });
    const b = saveCustomEndpoint(db, {
      name: "Together B",
      baseUrl: "https://api.together.xyz/v2",
    });

    assert.equal(deleteCustomEndpoint(db, a.id), true);
    assert.equal(
      readProviderKey(db, masterKey, "router", "https://api.together.xyz"),
      "sk-together-secret",
    );

    assert.equal(deleteCustomEndpoint(db, b.id), true);
    assert.equal(
      readProviderKey(db, masterKey, "router", "https://api.together.xyz"),
      undefined,
    );
    assert.equal(
      readProviderKey(db, masterKey, "router", "https://openrouter.ai"),
      "sk-or-keep-me",
    );
  });
});

test("HTTP handlers validate input, save optional apiKey, and never leak secrets", async () => {
  await withStore(async ({ db, masterKey }) => {
    const postRes = await handleSaveCustomEndpoint(
      new Request("http://localhost/api/connections/custom-endpoints", {
        method: "POST",
        body: JSON.stringify({
          name: "Groq",
          baseUrl: "https://api.groq.com/openai/v1",
          defaultModel: "llama-3.3-70b-versatile",
          apiKey: "gsk_super_secret_123",
        }),
      }),
      { db, masterKey, resolver: PUBLIC_RESOLVER },
    );
    assert.equal(postRes.status, 200);
    const bodyText = await postRes.text();
    assert.ok(!bodyText.includes("gsk_super_secret_123"));
    const created = JSON.parse(bodyText) as { id: string; name: string };
    assert.equal(created.name, "Groq");
    assert.equal(
      readProviderKey(db, masterKey, "router", "https://api.groq.com"),
      "gsk_super_secret_123",
    );

    const listRes = handleListCustomEndpoints(db);
    assert.equal(listRes.status, 200);
    const listed = (await listRes.json()) as {
      endpoints: Array<{ id: string }>;
    };
    assert.equal(listed.endpoints.length, 1);

    const badRes = await handleSaveCustomEndpoint(
      new Request("http://localhost/api/connections/custom-endpoints", {
        method: "POST",
        body: JSON.stringify({ name: "", baseUrl: "https://api.groq.com" }),
      }),
      { db, masterKey, resolver: PUBLIC_RESOLVER },
    );
    assert.equal(badRes.status, 400);

    const missingDel = handleDeleteCustomEndpoint("missing-id", db);
    assert.equal(missingDel.status, 404);

    const okDel = handleDeleteCustomEndpoint(created.id, db);
    assert.equal(okDel.status, 204);
    assert.equal(
      readProviderKey(db, masterKey, "router", "https://api.groq.com"),
      undefined,
    );
  });
});

test("custom-endpoints API routes are thin and covered by proxy.ts", () => {
  const proxy = readFileSync(
    new URL("../../../proxy.ts", import.meta.url),
    "utf8",
  );
  assert.match(proxy, /matcher:\s*\[\s*"\/api\/:path\*"/);

  const collectionRoute = readFileSync(
    new URL(
      "../../../app/api/connections/custom-endpoints/route.ts",
      import.meta.url,
    ),
    "utf8",
  );
  assert.match(collectionRoute, /export function GET/);
  assert.match(collectionRoute, /export function POST/);
  assert.ok(collectionRoute.split("\n").length < 30);

  const itemRoute = readFileSync(
    new URL(
      "../../../app/api/connections/custom-endpoints/[id]/route.ts",
      import.meta.url,
    ),
    "utf8",
  );
  assert.match(itemRoute, /export async function DELETE/);
  assert.ok(itemRoute.split("\n").length < 30);
});
