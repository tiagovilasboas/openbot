"use client";

import { memo } from "react";
import type { AttachmentSummary } from "@/features/attachments/attachment-summary.ts";
import { SentAttachments } from "@/features/attachments/SentAttachments.tsx";
import { BotAvatar } from "@/features/bots/BotAvatar.tsx";
import type { BotProfile } from "@/features/bots/bot-types.ts";
import type { CrewRoomView } from "@/features/crew/crew-room-view.ts";
import { CrewRoomControl } from "@/features/crew/CrewRoomControl.tsx";
import type { CrewStopRecord } from "../crew/crew-stop-record.ts";
import type { CrewStepRecord } from "@/features/crew/crew-step-record.ts";
import { GitHubItemsCard } from "@/features/github/GitHubItemsCard.tsx";
import type {
  GitHubItem,
  GitHubRepoRef,
} from "@/features/github/github-types.ts";
import { CompactedDivider } from "@/features/compaction/CompactedDivider.tsx";
import type { CompactedMeta } from "@/features/compaction/compaction-types.ts";
import type { LiveToolStep } from "@/features/tools/client/live-tool-steps.ts";
import type { ToolStep } from "@/features/tools/client/tool-steps.ts";
import { ToolStepChips } from "@/features/tools/client/ToolStepChips.tsx";
import { chatCopy } from "./chat-copy.ts";
import { branchBlock } from "./branch-thread.ts";
import { BranchButton } from "./BranchButton.tsx";
import { CopyButton } from "./CopyButton.tsx";
import { ReadAloudButton } from "../voice/ReadAloudButton.tsx";
import {
  canRetryIncomplete,
  incompleteNote,
  type IncompleteKind,
} from "./incomplete-reply.ts";
import { FailureActions } from "./FailureActions.tsx";
import { FailoverNotice } from "./FailoverNotice.tsx";
import { FormattedMessage } from "./FormattedMessage.tsx";
import type { ChatLanguage } from "./respond-to-message.ts";
import type { ReplyFailure } from "./reply-failure.ts";
import type { RollbackBlock } from "./roll-back-thread.ts";
import { RollbackControl } from "./RollbackControl.tsx";

export interface MessageData {
  id: number;
  language: ChatLanguage;
  role: "assistant" | "user";
  text: string;
  /** On a user message: the client id of its send; a retry reuses it. */
  clientId?: string;
  delegatedBot?: BotProfile;
  /** On a specialist's reply: the task it was given and how it went. */
  crewStep?: CrewStepRecord;
  /** On a delegated turn's final reply: why the loop guard stopped it. */
  crewStop?: CrewStopRecord;
  github?: {
    repo: GitHubRepoRef;
    items: GitHubItem[];
  };
  modelBadge?: string;
  /** Names and sizes of the files sent with this user message; never text. */
  attachments?: AttachmentSummary[];
  /** The text is partial: the reply broke off or the user cancelled it. */
  incomplete?: IncompleteKind;
  /** The reply is an error message, not an answer: why it failed. */
  failure?: ReplyFailure;
  failover?: {
    fromModel: string;
    toModel: string;
    reason: string;
    resetSeconds?: number;
  };
  /**
   * Set on the marker that stands for compacted history: `text` is the
   * summary, the originals are archived here and never sent to the model.
   */
  compacted?: CompactedMeta;
  /** On a tool turn's reply: each tool call and how it ended. */
  toolSteps?: ToolStep[];
}

/** What the user's message needs to offer "go back to this message". */
export interface MessageRollback {
  messagesAfter: number;
  blocked: RollbackBlock | null;
  onRollBack: (messageId: number) => void;
}

/** What an assistant reply needs to offer "branch from here". */
export interface MessageBranch {
  /** A turn is running: branching waits until it is done. */
  running: boolean;
  onBranch: (messageId: number) => void;
}

interface ChatMessageItemProps {
  message: MessageData;
  activeBot?: BotProfile;
  onOpenSettings?: () => void;
  /** Resends the user message this partial reply answered. */
  retryMessageId?: number;
  onRetry?: (userMessageId: number) => void;
  /** Offer the failure's action; only the newest reply gets it. */
  offerFailureAction?: boolean;
  rollbackAfter?: number;
  rollbackBlocked?: RollbackBlock | null;
  onRollBack?: (messageId: number) => void;
  branch?: MessageBranch;
  /** On a delegated turn's final reply: the room that shows how it went. */
  crewRoom?: CrewRoomView;
  /** A paused tool turn's steps as they stand now, over the stored ones. */
  liveSteps?: readonly LiveToolStep[];
}

export const ChatMessageItem = memo(function ChatMessageItem({
  message,
  activeBot,
  onOpenSettings,
  retryMessageId,
  onRetry,
  offerFailureAction,
  rollbackAfter,
  rollbackBlocked,
  onRollBack,
  branch,
  crewRoom,
  liveSteps,
}: ChatMessageItemProps) {
  const steps = liveSteps ?? message.toolSteps;
  const content = chatCopy[message.language];

  if (message.compacted) return <CompactedDivider message={message} />;

  if (message.role === "user") {
    return (
      <article className="chat-message-item group flex w-full flex-col items-end gap-0.5 animate-enter md:gap-1">
        <div className="max-w-[85%] rounded-2xl rounded-br-md bg-surface px-3 py-2 text-sm leading-[1.5] text-foreground md:px-4 md:py-2.5 md:text-[15px] md:leading-[1.55]">
          <p className="whitespace-pre-wrap break-words">{message.text}</p>
          {message.attachments && message.attachments.length > 0 && (
            <SentAttachments
              language={message.language}
              files={message.attachments}
            />
          )}
        </div>
        {onRollBack && rollbackAfter !== undefined && (
          <div className="pointer-fine:opacity-0 md:-mt-1 pointer-fine:transition-opacity pointer-fine:group-hover:opacity-100 pointer-fine:focus-within:opacity-100">
            <RollbackControl
              language={message.language}
              messagesAfter={rollbackAfter}
              blocked={rollbackBlocked ?? null}
              onConfirm={() => onRollBack(message.id)}
            />
          </div>
        )}
      </article>
    );
  }

  const displayingBot = message.delegatedBot || activeBot;

  return (
    <article className="chat-message-item group flex w-full flex-col gap-1.5 animate-enter md:gap-2">
      <header className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
        {displayingBot && (
          <BotAvatar
            shape={displayingBot.avatarShape}
            color={displayingBot.avatarColor}
            size={22}
          />
        )}
        <span className="text-xs font-medium text-foreground md:text-[13px]">
          {displayingBot?.name || content.title}
        </span>
        {message.delegatedBot && (
          <span className="rounded-full bg-bot-accent-soft px-2 py-0.5 text-xs font-medium text-bot-accent">
            {content.viaBot} @{message.delegatedBot.name}
          </span>
        )}
        {message.modelBadge && (
          <span className="truncate font-mono text-[11px] font-medium text-subtle md:text-xs">
            {message.modelBadge}
          </span>
        )}
      </header>

      <FormattedMessage content={message.text} language={message.language} />

      {steps && steps.length > 0 && (
        <ToolStepChips steps={steps} language={message.language} />
      )}

      {message.incomplete && (
        <div className="flex flex-wrap items-center gap-2 text-[13px] text-muted">
          <span>{incompleteNote(message.incomplete, content)}</span>
          {canRetryIncomplete(message.incomplete) &&
            onRetry &&
            retryMessageId !== undefined && (
              <button
                type="button"
                onClick={() => onRetry(retryMessageId)}
                className="min-h-11 rounded-full border border-border bg-surface px-4 font-medium text-foreground transition-colors duration-(--duration-micro) ease-out-expo hover:bg-surface-secondary"
              >
                {content.retryAction}
              </button>
            )}
        </div>
      )}

      {message.failure && offerFailureAction && (
        <FailureActions
          failure={message.failure}
          language={message.language}
          onOpenSettings={onOpenSettings}
          onRetry={
            onRetry && retryMessageId !== undefined
              ? () => onRetry(retryMessageId)
              : undefined
          }
        />
      )}

      {message.github && (
        <div className="w-full">
          <GitHubItemsCard
            repo={message.github.repo}
            items={message.github.items}
            language={message.language}
          />
        </div>
      )}

      {message.failover && (
        <FailoverNotice
          language={message.language}
          fromModel={message.failover.fromModel}
          toModel={message.failover.toModel}
          reason={message.failover.reason}
          resetSeconds={message.failover.resetSeconds}
        />
      )}

      {crewRoom && (
        <CrewRoomControl room={crewRoom} language={message.language} />
      )}

      <div className="-ml-3 -mt-1 flex items-center pointer-fine:opacity-0 pointer-fine:transition-opacity pointer-fine:group-hover:opacity-100 pointer-fine:focus-within:opacity-100">
        <CopyButton
          text={message.text}
          language={message.language}
          kind="message"
        />
        <ReadAloudButton text={message.text} language={message.language} />
        {branch && branchBlock(message, false) === null && (
          <BranchButton
            label={content.branchAction}
            hint={branch.running ? content.branchRunning : undefined}
            disabled={branch.running}
            onClick={() => branch.onBranch(message.id)}
          />
        )}
      </div>
    </article>
  );
});
