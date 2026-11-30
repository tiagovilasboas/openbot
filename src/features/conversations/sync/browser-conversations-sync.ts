import {
  clearThreadDeletions,
  loadThreadDeletions,
} from "../../threads/thread-deletions.ts";
import { loadThreads, saveThreads } from "../../threads/thread-storage.ts";
import type { ThreadsSyncPort } from "../../threads/threads-sync-port.ts";
import { createThreadIndexApi } from "./thread-index-api.ts";
import { createThreadIndexPutQueue } from "./thread-index-put-queue.ts";
import { syncThreadList, type ThreadListDeps } from "./sync-thread-list.ts";
import { currentRoutineNews } from "../../notifications/routine-news-handler.ts";
import { loadBotsFromStorage } from "../../bots/bot-storage.ts";
import type { MessagesSyncPort } from "../../chat/messages-sync-port.ts";
import {
  forgetThreadMessages,
  loadBotMessages,
  saveBotMessages,
} from "../../chat/use-bot-messages.ts";
import { createConversationsApi } from "./conversations-api.ts";
import { createResync } from "./conversations-resync.ts";
import { createConversationsPutQueue } from "./conversations-put-queue.ts";
import {
  conversationsSyncErrorCode,
  type ConversationsSyncErrorCode,
} from "./conversations-sync-failure.ts";
import type { SyncFailure, WriteResult } from "./conversations-sync-types.ts";
import {
  isMessagesUnsynced,
  setMessagesUnsynced,
} from "./local-conversations-port.ts";
import { createThreadSender } from "./conversations-stale-resolve.ts";
import {
  readThreadVersion,
  writeThreadVersion,
} from "./conversations-versions.ts";
import { syncConversationsOnLoad } from "./sync-conversations-on-load.ts";

/** The browser's wiring of the conversation sync: real fetch and storage. */

type ErrorListener = (code: ConversationsSyncErrorCode) => void;
let errorListeners: ErrorListener[] = [];

export function subscribeConversationsSyncErrors(
  listener: ErrorListener,
): () => void {
  errorListeners.push(listener);
  return () => {
    errorListeners = errorListeners.filter((l) => l !== listener);
  };
}

function report(failure: SyncFailure): void {
  const code = conversationsSyncErrorCode(failure);
  if (code) errorListeners.forEach((listener) => listener(code));
}

const storage = (): Storage => window.localStorage;
const api = createConversationsApi();

const sender = createThreadSender({
  api,
  readLocal: (botId, threadId) => loadBotMessages(botId, threadId),
  mirror: (botId, messages, threadId) =>
    saveBotMessages(botId, messages, { sync: false, threadId }),
  getVersion: (botId, threadId) =>
    readThreadVersion(storage(), botId, threadId),
  setVersion: (botId, version, threadId) =>
    writeThreadVersion(storage(), botId, version, threadId),
});

const queue = createConversationsPutQueue({
  send: sender.send,
  onResult: (botId, result: WriteResult, settled, threadId) => {
    if (!result.ok) report(result.failure);
    else if (settled) setMessagesUnsynced(storage(), botId, false, threadId);
  },
});

/** What the thread cache calls on every save and every forget. */
export const browserMessagesSyncPort: MessagesSyncPort = {
  saved(botId, messages, threadId) {
    setMessagesUnsynced(storage(), botId, true, threadId);
    queue.put(botId, messages, threadId);
  },
  forgotten(botId, threadId) {
    setMessagesUnsynced(storage(), botId, true, threadId);
    queue.remove(botId, threadId);
  },
};

const threadIndexApi = createThreadIndexApi();

const threadQueue = createThreadIndexPutQueue({
  send: async (botId, threads) => {
    const deleted = loadThreadDeletions(botId);
    const result = await threadIndexApi.put(botId, threads, deleted);
    if (result.ok) clearThreadDeletions(botId, deleted);
    return result;
  },
  onResult: (result) => {
    if (!result.ok) report(result.failure);
  },
});

/** What the thread list calls on every save. */
export const browserThreadsSyncPort: ThreadsSyncPort = {
  saved: (botId, threads) => threadQueue.put(botId, threads),
};

const threadListDeps: ThreadListDeps = {
  api: threadIndexApi,
  loadLocal: (botId) => loadThreads(botId),
  saveLocal: (botId, threads) =>
    saveThreads(botId, threads, window.localStorage, { sync: false }),
  pushToServer: (botId, threads) => threadQueue.put(botId, threads),
  flushPending: () => threadQueue.flush(),
  pendingDeletions: (botId) => loadThreadDeletions(botId),
  forgetThread: (botId, threadId) => forgetThreadMessages(botId, threadId),
};

/** What a later load brings is news; what the first brings is just the state. */
let firstLoadDone = false;

const resync = createResync({
  now: () => Date.now(),
  load: () =>
    syncConversationsOnLoad({
      api,
      botIds: () => loadBotsFromStorage().map((bot) => bot.id),
      threadIds: (botId) => loadThreads(botId).map((thread) => thread.id),
      readLocal: (botId, threadId) => loadBotMessages(botId, threadId),
      isUnsynced: (botId, threadId) =>
        isMessagesUnsynced(storage(), botId, threadId),
      setUnsynced: (botId, value, threadId) =>
        setMessagesUnsynced(storage(), botId, value, threadId),
      mirror: (botId, messages, threadId) => {
        const before = loadBotMessages(botId, threadId);
        saveBotMessages(botId, messages, { sync: false, threadId });
        currentRoutineNews()?.mirrored({
          botId,
          threadId,
          before,
          after: messages,
          afterFirstLoad: firstLoadDone,
        });
      },
      reportFailure: report,
      setVersion: (botId, version, threadId) =>
        writeThreadVersion(storage(), botId, version, threadId),
      put: sender.put,
      syncThreadList: (botId) => syncThreadList(threadListDeps, botId),
    }).catch(() => {
      // Loading never throws: the cache is used as it is.
    }),
});

/** Loads every bot's thread; shares a load already in flight. */
export function loadConversationsFromServer(): Promise<void> {
  return resync.first().then(() => {
    firstLoadDone = true;
  });
}

/** Reloads on return to the tab; throttled, never concurrent. */
export function resyncConversationsFromServer(): boolean {
  return resync.trigger();
}

/** After a reconnect: delivers the queued writes, then merges the server's view. */
export function resyncConversationsNow(): Promise<void> {
  return resync.force();
}
