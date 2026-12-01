import type { DatabaseSync } from "node:sqlite";
import type { ChannelMessage } from "../channel-message.ts";
import { controlTask, type TaskAction } from "../channel-task-control.ts";
import type { CrewChannel } from "../crew-channel.ts";
import { readSettings } from "../../../settings/server/settings-repository.ts";
import { cancelApprovals } from "./channel-approvals-repository.ts";
import {
  appendMessage,
  stopRunningTurns,
} from "./channel-messages-repository.ts";
import { getChannel, saveChannel } from "./channels-repository.ts";
import { OWNER_COPY } from "./owner-copy.ts";

export type TaskControlError =
  "channel_missing" | "no_task" | "already_paused" | "not_paused";

export type AppliedTaskControl =
  | { ok: true; channel: CrewChannel; message: ChannelMessage }
  | { ok: false; error: TaskControlError };

/**
 * Pauses, resumes or completes the channel's task, saves it with the channel
 * and writes a short note into the timeline. Pause and complete also stop
 * the turn still running, so no member answers after them.
 */
export function applyTaskControl(
  db: DatabaseSync,
  input: { channelId: string; action: TaskAction; now: number },
): AppliedTaskControl {
  const channel = getChannel(db, input.channelId);
  if (!channel) return { ok: false, error: "channel_missing" };
  const change = controlTask(channel, input.action);
  if (!change.ok) return { ok: false, error: change.problem };
  const saved = saveChannel(db, change.channel, input.now);
  if (input.action !== "resume") {
    stopRunningTurns(db, saved.id, input.now);
    cancelApprovals(db, saved.id);
  }
  const copy = OWNER_COPY[readSettings(db).language ?? "pt"];
  const text = {
    pause: copy.paused,
    resume: copy.resumed,
    complete: copy.completed,
  }[input.action];
  // The line carries the owner the room has now, so the bar reads it back.
  const message = appendMessage(
    db,
    saved.id,
    { kind: "system", ownerBotId: saved.ownerBotId ?? null },
    text,
    input.now,
  );
  return { ok: true, channel: saved, message };
}
