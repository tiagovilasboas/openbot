import assert from "node:assert/strict";
import test from "node:test";
import { isAllowedPushEndpoint } from "./push-hosts.ts";

test("accepts the known push services", () => {
  for (const url of [
    "https://fcm.googleapis.com/fcm/send/abc",
    "https://updates.push.services.mozilla.com/wpush/v2/abc",
    "https://web.push.apple.com/QAbc",
    "https://us-east-1.push.services.mozilla.com/x",
    "https://api.push.apple.com/3/device/abc",
    "https://wns2-par02p.notify.windows.com/w/?token=abc",
    "https://fcm.googleapis.com:443/fcm/send/abc",
  ]) {
    assert.equal(isAllowedPushEndpoint(url), true, url);
  }
});

test("rejects a wrong scheme, host, suffix, userinfo or port", () => {
  for (const url of [
    "http://fcm.googleapis.com/fcm/send/abc",
    "https://example.com/push",
    "https://evilpush.apple.com/x",
    "https://evil-notify.windows.com/x",
    "https://push.apple.com.evil.com/x",
    "https://fcm.googleapis.com.evil.com/x",
    "https://notify.windows.com/x",
    "https://user:pw@fcm.googleapis.com/x",
    "https://user@fcm.googleapis.com/x",
    "https://fcm.googleapis.com:8443/x",
  ]) {
    assert.equal(isAllowedPushEndpoint(url), false, url);
  }
});

test("rejects IP literals and garbage", () => {
  for (const url of [
    "https://127.0.0.1/x",
    "https://169.254.169.254/latest",
    "https://[::1]/x",
    "https://2130706433/x",
    "",
    "not a url",
    "fcm.googleapis.com/x",
    "javascript:alert(1)",
  ]) {
    assert.equal(isAllowedPushEndpoint(url), false, url);
  }
});
