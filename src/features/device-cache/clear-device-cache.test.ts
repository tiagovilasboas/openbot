import assert from "node:assert/strict";
import test from "node:test";
import { AUTH_STORAGE_KEY, SESSION_LOCK_KEY } from "../auth/auth-storage.ts";
import { MESSAGES_UNSYNCED_KEY } from "../conversations/sync/local-conversations-port.ts";
import { ACCESS_TOKEN_STORAGE_KEY } from "../server-guard/api-request-init.ts";
import { clearDeviceCache, hasUnsyncedChanges } from "./clear-device-cache.ts";

class FakeStorage {
  private map = new Map<string, string>();
  get length() {
    return this.map.size;
  }
  key(i: number) {
    return [...this.map.keys()][i] ?? null;
  }
  getItem(key: string) {
    return this.map.get(key) ?? null;
  }
  setItem(key: string, value: string) {
    this.map.set(key, value);
  }
  removeItem(key: string) {
    this.map.delete(key);
  }
  keys() {
    return [...this.map.keys()].sort();
  }
}

test("wipes app caches, routine leftovers and unsynced markers", () => {
  const local = new FakeStorage();
  for (const key of [
    "openbot_msgs_bot1",
    "openbot_threads_bot1",
    "openbot_bots",
    "openbot_usage",
    "openbot_routine_runs_r1",
    MESSAGES_UNSYNCED_KEY,
  ]) {
    local.setItem(key, "x");
  }
  clearDeviceCache(local);
  assert.deepEqual(local.keys(), []);
});

test("keeps language, access token, lock and keys it does not own", () => {
  const local = new FakeStorage();
  const kept = [
    "openbot_language",
    ACCESS_TOKEN_STORAGE_KEY,
    AUTH_STORAGE_KEY,
    "somebody_else",
  ];
  for (const key of [...kept, "openbot_msgs_a"]) local.setItem(key, "x");
  clearDeviceCache(local);
  assert.deepEqual(local.keys(), [...kept].sort());
});

test("wipes app session keys but keeps the unlocked flag", () => {
  const local = new FakeStorage();
  const session = new FakeStorage();
  session.setItem(SESSION_LOCK_KEY, "true");
  session.setItem("openbot_first_run_connect", "1");
  clearDeviceCache(local, session);
  assert.deepEqual(session.keys(), [SESSION_LOCK_KEY]);
});

test("reports pending unsynced changes, ignoring empty markers", () => {
  const local = new FakeStorage();
  assert.equal(hasUnsyncedChanges(local), false);
  local.setItem(MESSAGES_UNSYNCED_KEY, "[]");
  assert.equal(hasUnsyncedChanges(local), false);
  local.setItem(MESSAGES_UNSYNCED_KEY, '["bot:thread"]');
  assert.equal(hasUnsyncedChanges(local), true);
});
