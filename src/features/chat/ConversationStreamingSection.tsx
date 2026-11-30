"use client";

import { memo } from "react";
import type { BotProfile } from "@/features/bots/bot-types.ts";
import { LearnedPreferenceChip } from "@/features/preferences/LearnedPreferenceChip.tsx";
import { toolRunning } from "@/features/tools/client/live-tool-steps.ts";
import { toolsCopy } from "@/features/tools/client/tools-copy.ts";
import { chatCopy } from "./chat-copy.ts";
import { ChatMessageItem, type MessageData } from "./ChatMessageItem.tsx";
import type { ChatLanguage } from "./respond-to-message.ts";
import { ThinkingIndicator } from "./ThinkingIndicator.tsx";
import type { ToolTurnView } from "./tool-turn-view.ts";

interface StreamingSectionProps {
  language: ChatLanguage;
  messages: MessageData[];
  liveMessages: MessageData[];
  activeBot: BotProfile;
  busy: boolean;
  thinkingBot?: BotProfile;
  toolTurn?: ToolTurnView;
  unanswered: MessageData | null;
  onCancel: () => void;
  onRetry: (userMessageId: number) => void;
}

/** Isolated streaming turn, thinking indicator, and retry prompt. */
export const StreamingSection = memo(function StreamingSection({
  language,
  messages,
  liveMessages,
  activeBot,
  busy,
  thinkingBot,
  toolTurn,
  unanswered,
  onCancel,
  onRetry,
}: StreamingSectionProps) {
  const content = chatCopy[language];
  return (
    <>
      {liveMessages.length > 0 && (
        // Growing text is not announced; the finished reply is, once.
        <div aria-live="off" className="flex flex-col gap-3 md:gap-4 lg:gap-6">
          {liveMessages.map((message) => (
            <ChatMessageItem
              key={message.id}
              message={message}
              activeBot={activeBot}
            />
          ))}
        </div>
      )}
      {!busy && liveMessages.length === 0 && (
        <LearnedPreferenceChip
          botId={activeBot.id}
          language={language}
          turns={messages}
        />
      )}
      {busy && (
        <ThinkingIndicator
          bot={thinkingBot ?? activeBot}
          turnBot={activeBot}
          hasStreamedText={liveMessages.length > 0}
          usingTool={toolRunning(toolTurn?.steps ?? [])}
          language={language}
          onCancel={onCancel}
        />
      )}
      {!busy && toolTurn?.unavailableBotId === activeBot.id && (
        <p role="status" className="text-[13px] text-muted">
          {toolsCopy[language].unavailableNotice}
        </p>
      )}
      {unanswered && (
        <div className="flex flex-wrap items-center gap-2 text-[13px] text-muted">
          <span>{content.retryHint}</span>
          <button
            type="button"
            onClick={() => onRetry(unanswered.id)}
            className="min-h-11 rounded-full border border-border bg-surface px-4 font-medium text-foreground transition-colors duration-(--duration-micro) ease-out-expo hover:bg-surface-secondary"
          >
            {content.retryAction}
          </button>
        </div>
      )}
    </>
  );
});
