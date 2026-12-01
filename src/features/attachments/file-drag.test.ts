import assert from "node:assert/strict";
import test from "node:test";
import { shouldCollapseAttachments } from "./collapse-attachments.ts";
import { createDragCounter, dragCarriesFiles } from "./file-drag.ts";

test("only drags that carry files count", () => {
  assert.equal(dragCarriesFiles(["Files"]), true);
  assert.equal(dragCarriesFiles(["text/plain", "Files"]), true);
  assert.equal(dragCarriesFiles(["text/plain", "text/uri-list"]), false);
  assert.equal(dragCarriesFiles(null), false);
});

test("nested enters and leaves keep the drag active until the last leave", () => {
  const counter = createDragCounter();
  counter.enter();
  counter.enter();
  assert.equal(counter.leave(), true);
  assert.equal(counter.leave(), false);
  assert.equal(counter.leave(), false);
  counter.enter();
  counter.reset();
  assert.equal(counter.leave(), false);
});

const file = (size: number) => ({ name: "a.txt", size });

test("a few small files stay open", () => {
  assert.equal(
    shouldCollapseAttachments([file(10), file(10), file(10)]),
    false,
  );
});

test("more than three files fold", () => {
  const four = [file(1), file(1), file(1), file(1)];
  assert.equal(shouldCollapseAttachments(four), true);
});

test("a long amount of text folds even for one file", () => {
  assert.equal(shouldCollapseAttachments([file(20 * 1024)]), false);
  assert.equal(shouldCollapseAttachments([file(20 * 1024 + 1)]), true);
});
