// Who owns a channel's task, and who may change it. Pure: no storage, no model.
import type { CrewChannel } from "./crew-channel.ts";

/** The person (from the room) or a member bot (through the hand-off tool). */
export type OwnerActor = { kind: "user" } | { kind: "bot"; botId: string };

export type OwnerChangeProblem = "not_owner" | "not_member" | "already_owner";

export type OwnerChange =
  | { ok: true; channel: CrewChannel; from: string | null; to: string | null }
  | { ok: false; problem: OwnerChangeProblem };

export const MAX_HAND_OFF_REASON_LENGTH = 200;

/**
 * A saved edit keeps the stored owner, whatever the edit carries, and loses
 * it only when that member left the channel.
 */
export function keepStoredOwner(
  next: CrewChannel,
  stored: CrewChannel | null,
): CrewChannel {
  const { ownerBotId: _sent, ...rest } = next;
  const owner = stored?.ownerBotId;
  return owner && next.memberBotIds.includes(owner)
    ? { ...rest, ownerBotId: owner }
    : rest;
}

/**
 * Applies one owner change. The person may name any member or none; a bot
 * may only hand over a task it owns, to another member.
 */
export function changeOwner(
  channel: CrewChannel,
  actor: OwnerActor,
  target: string | null,
): OwnerChange {
  const from = channel.ownerBotId ?? null;
  if (actor.kind === "bot") {
    if (from === null || from !== actor.botId) {
      return { ok: false, problem: "not_owner" };
    }
    if (target === null) return { ok: false, problem: "not_member" };
  }
  if (target !== null && !channel.memberBotIds.includes(target)) {
    return { ok: false, problem: "not_member" };
  }
  if (target === from) return { ok: false, problem: "already_owner" };
  const { ownerBotId: _previous, ...rest } = channel;
  return {
    ok: true,
    channel: target === null ? rest : { ...rest, ownerBotId: target },
    from,
    to: target,
  };
}
