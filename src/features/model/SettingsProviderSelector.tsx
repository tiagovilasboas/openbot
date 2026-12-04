"use client";

import {
  offProviderCopy,
  providerTypeUsability,
  type ConnectionId,
} from "@/features/connections/copy.ts";
import type { Language } from "../language/language.ts";
import type { chatCopy } from "@/features/chat/chat-copy.ts";
import { CheckIcon } from "@/shared/ui/FieldIcons.tsx";
import { InfoHint } from "@/shared/ui/InfoHint.tsx";
import type { ModelProviderType } from "./model-config.ts";

const HINT_ID = "settings-provider-hint";

interface SettingsProviderSelectorProps {
  provider: ModelProviderType;
  content: (typeof chatCopy)[Language];
  language: Language;
  /** The section title; the chosen provider's hint hangs off its info icon. */
  heading: string;
  /** Providers switched off in Connections: shown, but not selectable. */
  offProviders: readonly ConnectionId[];
  onSelectProvider: (provider: ModelProviderType) => void;
}

/** Segmented radio group, one option per provider; the chosen one's hint below. */
export function SettingsProviderSelector({
  provider,
  content,
  language,
  heading,
  offProviders,
  onSelectProvider,
}: SettingsProviderSelectorProps) {
  /** `short` is the phone label, when the full name would not fit in a quarter row. */
  const options: {
    id: ModelProviderType;
    name: string;
    short?: string;
    hint: string;
  }[] = [
    {
      id: "router",
      name: content.providerRouter,
      hint: content.providerRouterHint,
    },
    {
      id: "local",
      name: content.providerLocal,
      hint: content.providerLocalHint,
    },
    {
      id: "anthropic",
      name: content.providerAnthropic,
      hint: content.providerAnthropicHint,
    },
    {
      id: "chatgpt",
      name: content.providerChatGpt,
      short: "ChatGPT",
      hint: content.providerChatGptHint,
    },
  ];

  // A selected option that is off cannot hold the tab stop: let usable ones have it.
  const selectedIsOff = !providerTypeUsability(provider, offProviders).usable;
  const current = options.find((option) => option.id === provider);
  const hintText = current
    ? selectedIsOff
      ? offProviderCopy[language].offReason
      : current.hint
    : "";
  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex items-center gap-1">
        <h3 className="text-sm font-semibold text-foreground">{heading}</h3>
        {hintText && <InfoHint label={heading}>{hintText}</InfoHint>}
      </div>
      <div
        role="radiogroup"
        aria-label={content.provider}
        className="flex gap-1 overflow-x-auto rounded-xl border border-border bg-surface p-0.5 [scrollbar-width:none]"
      >
        {options.map((option) => {
          const selected = option.id === provider;
          const isOff = !providerTypeUsability(option.id, offProviders).usable;
          return (
            <button
              key={option.id}
              type="button"
              role="radio"
              aria-checked={selected}
              aria-describedby={selected ? HINT_ID : undefined}
              title={isOff ? offProviderCopy[language].offReason : option.hint}
              tabIndex={selected || selectedIsOff ? 0 : -1}
              disabled={isOff}
              onClick={() => onSelectProvider(option.id)}
              className={`flex min-h-11 min-w-0 flex-1 items-center justify-center gap-1.5 whitespace-nowrap rounded-[10px] px-2 text-[13px] font-medium md:min-h-10 md:shrink-0 md:px-3 md:text-sm transition-colors active:scale-[0.97] ${
                isOff
                  ? "text-muted opacity-60"
                  : selected
                    ? "bg-surface-tertiary text-foreground"
                    : "text-muted hover:text-foreground"
              }`}
            >
              {/* On a phone the four choices share one row; the fill marks the pick. */}
              {selected && (
                <CheckIcon className="hidden size-4 text-bot-accent md:block" />
              )}
              {option.short ? (
                <>
                  <span className="md:hidden">{option.short}</span>
                  <span className="hidden md:inline">{option.name}</span>
                </>
              ) : (
                option.name
              )}
              {isOff && (
                <span className="sr-only">
                  {offProviderCopy[language].offReason}
                </span>
              )}
            </button>
          );
        })}
      </div>
      {current && (
        <p id={HINT_ID} className="sr-only">
          {hintText}
        </p>
      )}
    </div>
  );
}
