import assert from "node:assert/strict";
import test from "node:test";
import { CREW_PRESETS } from "../../../bots/crew-presets.ts";
import { applySettings } from "../../../settings/server/settings-repository.ts";
import { createChannelPostDeps } from "./channel-post-deps.ts";
import { withChannelDb } from "./channel-test-db.ts";

test("createChannelPostDeps wires OAuth lookup so chatgpt tool members fail closed without a vault session", async () => {
  await withChannelDb(async (db) => {
    applySettings(db, {
      language: "en",
      modelConfig: { provider: "chatgpt", model: "gpt-4o" },
    });
    const prevGate = process.env.OPENBOT_TOOLS;
    process.env.OPENBOT_TOOLS = "1";
    try {
      const deps = createChannelPostDeps(db);
      const reply = await deps.askModel({
        systemPrompt: "You are a bot.",
        messages: [{ role: "user", text: "hi" }],
        speaker: { ...CREW_PRESETS[0]!, toolsEnabled: true },
      });
      assert.deepEqual(reply, { ok: false });
    } finally {
      if (prevGate === undefined) delete process.env.OPENBOT_TOOLS;
      else process.env.OPENBOT_TOOLS = prevGate;
    }
  });
});
