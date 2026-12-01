import assert from "node:assert/strict";
import test from "node:test";
import {
  AUTOMATION_RUNS_PER_HOUR,
  createAutomationRateLimiter,
} from "./automation-rate-limit.ts";

test("allows up to the cap and refuses the next one", () => {
  const limiter = createAutomationRateLimiter();
  for (let i = 0; i < AUTOMATION_RUNS_PER_HOUR; i++) {
    assert.equal(limiter.take(1_000 + i).ok, true);
  }
  const refused = limiter.take(2_000);
  assert.equal(refused.ok, false);
  if (!refused.ok) assert.ok(refused.retryAfterSeconds >= 1);
});

test("the window slides: old runs stop counting", () => {
  const limiter = createAutomationRateLimiter(2);
  const hour = 60 * 60_000;
  assert.equal(limiter.take(0).ok, true);
  assert.equal(limiter.take(10 * 60_000).ok, true);
  const refused = limiter.take(20 * 60_000);
  assert.deepEqual(refused, { ok: false, retryAfterSeconds: 2400 });
  assert.equal(limiter.take(hour).ok, true);
  assert.equal(limiter.take(hour + 1).ok, false);
  assert.equal(limiter.take(hour + 10 * 60_000).ok, true);
});
