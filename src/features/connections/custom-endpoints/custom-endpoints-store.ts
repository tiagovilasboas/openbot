"use client";

import { useEffect, useSyncExternalStore } from "react";
import {
  fetchCustomEndpoints,
  type CustomEndpoint,
} from "./custom-endpoints-api.ts";

export type CustomEndpointsState = {
  endpoints: CustomEndpoint[];
  loaded: boolean;
  failed: boolean;
};

const NOT_LOADED: CustomEndpointsState = {
  endpoints: [],
  loaded: false,
  failed: false,
};

let state: CustomEndpointsState = { ...NOT_LOADED };
let listeners: Array<() => void> = [];
let inFlight: Promise<void> | null = null;

function emit(): void {
  for (const listener of listeners) listener();
}

function subscribe(listener: () => void): () => void {
  listeners.push(listener);
  return () => {
    listeners = listeners.filter((item) => item !== listener);
  };
}

export function refreshCustomEndpoints(): Promise<void> {
  if (state.failed) {
    state = { ...state, failed: false };
    emit();
  }
  inFlight ??= fetchCustomEndpoints()
    .then((endpoints) => {
      if (endpoints) {
        state = { endpoints, loaded: true, failed: false };
        emit();
      } else if (!state.loaded) {
        state = { ...state, failed: true };
        emit();
      }
    })
    .finally(() => {
      inFlight = null;
    });
  return inFlight;
}

export function useCustomEndpoints(): CustomEndpointsState {
  useEffect(() => {
    if (!state.loaded) void refreshCustomEndpoints();
  }, []);
  return useSyncExternalStore(
    subscribe,
    () => state,
    () => NOT_LOADED,
  );
}

const OFF_STORAGE_KEY = "openbot_custom_endpoints_off";
let offListeners: Array<() => void> = [];
let cachedOffRaw: string | null = null;
let cachedOff: string[] = [];

function emitOff(): void {
  for (const listener of offListeners) listener();
}

function subscribeOff(listener: () => void): () => void {
  offListeners.push(listener);
  window.addEventListener("storage", listener);
  return () => {
    offListeners = offListeners.filter((item) => item !== listener);
    window.removeEventListener("storage", listener);
  };
}

export function readOffCustomEndpoints(): string[] {
  if (typeof window === "undefined") return cachedOff;
  try {
    const raw = window.localStorage.getItem(OFF_STORAGE_KEY);
    if (raw !== cachedOffRaw) {
      cachedOffRaw = raw;
      const parsed: unknown = raw ? JSON.parse(raw) : [];
      cachedOff = Array.isArray(parsed)
        ? parsed.filter((item): item is string => typeof item === "string")
        : [];
    }
    return cachedOff;
  } catch {
    return cachedOff;
  }
}

export function setCustomEndpointEnabled(id: string, enabled: boolean): void {
  if (typeof window === "undefined") return;
  const current = readOffCustomEndpoints().filter((item) => item !== id);
  const next = enabled ? current : [...current, id];
  const raw = JSON.stringify(next);
  window.localStorage.setItem(OFF_STORAGE_KEY, raw);
  cachedOffRaw = raw;
  cachedOff = next;
  emitOff();
}

export function useOffCustomEndpoints(): readonly string[] {
  return useSyncExternalStore(
    subscribeOff,
    readOffCustomEndpoints,
    () => cachedOff,
  );
}
