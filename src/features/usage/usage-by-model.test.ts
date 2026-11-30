import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  OTHER_MODEL,
  USAGE_MAX_MODEL_ID,
  USAGE_MAX_MODELS,
  normalizeModelId,
} from "./usage-model.ts";
import { addCall, type UsageRecord } from "./usage-record.ts";

const NONE: UsageRecord[] = [];
const DAY = "2026-03-01";

describe("adding a call with its model", () => {
  it("keeps the record sums exactly as they were without a model", () => {
    const usage = { inputTokens: 10, outputTokens: 5, costUsd: 0.01 };
    const plain = addCall(NONE, "a", usage, DAY);
    const named = addCall(NONE, "a", usage, DAY, "openai/gpt-x");
    const { byModel, ...sums } = named[0] as UsageRecord;
    assert.deepEqual(sums, plain[0]);
    assert.equal(byModel?.length, 1);
  });

  it("adds each model up apart and the models add up to the record", () => {
    let records = addCall(
      NONE,
      "a",
      { inputTokens: 10, outputTokens: 1 },
      DAY,
      "m1",
    );
    records = addCall(
      records,
      "a",
      { inputTokens: 20, outputTokens: 2, costUsd: 0.5 },
      DAY,
      "m2",
    );
    records = addCall(
      records,
      "a",
      { inputTokens: 30, outputTokens: 3, costUsd: 0.25 },
      DAY,
      "m2",
    );
    const record = records[0] as UsageRecord;
    const byModel = record.byModel ?? [];
    assert.deepEqual(
      byModel.map((m) => [m.model, m.calls, m.inputTokens, m.costUsd]),
      [
        ["m1", 1, 10, undefined],
        ["m2", 2, 50, 0.75],
      ],
    );
    assert.equal(
      byModel.reduce((sum, m) => sum + m.inputTokens, 0),
      record.inputTokens,
    );
    assert.equal(record.calls, 3);
  });

  it("counts replies that had tokens but no cost, never as zero dollars", () => {
    let records = addCall(
      NONE,
      "a",
      { inputTokens: 1, outputTokens: 1 },
      DAY,
      "m1",
    );
    records = addCall(
      records,
      "a",
      { inputTokens: 1, outputTokens: 1, costUsd: 0.1 },
      DAY,
      "m1",
    );
    records = addCall(records, "a", undefined, DAY, "m1");
    const record = records[0] as UsageRecord;
    assert.equal(record.callsWithoutCost, 1);
    assert.equal(record.byModel?.[0]?.callsWithoutCost, 1);
    assert.equal(record.byModel?.[0]?.callsWithoutUsage, 1);
    assert.equal(record.costUsd, 0.1);
    const noCost = addCall(NONE, "a", { inputTokens: 1 }, DAY, "m1")[0];
    assert.equal(noCost?.costUsd, undefined);
    assert.equal(noCost?.byModel?.[0]?.costUsd, undefined);
  });

  it("leaves an unknown model out of the breakdown but in the sums", () => {
    let records = addCall(NONE, "a", { inputTokens: 5 }, DAY, "m1");
    records = addCall(records, "a", { inputTokens: 7 }, DAY);
    records = addCall(records, "a", { inputTokens: 9 }, DAY, "   ");
    const record = records[0] as UsageRecord;
    assert.equal(record.inputTokens, 21);
    assert.equal(record.calls, 3);
    assert.deepEqual(
      record.byModel?.map((m) => m.model),
      ["m1"],
    );
  });

  it("sends models past the cap to the other bucket", () => {
    let records = NONE;
    for (let i = 0; i < USAGE_MAX_MODELS + 3; i += 1) {
      records = addCall(records, "a", { inputTokens: 1 }, DAY, `m${i}`);
    }
    // A model already kept still gets its own counts.
    records = addCall(records, "a", { inputTokens: 1 }, DAY, "m0");
    const byModel = records[0]?.byModel ?? [];
    assert.equal(byModel.length, USAGE_MAX_MODELS + 1);
    const other = byModel.find((m) => m.model === OTHER_MODEL);
    assert.equal(other?.calls, 3);
    assert.equal(byModel.find((m) => m.model === "m0")?.calls, 2);
    assert.equal(records[0]?.calls, USAGE_MAX_MODELS + 4);
  });

  it("does not mutate the records it was given", () => {
    const first = addCall(NONE, "a", { inputTokens: 1 }, DAY, "m1");
    const snapshot = JSON.stringify(first);
    addCall(first, "a", { inputTokens: 1 }, DAY, "m1");
    assert.equal(JSON.stringify(first), snapshot);
  });

  it("builds on a record saved before models existed", () => {
    const old: UsageRecord[] = [
      {
        botId: "a",
        day: DAY,
        inputTokens: 10,
        outputTokens: 0,
        calls: 2,
        callsWithoutUsage: 0,
      },
    ];
    const next = addCall(old, "a", { inputTokens: 5 }, DAY, "m1")[0];
    assert.equal(next?.calls, 3);
    assert.equal(next?.inputTokens, 15);
    // The two old replies had counts and no cost on record.
    assert.equal(next?.callsWithoutCost, 3);
    assert.equal(next?.byModel?.[0]?.calls, 1);
  });
});

describe("model ids", () => {
  it("trims, cuts long ids and drops blank or non-text ones", () => {
    assert.equal(normalizeModelId("  openai/gpt-x "), "openai/gpt-x");
    assert.equal(normalizeModelId("a".repeat(500))?.length, USAGE_MAX_MODEL_ID);
    assert.equal(normalizeModelId("a\nb\u0000c"), "abc");
    assert.equal(normalizeModelId(" "), undefined);
    assert.equal(normalizeModelId(42), undefined);
    assert.equal(normalizeModelId(undefined), undefined);
  });
});
