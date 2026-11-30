import assert from "node:assert/strict";
import test from "node:test";
import { checkAccessToken } from "./check-access-token.ts";

test("without a token, only direct loopback with a local Host is allowed", () => {
  assert.deepEqual(
    checkAccessToken(
      new Headers({ host: "localhost:3000" }),
      undefined,
      "127.0.0.1",
    ),
    { ok: true },
  );
  assert.deepEqual(
    checkAccessToken(new Headers({ host: "127.0.0.1:3000" }), undefined, "::1"),
    { ok: true },
  );
  assert.deepEqual(
    checkAccessToken(new Headers({ host: "[::1]:3000" }), undefined, "::1"),
    { ok: true },
  );
});

test("without a token, DNS rebinding hosts and missing Host are refused with 403", () => {
  for (const host of [
    null,
    "",
    "evil.com:3000",
    "localhost.evil.com:3000",
    "localhost:3000, evil.com",
  ]) {
    const headers = new Headers(host === null ? {} : { host });
    assert.deepEqual(
      checkAccessToken(headers, undefined, "127.0.0.1"),
      { ok: false, status: 403, error: "access_token_required" },
      String(host),
    );
  }
});

test("without a token, untrusted proxy markers are refused even on loopback", () => {
  const markers: Record<string, string>[] = [
    { "x-real-ip": "127.0.0.1" },
    { "x-real-ip": "203.0.113.5" },
    { forwarded: "for=127.0.0.1" },
    { via: "1.1 tunnel" },
    { "cf-connecting-ip": "203.0.113.5" },
    { "x-forwarded-host": "evil.com:3000" },
    { "x-forwarded-for": "203.0.113.5, 127.0.0.1" },
  ];
  for (const extra of markers) {
    const headers = new Headers({ host: "localhost:3000", ...extra });
    assert.deepEqual(checkAccessToken(headers, undefined, "127.0.0.1", {}), {
      ok: false,
      status: 403,
      error: "access_token_required",
    });
  }
});

test("with OPENBOT_TRUST_PROXY=1 and no token, remote edge/host markers still fail closed", () => {
  const env = { OPENBOT_TRUST_PROXY: "1" };
  assert.deepEqual(
    checkAccessToken(
      new Headers({
        host: "localhost:3000",
        "x-forwarded-for": "198.51.100.1, 127.0.0.1",
      }),
      undefined,
      "127.0.0.1",
      env,
    ),
    { ok: true },
  );
  const remoteMarkers: Record<string, string>[] = [
    { "x-real-ip": "203.0.113.5" },
    { "cf-connecting-ip": "203.0.113.5" },
    { "x-forwarded-host": "evil.com:3000" },
    { via: "1.1 tunnel" },
    { forwarded: "for=203.0.113.5" },
  ];
  for (const extra of remoteMarkers) {
    assert.deepEqual(
      checkAccessToken(
        new Headers({ host: "localhost:3000", ...extra }),
        undefined,
        "127.0.0.1",
        env,
      ),
      { ok: false, status: 403, error: "access_token_required" },
    );
  }
});

test("with OPENBOT_ACCESS_TOKEN set, external hosts and proxies pass with Bearer token", () => {
  const headers = new Headers({
    host: "bot.example.com",
    via: "1.1 caddy",
    authorization: "Bearer s3cret",
  });
  assert.deepEqual(checkAccessToken(headers, "s3cret", "203.0.113.5", {}), {
    ok: true,
  });
  assert.deepEqual(
    checkAccessToken(
      new Headers({ host: "bot.example.com" }),
      "s3cret",
      "127.0.0.1",
    ),
    { ok: false, status: 401, error: "unauthorized" },
  );
});
