"use client";

import {
  Fragment,
  memo,
  useCallback,
  useMemo,
  useRef,
  type RefObject,
} from "react";
import type { BotProfile } from "@/features/bots/bot-types.ts";
import type { ComposerAttachments } from "@/features/attachments/use-composer-attachments.ts";
import { crewRoomsBySynthesisId } from "@/features/crew/crew-room-view.ts";
import type { SkillDefinition } from "@/features/skills/skill-types.ts";
import { PauseCard } from "@/features/tools/client/PauseCard.tsx";
import { chatCopy } from "./chat-copy.ts";
import { ChatComposerContainer } from "./ChatComposerContainer.tsx";
import {
  ChatMessageItem,
  type MessageBranch,
  type MessageData,
} from "./ChatMessageItem.tsx";
import { StreamingSection } from "./ConversationStreamingSection.tsx";
import type { DraftStore } from "./draft-store.ts";
import { userMessageBefore } from "./retry-partial-reply.ts";
import type { ChatLanguage } from "./respond-to-message.ts";
import type { RollbackBlock } from "./roll-back-thread.ts";
import type { ToolTurnView } from "./tool-turn-view.ts";

export interface ConversationViewProps {
  language: ChatLanguage;
  messages: MessageData[];
  /** Replies still arriving; shown after the stored ones, never stored. */
  liveMessages: MessageData[];
  activeBot: BotProfile;
  busy: boolean;
  /** The bot shown as thinking; a crew member while it answers the Chief. */
  thinkingBot?: BotProfile;
  draftStore: DraftStore;
  queueCount: number;
  isConfigured: boolean;
  activeBotSkills: SkillDefinition[];
  bots: BotProfile[];
  attachments?: ComposerAttachments;
  messagesEndRef: RefObject<HTMLDivElement | null>;
  onSend: () => void;
  /** Why the composer is locked (offline); set, it is disabled and says so. */
  composerLockedReason?: string;
  onOpenSettings: () => void;
  onCancel: () => void;
  onSteer?: () => void;
  /** Resends a user message that has no reply. */
  onRetry: (userMessageId: number) => void;
  /** Why going back is off right now, or null when it is allowed. */
  rollbackBlocked: RollbackBlock | null;
  /** Cuts the thread before a user message and restores its text. */
  onRollBack: (userMessageId: number) => void;
  /** Copies the thread up to a finished reply into a new thread. */
  branch: MessageBranch;
  /** The tool turn: a pause to approve, its steps and notice. */
  toolTurn?: ToolTurnView;
}

interface HistoricalMessagesProps {
  language: ChatLanguage;
  messages: MessageData[];
  activeBot: BotProfile;
  busy: boolean;
  paused: ToolTurnView["paused"];
  resumingId: number | null;
  onOpenSettings: () => void;
  onRetry: (userMessageId: number) => void;
  rollbackBlocked: RollbackBlock | null;
  onRollBack: (userMessageId: number) => void;
  branch: MessageBranch;
  onPauseReply: (reply: Parameters<ToolTurnView["onDecide"]>[0]) => void;
}

const HistoricalMessages = memo(function HistoricalMessages({
  language,
  messages,
  activeBot,
  busy,
  paused,
  resumingId,
  onOpenSettings,
  onRetry,
  rollbackBlocked,
  onRollBack,
  branch,
  onPauseReply,
}: HistoricalMessagesProps) {
  const crewRooms = useMemo(() => crewRoomsBySynthesisId(messages), [messages]);
  return (
    <>
      {messages.map((message, index) => {
        // A resume streams the whole reply live; the stored copy waits.
        if (busy && message.id === resumingId) return null;
        const answered = userMessageBefore(messages, index);
        const pausedHere = paused?.messageId === message.id;
        return (
          <Fragment key={message.id}>
            <ChatMessageItem
              message={pausedHere ? { ...message, text: paused.text } : message}
              liveSteps={pausedHere ? paused.steps : undefined}
              activeBot={activeBot}
              crewRoom={crewRooms.get(message.id)}
              onOpenSettings={onOpenSettings}
              offerFailureAction={!busy && index === messages.length - 1}
              retryMessageId={!busy && answered ? answered.id : undefined}
              onRetry={busy || !answered ? undefined : onRetry}
              branch={branch}
              rollbackAfter={messages.length - index - 1}
              rollbackBlocked={rollbackBlocked}
              onRollBack={onRollBack}
            />
            {pausedHere && paused && (
              <PauseCard
                pause={paused.pause}
                language={language}
                onReply={onPauseReply}
              />
            )}
          </Fragment>
        );
      })}
    </>
  );
});

export function ConversationView({
  language,
  messages,
  liveMessages,
  activeBot,
  busy,
  thinkingBot,
  draftStore,
  queueCount,
  isConfigured,
  activeBotSkills,
  bots,
  attachments,
  messagesEndRef,
  onSend,
  composerLockedReason,
  onOpenSettings,
  onCancel,
  onSteer,
  onRetry,
  rollbackBlocked,
  onRollBack,
  branch,
  toolTurn,
}: ConversationViewProps) {
  const content = chatCopy[language];
  const footerRef = useRef<HTMLElement>(null);
  // The approval card shows only on the thread of the bot that paused.
  const paused =
    toolTurn?.paused?.botId === activeBot.id ? toolTurn.paused : null;
  const lastMessage = messages[messages.length - 1];
  const unanswered =
    !busy && queueCount === 0 && lastMessage?.role === "user"
      ? lastMessage
      : null;

  const onDecide = toolTurn?.onDecide;
  const onPauseReply = useCallback(
    (reply: Parameters<ToolTurnView["onDecide"]>[0]) => {
      onDecide?.(reply);
      footerRef.current?.querySelector("textarea")?.focus();
    },
    [onDecide],
  );

  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-hidden pl-safe pr-safe">
      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
        <section
          aria-label={content.conversationLabel}
          aria-live="polite"
          aria-busy={busy}
          className="mx-auto flex w-full max-w-3xl flex-col gap-3 px-3 pb-4 pt-3 md:gap-4 md:px-6 lg:gap-6 md:pb-6 md:pt-4"
        >
          <HistoricalMessages
            language={language}
            messages={messages}
            activeBot={activeBot}
            busy={busy}
            paused={paused}
            resumingId={toolTurn?.resumingId ?? null}
            onOpenSettings={onOpenSettings}
            onRetry={onRetry}
            rollbackBlocked={rollbackBlocked}
            onRollBack={onRollBack}
            branch={branch}
            onPauseReply={onPauseReply}
          />
          <StreamingSection
            language={language}
            messages={messages}
            liveMessages={liveMessages}
            activeBot={activeBot}
            busy={busy}
            thinkingBot={thinkingBot}
            toolTurn={toolTurn}
            unanswered={unanswered}
            onCancel={onCancel}
            onRetry={onRetry}
          />
          <div ref={messagesEndRef} className="h-px" />
        </section>
      </div>

      <footer
        ref={footerRef}
        className="relative shrink-0 bg-background px-2 pb-[max(var(--safe-bottom),0.5rem)] md:px-6 md:pb-[max(var(--safe-bottom),0.75rem)]"
      >
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 bottom-full h-6 bg-gradient-to-t from-background to-transparent"
        />
        <div className="mx-auto w-full max-w-3xl">
          {queueCount > 0 && (
            <div className="mb-2 flex items-center justify-center gap-2">
              <span
                role="status"
                className="rounded-full border border-border bg-surface px-3 py-1 text-xs font-medium tabular-nums text-muted"
              >
                {queueCount} {content.queueSuffix}
              </span>
              {busy && onSteer && (
                <button
                  type="button"
                  title={content.steerHint}
                  onClick={onSteer}
                  className="min-h-11 rounded-full border border-border bg-surface px-3 text-xs font-semibold text-foreground transition-colors duration-(--duration-micro) ease-out-expo hover:bg-surface-secondary"
                >
                  {content.steerAction}
                </button>
              )}
            </div>
          )}
          <ChatComposerContainer
            mode="docked"
            isConfigured={isConfigured}
            language={language}
            draftStore={draftStore}
            busy={busy}
            queueCount={queueCount}
            skills={activeBotSkills}
            bots={bots}
            attachments={attachments}
            onSend={onSend}
            disabledReason={composerLockedReason}
          />
        </div>
      </footer>
    </div>
  );
}
