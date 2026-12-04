import { execFileSync } from "node:child_process";

const RELEASE_TAG = /^v(\d+\.\d+\.\d+)$/;

/** "v0.10.1" becomes "0.10.1"; anything that is not a release tag is dropped. */
export function parseReleaseTag(tag: string): string | undefined {
  return RELEASE_TAG.exec(tag.trim())?.[1];
}

/**
 * The version of the latest `vX.Y.Z` tag behind this checkout, read at build
 * time. Releases are tags (docs/git-conventions.md), so this is what the app
 * shows. Undefined when git or the tags are missing, and the label is hidden.
 */
export function readReleaseVersion(): string | undefined {
  try {
    const tag = execFileSync(
      "git",
      ["describe", "--tags", "--abbrev=0", "--match", "v*"],
      { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] },
    );
    return parseReleaseTag(tag);
  } catch {
    return undefined;
  }
}
