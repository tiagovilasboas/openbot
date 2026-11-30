import type { DatabaseSync } from "node:sqlite";
import { askBotOnServer } from "../../bots/server/ask-bot-on-server.ts";
import { readSettings } from "../../settings/server/settings-repository.ts";
import { listBots } from "../../bots/server/bots-repository.ts";
import { chainedPrompt } from "../routine-chain.ts";
import { withGoalContext } from "./routine-goal.ts";
import {
  failureReason,
  failureRule,
  isReportedFailure,
  routinePrompt,
} from "../silent-run.ts";
import {
  externalDataRule,
  wrapExternalText,
} from "../../untrusted-text/wrap-external-text.ts";
import type { RoutineRunner } from "./run-routines.ts";

/**
 * Runs a routine the way the chat would, on the server (see askBotOnServer).
 * A chained run also gets the previous routine's result, marked as data.
 */
export function createModelRoutineRunner(
  db: DatabaseSync,
  env: Readonly<Record<string, string | undefined>> = process.env,
  usageSource: "routine" | "automation" = "routine",
): RoutineRunner {
  return async (routine, previousOutput) => {
    const language = readSettings(db).language ?? "pt";
    const base = routinePrompt(
      chainedPrompt(
        routine.prompt,
        previousOutput ? wrapExternalText(previousOutput) : undefined,
        language,
      ),
      routine.silentWhenNothingNew,
      language,
    );
    const goal = routine.goalLinked
      ? listBots(db).find((bot) => bot.id === routine.botId)?.goal
      : undefined;
    const text = withGoalContext(base, goal, language);
    const result = await askBotOnServer(
      db,
      routine.botId,
      [{ role: "user", text }],
      env,
      (language) =>
        previousOutput
          ? `${externalDataRule(language)}\n\n${failureRule(language)}`
          : failureRule(language),
      usageSource,
    );
    // The bot said it could not do the job: a failed run that keeps its reason.
    if (result.kind === "replied" && isReportedFailure(result.text))
      return {
        kind: "failed",
        reason: failureReason(result.text, language),
        reported: true,
      };
    return result;
  };
}
