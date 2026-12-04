"use client";

import type { ReactNode } from "react";
import type { Language } from "../language/language.ts";
import type { chatCopy } from "@/features/chat/chat-copy.ts";
import type { ChatLanguage } from "@/features/chat/respond-to-message.ts";
import {
  ConnectWithProvider,
  useConnectInPlace,
} from "@/features/connections/index.ts";
import { useSavedKeys } from "@/features/key-vault/use-saved-keys.ts";
import { describeOpenRouterAccess } from "./openrouter-access.ts";
import { getSettingsCopy } from "./settings-copy.ts";

interface OpenRouterAccessProps {
  language: ChatLanguage;
  content: (typeof chatCopy)[Language];
  /** One-line facts (model count, catalog link) shown beside the status. */
  summary?: ReactNode;
}

/** How the OpenRouter preset gets its key: already connected, or connect / paste one. */
export function OpenRouterAccess({
  language,
  content,
  summary,
}: OpenRouterAccessProps) {
  const s = getSettingsCopy(language);
  const { keys } = useSavedKeys();
  const connectsInPlace = useConnectInPlace("router");

  if (describeOpenRouterAccess(Boolean(keys.router)) === "connected") {
    return (
      <div className="flex flex-wrap items-center gap-x-2 text-xs md:text-[13px]">
        <p role="status" className="font-medium text-success">
          {s.openRouterConnected}
        </p>
        {summary && (
          <span aria-hidden="true" className="text-subtle">
            ·
          </span>
        )}
        {summary}
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-1.5">
      <ConnectWithProvider id="router" name="OpenRouter" language={language} />
      {/* The connect button creates the key; the manual route needs the hint. */}
      {!connectsInPlace && (
        <p className="text-xs text-subtle md:text-[13px]">
          {content.presetOpenRouterHint}{" "}
          <a
            href="https://openrouter.ai/keys"
            target="_blank"
            rel="noreferrer"
            className="text-foreground underline underline-offset-2"
          >
            {s.getKey}
          </a>
        </p>
      )}
      {summary && (
        <div className="flex flex-wrap items-center gap-x-2 text-xs md:text-[13px]">
          {summary}
        </div>
      )}
    </div>
  );
}
