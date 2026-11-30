"use client";

import { useSyncExternalStore } from "react";

export interface DraftStore {
  get: () => string;
  set: (next: string) => void;
  subscribe: (listener: () => void) => () => void;
}

/** Lightweight observable store so typing only re-renders the composer. */
export function createDraftStore(initial = ""): DraftStore {
  let value = initial;
  const listeners = new Set<() => void>();

  return {
    get: () => value,
    set: (next: string) => {
      if (next === value) return;
      value = next;
      for (const listener of listeners) listener();
    },
    subscribe: (listener: () => void) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
  };
}

export function useDraftValue(store: DraftStore): string {
  return useSyncExternalStore(store.subscribe, store.get, store.get);
}
