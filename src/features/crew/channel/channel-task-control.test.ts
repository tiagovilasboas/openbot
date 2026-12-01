import assert from "node:assert/strict";
import { test } from "node:test";
import type { CrewChannel } from "./crew-channel.ts";
import {
  controlTask,
  keepStoredPause,
  parseTaskAction,
} from "./channel-task-control.ts";

const base: CrewChannel = {
  id: "c1",
  name: "Launch",
  memberBotIds: ["a", "b"],
  leaderBotId: "a",
  instructions: "",
};

test("only the known actions parse", () => {
  assert.equal(parseTaskAction("pause"), "pause");
  assert.equal(parseTaskAction("complete"), "complete");
  assert.equal(parseTaskAction("delete"), null);
  assert.equal(parseTaskAction(undefined), null);
});

test("pause and resume toggle, and refuse a repeat", () => {
  const paused = controlTask(base, "pause");
  assert.ok(paused.ok && paused.channel.paused === true);
  assert.deepEqual(controlTask(paused.ok ? paused.channel : base, "pause"), {
    ok: false,
    problem: "already_paused",
  });
  assert.deepEqual(controlTask(base, "resume"), {
    ok: false,
    problem: "not_paused",
  });
  const resumed = controlTask(paused.ok ? paused.channel : base, "resume");
  assert.ok(resumed.ok && !("paused" in resumed.channel));
});

test("complete needs an owner and clears the owner and the pause", () => {
  assert.deepEqual(controlTask(base, "complete"), {
    ok: false,
    problem: "no_task",
  });
  const done = controlTask(
    { ...base, ownerBotId: "b", paused: true },
    "complete",
  );
  assert.ok(done.ok);
  assert.deepEqual(done.ok && done.channel, base);
});

test("a saved edit keeps the stored pause", () => {
  assert.equal(keepStoredPause(base, { ...base, paused: true }).paused, true);
  assert.equal(
    "paused" in keepStoredPause({ ...base, paused: true }, base),
    false,
  );
});
