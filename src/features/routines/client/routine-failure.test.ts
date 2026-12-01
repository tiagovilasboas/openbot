import assert from "node:assert/strict";
import test from "node:test";
import { showsLastRunFailed } from "./routine-failure.ts";

test("shows only when the last finished run failed and has a time", () => {
  assert.equal(
    showsLastRunFailed({ lastRunStatus: "failed", lastRunAt: 5 }),
    true,
  );
  assert.equal(
    showsLastRunFailed({ lastRunStatus: "succeeded", lastRunAt: 5 }),
    false,
  );
  assert.equal(
    showsLastRunFailed({ lastRunStatus: null, lastRunAt: null }),
    false,
  );
  assert.equal(
    showsLastRunFailed({ lastRunStatus: "failed", lastRunAt: null }),
    false,
  );
});
