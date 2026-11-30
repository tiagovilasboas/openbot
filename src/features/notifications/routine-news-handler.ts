import type { NotificationPort } from "./notification-port.ts";
import { decideRoutineNotice, type NewsMessage } from "./routine-news.ts";

/** A thread the browser cache just took from the server. */
export interface RoutineNewsChange {
  botId: string;
  threadId: string;
  before: readonly NewsMessage[];
  after: readonly NewsMessage[];
  /** The page's first load is done; before it nothing is news. */
  afterFirstLoad: boolean;
}

/** What the conversation sync tells whoever shows system notifications. */
export interface RoutineNewsPort {
  mirrored(change: RoutineNewsChange): void;
}

let port: RoutineNewsPort | null = null;

export function connectRoutineNews(next: RoutineNewsPort | null): void {
  port = next;
}

export function currentRoutineNews(): RoutineNewsPort | null {
  return port;
}

export interface RoutineNewsDeps {
  notifications: NotificationPort;
  /** The user's opt-in. */
  enabled(): boolean;
  botName(botId: string): string;
  viewing(): { botId: string; threadId: string; pageVisible: boolean };
}

export function createRoutineNewsHandler(
  deps: RoutineNewsDeps,
): RoutineNewsPort {
  return {
    mirrored(change) {
      const notice = decideRoutineNotice({
        allowed:
          deps.enabled() && deps.notifications.permission() === "granted",
        afterFirstLoad: change.afterFirstLoad,
        botId: change.botId,
        botName: deps.botName(change.botId),
        threadId: change.threadId,
        before: change.before,
        after: change.after,
        viewing: deps.viewing(),
      });
      if (notice) void deps.notifications.show(notice);
    },
  };
}
