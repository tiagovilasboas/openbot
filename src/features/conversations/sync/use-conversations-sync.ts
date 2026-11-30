"use client";

import { useCallback, useEffect, useState } from "react";
import { loadBotsFromServer } from "../../bots/sync/browser-bots-sync.ts";
import { connectMessagesSync } from "../../chat/messages-sync-port.ts";
import { connectThreadsSync } from "../../threads/threads-sync-port.ts";
import {
  browserMessagesSyncPort,
  browserThreadsSyncPort,
  loadConversationsFromServer,
  resyncConversationsFromServer,
  subscribeConversationsSyncErrors,
} from "./browser-conversations-sync.ts";
import type { ConversationsSyncErrorCode } from "./conversations-sync-failure.ts";

/**
 * Connects the thread cache to the server and loads the threads once the
 * bots are loaded. The error is the last refusal worth showing.
 */
export function useConversationsSync() {
  const [syncError, setSyncError] = useState<ConversationsSyncErrorCode | null>(
    null,
  );

  useEffect(() => {
    connectMessagesSync(browserMessagesSyncPort);
    connectThreadsSync(browserThreadsSyncPort);
    void loadBotsFromServer().then(loadConversationsFromServer);
    const unsubscribe = subscribeConversationsSyncErrors(setSyncError);
    const onReturn = () => {
      if (document.visibilityState === "visible") {
        resyncConversationsFromServer();
      }
    };
    document.addEventListener("visibilitychange", onReturn);
    window.addEventListener("focus", onReturn);
    return () => {
      document.removeEventListener("visibilitychange", onReturn);
      window.removeEventListener("focus", onReturn);
      unsubscribe();
      connectMessagesSync(null);
      connectThreadsSync(null);
    };
  }, []);

  const dismissSyncError = useCallback(() => setSyncError(null), []);
  return { syncError, dismissSyncError };
}
