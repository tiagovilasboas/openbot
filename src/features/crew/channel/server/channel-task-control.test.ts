import assert from "node:assert/strict";
import { test } from "node:test";
import { CREW_PRESETS } from "../../../bots/crew-presets.ts";
import { replaceBots } from "../../../bots/server/bots-repository.ts";
import { applySettings } from "../../../settings/server/settings-repository.ts";
import { handlePostMessage } from "./channel-messages-handler.ts";
import { handleSetChannelOwner } from "./channel-owner-handler.ts";
import { listMessages } from "./channel-messages-repository.ts";
import { fakeModel, withChannelDb } from "./channel-test-db.ts";
import { handleSaveChannel } from "./channels-handler.ts";
import { getChannel, saveChannel } from "./channels-repository.ts";

const channel = {
  id: "c1",
  name: "Launch",
  memberBotIds: ["engineering", "publishing", "security"],
  leaderBotId: "engineering",
  instructions: "",
  ownerBotId: "publishing",
};
const put = (body: unknown) =>
  new Request("http://localhost/api/crew/channels/owner", {
    method: "PUT",
    body: JSON.stringify(body),
  });
const post = (text: string) =>
  new Request("http://localhost/api/crew/channels/messages", {
    method: "POST",
    body: JSON.stringify({ channelId: "c1", text }),
  });
const act = (
  db: Parameters<typeof handleSetChannelOwner>[1],
  action: unknown,
) => handleSetChannelOwner(put({ channelId: "c1", action }), db, () => 10);

function seed(db: Parameters<typeof replaceBots>[0]) {
  replaceBots(db, CREW_PRESETS);
  applySettings(db, { language: "en" });
  saveChannel(db, channel, 1);
}

test("pause stores the flag and a note; a post is kept but nobody answers", () =>
  withChannelDb(async (db) => {
    seed(db);
    assert.equal((await act(db, "pause")).status, 200);
    assert.equal(getChannel(db, "c1")?.paused, true);
    const model = fakeModel(() => "should not be asked");
    const response = await handlePostMessage(post("anyone there?"), db, {
      bots: () => [...CREW_PRESETS],
      language: () => "en",
      askModel: model.askModel,
      schedule: () => assert.fail("no turn may be scheduled while paused"),
    });
    assert.equal(response.status, 202);
    assert.equal(model.calls.length, 0);
    const texts = listMessages(db, "c1", 10).map((m) => [
      m.author.kind,
      m.text,
    ]);
    assert.deepEqual(texts, [
      [
        "system",
        "You paused the task: members answer again only after you resume.",
      ],
      ["human", "anyone there?"],
    ]);
  }));

test("resume lets the members answer again", () =>
  withChannelDb(async (db) => {
    seed(db);
    await act(db, "pause");
    assert.equal((await act(db, "pause")).status, 409);
    assert.equal((await act(db, "resume")).status, 200);
    assert.equal(getChannel(db, "c1")?.paused, undefined);
    const model = fakeModel((call) => (call.speaker ? "here" : "Engineering"));
    const work: Promise<void>[] = [];
    await handlePostMessage(post("now?"), db, {
      bots: () => [...CREW_PRESETS],
      language: () => "en",
      askModel: model.askModel,
      schedule: (p) => void work.push(p),
    });
    await Promise.all(work);
    assert.ok(model.calls.length > 0);
  }));

test("complete clears the owner and the pause and writes a note", () =>
  withChannelDb(async (db) => {
    seed(db);
    await act(db, "pause");
    const res = await act(db, "complete");
    assert.equal(res.status, 200);
    const saved = getChannel(db, "c1");
    assert.equal(saved?.ownerBotId, undefined);
    assert.equal(saved?.paused, undefined);
    const last = listMessages(db, "c1", 10).at(-1);
    assert.deepEqual(last?.author, { kind: "system", ownerBotId: null });
    assert.equal(last?.text, "You completed the task.");
    assert.equal((await act(db, "complete")).status, 409);
  }));

test("an unknown action is refused and changes nothing", () =>
  withChannelDb(async (db) => {
    seed(db);
    const res = await act(db, "delete");
    assert.equal(res.status, 400);
    assert.deepEqual(await res.json(), { error: "invalid_action" });
    assert.deepEqual(getChannel(db, "c1"), channel);
  }));

test("editing the channel keeps the stored pause", () =>
  withChannelDb(async (db) => {
    seed(db);
    await act(db, "pause");
    const { ownerBotId: _owner, ...edit } = channel;
    await handleSaveChannel(
      new Request("http://localhost/api/crew/channels", {
        method: "PUT",
        body: JSON.stringify({ ...edit, name: "Renamed" }),
      }),
      db,
      () => CREW_PRESETS.map((b) => b.id),
    );
    assert.equal(getChannel(db, "c1")?.paused, true);
    assert.equal(getChannel(db, "c1")?.name, "Renamed");
  }));
