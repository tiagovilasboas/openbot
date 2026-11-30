import assert from "node:assert/strict";
import { test } from "node:test";
import { changeOwner, keepStoredOwner } from "./channel-ownership.ts";
import { checkCrewChannel, type CrewChannel } from "./crew-channel.ts";

const channel: CrewChannel = {
  id: "c1",
  name: "Launch",
  memberBotIds: ["a", "b", "c"],
  leaderBotId: "a",
  instructions: "",
  ownerBotId: "a",
};

test("the person names any member, or none", () => {
  const set = changeOwner(channel, { kind: "user" }, "b");
  assert.ok(set.ok);
  assert.equal(set.channel.ownerBotId, "b");
  const cleared = changeOwner(channel, { kind: "user" }, null);
  assert.ok(cleared.ok);
  assert.equal("ownerBotId" in cleared.channel, false);
});

test("the owner hands the task to another member", () => {
  const done = changeOwner(channel, { kind: "bot", botId: "a" }, "c");
  assert.ok(done.ok);
  assert.equal(done.channel.ownerBotId, "c");
  assert.equal(done.from, "a");
});

test("a bot that is not the owner is refused", () => {
  assert.deepEqual(changeOwner(channel, { kind: "bot", botId: "b" }, "c"), {
    ok: false,
    problem: "not_owner",
  });
  const { ownerBotId: _owner, ...unowned } = channel;
  assert.deepEqual(changeOwner(unowned, { kind: "bot", botId: "a" }, "b"), {
    ok: false,
    problem: "not_owner",
  });
});

test("a target outside the channel is refused, for the person too", () => {
  for (const actor of [
    { kind: "user" },
    { kind: "bot", botId: "a" },
  ] as const) {
    assert.deepEqual(changeOwner(channel, actor, "zed"), {
      ok: false,
      problem: "not_member",
    });
  }
});

test("naming the current owner changes nothing", () => {
  assert.deepEqual(changeOwner(channel, { kind: "bot", botId: "a" }, "a"), {
    ok: false,
    problem: "already_owner",
  });
});

test("a saved edit keeps the stored owner unless that member left", () => {
  const edit = { ...channel, ownerBotId: "c" };
  assert.equal(keepStoredOwner(edit, channel).ownerBotId, "a");
  const without = { ...channel, memberBotIds: ["b", "c"], leaderBotId: "b" };
  assert.equal(keepStoredOwner(without, channel).ownerBotId, undefined);
});

test("the channel check needs the owner to be a member", () => {
  assert.ok(checkCrewChannel(channel).ok);
  assert.deepEqual(checkCrewChannel({ ...channel, ownerBotId: "zed" }), {
    ok: false,
    problem: "owner_not_member",
  });
});
