import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { openLocalStore } from "../../../shared/local-store/local-store.ts";
import { buildVapidAuthorization } from "./vapid-authorization.ts";
import { getVapidPublicKey, loadVapidKeys } from "./vapid-keys.ts";

function withStore(run: (db: ReturnType<typeof openLocalStore>) => void) {
  const dir = mkdtempSync(join(tmpdir(), "openbot-vapid-"));
  const db = openLocalStore(dir);
  try {
    run(db);
  } finally {
    db.close();
    rmSync(dir, { recursive: true, force: true });
  }
}

test("the public key is a 65-byte uncompressed P-256 point and is stable", () => {
  withStore((db) => {
    const master = randomBytes(32);
    const first = getVapidPublicKey(db, master);
    const point = Buffer.from(first, "base64url");
    assert.equal(point.length, 65);
    assert.equal(point[0], 0x04);
    assert.equal(getVapidPublicKey(db, master), first);
  });
});

test("the private key is stored encrypted, not in the clear", () => {
  withStore((db) => {
    const master = randomBytes(32);
    const keys = loadVapidKeys(db, master);
    const der = keys.privateKey.export({ format: "der", type: "pkcs8" });
    const row = db.prepare("SELECT * FROM vapid_keys").get() as Record<
      string,
      unknown
    >;
    const stored = Buffer.concat(
      Object.values(row).map((value) =>
        value instanceof Uint8Array
          ? Buffer.from(value)
          : Buffer.from(String(value)),
      ),
    );
    assert.equal(stored.includes(der), false);
    assert.equal(stored.includes(Buffer.from(der.toString("base64"))), false);
    // The raw scalar d is the tail of the PKCS8 structure.
    assert.equal(stored.includes(der.subarray(36, 68)), false);
  });
});

test("a different master key cannot open the stored key", () => {
  withStore((db) => {
    loadVapidKeys(db, randomBytes(32));
    assert.throws(() => loadVapidKeys(db, randomBytes(32)), /master key/);
  });
});

test("the key reloaded from storage signs for the same public key", () => {
  withStore((db) => {
    const master = randomBytes(32);
    const created = loadVapidKeys(db, master);
    const reloaded = loadVapidKeys(db, master);
    assert.equal(reloaded.publicKey, created.publicKey);
    const header = buildVapidAuthorization(
      reloaded,
      "https://fcm.googleapis.com/x",
    );
    assert.ok(header.endsWith(`k=${created.publicKey}`));
  });
});
