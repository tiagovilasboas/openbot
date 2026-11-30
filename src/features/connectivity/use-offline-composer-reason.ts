"use client";

import type { Language } from "../language/language.ts";
import { connectivityCopy } from "./connectivity-copy.ts";
import { useConnectivity } from "./use-connectivity.ts";

/** The composer's lock reason while offline; undefined when online. */
export function useOfflineComposerReason(
  language: Language,
): string | undefined {
  const { online } = useConnectivity();
  return online ? undefined : connectivityCopy[language].composerReason;
}
