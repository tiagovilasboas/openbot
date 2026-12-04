# Git conventions

These conventions apply to human and automated contributions.

## Commits

- Write the subject and any body in English. Documentation and discussion may be in English or Brazilian Portuguese.
- Use a short, descriptive subject in the imperative, such as `Add calendar connection` or `Fix tool approval flow`.
- Keep each commit focused on a coherent change. Explain the reason and relevant context in the body when the subject is not enough.
- A type prefix such as `feat:` or `docs:` is optional; do not add one without making the message clearer.
- Do not include credentials, private data, or AI co-author attribution in commit messages or metadata.

## Branches and pull requests

- Open a PR for a small, coherent delivery of value, not for every file, commit or conversation turn. Group related adjustments and documentation into the same delivery; update an existing PR when they belong to its scope.
- Before opening a PR, state the outcome and acceptance criteria. Split genuinely independent deliveries or changes that are too large to review safely; avoid both artificial fragmentation and unrelated batches.
- Use descriptive branch names, for example `docs/git-conventions` or `feat/calendar-read`.
- Keep pull requests focused and describe the change, checks performed, and remaining limitations.
- Run the checks documented in [CONTRIBUTING.md](../CONTRIBUTING.md). Do not bypass hooks to make a failing check appear successful.
- Follow repository protections and wait for actual passing CI checks before merging. A pull request with no CI execution is not green.

The English-language rule is a contributor and agent guide; the current documentation gate does not automatically verify commit language.

## Releases

- Publish a GitHub release after each merged delivery that changes what the app does (a feature or a fix). Documentation-only or CI-only merges do not get one. Merges that land together may share a release.
- Versions follow SemVer with a `vX.Y.Z` tag. Before 1.0, a release with any feature bumps the minor version; a release with only fixes bumps the patch.
- The tag is the version. `package.json` is a private app manifest and its `version` is not bumped per release. The menu shows the latest `vX.Y.Z` tag behind the build, read by `next.config.ts`; a checkout without tags shows no version.
- Tag the merge commit on `main` and let GitHub write the notes from the merged pull requests:
  `gh release create vX.Y.Z --repo tiagovilasboas/openbot --target <merge-sha> --title vX.Y.Z --generate-notes`
- Read the release back (`gh release view vX.Y.Z`) and report its URL.
