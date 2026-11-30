import assert from "node:assert/strict";
import test from "node:test";
import {
  MESSAGES_VERSIONS_KEY,
  readThreadVersion,
  writeThreadVersion,
} from "./conversations-versions.ts";

function memoryStorage() {
  const data = new Map<string, string>();
  return {
    getItem: (key: string) => data.get(key) ?? null,
    setItem: (key: string, value: string) => void data.set(key, value),
    removeItem: (key: string) => void data.delete(key),
    data,
  };
}

test("a thread never seen has no version", () => {
  assert.equal(readThreadVersion(memoryStorage(), "a"), null);
});

test("versions are kept per bot and thread", () => {
  const storage = memoryStorage();
  writeThreadVersion(storage, "a", 5);
  writeThreadVersion(storage, "a", 7, "t1");
  assert.equal(readThreadVersion(storage, "a"), 5);
  assert.equal(readThreadVersion(storage, "a", "t1"), 7);
  assert.equal(readThreadVersion(storage, "b"), null);
});

test("null forgets a version and clears the key when empty", () => {
  const storage = memoryStorage();
  writeThreadVersion(storage, "a", 5);
  writeThreadVersion(storage, "a", null);
  assert.equal(readThreadVersion(storage, "a"), null);
  assert.equal(storage.data.has(MESSAGES_VERSIONS_KEY), false);
});

test("damaged storage reads as no versions", () => {
  const storage = memoryStorage();
  storage.setItem(MESSAGES_VERSIONS_KEY, "{nope");
  assert.equal(readThreadVersion(storage, "a"), null);
  storage.setItem(MESSAGES_VERSIONS_KEY, '{"a":"x"}');
  assert.equal(readThreadVersion(storage, "a"), null);
});
