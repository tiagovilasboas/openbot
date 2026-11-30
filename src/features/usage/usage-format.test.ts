import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { getUsageCopy } from "./usage-copy.ts";
import { costText, formatUsd, modelLabel } from "./usage-format.ts";

const copy = getUsageCopy("en");
const counts = {
  inputTokens: 1,
  outputTokens: 1,
  calls: 2,
  callsWithoutUsage: 0,
};

describe("formatting dollars", () => {
  it("shows sub-cent values with up to four decimals", () => {
    assert.equal(formatUsd(0.0012), "$0.0012");
    assert.equal(formatUsd(0.5), "$0.50");
    assert.equal(formatUsd(0), "$0.00");
    assert.equal(formatUsd(1234.5), "$1,234.50");
  });

  it("does not round a tiny positive figure down to zero", () => {
    assert.equal(formatUsd(0.00001), "<$0.0001");
  });
});

describe("cost text", () => {
  it("shows the reported figure, including a reported zero", () => {
    assert.equal(costText(copy, { ...counts, costUsd: 0.25 }), "$0.25");
    assert.equal(
      costText(copy, { ...counts, costUsd: 0, callsWithoutCost: 0 }),
      "$0.00",
    );
  });

  it("says not reported instead of zero when only gaps exist", () => {
    assert.equal(
      costText(copy, { ...counts, callsWithoutCost: 2 }),
      "cost not reported",
    );
    // Older data: replies with counts and no cost at all.
    assert.equal(costText(copy, counts), "cost not reported");
  });

  it("says nothing when no reply had counts", () => {
    assert.equal(costText(copy, { ...counts, callsWithoutUsage: 2 }), null);
  });
});

describe("model labels", () => {
  it("names the unknown and overflow entries in each language", () => {
    assert.equal(modelLabel(copy, ""), "Model not recorded");
    assert.equal(modelLabel(getUsageCopy("pt"), "other"), "Outros modelos");
    assert.equal(modelLabel(copy, "openai/gpt-x"), "openai/gpt-x");
  });
});
