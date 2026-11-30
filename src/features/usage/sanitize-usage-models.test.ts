import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { sanitizeUsage } from "./sanitize-usage.ts";
import {
  OTHER_MODEL,
  USAGE_MAX_MODEL_ID,
  USAGE_MAX_MODELS,
} from "./usage-model.ts";

const base = {
  botId: "a",
  day: "2026-03-01",
  inputTokens: 100,
  outputTokens: 50,
  calls: 4,
  callsWithoutUsage: 0,
};
const entry = (model: unknown, extra: Record<string, unknown> = {}) => ({
  model,
  inputTokens: 10,
  outputTokens: 5,
  calls: 1,
  callsWithoutUsage: 0,
  ...extra,
});

describe("sanitizing the per-model breakdown", () => {
  it("accepts old records that have no byModel, unchanged", () => {
    assert.deepEqual(sanitizeUsage([base]), [base]);
  });

  it("keeps a good breakdown and is idempotent", () => {
    const once = sanitizeUsage([
      {
        ...base,
        byModel: [entry("m1", { costUsd: 0.5, callsWithoutCost: 0 })],
      },
    ]);
    assert.equal(once[0]?.byModel?.[0]?.model, "m1");
    assert.equal(once[0]?.byModel?.[0]?.costUsd, 0.5);
    assert.deepEqual(sanitizeUsage(JSON.parse(JSON.stringify(once))), once);
  });

  it("drops a byModel that is not a list and entries that are not usable", () => {
    assert.equal(
      sanitizeUsage([{ ...base, byModel: "m1" }])[0]?.byModel,
      undefined,
    );
    assert.equal(
      sanitizeUsage([{ ...base, byModel: { m1: entry("m1") } }])[0]?.byModel,
      undefined,
    );
    const hostile = sanitizeUsage([
      {
        ...base,
        byModel: [
          null,
          7,
          "x",
          [],
          entry(""),
          entry(null),
          entry({}),
          entry("ok"),
        ],
      },
    ]);
    assert.deepEqual(
      hostile[0]?.byModel?.map((m) => m.model),
      ["ok"],
    );
  });

  it("clamps counters and cuts long or control-laden ids", () => {
    const [record] = sanitizeUsage([
      {
        ...base,
        byModel: [
          entry("x".repeat(1000), {
            inputTokens: 1e30,
            outputTokens: -4,
            calls: 99,
            callsWithoutUsage: 99,
            costUsd: "free",
          }),
          entry("bad\nid"),
        ],
      },
    ]);
    const [long, clean] = record?.byModel ?? [];
    assert.equal(long?.model.length, USAGE_MAX_MODEL_ID);
    assert.equal(long?.inputTokens, base.inputTokens);
    assert.equal(long?.outputTokens, 0);
    assert.equal(long?.calls, base.calls);
    assert.equal(long?.callsWithoutUsage, base.calls);
    assert.equal(long?.costUsd, undefined);
    assert.equal(clean?.model, "badid");
  });

  it("does not let a hostile model id reach the prototype", () => {
    const [record] = sanitizeUsage([
      { ...base, byModel: [entry("__proto__"), entry("constructor")] },
    ]);
    assert.deepEqual(
      record?.byModel?.map((m) => m.model),
      ["__proto__", "constructor"],
    );
    assert.equal(({} as Record<string, unknown>).calls, undefined);
  });

  it("caps the models of a record and folds the rest into other", () => {
    const many = Array.from({ length: 150 }, (_, i) =>
      entry(`m${i}`, { calls: 0 }),
    );
    const [record] = sanitizeUsage([{ ...base, byModel: many }]);
    assert.ok((record?.byModel?.length ?? 0) <= USAGE_MAX_MODELS + 1);
    assert.ok(record?.byModel?.some((m) => m.model === OTHER_MODEL));
  });

  it("merges the breakdowns of a repeated bot and day", () => {
    const [record] = sanitizeUsage([
      { ...base, byModel: [entry("m1"), entry("m2")] },
      { ...base, byModel: [entry("m1")] },
    ]);
    assert.equal(record?.calls, 8);
    assert.equal(record?.byModel?.find((m) => m.model === "m1")?.calls, 2);
    assert.equal(record?.byModel?.find((m) => m.model === "m2")?.calls, 1);
  });

  it("keeps callsWithoutCost within the replies it belongs to", () => {
    const [record] = sanitizeUsage([{ ...base, callsWithoutCost: 1000 }]);
    assert.equal(record?.callsWithoutCost, base.calls);
  });
});
