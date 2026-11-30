import type { DatabaseSync } from "node:sqlite";
import type { ChatRequest } from "../../model/answer-chat-request.ts";
import type { SendOutcome } from "../../model/send-replay.ts";
import type { TokenUsage } from "../../model/token-usage.ts";
import { answeringModel } from "../answering-model.ts";
import {
  recordServerUsage,
  type ServerUsageSource,
} from "./server-usage-repository.ts";

/**
 * Records a server-side model call that answered (status 200) in the usage
 * log of the server. Failed calls are not recorded, as in the browser. Never
 * throws.
 */
export function recordAnsweredCall(
  db: DatabaseSync,
  call: {
    botId: string;
    source: ServerUsageSource;
    request: ChatRequest;
    outcome: SendOutcome;
  },
): void {
  try {
    if (call.outcome.status !== 200) return;
    const body = call.outcome.body as {
      usage?: TokenUsage;
      failover?: { toModel?: unknown };
    } | null;
    const toModel =
      typeof body?.failover?.toModel === "string"
        ? { toModel: body.failover.toModel }
        : undefined;
    recordServerUsage(db, {
      botId: call.botId,
      source: call.source,
      model: answeringModel(
        toModel,
        call.request.modelId,
        call.request.config?.model,
      ),
      usage: body?.usage,
    });
  } catch {
    // Recording must never break the model call.
  }
}
