import assert from "node:assert/strict";
import { test } from "node:test";
import { CREW_PRESETS } from "../../../bots/crew-presets.ts";
import { replaceBots } from "../../../bots/server/bots-repository.ts";
import { applySettings } from "../../../settings/server/settings-repository.ts";
import { handleSetChannelOwner } from "./channel-owner-handler.ts";
import { listMessages } from "./channel-messages-repository.ts";
import { withChannelDb } from "./channel-test-db.ts";
import { getChannel, saveChannel } from "./channels-repository.ts";
import { handleSaveChannel } from "./channels-handler.ts";
import { runSpeakers } from "./group-speakers.ts";
import { createHandOffTaskTool } from "./hand-off-task-tool.ts";

const channel = {
  id: "c1",
  name: "Launch",
  memberBotIds: ["engineering", "publishing", "security"],
  leaderBotId: "engineering",
  instructions: "",
};
const ctx = (botId: string) => ({
  botId,
  signal: new AbortController().signal,
});
const put = (body: unknown) =>
  new Request("http://localhost/api/crew/channels/owner", {
    method: "PUT",
    body: JSON.stringify(body),
  });
const codeOf = (result: { ok: boolean }) =>
  (result as { code?: string }).code ?? "";

function seed(db: Parameters<typeof replaceBots>[0]) {
  replaceBots(db, CREW_PRESETS);
  applySettings(db, { language: "en" });
  saveChannel(db, channel, 1);
}

test("the person sets the owner; it persists and shows in the timeline", () =>
  withChannelDb(async (db) => {
    seed(db);
    const res = await handleSetChannelOwner(
      put({ channelId: "c1", ownerBotId: "publishing" }),
      db,
      () => 10,
    );
    assert.equal(res.status, 200);
    assert.equal(getChannel(db, "c1")?.ownerBotId, "publishing");
    const [line] = listMessages(db, "c1", 10);
    assert.deepEqual(line?.author, {
      kind: "system",
      ownerBotId: "publishing",
    });
    assert.match(line!.text, /^You made .+ the owner\.$/);
  }));

test("the person cannot name a non-member", () =>
  withChannelDb(async (db) => {
    seed(db);
    const res = await handleSetChannelOwner(
      put({ channelId: "c1", ownerBotId: "career" }),
      db,
    );
    assert.equal(res.status, 400);
    assert.equal(getChannel(db, "c1")?.ownerBotId, undefined);
  }));

test("the owner hands off; a non-owner is refused in code", () =>
  withChannelDb(async (db) => {
    seed(db);
    await handleSetChannelOwner(
      put({ channelId: "c1", ownerBotId: "engineering" }),
      db,
    );
    const tool = createHandOffTaskTool(db, "c1", () => 20);
    const args = { target: "security", reason: "needs a review" };

    const refused = await tool.run(args, ctx("publishing"));
    assert.equal(refused.ok, false);
    assert.match(codeOf(refused), /only the current task owner/);
    assert.equal(getChannel(db, "c1")?.ownerBotId, "engineering");

    const outside = await tool.run(
      { target: "career", reason: "x" },
      ctx("engineering"),
    );
    assert.equal(outside.ok, false);
    assert.match(codeOf(outside), /not a member/);

    const done = await tool.run(args, ctx("engineering"));
    assert.equal(done.ok, true);
    assert.equal(getChannel(db, "c1")?.ownerBotId, "security");
    const last = listMessages(db, "c1", 10).at(-1);
    assert.match(last!.text, /passed the task to .+: needs a review$/);

    const again = await tool.run(args, ctx("engineering"));
    assert.equal(again.ok, false);
  }));

test("a channel edit keeps the owner", () =>
  withChannelDb(async (db) => {
    seed(db);
    await handleSetChannelOwner(
      put({ channelId: "c1", ownerBotId: "security" }),
      db,
    );
    const edit = new Request("http://localhost/api/crew/channels", {
      method: "PUT",
      body: JSON.stringify({ ...channel, name: "Renamed" }),
    });
    await handleSaveChannel(edit, db, () => CREW_PRESETS.map((b) => b.id));
    assert.equal(getChannel(db, "c1")?.ownerBotId, "security");
    assert.equal(getChannel(db, "c1")?.name, "Renamed");
  }));

test("members read who owns the task, and the call carries the channel", async () => {
  const calls: { systemPrompt: string; channelId?: string; id: string }[] = [];
  const bots = CREW_PRESETS.filter((b) => channel.memberBotIds.includes(b.id));
  await runSpeakers(
    {
      channel: { ...channel, ownerBotId: "publishing" },
      bots,
      language: "en",
      askModel: async (call) => {
        calls.push({ ...call, id: call.speaker!.id });
        return { ok: true, text: "[[skip]]" };
      },
    },
    {
      append: () => {
        throw new Error("nothing is posted");
      },
      isOver: () => false,
      setSpeaking: () => undefined,
      pause: () => undefined,
    },
    bots.filter((b) => ["engineering", "publishing"].includes(b.id)),
    [],
  );
  const [other, owner] = calls;
  assert.match(other!.systemPrompt, /task owner: .+\./);
  assert.match(owner!.systemPrompt, /You own this group's task/);
  assert.equal(owner!.channelId, "c1");
});
