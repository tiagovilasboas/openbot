import assert from "node:assert/strict";
import { test } from "node:test";
import {
  failureReason,
  failureRule,
  isNothingNew,
  isReportedFailure,
  NO_UPDATE_MARKER,
  REPORT_FAILURE_MARKER,
  routinePrompt,
} from "./silent-run.ts";

test("a silent routine prompt carries the marker rule in its language", () => {
  assert.doesNotMatch(routinePrompt("Veja os PRs", false, "pt"), /no-update/);
  assert.match(
    routinePrompt("Veja os PRs", true, "pt"),
    /nada novo.*\[\[no-update\]\]/,
  );
  assert.match(routinePrompt("Check PRs", true, "en"), /nothing new/);
  assert.match(routinePrompt("Revisa", true, "es"), /nada nuevo/);
});

test("only a reply that is just the marker is nothing new", () => {
  assert.equal(isNothingNew(NO_UPDATE_MARKER), true);
  assert.equal(isNothingNew("  [[NO-UPDATE]]\n"), true);
  assert.equal(isNothingNew("[SILENT]"), true);
  assert.equal(isNothingNew(`Two PRs merged. ${NO_UPDATE_MARKER}`), false);
  assert.equal(isNothingNew(""), false);
});

test("every language tells the model about the failure marker", () => {
  for (const language of ["pt", "en", "es"] as const)
    assert.match(failureRule(language), /\[\[report-failure\]\]/);
});

test("the failure rule stays out of the task text", () => {
  for (const silent of [true, false])
    assert.doesNotMatch(routinePrompt("x", silent, "pt"), /report-failure/);
  assert.equal(routinePrompt("diga olá", false, "pt"), "diga olá");
});

test("a reply containing the failure marker is a reported failure", () => {
  assert.equal(isReportedFailure(REPORT_FAILURE_MARKER), true);
  assert.equal(isReportedFailure("No access. [[REPORT-FAILURE]]"), true);
  assert.equal(isReportedFailure("All fine"), false);
  assert.equal(
    isReportedFailure("Echo: include [[report-failure]] in the reply"),
    false,
  );
});

test("the failure reason is the reply without the marker", () => {
  assert.equal(
    failureReason("[[report-failure]] Token expired", "en"),
    "Token expired",
  );
  assert.equal(failureReason("Down [[Report-Failure]]", "en"), "Down");
  assert.match(failureReason(" [[report-failure]] ", "pt"), /falha/);
  assert.match(failureReason("[[report-failure]]", "es"), /fallo/);
  assert.match(failureReason("[[report-failure]]", "en"), /failure/);
});
