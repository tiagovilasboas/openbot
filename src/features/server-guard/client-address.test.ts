import assert from "node:assert/strict";
import test from "node:test";
import { clientAddress } from "./client-address.ts";

test("without OPENBOT_TRUST_PROXY, forged X-Forwarded-For with proxy markers returns undefined", () => {
  const markers: Record<string, string>[] = [
    { "x-real-ip": "203.0.113.5" },
    { "x-real-ip": "127.0.0.1" },
    { forwarded: "for=203.0.113.5" },
    { via: "1.1 proxy" },
    { "cf-connecting-ip": "203.0.113.5" },
    { "x-forwarded-host": "evil.example" },
  ];
  for (const extra of markers) {
    const headers = new Headers({
      host: "localhost:3000",
      "x-forwarded-for": "127.0.0.1",
      ...extra,
    });
    assert.equal(clientAddress(headers, {}), undefined);
  }
});

test("without OPENBOT_TRUST_PROXY, loopback X-Forwarded-For with external Host returns undefined", () => {
  for (const host of ["evil.example:3000", "192.168.1.50:3000"]) {
    const headers = new Headers({
      host,
      "x-forwarded-for": "127.0.0.1",
    });
    assert.equal(clientAddress(headers, {}), undefined, host);
  }
});

test("without OPENBOT_TRUST_PROXY, Next-filled local headers keep the single socket address", () => {
  const headers = new Headers({
    host: "localhost:3000",
    "x-forwarded-host": "localhost:3000",
    "x-forwarded-port": "3000",
    "x-forwarded-proto": "http",
    "x-forwarded-for": "127.0.0.1",
  });
  assert.equal(clientAddress(headers, {}), "127.0.0.1");
});

test("with OPENBOT_TRUST_PROXY=1, conflicting remote signals disqualify a loopback last hop", () => {
  const env = { OPENBOT_TRUST_PROXY: "1" };
  const conflicting: Record<string, string>[] = [
    { host: "bot.example.com" },
    { "x-real-ip": "203.0.113.5" },
    { "cf-connecting-ip": "203.0.113.5" },
    { "x-forwarded-host": "bot.example.com" },
    { forwarded: "for=203.0.113.5" },
    { via: "1.1 edge" },
  ];
  for (const extra of conflicting) {
    const headers = new Headers({
      host: "localhost:3000",
      "x-forwarded-for": "203.0.113.5, 127.0.0.1",
      ...extra,
    });
    assert.equal(clientAddress(headers, env), undefined);
  }

  const cleanLocal = new Headers({
    host: "localhost:3000",
    "x-forwarded-for": "203.0.113.5, 127.0.0.1",
  });
  assert.equal(clientAddress(cleanLocal, env), "127.0.0.1");
});
