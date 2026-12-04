"use client";

import type { ChatLanguage } from "@/features/chat/respond-to-message.ts";
import { FormField, FIELD_CLASS } from "@/shared/ui/FormField.tsx";
import { BotAvatar } from "./BotAvatar.tsx";
import { BotAvatarPickers } from "./BotAvatarPickers.tsx";
import {
  BOT_NAME_MAX_LENGTH,
  type AvatarColor,
  type AvatarShape,
} from "./bot-types.ts";
import { getBotsCopy } from "./bots-copy.ts";

interface BotEditIdentityProps {
  name: string;
  title: string;
  avatarShape: AvatarShape;
  avatarColor: AvatarColor;
  language: ChatLanguage;
  onName: (value: string) => void;
  onTitle: (value: string) => void;
  onShape: (shape: AvatarShape) => void;
  onColor: (color: AvatarColor) => void;
}

/** Who the bot is: the live avatar beside name, specialty, shape and color. */
export function BotEditIdentity({
  name,
  title,
  avatarShape,
  avatarColor,
  language,
  onName,
  onTitle,
  onShape,
  onColor,
}: BotEditIdentityProps) {
  const copy = getBotsCopy(language);
  return (
    <div className="flex items-center gap-3 md:gap-4">
      <span className="size-12 shrink-0 md:size-16" aria-hidden="true">
        <BotAvatar shape={avatarShape} color={avatarColor} size="100%" />
      </span>
      <div className="grid min-w-0 flex-1 grid-cols-1 gap-x-3 gap-y-1.5 min-[360px]:grid-cols-2">
        <FormField label={copy.nameLabel}>
          {(control) => (
            <input
              {...control}
              value={name}
              onChange={(e) => onName(e.target.value)}
              placeholder={copy.namePlaceholder}
              autoComplete="off"
              maxLength={BOT_NAME_MAX_LENGTH}
              className={FIELD_CLASS}
            />
          )}
        </FormField>
        <FormField label={copy.roleLabel}>
          {(control) => (
            <input
              {...control}
              value={title}
              onChange={(e) => onTitle(e.target.value)}
              placeholder={copy.rolePlaceholder}
              autoComplete="off"
              className={FIELD_CLASS}
            />
          )}
        </FormField>
        <BotAvatarPickers
          avatarShape={avatarShape}
          avatarColor={avatarColor}
          language={language}
          onSelectShape={onShape}
          onSelectColor={onColor}
        />
      </div>
    </div>
  );
}
