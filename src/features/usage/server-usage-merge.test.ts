import assert from "node:assert/strict";
import test from "node:test";
import {
  mergeServerUsage,
  sanitizeServerUsage,
  type ServerUsageRow,
} from "./server-usage-merge.ts";
import { totalsOf, modelBreakdown } from "./usage-aggregate.ts";
import type { UsageRecord } from "./usage-record.ts";

const row = (extra: Partial<ServerUsageRow> = {}): ServerUsageRow => ({
  botId: "b1",
  day: "2026-06-10",
  model: "srv",
  source: "routine",
  calls: 2,
  inputTokens: 20,
  outputTokens: 10,
  callsWithoutUsage: 0,
  callsWithoutCost: 0,
  costUsd: 0.4,
  ...extra,
});

const local: UsageRecord = {
  botId: "b1",
  day: "2026-06-10",
  inputTokens: 5,
  outputTokens: 5,
  calls: 1,
  callsWithoutUsage: 0,
  callsWithoutCost: 0,
  costUsd: 0.1,
  byModel: [
    {
      model: "web",
      inputTokens: 5,
      outputTokens: 5,
      calls: 1,
      callsWithoutUsage: 0,
      callsWithoutCost: 0,
      costUsd: 0.1,
    },
  ],
};

test("server rows add to the same bot and day, and split by model", () => {
  const merged = mergeServerUsage([local], [row()]);
  assert.equal(merged.length, 1);
  const total = totalsOf(merged);
  assert.equal(total.calls, 3);
  assert.equal(total.inputTokens, 25);
  assert.ok(Math.abs((total.costUsd ?? 0) - 0.5) < 1e-9);
  assert.deepEqual(
    modelBreakdown(merged)
      .map((m) => m.model)
      .sort(),
    ["srv", "web"],
  );
});

test("server-only days and bots become their own records", () => {
  const merged = mergeServerUsage([local], [row({ botId: "b2" })]);
  assert.equal(merged.length, 2);
});

test("a row with an unknown model counts in the sums only", () => {
  const merged = mergeServerUsage([], [row({ model: "" })]);
  assert.equal(merged[0].calls, 2);
  assert.equal(merged[0].byModel, undefined);
});

test("merging never mutates the browser records", () => {
  const before = JSON.stringify([local]);
  mergeServerUsage([local], [row()]);
  assert.equal(JSON.stringify([local]), before);
});

test("sanitizeServerUsage drops malformed rows", () => {
  assert.deepEqual(sanitizeServerUsage("nope"), []);
  const kept = sanitizeServerUsage([
    row(),
    { botId: "", day: "2026-06-10", model: "m", calls: 1 },
    { ...row(), day: "bad" },
    { ...row(), calls: 0 },
  ]);
  assert.equal(kept.length, 1);
});

test("sanitizeServerUsage keeps the automation source and defaults unknown ones to routine", () => {
  const kept = sanitizeServerUsage([
    row({ source: "automation" }),
    row({ source: "group", model: "g" }),
    { ...row(), source: "weird", model: "w" },
  ]);
  assert.deepEqual(
    kept.map((r) => r.source),
    ["automation", "group", "routine"],
  );
});
