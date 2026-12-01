// Pause, resume and complete the channel's task. Pure: no storage, no model.
import type { CrewChannel } from "./crew-channel.ts";

export const TASK_ACTIONS = ["pause", "resume", "complete"] as const;
export type TaskAction = (typeof TASK_ACTIONS)[number];

export type TaskControlProblem = "no_task" | "already_paused" | "not_paused";

export type TaskControl =
  | { ok: true; channel: CrewChannel }
  | { ok: false; problem: TaskControlProblem };

/** Narrows an untrusted value to a task action; null for anything else. */
export function parseTaskAction(value: unknown): TaskAction | null {
  return TASK_ACTIONS.find((action) => action === value) ?? null;
}

/**
 * A saved edit keeps the stored pause, whatever the edit carries: the pause
 * changes only through its own path.
 */
export function keepStoredPause(
  next: CrewChannel,
  stored: CrewChannel | null,
): CrewChannel {
  const { paused: _sent, ...rest } = next;
  return stored?.paused ? { ...rest, paused: true } : rest;
}

/**
 * Applies one task control. Pause stops the members answering by themselves,
 * resume lets them answer again, and complete needs an owned task: it clears
 * the owner and any pause, so the room goes back to idle.
 */
export function controlTask(
  channel: CrewChannel,
  action: TaskAction,
): TaskControl {
  const { paused: _paused, ...unpaused } = channel;
  if (action === "pause") {
    if (channel.paused) return { ok: false, problem: "already_paused" };
    return { ok: true, channel: { ...channel, paused: true } };
  }
  if (action === "resume") {
    if (!channel.paused) return { ok: false, problem: "not_paused" };
    return { ok: true, channel: unpaused };
  }
  if (!channel.ownerBotId) return { ok: false, problem: "no_task" };
  const { ownerBotId: _owner, ...idle } = unpaused;
  return { ok: true, channel: idle };
}
