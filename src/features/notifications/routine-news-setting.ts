import type {
  NotificationPermissionState,
  NotificationPort,
} from "./notification-port.ts";

const STORAGE_KEY = "openbot_routine_news";

export type SettingStorage = Pick<
  Storage,
  "getItem" | "setItem" | "removeItem"
>;

let listeners: Array<() => void> = [];

function browserStorage(): SettingStorage | undefined {
  return typeof window !== "undefined" ? window.localStorage : undefined;
}

/** Off unless the user turned it on. */
export function loadRoutineNews(
  storage: SettingStorage | undefined = browserStorage(),
): boolean {
  try {
    return storage?.getItem(STORAGE_KEY) === "1";
  } catch {
    return false;
  }
}

export function saveRoutineNews(
  on: boolean,
  storage: SettingStorage | undefined = browserStorage(),
): void {
  try {
    if (on) storage?.setItem(STORAGE_KEY, "1");
    else storage?.removeItem(STORAGE_KEY);
    listeners.forEach((listener) => listener());
  } catch {
    // Storage can be blocked; the choice then lasts only until reload.
  }
}

export function subscribeRoutineNews(listener: () => void): () => void {
  listeners.push(listener);
  const onStorage = (event: StorageEvent) => {
    if (event.key === STORAGE_KEY || event.key === null) listener();
  };
  if (typeof window !== "undefined") {
    window.addEventListener("storage", onStorage);
  }
  return () => {
    listeners = listeners.filter((l) => l !== listener);
    if (typeof window !== "undefined") {
      window.removeEventListener("storage", onStorage);
    }
  };
}

/**
 * Turns the setting on from a click: asks for the permission when it is not
 * decided, and keeps the setting off unless the browser granted it.
 */
export async function turnOnRoutineNews(
  port: NotificationPort,
  save: (on: boolean) => void,
): Promise<NotificationPermissionState> {
  let state = port.permission();
  if (state === "default") state = await port.request();
  save(state === "granted");
  return state;
}
