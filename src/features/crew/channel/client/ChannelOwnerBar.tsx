"use client";

import { useState } from "react";
import type { BotProfile } from "@/features/bots/bot-types.ts";
import type { Language } from "@/features/language/language.ts";
import { FIELD_CLASS } from "@/shared/ui/FormField.tsx";
import type { TaskAction } from "../channel-task-control.ts";
import type { CrewChannel } from "../crew-channel.ts";
import { putChannelOwner, putChannelTask } from "./channels-api.ts";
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

const BUTTON =
  "min-h-9 rounded-full px-3 text-xs font-medium md:text-[13px] text-muted hover:text-foreground transition-colors active:scale-[0.97]";

/**
 * The room's task bar: the person names the member that owns the task, and
 * pauses, resumes or completes it.
 */
export function ChannelOwnerBar({
  channel,
  bots,
  language,
  ownerId,
  onChanged,
}: ChannelOwnerBarProps) {
  const copy = getChannelsCopy(language);
  const [error, setError] = useState<string | null>(null);
  const [paused, setPaused] = useState(channel.paused === true);
  const members = bots.filter((bot) => channel.memberBotIds.includes(bot.id));

  async function choose(value: string) {
    const result = await putChannelOwner(channel.id, value || null);
    setError(result.ok ? null : result.error);
    if (result.ok) onChanged();
  }

  async function control(action: TaskAction) {
    const result = await putChannelTask(channel.id, action);
    setError(result.ok ? null : result.error);
    if (!result.ok) return;
    setPaused(result.value?.paused === true);
    onChanged();
  }

  return (
    <div className="flex flex-col gap-1">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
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
        {paused && (
          <span role="status" className="text-xs md:text-[13px] text-muted">
            {copy.taskPausedNote}
          </span>
        )}
        <button
          type="button"
          onClick={() => void control(paused ? "resume" : "pause")}
          aria-label={paused ? copy.taskResume : copy.taskPause}
          className={BUTTON}
        >
          {paused ? copy.taskResume : copy.taskPause}
        </button>
        {ownerId && (
          <button
            type="button"
            onClick={() => void control("complete")}
            aria-label={copy.taskComplete}
            className={BUTTON}
          >
            {copy.taskComplete}
          </button>
        )}
      </div>
      {error && (
        <p role="alert" className="text-xs md:text-[13px] text-danger">
          {channelErrorText(copy, error)}
        </p>
      )}
    </div>
  );
}
