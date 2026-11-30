import assert from "node:assert/strict";
import { it } from "node:test";
import { answeringModel } from "./answering-model.ts";

it("prefers the model a failover moved to, then the bot's, then the config's", () => {
  assert.equal(answeringModel({ toModel: "backup" }, "bot", "cfg"), "backup");
  assert.equal(answeringModel(undefined, "bot", "cfg"), "bot");
  assert.equal(answeringModel(undefined, undefined, "cfg"), "cfg");
  assert.equal(answeringModel(undefined, "", undefined), undefined);
});
