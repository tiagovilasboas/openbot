"use client";

import { useEffect, useRef, useSyncExternalStore } from "react";
import { resyncConversationsFromServer } from "../conversations/sync/browser-conversations-sync.ts";
import { selectedThreadId } from "../threads/thread-selection.ts";
import { notificationPort } from "./notification-port.ts";
import { syncPushSubscription } from "./push-subscription.ts";
import {
  openThreadFromMessage,
  openThreadFromSearch,
  searchWithoutOpenThread,
  type OpenThreadRequest,
} from "./notification-open.ts";
import {
  connectRoutineNews,
  createRoutineNewsHandler,
} from "./routine-news-handler.ts";
import {
  loadRoutineNews,
  subscribeRoutineNews,
} from "./routine-news-setting.ts";

/** While the app sits unseen, how often a routine's news is looked for. */
export const NEWS_CHECK_MS = 60_000;

const unseen = () =>
  document.visibilityState === "hidden" || !document.hasFocus();

/**
 * Shows a system notification when the conversation sync brings in a new
 * routine reply the user is not looking at, opens the thread when the
 * notification is clicked, and (only while opted in) subscribes to Web Push
 * and checks for news on a slow timer while the app is out of sight.
 */
export function useRoutineNews(
  activeBotId: string,
  bots: ReadonlyArray<{ id: string; name: string }>,
  onOpenThread: (request: OpenThreadRequest) => void,
) {
  const enabled = useSyncExternalStore(
    subscribeRoutineNews,
    loadRoutineNews,
    () => false,
  );
  // The sync runs in a closure from long ago; it asks for the view as it is.
  const latest = useRef({ activeBotId, bots, onOpenThread });
  useEffect(() => {
    latest.current = { activeBotId, bots, onOpenThread };
  });

  useEffect(() => {
    connectRoutineNews(
      createRoutineNewsHandler({
        notifications: notificationPort(),
        enabled: loadRoutineNews,
        botName: (id) =>
          latest.current.bots.find((bot) => bot.id === id)?.name ?? "Open Bot",
        viewing: () => ({
          botId: latest.current.activeBotId,
          threadId: selectedThreadId(latest.current.activeBotId),
          pageVisible: document.visibilityState === "visible",
        }),
      }),
    );
    return () => connectRoutineNews(null);
  }, []);

  // A click on the notification: an open page gets a message from the worker;
  // a page the worker had to open reads the request from its address.
  useEffect(() => {
    const open = (request: OpenThreadRequest | null) => {
      if (request) latest.current.onOpenThread(request);
    };
    const fromAddress = openThreadFromSearch(window.location.search);
    if (fromAddress) {
      const search = searchWithoutOpenThread(window.location.search);
      window.history.replaceState(
        null,
        "",
        `${window.location.pathname}${search}${window.location.hash}`,
      );
      open(fromAddress);
    }
    const container =
      "serviceWorker" in navigator ? navigator.serviceWorker : undefined;
    const onMessage = (event: MessageEvent) => {
      // A push arrived while this page is in front: bring the news in here.
      if ((event.data as { type?: unknown } | null)?.type === "ROUTINE_NEWS") {
        resyncConversationsFromServer();
        return;
      }
      open(openThreadFromMessage(event.data));
    };
    container?.addEventListener("message", onMessage);
    return () => container?.removeEventListener("message", onMessage);
  }, []);

  // Web Push: on lets the server wake this browser with the app closed; off
  // unsubscribes. Where push is missing, the timer below still works.
  useEffect(() => {
    void syncPushSubscription(enabled);
  }, [enabled]);

  // No other timer brings the server's threads in while the app is unseen.
  // The resync is throttled and never runs twice at once.
  useEffect(() => {
    if (!enabled) return;
    const timer = setInterval(() => {
      if (unseen()) resyncConversationsFromServer();
    }, NEWS_CHECK_MS);
    return () => clearInterval(timer);
  }, [enabled]);
}
