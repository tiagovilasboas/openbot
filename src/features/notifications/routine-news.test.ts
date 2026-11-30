import assert from "node:assert/strict";
import test from "node:test";
import {
  decideRoutineNotice,
  newAssistantReply,
  plainPreview,
  type NewsMessage,
  type RoutineNewsInput,
} from "./routine-news.ts";

const reply = (id: number, text = "Rain tomorrow"): NewsMessage => ({
  id,
  role: "assistant",
  text,
});

function input(overrides: Partial<RoutineNewsInput> = {}): RoutineNewsInput {
  return {
    allowed: true,
    afterFirstLoad: true,
    botId: "b1",
    botName: "Weather Bot",
    threadId: "routine-r1",
    before: [reply(1, "Sunny")],
    after: [reply(1, "Sunny"), reply(2)],
    viewing: { botId: "b2", threadId: "main", pageVisible: true },
    ...overrides,
  };
}

test("plainPreview strips markdown to one line", () => {
  assert.equal(
    plainPreview("## Title\n\n**Bold** and [a link](https://x.io) `code`"),
    "Title Bold and a link code",
  );
  assert.equal(plainPreview("- one\n- two\n1. three"), "one two three");
  assert.equal(
    plainPreview("before ```js\nsecret()\n``` after"),
    "before after",
  );
  assert.equal(plainPreview("![alt](http://x/y.png) done"), "alt done");
});

test("plainPreview caps the text with an ellipsis", () => {
  const long = "a".repeat(300);
  const preview = plainPreview(long);
  assert.equal(Array.from(preview).length, 120);
  assert.ok(preview.endsWith("…"));
  assert.equal(plainPreview("short"), "short");
});

test("newAssistantReply finds only replies the thread did not hold", () => {
  assert.equal(newAssistantReply([reply(1)], [reply(1)]), null);
  assert.equal(newAssistantReply([reply(1)], [reply(1), reply(2)])?.id, 2);
  const user: NewsMessage = { id: 3, role: "user", text: "hi" };
  assert.equal(newAssistantReply([reply(1)], [reply(1), user]), null);
  assert.equal(newAssistantReply([], [reply(1, "   ")]), null);
});

test("a new routine reply out of view notifies with the bot name and a tag", () => {
  assert.deepEqual(decideRoutineNotice(input()), {
    title: "Weather Bot",
    body: "Rain tomorrow",
    tag: "routine-r1",
    botId: "b1",
    threadId: "routine-r1",
  });
});

test("it stays quiet when the setting or permission is off", () => {
  assert.equal(decideRoutineNotice(input({ allowed: false })), null);
});

test("it stays quiet during the first load of the page", () => {
  assert.equal(decideRoutineNotice(input({ afterFirstLoad: false })), null);
});

test("it stays quiet for threads that are not a routine's", () => {
  assert.equal(decideRoutineNotice(input({ threadId: "main" })), null);
});

test("it stays quiet for the thread being looked at", () => {
  const viewing = { botId: "b1", threadId: "routine-r1", pageVisible: true };
  assert.equal(decideRoutineNotice(input({ viewing })), null);
});

test("it notifies for the open thread when the page is hidden", () => {
  const viewing = { botId: "b1", threadId: "routine-r1", pageVisible: false };
  assert.equal(decideRoutineNotice(input({ viewing }))?.tag, "routine-r1");
});

test("it stays quiet when nothing new arrived (a silent run writes nothing)", () => {
  assert.equal(
    decideRoutineNotice(input({ after: [reply(1, "Sunny")] })),
    null,
  );
});

test("a reported failure written to the thread is news too", () => {
  const failure = reply(2, "The run failed: the site was down");
  const notice = decideRoutineNotice(
    input({ after: [reply(1, "Sunny"), failure] }),
  );
  assert.equal(notice?.body, "The run failed: the site was down");
});

test("only the newest reply is shown when several arrived", () => {
  const notice = decideRoutineNotice(
    input({ after: [reply(1, "Sunny"), reply(2, "one"), reply(3, "two")] }),
  );
  assert.equal(notice?.body, "two");
});
