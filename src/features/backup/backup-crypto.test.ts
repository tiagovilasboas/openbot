import assert from "node:assert/strict";
import { test } from "node:test";
import {
  decryptBackupText,
  encryptBackupText,
  ENVELOPE_FORMAT,
  isEncryptedBackup,
  PBKDF2_ITERATIONS,
  PBKDF2_MAX_ITERATIONS,
} from "./backup-crypto.ts";
import { BACKUP_MAX_BYTES } from "./backup-types.ts";
import { buildBackup } from "./build-backup.ts";
import { parseBackup } from "./parse-backup.ts";

const PASS = "correct horse battery";
const store = new Map<string, string>([
  [
    "openbot_bots",
    JSON.stringify([
      {
        id: "a",
        name: "A",
        description: "d",
        avatarShape: "hexagon",
        avatarColor: "cyan",
        skills: [],
        createdAt: "2026-01-01T00:00:00.000Z",
        updatedAt: "2026-01-01T00:00:00.000Z",
      },
    ]),
  ],
  [
    "openbot_msgs_a",
    JSON.stringify([{ id: 1, language: "en", role: "user", text: "hello" }]),
  ],
]);
const PLAIN = JSON.stringify(
  buildBackup(
    {
      getItem: (key: string) => store.get(key) ?? null,
      setItem: (key: string, value: string) => void store.set(key, value),
      removeItem: (key: string) => void store.delete(key),
    },
    "en",
  ),
);

type Envelope = Record<string, any>;

async function makeEnvelope(plain = PLAIN): Promise<Envelope> {
  return JSON.parse(await encryptBackupText(plain, PASS));
}

test("round trip returns the exact original text", async () => {
  const text = await encryptBackupText(PLAIN, PASS);
  assert.ok(isEncryptedBackup(text));
  assert.ok(!text.includes('openbot"'), "plaintext must not leak");
  const result = await decryptBackupText(text, PASS);
  assert.deepEqual(result, { ok: true, text: PLAIN });
});

test("the envelope records format, KDF and cipher with fresh salt and iv", async () => {
  const a = await makeEnvelope();
  const b = await makeEnvelope();
  assert.equal(a.format, ENVELOPE_FORMAT);
  assert.equal(a.version, 1);
  assert.deepEqual(
    { ...a.kdf, salt: "" },
    {
      name: "PBKDF2",
      hash: "SHA-256",
      iterations: PBKDF2_ITERATIONS,
      salt: "",
    },
  );
  assert.ok(PBKDF2_ITERATIONS >= 600_000);
  assert.equal(a.cipher.name, "AES-GCM");
  assert.equal(Buffer.from(a.kdf.salt, "base64").length, 16);
  assert.equal(Buffer.from(a.cipher.iv, "base64").length, 12);
  assert.ok(a.compression === "gzip" || a.compression === "none");
  assert.notEqual(a.kdf.salt, b.kdf.salt);
  assert.notEqual(a.cipher.iv, b.cipher.iv);
  assert.notEqual(a.data, b.data);
});

test("a large backup round trips and compresses", async () => {
  const big = JSON.stringify({ pad: "x".repeat(500_000) });
  const envelope = await makeEnvelope(big);
  assert.equal(envelope.compression, "gzip");
  assert.ok(envelope.data.length < 50_000);
  const result = await decryptBackupText(JSON.stringify(envelope), PASS);
  assert.deepEqual(result, { ok: true, text: big });
});

test("a wrong passphrase fails with the fixed code and no detail", async () => {
  const text = await encryptBackupText(PLAIN, PASS);
  const result = await decryptBackupText(text, "not the passphrase");
  assert.deepEqual(result, { ok: false, error: "wrong_passphrase" });
});

test("tampered ciphertext fails like a wrong passphrase", async () => {
  const envelope = await makeEnvelope();
  const bytes = Buffer.from(envelope.data, "base64");
  bytes[0] ^= 0xff;
  envelope.data = bytes.toString("base64");
  const result = await decryptBackupText(JSON.stringify(envelope), PASS);
  assert.deepEqual(result, { ok: false, error: "wrong_passphrase" });
});

test("tampered header (compression flag, iv, salt) is rejected", async () => {
  const flipped = await makeEnvelope();
  flipped.compression = flipped.compression === "gzip" ? "none" : "gzip";
  assert.deepEqual(await decryptBackupText(JSON.stringify(flipped), PASS), {
    ok: false,
    error: "wrong_passphrase",
  });

  const iv = await makeEnvelope();
  const ivBytes = Buffer.from(iv.cipher.iv, "base64");
  ivBytes[0] ^= 1;
  iv.cipher.iv = ivBytes.toString("base64");
  assert.deepEqual(await decryptBackupText(JSON.stringify(iv), PASS), {
    ok: false,
    error: "wrong_passphrase",
  });

  const salt = await makeEnvelope();
  const saltBytes = Buffer.from(salt.kdf.salt, "base64");
  saltBytes[0] ^= 1;
  salt.kdf.salt = saltBytes.toString("base64");
  assert.deepEqual(await decryptBackupText(JSON.stringify(salt), PASS), {
    ok: false,
    error: "wrong_passphrase",
  });
});

test("envelope validation rejects bad or missing fields", async () => {
  const base = await makeEnvelope();
  const mutations: Array<(e: Envelope) => void> = [
    (e) => void (e.version = 2),
    (e) => void delete e.kdf,
    (e) => void delete e.cipher,
    (e) => void (e.kdf.name = "scrypt"),
    (e) => void (e.kdf.hash = "SHA-1"),
    (e) => void (e.cipher.name = "AES-CBC"),
    (e) => void (e.compression = "brotli"),
    (e) => void (e.data = 42),
    (e) => void (e.data = "not base64!!"),
    (e) => void (e.data = "AAAA"),
    (e) => void (e.kdf.salt = Buffer.alloc(8).toString("base64")),
    (e) => void (e.cipher.iv = Buffer.alloc(16).toString("base64")),
    (e) => void (e.kdf.iterations = "600000"),
    (e) => void (e.kdf.iterations = 600_000.5),
  ];
  for (const mutate of mutations) {
    const copy: Envelope = structuredClone(base);
    mutate(copy);
    assert.deepEqual(await decryptBackupText(JSON.stringify(copy), PASS), {
      ok: false,
      error: "invalid_file",
    });
  }
  assert.deepEqual(await decryptBackupText("not json", PASS), {
    ok: false,
    error: "invalid_file",
  });
});

test("absurd iteration counts are refused before any key derivation", async () => {
  const base = await makeEnvelope();
  for (const iterations of [
    0,
    1,
    599_999,
    PBKDF2_MAX_ITERATIONS + 1,
    2_000_000_000,
    Infinity,
    -1,
  ]) {
    const copy: Envelope = structuredClone(base);
    copy.kdf.iterations = iterations;
    const started = Date.now();
    assert.deepEqual(await decryptBackupText(JSON.stringify(copy), PASS), {
      ok: false,
      error: "invalid_file",
    });
    assert.ok(Date.now() - started < 100, "must fail fast");
  }
});

test("an oversized envelope is refused as too large", async () => {
  const huge = JSON.stringify({
    format: ENVELOPE_FORMAT,
    pad: "a".repeat(BACKUP_MAX_BYTES * 2),
  });
  assert.deepEqual(await decryptBackupText(huge, PASS), {
    ok: false,
    error: "too_large",
  });
});

test("plain backups are not mistaken for envelopes and still parse", () => {
  assert.equal(isEncryptedBackup(PLAIN), false);
  assert.equal(isEncryptedBackup("not json"), false);
  assert.equal(isEncryptedBackup("[]"), false);
  assert.equal(parseBackup(PLAIN).ok, true);
});

test("an encrypted file is not a valid plain backup", async () => {
  const text = await encryptBackupText(PLAIN, PASS);
  assert.deepEqual(parseBackup(text), { ok: false, error: "invalid_file" });
});

test("decrypted text goes through the normal parse path", async () => {
  const text = await encryptBackupText(PLAIN, PASS);
  const result = await decryptBackupText(text, PASS);
  assert.ok(result.ok);
  assert.equal(parseBackup(result.text).ok, true);
});
