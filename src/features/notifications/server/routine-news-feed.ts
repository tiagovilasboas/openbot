import type { DatabaseSync } from "node:sqlite";
import { listBots } from "../../bots/server/bots-repository.ts";
import { routineThreadId } from "../../routines/routine-thread-id.ts";
import { STALE_RUN_MS } from "../../routines/server/routine-runs-repository.ts";
import { getRoutine } from "../../routines/server/routines-repository.ts";
import { ensureRoutinesSchema } from "../../routines/server/routines-schema.ts";
import { plainPreview, type RoutineNotice } from "../routine-news.ts";

const FALLBACK_TITLE = "Open Bot";
const PAGE = 50;

type RunRow = { id: number; routine_id: string; output: string };

/**
 * The highest run id that is safe to move past: below any run still in
 * flight, so a run that finishes late is not skipped. A run "running" longer
 * than STALE_RUN_MS is lost and does not hold the cursor back. 0 when none.
 */
export function newsCeiling(db: DatabaseSync, now: number): number {
  ensureRoutinesSchema(db);
  const row = db
    .prepare(
      "SELECT MAX(id) AS top FROM routine_runs WHERE id < COALESCE((SELECT MIN(id) FROM routine_runs WHERE status = 'running' AND started_at > ?), 9007199254740991)",
    )
    .get(now - STALE_RUN_MS) as { top: number | null };
  return row.top ?? 0;
}

/**
 * Notices for runs after run id `since`, oldest first. Same conditions as
 * `deliverRunToThread`, except that failures are skipped: whether a failure
 * was "reported" is not stored. The cursor is the highest run id examined.
 */
export function newsAfter(
  db: DatabaseSync,
  since: number,
  limit = 5,
  now: number = Date.now(),
): { cursor: number; notices: RoutineNotice[] } {
  const top = newsCeiling(db, now);
  const names = new Map(listBots(db).map((bot) => [bot.id, bot.name]));
  const query = db.prepare(
    "SELECT id, routine_id, output FROM routine_runs WHERE id > ? AND id <= ? AND status = 'succeeded' AND nothing_new = 0 AND output IS NOT NULL AND TRIM(output) != '' ORDER BY id LIMIT ?",
  );
  const notices: RoutineNotice[] = [];
  let cursor = since;
  let last = since;
  while (notices.length < limit) {
    const rows = query.all(last, top, PAGE) as RunRow[];
    if (rows.length === 0) {
      cursor = Math.max(since, top);
      break;
    }
    for (const row of rows) {
      last = row.id;
      cursor = row.id;
      const routine = getRoutine(db, row.routine_id);
      if (!routine?.runInThread) continue;
      const threadId = routineThreadId(routine.id);
      notices.push({
        title: names.get(routine.botId) || FALLBACK_TITLE,
        body: plainPreview(row.output),
        tag: threadId,
        botId: routine.botId,
        threadId,
      });
      if (notices.length >= limit) break;
    }
  }
  return { cursor, notices };
}

/**
 * Like `newsAfter`, but a first call (`since` null or 0) returns only the
 * current cursor and never history.
 */
export function routineNewsSince(
  db: DatabaseSync,
  since: number | null,
  limit = 5,
  now: number = Date.now(),
): { cursor: number; notices: RoutineNotice[] } {
  if (!since) return { cursor: newsCeiling(db, now), notices: [] };
  return newsAfter(db, since, limit, now);
}
