import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  dailyBreakdown,
  modelBreakdown,
  recordsInPeriod,
  totalsOf,
  UNKNOWN_MODEL,
} from "./usage-aggregate.ts";
import { addCall, type UsageRecord } from "./usage-record.ts";

const TODAY = "2026-03-10";
const NONE: UsageRecord[] = [];

function sample(): UsageRecord[] {
  let r = addCall(
    NONE,
    "a",
    { inputTokens: 100, outputTokens: 10, costUsd: 0.5 },
    "2026-03-10",
    "pricey",
  );
  r = addCall(
    r,
    "a",
    { inputTokens: 1000, outputTokens: 100 },
    "2026-03-10",
    "cheap",
  );
  r = addCall(
    r,
    "b",
    { inputTokens: 5, outputTokens: 5, costUsd: 0.001 },
    "2026-03-05",
    "pricey",
  );
  r = addCall(r, "b", { inputTokens: 7, outputTokens: 1 }, "2026-03-05");
  r = addCall(
    r,
    "a",
    { inputTokens: 9, outputTokens: 9, costUsd: 1 },
    "2026-02-01",
    "old",
  );
  return r;
}

describe("period windows", () => {
  it("cuts today, 7 days, 30 days and all", () => {
    const records = sample();
    const days = (p: "today" | "week" | "month" | "all") =>
      recordsInPeriod(records, p, TODAY)
        .map((r) => r.day)
        .sort();
    assert.deepEqual(days("today"), ["2026-03-10"]);
    assert.deepEqual(days("week"), ["2026-03-05", "2026-03-10"]);
    assert.deepEqual(days("month"), ["2026-03-05", "2026-03-10"]);
    assert.equal(days("all").length, 3);
  });

  it("can be limited to one bot", () => {
    const records = recordsInPeriod(sample(), "all", TODAY, "b");
    assert.deepEqual(
      records.map((r) => r.botId),
      ["b"],
    );
  });

  it("totals add the counts and keep cost gaps visible", () => {
    const total = totalsOf(recordsInPeriod(sample(), "week", TODAY));
    assert.equal(total.calls, 4);
    assert.equal(total.inputTokens, 1112);
    assert.equal(total.costUsd, 0.501);
    // "cheap" had tokens and no cost; the unnamed call too.
    assert.equal(total.callsWithoutCost, 2);
  });
});

describe("model breakdown", () => {
  it("adds up per model, sorted by cost and then tokens", () => {
    const rows = modelBreakdown(recordsInPeriod(sample(), "week", TODAY));
    assert.deepEqual(
      rows.map((r) => r.model),
      ["pricey", "cheap", UNKNOWN_MODEL],
    );
    assert.equal(rows[0]?.calls, 2);
    assert.equal(rows[0]?.costUsd, 0.501);
    assert.equal(rows[1]?.costUsd, undefined);
    assert.equal(rows[1]?.callsWithoutCost, 1);
  });

  it("puts replies of unknown model in their own entry, so it adds up", () => {
    const records = recordsInPeriod(sample(), "week", TODAY);
    const rows = modelBreakdown(records);
    const unknown = rows.find((r) => r.model === UNKNOWN_MODEL);
    assert.equal(unknown?.calls, 1);
    assert.equal(unknown?.inputTokens, 7);
    assert.equal(unknown?.callsWithoutCost, 1);
    assert.equal(unknown?.costUsd, undefined);
    const total = totalsOf(records);
    assert.equal(
      rows.reduce((n, r) => n + r.calls, 0),
      total.calls,
    );
    assert.equal(
      rows.reduce((n, r) => n + r.inputTokens, 0),
      total.inputTokens,
    );
  });

  it("treats records saved before models existed as one unknown entry", () => {
    const old: UsageRecord[] = [
      {
        botId: "a",
        day: TODAY,
        inputTokens: 10,
        outputTokens: 2,
        calls: 3,
        callsWithoutUsage: 1,
        costUsd: 0.2,
      },
    ];
    const rows = modelBreakdown(old);
    assert.equal(rows.length, 1);
    assert.equal(rows[0]?.model, UNKNOWN_MODEL);
    assert.equal(rows[0]?.calls, 3);
    assert.equal(rows[0]?.costUsd, 0.2);
    assert.equal(rows[0]?.callsWithoutCost, 0);
  });

  it("is empty when there are no records", () => {
    assert.deepEqual(modelBreakdown(NONE), []);
  });

  it("is not capped across many days", () => {
    let records = NONE;
    for (let i = 0; i < 30; i += 1) {
      records = addCall(
        records,
        "a",
        { inputTokens: 1 },
        `2026-03-${String(i + 1).padStart(2, "0")}`,
        `m${i}`,
      );
    }
    assert.equal(modelBreakdown(records).length, 30);
  });
});

describe("daily breakdown", () => {
  it("lists the days with replies among the last 14, newest first", () => {
    const days = dailyBreakdown(sample(), TODAY);
    assert.deepEqual(
      days.map((d) => d.day),
      ["2026-03-10", "2026-03-05"],
    );
    assert.equal(days[0]?.inputTokens, 1100);
    assert.equal(days[0]?.costUsd, 0.5);
    assert.equal(days[1]?.calls, 2);
  });

  it("leaves out days past the window", () => {
    assert.equal(dailyBreakdown(sample(), TODAY, 3).length, 1);
  });
});
