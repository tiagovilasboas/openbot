import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { openLocalStore } from "../../../shared/local-store/local-store.ts";
import { handlePushKey } from "./push-key-handler.ts";

test("returns only the public key", async () => {
  const dir = mkdtempSync(join(tmpdir(), "openbot-pushkey-"));
  const db = openLocalStore(dir);
  try {
    const master = randomBytes(32);
    const response = handlePushKey(db, () => master);
    assert.equal(response.status, 200);
    const body = (await response.json()) as Record<string, string>;
    assert.deepEqual(Object.keys(body), ["publicKey"]);
    assert.equal(Buffer.from(body.publicKey, "base64url").length, 65);
  } finally {
    db.close();
    rmSync(dir, { recursive: true, force: true });
  }
});

test("the route stays a thin GET wrapper", () => {
  const route = readFileSync(
    new URL(
      "../../../app/api/notifications/push-key/route.ts",
      import.meta.url,
    ),
    "utf8",
  );
  assert.match(route, /export function GET\(/);
  assert.ok(route.split("\n").length < 30);
});
