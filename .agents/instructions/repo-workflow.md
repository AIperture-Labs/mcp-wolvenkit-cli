# Repository workflow

Branches, commits, pull requests, releases and tracking.
Read this before any git, branch, commit, PR or issue operation.

## Branches

- `main` — the default and stable branch, protected: no deletion, no force
  push. Releases are tagged on it. Never commit directly on `main`.
- Feature and fix branches — one per change, created from `main`, named
  `<type>/<short-description>` where `<type>` is a Conventional Commits type:
  `feat/`, `fix/`, `docs/`, `refactor/`, `perf/`, `test/`, `build/`, `ci/`,
  `chore/`, `style/`, `revert/` (e.g. `feat/archive-index`).
- Never enable automatic deletion of merged branches on the remote. Never
  delete a branch, locally or on the remote, without asking the user first.

## Commits

- Follow Conventional Commits:
  <https://www.conventionalcommits.org/en/v1.0.0/>. Read that spec when in
  doubt. Format: `type(scope): description`, with `!` after the type or
  scope, or a `BREAKING CHANGE:` footer, for a breaking change. The scope is
  the area touched (`server`, `cli`, `index`, `tools`, `deps`, `agents`,
  `readme`…).
- Keep commits small and atomic: one coherent change, no unrelated work
  mixed in.
- Commit a step only after the user has reviewed it.
- An agent may co-sign its commits and PRs with its own name and the model
  used, e.g. `Co-Authored-By: <agent> <model> <<email>>` as a commit trailer
  or at the end of a PR description. If the user opposes it, don't.

## Pull requests

- Feature or fix branch → `main` of this repository, merged with a squash
  merge. The PR title follows Conventional Commits: the squash keeps it as
  the commit message.
- This repository is a fork: GitHub offers the upstream repository as the
  default base of a new PR. Always set the base to this repository.
- Parked in-progress code (an experiment that doesn't work yet but is worth
  keeping) lives in a draft PR, with notes and findings in its description —
  not in a separate Markdown write-up.

## Releases

The project version is `version` in `pyproject.toml`. Before each tag, a
`chore(release): vX.Y.Z` PR sets it to the version about to be tagged; the
release is then tagged by hand as semver `vX.Y.Z` on `main`, once CI is
green. Never tag unless the user asks.

Pre-releases follow semver: `vX.Y.Z-alpha.N`, then `-beta.N`, then `-rc.N`,
all before `vX.Y.Z`.

The release note states what the release was tested with: the game patch,
the WolvenKit CLI version, the .NET runtime and the `mcp` SDK version.

## Tracking

Work is tracked with GitHub issues. An issue is the unit of work handed to an
agent: it states its goal and how to verify it, and the branch and PR
reference it. Prefer issues and PRs to plan or to-do files in the
repository.
