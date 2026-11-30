import assert from "node:assert/strict";
import test from "node:test";
import type { MessageData } from "../../chat/ChatMessageItem.tsx";
import { mergeStaleThread } from "./conversations-stale-merge.ts";

const m = (
  id: number,
  role: "user" | "assistant",
  text: string,
): MessageData => ({ id, language: "en", role, text });

const idsAndText = (messages: MessageData[]) =>
  messages.map((x) => [x.id, x.text]);

test("server only: the server thread is kept as it is", () => {
  const server = [m(1, "user", "a"), m(2, "assistant", "b")];
  const result = mergeStaleThread(server, []);
  assert.deepEqual(result.messages, server);
  assert.equal(result.appended, 0);
});

test("local only: everything is re-appended from id 1", () => {
  const result = mergeStaleThread(
    [],
    [m(5, "user", "a"), m(6, "assistant", "b")],
  );
  assert.deepEqual(idsAndText(result.messages), [
    [1, "a"],
    [2, "b"],
  ]);
  assert.equal(result.appended, 2);
});

test("both: local messages the server lacks follow its max id", () => {
  const server = [
    m(1, "user", "a"),
    m(2, "assistant", "b"),
    m(9, "assistant", "routine"),
  ];
  const local = [
    m(1, "user", "a"),
    m(2, "assistant", "b"),
    m(3, "user", "mine"),
  ];
  const result = mergeStaleThread(server, local);
  assert.deepEqual(idsAndText(result.messages), [
    [1, "a"],
    [2, "b"],
    [9, "routine"],
    [10, "mine"],
  ]);
  assert.equal(result.appended, 1);
});

test("the same id with another text is a different message", () => {
  const result = mergeStaleThread(
    [m(1, "user", "server")],
    [m(1, "user", "mine")],
  );
  assert.deepEqual(idsAndText(result.messages), [
    [1, "server"],
    [2, "mine"],
  ]);
});

test("a message the server holds under another id is not duplicated", () => {
  const result = mergeStaleThread([m(7, "user", "a")], [m(1, "user", "a")]);
  assert.equal(result.messages.length, 1);
  assert.equal(result.appended, 0);
});

test("duplicates are matched once each, the extra one is kept", () => {
  const result = mergeStaleThread(
    [m(1, "user", "ok")],
    [m(1, "user", "ok"), m(2, "user", "ok")],
  );
  assert.deepEqual(
    result.messages.map((x) => x.id),
    [1, 2],
  );
  assert.equal(result.appended, 1);
});

test("re-appended messages keep their other fields and local order", () => {
  const withClient = { ...m(4, "user", "x"), clientId: "c1" };
  const result = mergeStaleThread(
    [m(3, "assistant", "s")],
    [withClient, m(5, "assistant", "y")],
  );
  assert.equal(result.messages[1]!.clientId, "c1");
  assert.deepEqual(
    result.messages.map((x) => x.id),
    [3, 4, 5],
  );
});
