import type { DatabaseSync } from "node:sqlite";
import { ensureBotsSchema } from "../../bots/server/bots-schema.ts";
import { ensureRoutinesSchema } from "../../routines/server/routines-schema.ts";
import type { RoutineNotice } from "../routine-news.ts";
import { ensurePushSchema } from "./push-subscriptions-repository.ts";
import { newsAfter } from "./routine-news-feed.ts";

/**
 * The notices a subscriber has not seen, oldest first, and the cursor moved
 * past them in the same transaction. Null for an unknown endpoint.
 */
export function takeRoutineNews(
  db: DatabaseSync,
  endpoint: string,
  limit = 5,
  now: number = Date.now(),
): { notices: RoutineNotice[] } | null {
  // Migrations open their own transactions, so they run before this one.
  ensurePushSchema(db);
  ensureRoutinesSchema(db);
  ensureBotsSchema(db);
  db.exec("BEGIN IMMEDIATE");
  try {
    const row = db
      .prepare("SELECT cursor FROM push_subscriptions WHERE endpoint = ?")
      .get(endpoint) as { cursor: number } | undefined;
    if (!row) {
      db.exec("COMMIT");
      return null;
    }
    const { cursor, notices } = newsAfter(db, row.cursor, limit, now);
    if (cursor !== row.cursor) {
      db.prepare(
        "UPDATE push_subscriptions SET cursor = ? WHERE endpoint = ?",
      ).run(cursor, endpoint);
    }
    db.exec("COMMIT");
    return { notices };
  } catch (error) {
    db.exec("ROLLBACK");
    throw error;
  }
}
