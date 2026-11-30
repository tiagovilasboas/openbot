import type { MessageData } from "../../chat/ChatMessageItem.tsx";

export interface StaleMerge {
  /** The server's messages, then the local ones it lacks, renumbered. */
  messages: MessageData[];
  /** How many local messages were re-appended. */
  appended: number;
}

const sameText = (a: MessageData, b: MessageData) =>
  a.role === b.role && a.text === b.text;

/**
 * Resolves a refused (stale) write: "server wins, keep mine".
 *
 * A local message is one the server already has when, in this order:
 *  1. a server message has the same id, role and text; or
 *  2. a server message not matched yet has the same role and text (each
 *     server message is consumed once, so a repeated "ok" is kept as many
 *     times as it is repeated beyond what the server holds).
 * Every other local message is re-appended after the server's messages, in
 * its local order, with fresh ids continuing after the server's highest id.
 * The server's messages and ids are never changed.
 */
export function mergeStaleThread(
  server: readonly MessageData[],
  local: readonly MessageData[],
): StaleMerge {
  const taken = new Set<number>();
  const byId = new Map(server.map((message, index) => [message.id, index]));

  const matchedById = local.map((message) => {
    const index = byId.get(message.id);
    if (index === undefined || taken.has(index)) return false;
    if (!sameText(server[index], message)) return false;
    taken.add(index);
    return true;
  });

  const missing = local.filter((message, i) => {
    if (matchedById[i]) return false;
    const index = server.findIndex(
      (candidate, j) => !taken.has(j) && sameText(candidate, message),
    );
    if (index === -1) return true;
    taken.add(index);
    return false;
  });

  let nextId = server.reduce((max, m) => Math.max(max, m.id), 0);
  const appended = missing.map((message) => ({ ...message, id: ++nextId }));
  return { messages: [...server, ...appended], appended: appended.length };
}
