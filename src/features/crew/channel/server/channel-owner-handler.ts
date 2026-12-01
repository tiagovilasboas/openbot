import type { DatabaseSync } from "node:sqlite";
import { parseTaskAction } from "../channel-task-control.ts";
import { isChannelId } from "../crew-channel.ts";
import { applyOwnerChange } from "./channel-owner.ts";
import { applyTaskControl } from "./channel-task-control.ts";
import { channelJson, readJsonBody } from "./channels-handler.ts";

const STATUS = {
  channel_missing: 404,
  not_owner: 403,
  not_member: 400,
  already_owner: 409,
  no_task: 409,
  already_paused: 409,
  not_paused: 409,
} as const;

/**
 * PUT /api/crew/channels/owner {channelId, action, ownerBotId?}: the person
 * controls the channel's task. `reassign` (the default) names a member as the
 * owner, or null for none; `pause`, `resume` and `complete` act on the task.
 * Any other action is refused.
 */
export async function handleSetChannelOwner(
  request: Request,
  db: DatabaseSync,
  now: () => number = Date.now,
): Promise<Response> {
  const body = await readJsonBody(request, "PUT", "/api/crew/channels/owner");
  if (body === undefined) {
    return channelJson({ error: "payload_too_large" }, 413);
  }
  if (typeof body !== "object" || body === null || Array.isArray(body)) {
    return channelJson({ error: "invalid_body" }, 400);
  }
  const { channelId, ownerBotId, action } = body as Record<string, unknown>;
  if (!isChannelId(channelId)) return channelJson({ error: "invalid_id" }, 400);
  if (action !== undefined && action !== "reassign") {
    const task = parseTaskAction(action);
    if (!task) return channelJson({ error: "invalid_action" }, 400);
    const done = applyTaskControl(db, { channelId, action: task, now: now() });
    if (!done.ok) return channelJson({ error: done.error }, STATUS[done.error]);
    return channelJson({ channel: done.channel, message: done.message });
  }
  if (ownerBotId !== null && !isChannelId(ownerBotId)) {
    return channelJson({ error: "invalid_id" }, 400);
  }
  const done = applyOwnerChange(db, {
    channelId,
    actor: { kind: "user" },
    target: ownerBotId,
    now: now(),
  });
  if (!done.ok) return channelJson({ error: done.error }, STATUS[done.error]);
  return channelJson({ channel: done.channel, message: done.message });
}
