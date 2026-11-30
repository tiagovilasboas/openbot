import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { openLocalStore } from "../../shared/local-store/local-store.ts";
import {
  cancelInFlightRefresh,
  resolveOAuthAccessToken,
  type OAuthRefreshFailureReason,
  type OAuthRefreshOptions,
} from "./oauth-refresh.ts";
import {
  deleteOAuthSession,
  listOAuthSessionSummaries,
  readOAuthSession,
  saveOAuthClientId,
  saveOAuthSession,
  type OAuthSessionSecret,
} from "./oauth-session-repository.ts";
import { migrateKeyVault } from "./provider-key-repository.ts";
import { resolveVaultOAuthToken } from "./vault-key-lookup.ts";

const ORIGIN = "https://api.openai.com";
type Db = ReturnType<typeof openLocalStore>;

function withVault(run: (ctx: { db: Db; masterKey: Buffer }) => Promise<void>) {
  const dir = mkdtempSync(join(tmpdir(), "openbot-oauth-refresh-"));
  const db = openLocalStore(dir);
  migrateKeyVault(db);
  return run({ db, masterKey: randomBytes(32) }).finally(() => {
    db.close();
    rmSync(dir, { recursive: true, force: true });
  });
}

const seed = (
  db: Db,
  mk: Buffer,
  s: Partial<OAuthSessionSecret> = {},
  now = 50_000,
) =>
  saveOAuthSession(
    db,
    mk,
    {
      provider: "chatgpt",
      origin: ORIGIN,
      session: {
        accessToken: "old-token",
        refreshToken: "rt-1",
        expiresAt: 110_000,
        ...s,
      },
    },
    now,
  );
const resolve = (
  db: Db,
  mk: Buffer,
  opts: OAuthRefreshOptions = {},
  origin = ORIGIN,
  provider = "chatgpt",
) =>
  resolveOAuthAccessToken(db, mk, provider, origin, {
    now: () => 100_000,
    ...opts,
  });
const ok = (accessToken: string, refreshed: boolean) => ({
  ok: true as const,
  accessToken,
  refreshed,
});
const err = (reason: OAuthRefreshFailureReason) => ({
  ok: false as const,
  reason,
});
const jsonFetch = (body: unknown, status = 200) =>
  (async () => Response.json(body, { status })) as unknown as typeof fetch;
const gatedFetch = (gate: Promise<void>, body: unknown, status = 200) =>
  (async () => (
    await gate,
    Response.json(body, { status })
  )) as unknown as typeof fetch;

function deferred() {
  let release!: () => void;
  const gate = new Promise<void>((r) => void (release = r));
  return { gate, release };
}

test("returns fresh token without calling fetch", async () => {
  await withVault(async ({ db, masterKey }) => {
    seed(db, masterKey, { accessToken: "fresh-token", expiresAt: 200_000 });
    let calls = 0;
    const res = await resolve(db, masterKey, {
      fetchImpl: (async () => (
        (calls += 1),
        new Response("{}")
      )) as typeof fetch,
    });
    assert.deepEqual(res, ok("fresh-token", false));
    assert.equal(calls, 0);
  });
});

test("refreshes expiring token within 60s skew and persists rotated tokens", async () => {
  await withVault(async ({ db, masterKey }) => {
    saveOAuthClientId(db, "chatgpt", "oaiapp_client_99", 1_000);
    seed(db, masterKey, {
      refreshToken: "rt-old",
      expiresAt: 150_000,
      accountLabel: "Plus",
    });
    const reqs: Array<{ url: string; init: RequestInit }> = [];
    const fetchImpl = (async (url: string, init: RequestInit = {}) => (
      reqs.push({ url, init }),
      Response.json({
        access_token: "new-token",
        refresh_token: "rt-new",
        expires_in: 3600,
      })
    )) as unknown as typeof fetch;

    const result = await resolveVaultOAuthToken(db, "chatgpt", ORIGIN, {
      masterKey,
      now: () => 100_000,
      fetchImpl,
    });
    assert.deepEqual(result, ok("new-token", true));
    assert.equal(
      reqs[0].url,
      "https://auth.openai.com/api/accounts/oauth/token",
    );
    assert.equal(
      `${reqs[0].init.method}:${reqs[0].init.redirect}:${reqs[0].init.signal instanceof AbortSignal}`,
      "POST:error:true",
    );
    const form = new URLSearchParams(String(reqs[0].init.body));
    assert.equal(
      `${form.get("grant_type")}:${form.get("refresh_token")}:${form.get("client_id")}`,
      "refresh_token:rt-old:oaiapp_client_99",
    );
    const updated = readOAuthSession(db, masterKey, "chatgpt", ORIGIN);
    assert.deepEqual(
      {
        at: updated?.accessToken,
        rt: updated?.refreshToken,
        exp: updated?.expiresAt,
        label: updated?.accountLabel,
      },
      {
        at: "new-token",
        rt: "rt-new",
        exp: 100_000 + 3_600_000,
        label: "Plus",
      },
    );
  });
});

test("single-flight lock deduplicates per provider+origin after origin validation", async () => {
  await withVault(async ({ db, masterKey }) => {
    seed(db, masterKey);
    let calls = 0;
    const { gate, release } = deferred();
    const fetchImpl = (async () => {
      calls += 1;
      await gate;
      return Response.json({
        access_token: "rotated",
        refresh_token: "rt-2",
        expires_in: 600,
      });
    }) as unknown as typeof fetch;

    const p1 = resolve(db, masterKey, { fetchImpl });
    const p2 = resolve(db, masterKey, { fetchImpl }, `${ORIGIN}/`);
    for (const o of ["https://other.example", "http://evil.example"]) {
      assert.deepEqual(
        await resolve(db, masterKey, { fetchImpl }, o),
        err("missing_session"),
      );
    }
    release();
    assert.deepEqual(await Promise.all([p1, p2]), [
      ok("rotated", true),
      ok("rotated", true),
    ]);
    assert.equal(calls, 1);
  });
});

test("delete or reconnect during in-flight refresh never resurrects or overwrites", async () => {
  await withVault(async ({ db, masterKey }) => {
    seed(db, masterKey, {}, 1_000);
    const d1 = deferred();
    const pDelete = resolve(db, masterKey, {
      fetchImpl: gatedFetch(d1.gate, {
        access_token: "zombie",
        expires_in: 600,
      }),
    });
    deleteOAuthSession(db, "chatgpt");
    d1.release();
    assert.deepEqual(await pDelete, err("missing_session"));
    assert.deepEqual(listOAuthSessionSummaries(db), []);

    seed(db, masterKey, { accessToken: "stale-tok" }, 2_000);
    const d2 = deferred();
    const pReconnect = resolve(db, masterKey, {
      fetchImpl: gatedFetch(d2.gate, { error: "invalid_grant" }, 400),
    });
    seed(
      db,
      masterKey,
      { accessToken: "fresh-reconnect", expiresAt: 500_000 },
      3_000,
    );
    d2.release();
    assert.deepEqual(await pReconnect, ok("fresh-reconnect", false));
    assert.equal(
      readOAuthSession(db, masterKey, "chatgpt", ORIGIN)?.needsReauth,
      false,
    );
  });
});

test("cancelInFlightRefresh aborts active refresh, missing expires_in writes null, and forceRefresh works", async () => {
  await withVault(async ({ db, masterKey }) => {
    seed(db, masterKey, { expiresAt: 105_000 }, 1_000);
    let aborted = false;
    const d1 = deferred();
    const first = resolve(db, masterKey, {
      fetchImpl: (async (_u: unknown, init?: RequestInit) => {
        init?.signal?.addEventListener("abort", () => void (aborted = true));
        await d1.gate;
        return Response.json({ access_token: "late" });
      }) as unknown as typeof fetch,
    });
    cancelInFlightRefresh("chatgpt");
    assert.equal(aborted, true);
    d1.release();
    assert.deepEqual(await first, err("refresh_failed"));

    const r2 = await resolve(db, masterKey, {
      fetchImpl: jsonFetch({ access_token: "no-exp-tok" }),
    });
    assert.deepEqual(r2, ok("no-exp-tok", true));
    assert.equal(
      readOAuthSession(db, masterKey, "chatgpt", ORIGIN)?.expiresAt,
      null,
    );

    let followUpCalls = 0;
    const cached = await resolve(db, masterKey, {
      now: () => 200_000,
      fetchImpl: (async () => (
        (followUpCalls += 1),
        Response.json({})
      )) as unknown as typeof fetch,
    });
    assert.equal(followUpCalls, 0);
    assert.deepEqual(cached, ok("no-exp-tok", false));

    const forced = await resolve(db, masterKey, {
      now: () => 200_000,
      forceRefresh: true,
      fetchImpl: jsonFetch({ access_token: "forced-tok", expires_in: 120 }),
    });
    assert.deepEqual(forced, ok("forced-tok", true));
  });
});

test("handles missing refreshToken, 400/401 reauth, 503 transient failure, and unsupported provider", async () => {
  await withVault(async ({ db, masterKey }) => {
    seed(db, masterKey, { refreshToken: undefined, expiresAt: 120_000 }, 1_000);
    assert.deepEqual(await resolve(db, masterKey), ok("old-token", false));
    assert.deepEqual(
      await resolve(db, masterKey, { forceRefresh: true }),
      err("reauth_required"),
    );
    assert.equal(listOAuthSessionSummaries(db)[0]?.needsReauth, true);
  });

  for (const [status, body] of [
    [
      400,
      { error: "invalid_grant", error_description: "SECRET_UPSTREAM_TEXT" },
    ],
    [401, { error: "unauthorized", detail: "SECRET_UPSTREAM_TEXT" }],
  ] as const) {
    await withVault(async ({ db, masterKey }) => {
      seed(db, masterKey, { expiresAt: 100_000 });
      const res = await resolve(db, masterKey, {
        fetchImpl: jsonFetch(body, status),
      });
      assert.deepEqual(res, err("reauth_required"));
      assert.ok(!JSON.stringify(res).includes("SECRET_UPSTREAM_TEXT"));
      assert.equal(listOAuthSessionSummaries(db)[0]?.needsReauth, true);
    });
  }

  await withVault(async ({ db, masterKey }) => {
    seed(db, masterKey, { expiresAt: 100_000 });
    const down = (async () =>
      new Response("down", { status: 503 })) as unknown as typeof fetch;
    assert.deepEqual(
      await resolve(db, masterKey, { fetchImpl: down }),
      err("refresh_failed"),
    );
    assert.equal(listOAuthSessionSummaries(db)[0]?.needsReauth, false);

    saveOAuthSession(db, masterKey, {
      provider: "custom-oauth",
      origin: "https://evil.example",
      session: { accessToken: "tok", refreshToken: "rt", expiresAt: 100_000 },
    });
    assert.deepEqual(
      await resolve(db, masterKey, {}, "https://evil.example", "custom-oauth"),
      err("unsupported_provider"),
    );
  });
});
