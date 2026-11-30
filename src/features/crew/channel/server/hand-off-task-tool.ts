import type { DatabaseSync } from "node:sqlite";
import { findTargetBot } from "../../../bot-messages/server/message-bot-tool.ts";
import { listBots } from "../../../bots/server/bots-repository.ts";
import type {
  ParsedArgs,
  ToolDefinition,
} from "../../../tools/tool-definition.ts";
import type { ToolRegistry } from "../../../tools/tool-registry.ts";
import { MAX_HAND_OFF_REASON_LENGTH } from "../channel-ownership.ts";
import { applyOwnerChange, type OwnerChangeError } from "./channel-owner.ts";
import { getChannel } from "./channels-repository.ts";

export const HAND_OFF_TASK = "hand_off_task";

type Args = { target: string; reason: string };

export function parseHandOffArgs(raw: unknown): ParsedArgs<Args> {
  if (typeof raw !== "object" || raw === null || Array.isArray(raw)) {
    return { ok: false };
  }
  const v = raw as Record<string, unknown>;
  if (typeof v.target !== "string" || typeof v.reason !== "string") {
    return { ok: false };
  }
  const target = v.target.trim();
  const reason = v.reason.trim();
  if (!target || target.length > 120) return { ok: false };
  if (!reason || reason.length > MAX_HAND_OFF_REASON_LENGTH) {
    return { ok: false };
  }
  return { ok: true, args: { target, reason } };
}

const ERRORS: Record<OwnerChangeError, string> = {
  channel_missing: "This channel no longer exists.",
  not_owner:
    "Refused: only the current task owner can hand the task off, and you are not the owner.",
  not_member: "Refused: the target bot is not a member of this channel.",
  already_owner: "The target bot already owns the task.",
};

/** The registry of a group turn: the base tools plus this channel's hand-off. */
export function withHandOffTool(
  base: ToolRegistry,
  db: DatabaseSync,
  channelId: string,
  clock?: () => number,
): ToolRegistry {
  const tool = createHandOffTaskTool(db, channelId, clock);
  return new Map(base).set(tool.name, tool as ToolDefinition<unknown>);
}

/**
 * Lets the channel's task owner hand the task to another member. Bound to
 * one channel by the server; the caller is `ctx.botId`, so a model cannot
 * name another sender, and the ownership rules refuse every non-owner.
 */
export function createHandOffTaskTool(
  db: DatabaseSync,
  channelId: string,
  clock: () => number = Date.now,
): ToolDefinition<Args> {
  return {
    name: HAND_OFF_TASK,
    description:
      "Hand this group's task to another member of the group, by its id or name, with a short reason. Only the current task owner can do it.",
    parameters: {
      type: "object",
      properties: {
        target: { type: "string", description: "Id or name of the member" },
        reason: {
          type: "string",
          description: "Why the task goes to this member, in a few words",
          maxLength: MAX_HAND_OFF_REASON_LENGTH,
        },
      },
      required: ["target", "reason"],
      additionalProperties: false,
    },
    policy: "auto",
    allowAlways: false,
    timeoutMs: 5_000,
    maxResultChars: 300,
    parseArgs: parseHandOffArgs,
    async run(args, ctx) {
      if (ctx.signal.aborted) return { ok: false, code: "aborted" };
      const channel = getChannel(db, channelId);
      if (!channel) return { ok: false, code: ERRORS.channel_missing };
      const members = listBots(db).filter((bot) =>
        channel.memberBotIds.includes(bot.id),
      );
      const target = findTargetBot(members, args.target);
      if (!target) return { ok: false, code: ERRORS.not_member };
      const done = applyOwnerChange(db, {
        channelId,
        actor: { kind: "bot", botId: ctx.botId },
        target: target.id,
        reason: args.reason,
        now: clock(),
      });
      if (!done.ok) return { ok: false, code: ERRORS[done.error] };
      return {
        ok: true,
        text: `The task now belongs to "${target.name}".`,
        preview: done.message.text,
      };
    },
  };
}
