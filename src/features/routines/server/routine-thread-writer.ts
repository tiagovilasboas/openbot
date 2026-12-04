import type { DatabaseSync } from "node:sqlite";
import { appendToThread } from "../../conversations/server/conversations-repository.ts";
import { ensureThreadIndexEntry } from "../../conversations/server/thread-index-repository.ts";
import { readSettings } from "../../settings/server/settings-repository.ts";
import { routineThreadId } from "../routine-thread-id.ts";
import type { RunEnd } from "./routine-runs-repository.ts";
import type { StoredRoutine } from "./routines-repository.ts";

/** Where a finished run's reply goes; the scheduler does not know how. */
export type RoutineThreadPort = (
  routine: StoredRoutine,
  output: string,
) => void;

/** Writes the reply into the routine's thread and lists the thread. */
export function writeToThreadOf(db: DatabaseSync): RoutineThreadPort {
  return (routine, output) => {
    const threadId = routineThreadId(routine.id);
    // The same language the server-side runner answers in.
    const language = readSettings(db).language ?? "pt";
    const appended = appendToThread(db, routine.botId, threadId, {
      language,
      role: "assistant",
      text: output,
    });
    if (!appended.ok) throw new Error(appended.error);
    const listed = ensureThreadIndexEntry(db, routine.botId, {
      id: threadId,
      title: routine.title,
    });
    if (!listed.ok) throw new Error(listed.error);
  };
}

/** Calls `announce` after each reply the port wrote; a failed write stays quiet. */
export function announceAfterWrite(
  port: RoutineThreadPort,
  announce: () => void,
): RoutineThreadPort {
  return (routine, output) => {
    port(routine, output);
    announce();
  };
}

/**
 * Puts a run that reported something into its thread. A thread that cannot be
 * written is logged and skipped: the run itself is already recorded.
 */
export function deliverRunToThread(
  port: RoutineThreadPort,
  routine: StoredRoutine,
  end: RunEnd,
): void {
  if (!routine.runInThread) return;
  if (end.status === "failed" && !end.reported) return;
  if (end.status === "succeeded" && end.nothingNew) return;
  const output = (end.status === "failed" ? end.reason : end.output).trim();
  if (!output) return;
  try {
    port(routine, output);
  } catch (error) {
    console.error(
      "routine thread write failed:",
      error instanceof Error ? error.message : "unknown",
    );
  }
}
