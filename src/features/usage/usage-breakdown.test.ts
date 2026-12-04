import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { BotProfile } from "../bots/bot-types.ts";
import {
  breakdownRows,
  splitIdleRows,
  type BreakdownRow,
} from "./usage-breakdown.ts";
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

describe("breakdownRows, models under each bot", () => {
  // Alpha used two models: m/one (0.5 USD) and m/two (1.25 USD).
  const twoModels: UsageRecord = {
    botId: "a",
    day: "2026-12-04",
    calls: 4,
    callsWithoutUsage: 0,
    inputTokens: 400,
    outputTokens: 40,
    costUsd: 1.75,
    byModel: [
      {
        model: "m/one",
        calls: 1,
        callsWithoutUsage: 0,
        inputTokens: 100,
        outputTokens: 10,
        costUsd: 0.5,
      },
      {
        model: "m/two",
        calls: 3,
        callsWithoutUsage: 0,
        inputTokens: 300,
        outputTokens: 30,
        costUsd: 1.25,
      },
    ],
  };

  it("lists each model of a bot under it, most expensive first", () => {
    const alpha = breakdownRows("bot", input([twoModels])).find(
      (row) => row.key === "a",
    );
    assert.ok(alpha);
    assert.equal(alpha.soleModel, undefined);
    assert.deepEqual(
      alpha.children?.map((child) => [
        child.label,
        child.counts.calls,
        child.counts.costUsd,
      ]),
      [
        ["m/two", 3, 1.25],
        ["m/one", 1, 0.5],
      ],
    );
  });

  it("sums the model rows to the bot total", () => {
    const alpha = breakdownRows("bot", input([twoModels])).find(
      (row) => row.key === "a",
    );
    const children = alpha?.children ?? [];
    const sum = (pick: (row: BreakdownRow) => number) =>
      children.reduce((total, child) => total + pick(child), 0);
    assert.equal(
      alpha?.counts.calls,
      sum((c) => c.counts.calls),
    );
    assert.equal(
      alpha?.counts.inputTokens,
      sum((c) => c.counts.inputTokens),
    );
    assert.equal(
      alpha?.counts.outputTokens,
      sum((c) => c.counts.outputTokens),
    );
    assert.equal(
      alpha?.counts.costUsd,
      sum((c) => c.counts.costUsd ?? 0),
    );
    assert.equal(alpha?.counts.costUsd, 1.75);
  });

  it("gives a single-model bot no sub-rows, only its model name", () => {
    const rows = breakdownRows(
      "bot",
      input([twoModels, record("b", 3, "m/two")]),
    );
    const beta = rows.find((row) => row.key === "b");
    assert.equal(beta?.children, undefined);
    assert.equal(beta?.soleModel, "m/two");
  });

  it("names the replies without a recorded model as the unknown model", () => {
    const legacy: UsageRecord = {
      botId: "a",
      day: "2026-12-04",
      calls: 2,
      callsWithoutUsage: 0,
      inputTokens: 200,
      outputTokens: 20,
    };
    const alpha = breakdownRows("bot", input([legacy])).find(
      (row) => row.key === "a",
    );
    assert.equal(alpha?.children, undefined);
    assert.equal(alpha?.soleModel, copy.unknownModel);
  });

  it("leaves a bot with no replies without sub-rows or a model", () => {
    const idle = breakdownRows("bot", input([twoModels])).find(
      (row) => row.key === "b",
    );
    assert.equal(idle?.counts.calls, 0);
    assert.equal(idle?.children, undefined);
    assert.equal(idle?.soleModel, undefined);
  });
});

describe("splitIdleRows", () => {
  it("keeps bots with replies as lines and names the idle ones, in order", () => {
    const rows = breakdownRows("bot", input([record("b", 2, "m/two")]));
    const { active, idleLabels } = splitIdleRows(rows);
    assert.deepEqual(
      active.map((row) => row.label),
      ["Beta"],
    );
    assert.deepEqual(idleLabels, ["Alpha"]);
  });

  it("has no lines when nothing replied, so the empty message shows", () => {
    const { active, idleLabels } = splitIdleRows(
      breakdownRows("bot", input([])),
    );
    assert.equal(active.length, 0);
    assert.deepEqual(idleLabels, ["Alpha", "Beta"]);
  });
});
