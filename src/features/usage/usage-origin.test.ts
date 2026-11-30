import assert from "node:assert/strict";
import test from "node:test";
import type { ServerUsageRow } from "./server-usage-merge.ts";
import { originBreakdown } from "./usage-origin.ts";
import type { UsageRecord } from "./usage-record.ts";

const TODAY = "2026-06-10";
const local: UsageRecord[] = [
  {
    botId: "b1",
    day: TODAY,
    inputTokens: 5,
    outputTokens: 5,
    calls: 1,
    callsWithoutUsage: 0,
    costUsd: 0.1,
  },
  {
    botId: "b1",
    day: "2026-01-01",
    inputTokens: 100,
    outputTokens: 100,
    calls: 9,
    callsWithoutUsage: 0,
  },
];
const row = (extra: Partial<ServerUsageRow>): ServerUsageRow => ({
  botId: "b1",
  day: TODAY,
  model: "m",
  source: "routine",
  calls: 2,
  inputTokens: 20,
  outputTokens: 10,
  callsWithoutUsage: 0,
  callsWithoutCost: 0,
  costUsd: 0.4,
  ...extra,
});

test("each origin gets its own totals for the period, chat from the browser", () => {
  const result = originBreakdown(
    local,
    [
      row({}),
      row({ source: "group", calls: 1 }),
      row({ source: "automation", calls: 3, costUsd: undefined }),
      row({ source: "routine", day: "2026-01-01", calls: 50 }),
    ],
    "week",
    TODAY,
  );
  assert.deepEqual(
    result.map((e) => [e.origin, e.totals.calls]),
    [
      ["chat", 1],
      ["routine", 2],
      ["group", 1],
      ["automation", 3],
    ],
  );
  assert.equal(result[0].totals.costUsd, 0.1);
  assert.equal(result[3].totals.costUsd, undefined);
});

test("the period 'all' includes old days; empty origins are left out", () => {
  const result = originBreakdown(local, [], "all", TODAY);
  assert.deepEqual(
    result.map((e) => [e.origin, e.totals.calls]),
    [["chat", 10]],
  );
});
