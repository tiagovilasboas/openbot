"use client";

import type { ComponentProps } from "react";
import { ChatComposer } from "./ChatComposer.tsx";
import { type DraftStore, useDraftValue } from "./draft-store.ts";

type ChatComposerContainerProps = Omit<
  ComponentProps<typeof ChatComposer>,
  "draft" | "onDraftChange"
> & {
  draftStore: DraftStore;
};

/** Subscribes to the draft store so typing only re-renders the composer. */
export function ChatComposerContainer({
  draftStore,
  ...props
}: ChatComposerContainerProps) {
  const draft = useDraftValue(draftStore);
  return (
    <ChatComposer {...props} draft={draft} onDraftChange={draftStore.set} />
  );
}
