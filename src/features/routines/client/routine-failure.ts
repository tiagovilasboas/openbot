import type { SavedRoutine } from "./routines-api.ts";

/** Whether the row should warn that the routine's last run failed. */
export function showsLastRunFailed(
  routine: Pick<SavedRoutine, "lastRunStatus" | "lastRunAt">,
): boolean {
  return routine.lastRunStatus === "failed" && routine.lastRunAt !== null;
}
