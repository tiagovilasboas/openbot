import { AUTH_STORAGE_KEY, SESSION_LOCK_KEY } from "../auth/auth-storage.ts";
import { UNSYNCED_STORAGE_KEY } from "../bots/sync/local-bots-port.ts";
import { MESSAGES_UNSYNCED_KEY } from "../conversations/sync/local-conversations-port.ts";
import { MEMORY_UNSYNCED_KEY } from "../memory/sync/local-memory-port.ts";
import { ACCESS_TOKEN_STORAGE_KEY } from "../server-guard/api-request-init.ts";
import { SETTINGS_UNSYNCED_KEY } from "../settings/sync/local-settings-port.ts";
import { USAGE_UNSYNCED_KEY } from "../usage/sync/local-usage-port.ts";

/**
 * Every key this app owns starts with this. The browser copy of chats,
 * threads, bots, memory, usage, settings and routine leftovers
 * (`openbot_msgs_*`, `openbot_threads_*`, `openbot_routine_runs_*`, ...) is
 * only a cache of what the server holds, so one prefix rule wipes it all and
 * also covers keys a domain adds later.
 */
export const APP_STORAGE_PREFIX = "openbot_";

/** The UI language is a device preference, not content. */
const LANGUAGE_KEY = "openbot_language";

/**
 * Kept on purpose:
 * - the UI language, so the screen stays readable after the reload;
 * - the access token, so the device can reload and refill from the server
 *   (a removed token means there is none to keep);
 * - the local lock password and its unlocked flag: they only guard this
 *   device, and wiping them would silently remove the lock.
 */
const KEPT_KEYS: ReadonlySet<string> = new Set([
  LANGUAGE_KEY,
  ACCESS_TOKEN_STORAGE_KEY,
  AUTH_STORAGE_KEY,
  SESSION_LOCK_KEY,
]);

/** Markers set while this browser holds a change the server never confirmed. */
const UNSYNCED_KEYS = [
  MESSAGES_UNSYNCED_KEY,
  UNSYNCED_STORAGE_KEY,
  SETTINGS_UNSYNCED_KEY,
  MEMORY_UNSYNCED_KEY,
  USAGE_UNSYNCED_KEY,
];

type KeyedStorage = Pick<Storage, "key" | "length" | "removeItem">;

function removeAppKeys(storage: KeyedStorage): void {
  try {
    const keys: string[] = [];
    for (let i = 0; i < storage.length; i += 1) {
      const key = storage.key(i);
      if (key?.startsWith(APP_STORAGE_PREFIX) && !KEPT_KEYS.has(key)) {
        keys.push(key);
      }
    }
    for (const key of keys) storage.removeItem(key);
  } catch {
    // Storage the browser blocks holds nothing to wipe.
  }
}

/**
 * Removes this device's copy of the app data. The server keeps everything;
 * the next load refills the cache. The service worker cache holds only the
 * public app shell (no chat content) and no IndexedDB is used, so neither is
 * touched.
 */
export function clearDeviceCache(
  local: KeyedStorage,
  session?: KeyedStorage,
): void {
  removeAppKeys(local);
  if (session) removeAppKeys(session);
}

/** True when this device holds changes the server has not confirmed yet. */
export function hasUnsyncedChanges(storage: Pick<Storage, "getItem">): boolean {
  try {
    return UNSYNCED_KEYS.some((key) => {
      const value = storage.getItem(key);
      return value !== null && value !== "" && value !== "[]" && value !== "{}";
    });
  } catch {
    return false;
  }
}
