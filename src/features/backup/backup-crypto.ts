import { BACKUP_MAX_BYTES, type BackupErrorCode } from "./backup-types.ts";

/**
 * Optional passphrase protection for a backup file.
 *
 * Envelope: PBKDF2-SHA-256 stretches the passphrase into an AES-256-GCM key;
 * the backup JSON is gzipped when the runtime can, then encrypted. The header
 * fields that change how the data is read are bound to the ciphertext as
 * additional authenticated data, so editing them fails like a wrong passphrase.
 *
 * Why not an encrypted ZIP: that would add a dependency for the same result.
 * Web Crypto and CompressionStream ship with every browser and Node 24.
 *
 * The passphrase is never stored or logged here; callers drop it after use.
 */

export const ENVELOPE_FORMAT = "openbot-backup-encrypted";
export const ENVELOPE_VERSION = 1;
export const PBKDF2_ITERATIONS = 600_000;
export const PBKDF2_MIN_ITERATIONS = 600_000;
/** Upper bound read from a file, so a crafted envelope cannot freeze the tab. */
export const PBKDF2_MAX_ITERATIONS = 5_000_000;
export const PASSPHRASE_MIN_LENGTH = 8;
const SALT_BYTES = 16;
const IV_BYTES = 12;
/** Base64 of a max-size backup plus GCM tag, with headroom for the header. */
const ENVELOPE_MAX_CHARS = Math.ceil((BACKUP_MAX_BYTES * 4) / 3) + 4096;

type Compression = "gzip" | "none";

interface Envelope {
  format: typeof ENVELOPE_FORMAT;
  version: number;
  kdf: { name: "PBKDF2"; hash: "SHA-256"; iterations: number; salt: string };
  cipher: { name: "AES-GCM"; iv: string };
  compression: Compression;
  data: string;
}

export type DecryptResult =
  { ok: true; text: string } | { ok: false; error: BackupErrorCode };

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function toBase64(bytes: Uint8Array): string {
  let binary = "";
  for (let i = 0; i < bytes.length; i += 0x8000) {
    binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  }
  return btoa(binary);
}

function fromBase64(text: string): Uint8Array | null {
  if (!/^[A-Za-z0-9+/]*={0,2}$/.test(text) || text.length % 4 !== 0) {
    return null;
  }
  try {
    const binary = atob(text);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i += 1) {
      bytes[i] = binary.charCodeAt(i);
    }
    return bytes;
  } catch {
    return null;
  }
}

function additionalData(
  version: number,
  iterations: number,
  compression: Compression,
): Uint8Array {
  return new TextEncoder().encode(
    `${ENVELOPE_FORMAT}|${version}|${iterations}|${compression}`,
  );
}

async function deriveKey(
  passphrase: string,
  salt: Uint8Array,
  iterations: number,
): Promise<CryptoKey> {
  const material = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(passphrase.normalize("NFC")),
    "PBKDF2",
    false,
    ["deriveKey"],
  );
  return crypto.subtle.deriveKey(
    { name: "PBKDF2", hash: "SHA-256", salt: salt as BufferSource, iterations },
    material,
    { name: "AES-GCM", length: 256 },
    false,
    ["encrypt", "decrypt"],
  );
}

/** Runs bytes through a (de)compression stream; null past `maxBytes` or on error. */
async function pipeBytes(
  bytes: Uint8Array,
  transform: CompressionStream | DecompressionStream,
  maxBytes: number,
): Promise<Uint8Array | null> {
  const writer = transform.writable.getWriter();
  writer.write(bytes as BufferSource).catch(() => {});
  writer.close().catch(() => {});
  const reader = transform.readable.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      total += value.length;
      if (total > maxBytes) {
        await reader.cancel();
        return null;
      }
      chunks.push(value);
    }
  } catch {
    return null;
  }
  const out = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    out.set(chunk, offset);
    offset += chunk.length;
  }
  return out;
}

export function canCompress(): boolean {
  return (
    typeof CompressionStream === "function" &&
    typeof DecompressionStream === "function"
  );
}

/** True when the file text is an encrypted-backup envelope (cheap check). */
export function isEncryptedBackup(text: string): boolean {
  if (text.length > ENVELOPE_MAX_CHARS) return false;
  try {
    const parsed: unknown = JSON.parse(text);
    return isRecord(parsed) && parsed.format === ENVELOPE_FORMAT;
  } catch {
    return false;
  }
}

/** Encrypts the backup JSON under the passphrase. Returns the envelope JSON. */
export async function encryptBackupText(
  plain: string,
  passphrase: string,
): Promise<string> {
  const raw = new TextEncoder().encode(plain);
  const packed = canCompress()
    ? await pipeBytes(raw, new CompressionStream("gzip"), Infinity)
    : null;
  const compression: Compression = packed ? "gzip" : "none";
  const salt = crypto.getRandomValues(new Uint8Array(SALT_BYTES));
  const iv = crypto.getRandomValues(new Uint8Array(IV_BYTES));
  const key = await deriveKey(passphrase, salt, PBKDF2_ITERATIONS);
  const cipher = await crypto.subtle.encrypt(
    {
      name: "AES-GCM",
      iv: iv as BufferSource,
      additionalData: additionalData(
        ENVELOPE_VERSION,
        PBKDF2_ITERATIONS,
        compression,
      ) as BufferSource,
    },
    key,
    (packed ?? raw) as BufferSource,
  );
  const envelope: Envelope = {
    format: ENVELOPE_FORMAT,
    version: ENVELOPE_VERSION,
    kdf: {
      name: "PBKDF2",
      hash: "SHA-256",
      iterations: PBKDF2_ITERATIONS,
      salt: toBase64(salt),
    },
    cipher: { name: "AES-GCM", iv: toBase64(iv) },
    compression,
    data: toBase64(new Uint8Array(cipher)),
  };
  return JSON.stringify(envelope, null, 2);
}

interface ParsedEnvelope {
  version: number;
  iterations: number;
  salt: Uint8Array;
  iv: Uint8Array;
  compression: Compression;
  data: Uint8Array;
}

function readEnvelope(text: string): ParsedEnvelope | null {
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    return null;
  }
  if (!isRecord(parsed) || parsed.format !== ENVELOPE_FORMAT) return null;
  const { version, kdf, cipher, compression, data } = parsed;
  if (version !== ENVELOPE_VERSION) return null;
  if (!isRecord(kdf) || !isRecord(cipher)) return null;
  if (kdf.name !== "PBKDF2" || kdf.hash !== "SHA-256") return null;
  if (cipher.name !== "AES-GCM") return null;
  if (compression !== "gzip" && compression !== "none") return null;
  const { iterations } = kdf;
  if (
    typeof iterations !== "number" ||
    !Number.isInteger(iterations) ||
    iterations < PBKDF2_MIN_ITERATIONS ||
    iterations > PBKDF2_MAX_ITERATIONS
  ) {
    return null;
  }
  if (
    typeof kdf.salt !== "string" ||
    typeof cipher.iv !== "string" ||
    typeof data !== "string"
  ) {
    return null;
  }
  const salt = fromBase64(kdf.salt);
  const iv = fromBase64(cipher.iv);
  const bytes = fromBase64(data);
  if (!salt || salt.length !== SALT_BYTES) return null;
  if (!iv || iv.length !== IV_BYTES) return null;
  if (!bytes || bytes.length < 16) return null;
  return { version, iterations, salt, iv, compression, data: bytes };
}

/**
 * Decrypts an envelope. A wrong passphrase and altered data are
 * indistinguishable by design: both give `wrong_passphrase`, with no detail.
 */
export async function decryptBackupText(
  text: string,
  passphrase: string,
): Promise<DecryptResult> {
  if (text.length > ENVELOPE_MAX_CHARS) {
    return { ok: false, error: "too_large" };
  }
  const envelope = readEnvelope(text);
  if (!envelope) return { ok: false, error: "invalid_file" };
  if (envelope.compression === "gzip" && !canCompress()) {
    return { ok: false, error: "invalid_file" };
  }
  let plain: Uint8Array;
  try {
    const key = await deriveKey(passphrase, envelope.salt, envelope.iterations);
    plain = new Uint8Array(
      await crypto.subtle.decrypt(
        {
          name: "AES-GCM",
          iv: envelope.iv as BufferSource,
          additionalData: additionalData(
            envelope.version,
            envelope.iterations,
            envelope.compression,
          ) as BufferSource,
        },
        key,
        envelope.data as BufferSource,
      ),
    );
  } catch {
    return { ok: false, error: "wrong_passphrase" };
  }
  if (envelope.compression === "gzip") {
    const unpacked = await pipeBytes(
      plain,
      new DecompressionStream("gzip"),
      BACKUP_MAX_BYTES,
    );
    if (!unpacked) return { ok: false, error: "too_large" };
    plain = unpacked;
  } else if (plain.length > BACKUP_MAX_BYTES) {
    return { ok: false, error: "too_large" };
  }
  return { ok: true, text: new TextDecoder().decode(plain) };
}
