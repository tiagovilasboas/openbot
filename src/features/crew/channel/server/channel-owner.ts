import type { DatabaseSync } from "node:sqlite";
import { listBots } from "../../../bots/server/bots-repository.ts";
import { readSettings } from "../../../settings/server/settings-repository.ts";
import type { ChannelMessage } from "../channel-message.ts";
import { changeOwner, type OwnerActor } from "../channel-ownership.ts";
import type { CrewChannel } from "../crew-channel.ts";
import { appendMessage } from "./channel-messages-repository.ts";
import { getChannel, saveChannel } from "./channels-repository.ts";
import { OWNER_COPY } from "./owner-copy.ts";

export type OwnerChangeError =
  "channel_missing" | "not_owner" | "not_member" | "already_owner";

export type AppliedOwnerChange =
  | { ok: true; channel: CrewChannel; message: ChannelMessage }
  | { ok: false; error: OwnerChangeError };

/**
 * Changes the channel's owner under the ownership rules, saves it with the
 * channel and writes the change into the timeline. The only writer of the
 * owner after creation, for the person and for the hand-off tool alike.
 */
export function applyOwnerChange(
  db: DatabaseSync,
  input: {
    channelId: string;
    actor: OwnerActor;
    target: string | null;
    reason?: string;
    now: number;
  },
): AppliedOwnerChange {
  const channel = getChannel(db, input.channelId);
  if (!channel) return { ok: false, error: "channel_missing" };
  const change = changeOwner(channel, input.actor, input.target);
  if (!change.ok) return { ok: false, error: change.problem };
  const saved = saveChannel(db, change.channel, input.now);
  const names = new Map(listBots(db).map((bot) => [bot.id, bot.name]));
  const nameOf = (id: string | null) => (id && names.get(id)) || id || "";
  const copy = OWNER_COPY[readSettings(db).language ?? "pt"];
  let text: string;
  if (input.actor.kind === "bot") {
    text = copy.passed(
      nameOf(change.from),
      nameOf(change.to),
      input.reason?.trim() || "-",
    );
  } else {
    text = change.to ? copy.userSet(nameOf(change.to)) : copy.userCleared;
  }
  const message = appendMessage(
    db,
    saved.id,
    { kind: "system", ownerBotId: change.to },
    text,
    input.now,
  );
  return { ok: true, channel: saved, message };
}
