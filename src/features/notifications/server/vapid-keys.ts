import {
  createPrivateKey,
  createPublicKey,
  generateKeyPairSync,
  type KeyObject,
} from "node:crypto";
import type { DatabaseSync } from "node:sqlite";
import {
  migrate,
  type MigrationStep,
} from "../../../shared/local-store/migrate.ts";
import { openKey, sealKey } from "../../key-vault/vault-crypto.ts";

export const VAPID_DOMAIN = "vapid-keys";

// Append new steps; never edit or reorder applied ones.
export const VAPID_MIGRATIONS: readonly MigrationStep[] = [
  `CREATE TABLE vapid_keys (
    id INTEGER PRIMARY KEY CHECK (id = 1),
    public_key TEXT NOT NULL,
    iv BLOB NOT NULL,
    tag BLOB NOT NULL,
    ciphertext BLOB NOT NULL,
    created_at INTEGER NOT NULL
  )`,
];

// Domain separation: a vault ciphertext cannot be replayed as a VAPID key.
const AAD_PREFIX = "openbot-vapid:v1";
const AAD_PROVIDER = "vapid";
const AAD_ORIGIN = "server";

/** The signing pair. The private KeyObject never leaves the server process. */
export type VapidKeys = { privateKey: KeyObject; publicKey: string };

type Row = {
  public_key: string;
  iv: Uint8Array;
  tag: Uint8Array;
  ciphertext: Uint8Array;
};

// The uncompressed P-256 point (0x04 || X || Y), 65 bytes, as base64url.
function publicPoint(key: KeyObject): string {
  const jwk = createPublicKey(key).export({ format: "jwk" });
  const point = Buffer.concat([
    Buffer.from([0x04]),
    Buffer.from(jwk.x ?? "", "base64url"),
    Buffer.from(jwk.y ?? "", "base64url"),
  ]);
  return point.toString("base64url");
}

function readRow(db: DatabaseSync): Row | undefined {
  return db
    .prepare(
      "SELECT public_key, iv, tag, ciphertext FROM vapid_keys WHERE id = 1",
    )
    .get() as Row | undefined;
}

function createRow(db: DatabaseSync, masterKey: Buffer): void {
  const { privateKey } = generateKeyPairSync("ec", {
    namedCurve: "prime256v1",
  });
  const der = privateKey.export({ format: "der", type: "pkcs8" });
  const sealed = sealKey(
    masterKey,
    AAD_PROVIDER,
    AAD_ORIGIN,
    der.toString("base64"),
    AAD_PREFIX,
  );
  // OR IGNORE: when another process won the race its row stays authoritative.
  db.prepare(
    "INSERT OR IGNORE INTO vapid_keys (id, public_key, iv, tag, ciphertext, created_at) VALUES (1, ?, ?, ?, ?, ?)",
  ).run(
    publicPoint(privateKey),
    sealed.iv,
    sealed.tag,
    sealed.ciphertext,
    Date.now(),
  );
}

/**
 * Internal to the sender: returns the signing pair, creating it on first use.
 * Throws when the stored private key cannot be opened (wrong master key).
 */
export function loadVapidKeys(db: DatabaseSync, masterKey: Buffer): VapidKeys {
  migrate(db, VAPID_DOMAIN, VAPID_MIGRATIONS);
  let row = readRow(db);
  if (!row) {
    createRow(db, masterKey);
    row = readRow(db);
  }
  if (!row) throw new Error("The VAPID key pair could not be stored.");
  const plain = openKey(
    masterKey,
    AAD_PROVIDER,
    AAD_ORIGIN,
    {
      iv: Buffer.from(row.iv),
      tag: Buffer.from(row.tag),
      ciphertext: Buffer.from(row.ciphertext),
    },
    AAD_PREFIX,
  );
  if (plain === undefined) {
    throw new Error(
      "The stored VAPID key cannot be opened with this master key.",
    );
  }
  const privateKey = createPrivateKey({
    key: Buffer.from(plain, "base64"),
    format: "der",
    type: "pkcs8",
  });
  return { privateKey, publicKey: row.public_key };
}

/** The applicationServerKey browsers subscribe with; safe to send to clients. */
export function getVapidPublicKey(db: DatabaseSync, masterKey: Buffer): string {
  return loadVapidKeys(db, masterKey).publicKey;
}
