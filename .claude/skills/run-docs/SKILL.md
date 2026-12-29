---
name: run-docs
description: Run, check, test or verify the CerberAuth docs repository and its tooling. Use to run the content checks CI runs, sync or verify the vulnerability catalog and the CLI reference against the tool checkouts, list the pending releases, or render the diagrams and screenshot them.
---

# Run the CerberAuth docs tooling

This repository holds MDX content only. The site that renders it is maintained
elsewhere, so there is no dev server here. What runs is `scripts/*.mjs`: the
content checker, the vulnerability catalog and CLI reference syncs (against the
tool repositories checked out next to this one), the release ledgers, and the
diagram renderer. `.claude/skills/run-docs/smoke.sh` drives all of them. Paths
are relative to the repository root.

## Prerequisites

Node 22 or later (`.nvmrc` pins 24, Node 26 works), Go for `cli`, an
authenticated `gh` for `releases`, and `/usr/bin/google-chrome` for `diagrams`
and `shot`. The tool repositories (`vulnapi`, `jwtop`, `baasguard`,
`proxyaudit`, `cache-detective`) are expected in the parent directory
(override with `CERBERAUTH_SOURCES`).

```bash
npm ci
```

## Run (agent path)

```bash
.claude/skills/run-docs/smoke.sh ci                 # what CI runs: check, prettier, release ledgers offline
.claude/skills/run-docs/smoke.sh catalog            # catalog vs ../<tool> checkouts
.claude/skills/run-docs/smoke.sh catalog findings   # catalog vs ../<tool>/.worktrees/findings
.claude/skills/run-docs/smoke.sh cli                # CLI reference vs the flags (builds each tool, ~10 s)
.claude/skills/run-docs/smoke.sh releases           # pending releases via gh; PR body to $OUT/releases-body.md
.claude/skills/run-docs/smoke.sh diagrams baffao    # render diagrams/baffao, screenshot every SVG to $OUT/
.claude/skills/run-docs/smoke.sh shot docs/en/baffao/csrf-checks.svg
.claude/skills/run-docs/smoke.sh all                # ci + catalog + cli + releases
```

Screenshots and the PR body go to `$OUT` (default `$TMPDIR/docs-smoke` or
`/tmp/docs-smoke`). Set `OUT` to your scratchpad. Each step prints `!! failed`
and the script exits 1 if any step failed. Read the PNGs to check a diagram.

Only `diagrams` writes to the repository: it re-renders the tracked SVGs. Drop
the result with `git checkout -- docs/en/<tool> docs/fr/<tool> docs/es/<tool>` when you did not
change a source.

To check a change to `scripts/check-content.mjs`, add a broken page, run it and
remove the page:

```bash
printf -- '---\ntitle: Tmp\n---\nSee [x](/docs/does-not-exist/).\n' > docs/fr/zz-tmp.mdx
node scripts/check-content.mjs 2>&1 | grep -v '^warning'   # 3 errors; the script exits 1
rm docs/fr/zz-tmp.mdx
```

The underlying scripts document their options in their header comment
(`--write`, `--scaffold`, `--verbose`, `--tool`). `--write`, `--scaffold`,
`--fix-links` and `releases:sync` change files (`--fix-links` changes the tool
checkouts). Run them only when the task asks for it.

## Gotchas

- `smoke.sh catalog` fails right now with 168 errors ("finding ... is defined by
  no tool", 0 findings). The tools' default branches have no `findings/` yet.
  CI skips the job in that case and does not report a failure. The findings live
  on the `feat/findings` branches, checked out at `../<tool>/.worktrees/findings`.
  `catalog findings` checks against those (168 findings, still 74 errors on
  2026-12-20).
- `cli` builds each tool from whatever branch its checkout is on (jwtop and
  cache-detective were on feature branches). CI uses the default branch, so a
  local result can differ from CI.
- Re-rendering Mermaid flowcharts changes the edge coordinates of
  `choose-pattern`, `csrf-checks` and `token-cache` (every locale) even when the
  source did not change. Commit only the SVGs whose source you edited.
- npm 11 blocks puppeteer's postinstall, so no Chrome is downloaded. That is
  fine: the renderer uses `CHROME_PATH`. The Excalidraw export loads
  `esm.sh`, so it needs network access.
- `npm run check` always prints 19 warnings (missing `description`, `fr/` folders
  with only `_meta.yml`) on stderr. They are not failures. Look for `error`.
- `releases:check` warns about pending releases. Only `--no-pending` (the
  Releases workflow on PRs that touch `releases/`) fails on them.
- Prettier ignores `docs/` on purpose. Never run `npm run format` to fix MDX.

## Troubleshooting

- `finding X is defined by no tool` for every page: the checkouts have no
  `findings/`. Use `catalog findings`.
- `French page without an English page` or ``uses the English prefix, expected `/fr/docs/` ``:
  a French page links to `/docs/...` or has no `docs/en/` counterpart.
