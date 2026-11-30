import type { RoutineNotice } from "./routine-news.ts";

export type NotificationPermissionState =
  "granted" | "denied" | "default" | "unsupported";

/**
 * The browser's notifications behind a tiny port, so the rest of the app
 * never touches `Notification` or the service worker. Where the browser lacks
 * them the permission is "unsupported" and nothing happens.
 */
export interface NotificationPort {
  permission(): NotificationPermissionState;
  /** Asks the browser; call it from a user click. */
  request(): Promise<NotificationPermissionState>;
  show(notice: RoutineNotice): Promise<void>;
}

interface NotificationCtor {
  new (title: string, options?: NotificationOptions): unknown;
  permission: NotificationPermission;
  requestPermission(): Promise<NotificationPermission>;
}

interface WorkerRegistrationLike {
  showNotification(title: string, options?: NotificationOptions): Promise<void>;
}

export interface NotificationEnv {
  Notification?: NotificationCtor;
  registration?(): Promise<WorkerRegistrationLike | undefined>;
}

function browserEnv(): NotificationEnv {
  if (typeof window === "undefined") return {};
  return {
    Notification: (window as { Notification?: NotificationCtor }).Notification,
    registration:
      "serviceWorker" in navigator
        ? () => navigator.serviceWorker.getRegistration()
        : undefined,
  };
}

export function notificationPort(
  env: NotificationEnv = browserEnv(),
): NotificationPort {
  const Ctor = env.Notification;
  return {
    permission: () => (Ctor ? Ctor.permission : "unsupported"),
    request: async () => {
      if (!Ctor) return "unsupported";
      try {
        return await Ctor.requestPermission();
      } catch {
        return Ctor.permission;
      }
    },
    show: async (notice) => {
      if (!Ctor) return;
      const options: NotificationOptions = {
        body: notice.body,
        tag: notice.tag,
        data: { botId: notice.botId, threadId: notice.threadId },
      };
      try {
        const registration = await env.registration?.();
        if (registration) {
          await registration.showNotification(notice.title, options);
          return;
        }
        new Ctor(notice.title, options);
      } catch {
        // A refusal (the OS, a focus mode) is fine: this is an enhancement.
      }
    },
  };
}
