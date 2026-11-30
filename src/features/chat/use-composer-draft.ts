"use client";

import { useCallback, useRef, useState } from "react";
import { messageFitsRequest } from "@/features/attachments/request-size.ts";
import { toPayloads } from "@/features/attachments/attachment-summary.ts";
import type { Attachment } from "@/features/attachments/read-attachment.ts";
import type { ComposerAttachments } from "@/features/attachments/use-composer-attachments.ts";
import type { MessageData } from "./ChatMessageItem.tsx";
import { sendIdFor, type LastSend } from "./client-message-id.ts";
import { createDraftStore } from "./draft-store.ts";
import { focusComposer } from "./focus-composer.ts";
import type { ChatLanguage } from "./respond-to-message.ts";
import { rollBackThread, type RollbackBlock } from "./roll-back-thread.ts";

interface ComposerDraftInput {
  language: ChatLanguage;
  /** True while the connect gate keeps the composer from sending. */
  locked: boolean;
  attachments: ComposerAttachments;
  messages: MessageData[];
  persistMessages: (next: MessageData[]) => void;
  blockedRollback: RollbackBlock | null;
  sendText: (text: string, files?: Attachment[], clientId?: string) => void;
  resetConversation: () => void;
}

/** The composer's draft store and the actions that send, rewind or clear it. */
export function useComposerDraft({
  language,
  locked,
  attachments,
  messages,
  persistMessages,
  blockedRollback,
  sendText,
  resetConversation,
}: ComposerDraftInput) {
  const [draftStore] = useState(() => createDraftStore());
  const lastSendRef = useRef<LastSend | null>(null);

  const sendMessage = useCallback(
    (value?: string) => {
      const text = (value ?? draftStore.get()).trim();
      if (!text || locked) return;
      if (!messageFitsRequest(text, toPayloads(attachments.items))) {
        attachments.reportTooBig();
        return;
      }
      // A double submit of the same text keeps one id, so it is stored once.
      lastSendRef.current = sendIdFor(lastSendRef.current, text, Date.now());
      sendText(text, attachments.take(), lastSendRef.current.id);
      draftStore.set("");
    },
    [attachments, draftStore, locked, sendText],
  );

  /** Cuts the thread before a user message and puts its text back to edit. */
  const rollBack = useCallback(
    (messageId: number) => {
      if (blockedRollback) return;
      const result = rollBackThread(messages, messageId);
      if (!result) return;
      persistMessages(result.messages);
      draftStore.set(result.text);
      focusComposer(language);
    },
    [blockedRollback, draftStore, language, messages, persistMessages],
  );

  const clearThread = useCallback(() => {
    resetConversation();
    draftStore.set("");
    attachments.clear();
  }, [attachments, draftStore, resetConversation]);

  return { draftStore, sendMessage, rollBack, clearThread };
}
