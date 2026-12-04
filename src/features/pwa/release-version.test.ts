import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { parseReleaseTag } from "./release-version.ts";

describe("parseReleaseTag", () => {
  it("drops the v and the trailing newline from a release tag", () => {
    assert.equal(parseReleaseTag("v0.10.1\n"), "0.10.1");
  });

  it("ignores tags that are not a plain vX.Y.Z release", () => {
    assert.equal(parseReleaseTag("v0.10.1-3-gabc1234"), undefined);
    assert.equal(parseReleaseTag("nightly"), undefined);
    assert.equal(parseReleaseTag(""), undefined);
  });
});
