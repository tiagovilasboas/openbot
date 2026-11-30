"use client";

import { useState } from "react";
import type { BotProfile } from "@/features/bots/bot-types.ts";
import type { Language } from "@/features/language/language.ts";
import { FIELD_CLASS } from "@/shared/ui/FormField.tsx";
import type { CrewChannel } from "../crew-channel.ts";
import { putChannelOwner } from "./channels-api.ts";
import { channelErrorText, getChannelsCopy } from "./channels-copy.ts";

interface ChannelOwnerBarProps {
  channel: CrewChannel;
  bots: BotProfile[];
  language: Language;
  /** Who owns the task now, as the room reads it. */
  ownerId: string | null;
  /** Called after the server saved the change, to reload the timeline. */
  onChanged: () => void;
}

/** The room's owner selector: the person names the member that owns the task. */
export function ChannelOwnerBar({
  channel,
  bots,
  language,
  ownerId,
  onChanged,
}: ChannelOwnerBarProps) {
  const copy = getChannelsCopy(language);
  const [error, setError] = useState<string | null>(null);
  const members = bots.filter((bot) => channel.memberBotIds.includes(bot.id));

  async function choose(value: string) {
    const result = await putChannelOwner(channel.id, value || null);
    setError(result.ok ? null : result.error);
    if (result.ok) onChanged();
  }

  return (
    <div className="flex flex-col gap-1">
      <label className="flex items-center gap-2 text-xs md:text-[13px] text-muted">
        {copy.ownerLabel}
        <select
          value={ownerId ?? ""}
          onChange={(e) => void choose(e.target.value)}
          className={`${FIELD_CLASS} max-w-48`}
        >
          <option value="">{copy.ownerNone}</option>
          {members.map((bot) => (
            <option key={bot.id} value={bot.id}>
              {bot.name}
            </option>
          ))}
        </select>
      </label>
      {error && (
        <p role="alert" className="text-xs md:text-[13px] text-danger">
          {channelErrorText(copy, error)}
        </p>
      )}
    </div>
  );
}
