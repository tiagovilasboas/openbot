import { isRoutineThreadId } from "../routines/routine-thread-id.ts";

/** The part of a thread message the news check reads. */
export interface NewsMessage {
  id: number;
  role: "assistant" | "user";
  text: string;
}

export const PREVIEW_MAX = 120;

/** Markdown reduced to the words a person would read, on one line. */
export function plainPreview(text: string, max: number = PREVIEW_MAX): string {
  const plain = text
    .replace(/```[\s\S]*?```/g, " ")
    .replace(/!\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/^\s{0,3}(#{1,6}|>|[-*+]|\d+[.)])\s+/gm, "")
    .replace(/[*_~`]+/g, "")
    .replace(/\s+/g, " ")
    .trim();
  const chars = Array.from(plain);
  return chars.length <= max ? plain : `${chars.slice(0, max - 1).join("")}…`;
}

/** The newest assistant reply in `after` that `before` did not hold. */
export function newAssistantReply(
  before: readonly NewsMessage[],
  after: readonly NewsMessage[],
): NewsMessage | null {
  const known = new Set(before.map((message) => message.id));
  for (let i = after.length - 1; i >= 0; i--) {
    const message = after[i];
    if (known.has(message.id)) continue;
    if (message.role === "assistant" && message.text.trim() !== "") {
      return message;
    }
  }
  return null;
}

export interface RoutineNewsInput {
  /** The user opted in and the browser granted the permission. */
  allowed: boolean;
  /** The first load of this page is done; before it, nothing is news. */
  afterFirstLoad: boolean;
  botId: string;
  botName: string;
  threadId: string;
  before: readonly NewsMessage[];
  after: readonly NewsMessage[];
  /** What the user is looking at right now. */
  viewing: { botId: string; threadId: string; pageVisible: boolean };
}

export interface RoutineNotice {
  title: string;
  body: string;
  /** One per thread, so a newer reply replaces an older notification. */
  tag: string;
  botId: string;
  threadId: string;
}

/** The notification a mirrored thread earns, or null when it stays quiet. */
export function decideRoutineNotice(
  input: RoutineNewsInput,
): RoutineNotice | null {
  if (!input.allowed || !input.afterFirstLoad) return null;
  if (!isRoutineThreadId(input.threadId)) return null;
  const { viewing } = input;
  if (
    viewing.pageVisible &&
    viewing.botId === input.botId &&
    viewing.threadId === input.threadId
  ) {
    return null;
  }
  const reply = newAssistantReply(input.before, input.after);
  if (!reply) return null;
  const body = plainPreview(reply.text);
  if (body === "") return null;
  return {
    title: input.botName,
    body,
    tag: input.threadId,
    botId: input.botId,
    threadId: input.threadId,
  };
}
