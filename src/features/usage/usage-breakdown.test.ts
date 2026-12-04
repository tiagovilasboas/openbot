import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { BotProfile } from "../bots/bot-types.ts";
import { breakdownRows } from "./usage-breakdown.ts";
import { getUsageCopy } from "./usage-copy.ts";
import type { UsageRecord } from "./usage-record.ts";

const copy = getUsageCopy("en");
const bots = [
  { id: "a", name: "Alpha" },
  { id: "b", name: "Beta" },
] as unknown as BotProfile[];

const record = (botId: string, calls: number, model: string): UsageRecord => ({
  botId,
  day: "2026-12-04",
  calls,
  callsWithoutUsage: 0,
  inputTokens: calls * 100,
  outputTokens: calls * 10,
  byModel: [
    {
      model,
      calls,
      callsWithoutUsage: 0,
      inputTokens: calls * 100,
      outputTokens: calls * 10,
    },
  ],
});

const input = (records: UsageRecord[]) => ({
  copy,
  bots,
  records,
  local: records,
  serverRows: [],
  period: "all" as const,
  today: "2026-12-04",
});

describe("breakdownRows", () => {
  const records = [record("a", 1, "m/one"), record("b", 3, "m/two")];

  it("lists every bot, most replies first, with bots that have none", () => {
    const rows = breakdownRows("bot", input([...records, record("c", 9, "x")]));
    assert.deepEqual(
      rows.map((row) => [row.label, row.counts.calls]),
      [
        ["Beta", 3],
        ["Alpha", 1],
      ],
    );
    const idle = breakdownRows("bot", input([]));
    assert.equal(idle.length, 2);
    assert.equal(idle[0].counts.calls, 0);
  });

  it("splits by the model that answered", () => {
    const rows = breakdownRows("model", input(records));
    assert.deepEqual(rows.map((row) => row.label).sort(), ["m/one", "m/two"]);
    assert.equal(
      rows.find((row) => row.label === "m/two")?.counts.inputTokens,
      300,
    );
  });

  it("counts browser records as chat", () => {
    const rows = breakdownRows("origin", input(records));
    assert.deepEqual(
      rows.map((row) => [row.key, row.counts.calls]),
      [["chat", 4]],
    );
  });
});
