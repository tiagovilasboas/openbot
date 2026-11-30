import assert from "node:assert/strict";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import type { DatabaseSync } from "node:sqlite";
import type { ChatRequest } from "../../model/answer-chat-request.ts";
import { openLocalStore } from "../../../shared/local-store/local-store.ts";
import { recordAnsweredCall } from "./record-answered-call.ts";
import {
  clearServerUsage,
  readServerUsage,
  recordServerUsage,
} from "./server-usage-repository.ts";
import {
  handleDeleteUsage,
  handleGetUsage,
  handlePutUsage,
} from "./usage-handler.ts";

function freshDb(): DatabaseSync {
  return openLocalStore(mkdtempSync(join(tmpdir(), "openbot-server-usage-")));
}

const NOON = new Date(2026, 5, 10, 12).getTime();
const NEXT_DAY = new Date(2026, 5, 11, 12).getTime();

test("recordServerUsage adds up calls of the same bot, day, model and source", () => {
  const db = freshDb();
  const base = { botId: "b1", model: "m1", source: "routine" as const };
  recordServerUsage(db, {
    ...base,
    now: NOON,
    usage: { inputTokens: 10, outputTokens: 5, costUsd: 0.5 },
  });
  recordServerUsage(db, {
    ...base,
    now: NOON,
    usage: { inputTokens: 1, outputTokens: 2, costUsd: 0.25 },
  });
  assert.deepEqual(readServerUsage(db), [
    {
      botId: "b1",
      day: "2026-06-10",
      model: "m1",
      source: "routine",
      calls: 2,
      inputTokens: 11,
      outputTokens: 7,
      callsWithoutUsage: 0,
      callsWithoutCost: 0,
      costUsd: 0.75,
    },
  ]);
});

test("recordServerUsage buckets by day, model and source", () => {
  const db = freshDb();
  const usage = { inputTokens: 1, outputTokens: 1 };
  recordServerUsage(db, {
    botId: "b",
    model: "m",
    source: "routine",
    usage,
    now: NOON,
  });
  recordServerUsage(db, {
    botId: "b",
    model: "m",
    source: "routine",
    usage,
    now: NEXT_DAY,
  });
  recordServerUsage(db, {
    botId: "b",
    model: "n",
    source: "routine",
    usage,
    now: NOON,
  });
  recordServerUsage(db, {
    botId: "b",
    model: "m",
    source: "group",
    usage,
    now: NOON,
  });
  assert.equal(readServerUsage(db).length, 4);
});

test("a call without usage counts as a call without data and cost", () => {
  const db = freshDb();
  recordServerUsage(db, {
    botId: "b",
    model: undefined,
    source: "group",
    usage: undefined,
    now: NOON,
  });
  const [row] = readServerUsage(db);
  assert.equal(row.model, "");
  assert.equal(row.calls, 1);
  assert.equal(row.callsWithoutUsage, 1);
  assert.equal(row.costUsd, undefined);
});

test("recordServerUsage drops rows older than the kept window", () => {
  const db = freshDb();
  const usage = { inputTokens: 1 };
  const old = new Date(2026, 0, 1, 12).getTime();
  recordServerUsage(db, {
    botId: "b",
    model: "m",
    source: "routine",
    usage,
    now: old,
  });
  recordServerUsage(db, {
    botId: "b",
    model: "m",
    source: "routine",
    usage,
    now: NOON,
  });
  assert.deepEqual(
    readServerUsage(db).map((row) => row.day),
    ["2026-06-10"],
  );
});

test("recordServerUsage never throws", () => {
  const broken = {
    prepare: () => {
      throw new Error("boom");
    },
  } as unknown as DatabaseSync;
  assert.doesNotThrow(() =>
    recordServerUsage(broken, {
      botId: "b",
      model: "m",
      source: "routine",
      usage: undefined,
    }),
  );
});

test("GET returns server rows apart; PUT leaves them alone", async () => {
  const db = freshDb();
  recordServerUsage(db, {
    botId: "b",
    model: "m",
    source: "routine",
    usage: { inputTokens: 3 },
    now: NOON,
  });
  await handlePutUsage(
    new Request("http://x/api/usage", {
      method: "PUT",
      body: JSON.stringify({ records: [] }),
    }),
    db,
  );
  const body = (await handleGetUsage(db).json()) as {
    records: unknown[];
    server: { botId: string; calls: number }[];
  };
  assert.deepEqual(body.records, []);
  assert.equal(body.server.length, 1);
  assert.equal(body.server[0].calls, 1);
});

test("DELETE clears the server rows; with botId only that bot's", () => {
  const db = freshDb();
  for (const botId of ["a", "b"]) {
    recordServerUsage(db, {
      botId,
      model: "m",
      source: "routine",
      usage: undefined,
      now: NOON,
    });
  }
  handleDeleteUsage(db, "a");
  assert.deepEqual(
    readServerUsage(db).map((r) => r.botId),
    ["b"],
  );
  handleDeleteUsage(db);
  assert.equal(readServerUsage(db).length, 0);
  clearServerUsage(db);
});

test("recordAnsweredCall uses the failover model and skips failed calls", () => {
  const db = freshDb();
  const request = {
    modelId: "own",
    config: { model: "cfg" },
  } as unknown as ChatRequest;
  recordAnsweredCall(db, {
    botId: "b",
    source: "routine",
    request,
    outcome: { status: 502, body: { error: "x" } },
  });
  assert.equal(readServerUsage(db).length, 0);
  recordAnsweredCall(db, {
    botId: "b",
    source: "group",
    request,
    outcome: {
      status: 200,
      body: {
        text: "hi",
        usage: { inputTokens: 2 },
        failover: { toModel: "backup" },
      },
    },
  });
  recordAnsweredCall(db, {
    botId: "b",
    source: "group",
    request,
    outcome: { status: 200, body: { text: "hi" } },
  });
  const rows = readServerUsage(db);
  assert.deepEqual(rows.map((r) => r.model).sort(), ["backup", "own"]);
});

test("automation calls are stored apart from routine calls of the same model", () => {
  const db = freshDb();
  const usage = { inputTokens: 1 };
  for (const source of ["routine", "automation"] as const) {
    recordServerUsage(db, { botId: "b", model: "m", source, usage, now: NOON });
  }
  assert.deepEqual(
    readServerUsage(db)
      .map((r) => r.source)
      .sort(),
    ["automation", "routine"],
  );
});
