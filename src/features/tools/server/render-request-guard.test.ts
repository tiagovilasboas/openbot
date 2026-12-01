import assert from "node:assert/strict";
import test from "node:test";
import {
  createRequestGuard,
  shouldAllowRequest,
} from "./render-request-guard.ts";

const publicLookup = async () => ["93.184.216.34"];
const privateLookup = async () => ["10.0.0.5"];

test("allows public http(s) hosts", async () => {
  assert.equal(
    await shouldAllowRequest("https://a.test/x", publicLookup),
    true,
  );
  assert.equal(await shouldAllowRequest("http://a.test/", publicLookup), true);
  assert.equal(
    await shouldAllowRequest("https://93.184.216.34/", publicLookup),
    true,
  );
});

test("blocks private, loopback and metadata addresses", async () => {
  for (const url of [
    "http://127.0.0.1/",
    "http://localhost:3000/",
    "http://169.254.169.254/latest/meta-data",
    "http://[::1]/",
    "http://192.168.1.1/",
    "http://2130706433/",
  ]) {
    assert.equal(await shouldAllowRequest(url, publicLookup), false, url);
  }
});

test("blocks a public-looking name that resolves to a private address", async () => {
  assert.equal(
    await shouldAllowRequest("https://evil.test/", privateLookup),
    false,
  );
});

test("blocks a host that does not resolve", async () => {
  const failing = async () => {
    throw new Error("nxdomain");
  };
  assert.equal(await shouldAllowRequest("https://nope.test/", failing), false);
});

test("allows in-page schemes, refuses every other scheme", async () => {
  assert.equal(await shouldAllowRequest("data:text/plain,hi"), true);
  assert.equal(await shouldAllowRequest("blob:https://a.test/uuid"), true);
  assert.equal(await shouldAllowRequest("about:blank"), true);
  for (const url of [
    "file:///etc/passwd",
    "ftp://a.test/",
    "ws://a.test/",
    "wss://a.test/",
    "chrome://settings",
    "not a url",
  ]) {
    assert.equal(await shouldAllowRequest(url, publicLookup), false, url);
  }
});

test("blocks credentials in the URL", async () => {
  assert.equal(
    await shouldAllowRequest("https://u:p@a.test/", publicLookup),
    false,
  );
});

test("the guard looks each host up once", async () => {
  let lookups = 0;
  const guard = createRequestGuard(async () => {
    lookups += 1;
    return ["93.184.216.34"];
  });
  assert.equal(await guard("https://a.test/1"), true);
  assert.equal(await guard("https://a.test/2"), true);
  assert.equal(await guard("https://b.test/"), true);
  assert.equal(lookups, 2);
});
