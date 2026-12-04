"use client";

import { useSyncExternalStore } from "react";
import { connectRoute, type ConnectionId } from "../core/index.ts";

/**
 * Whether this origin can take the provider's redirect back, so "Connect with
 * X" works right where it is shown. False on the server and before mount.
 */
export function useConnectInPlace(id: ConnectionId): boolean {
  return useSyncExternalStore(
    subscribeNever,
    () => connectRoute(id, window.location.origin).connect === "oauth",
    () => false,
  );
}

function subscribeNever(): () => void {
  return () => {};
}
