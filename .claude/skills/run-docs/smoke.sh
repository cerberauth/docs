#!/usr/bin/env bash
# Drives the tooling of the CerberAuth docs repository (scripts/*.mjs).
# Run from the repository root: .claude/skills/run-docs/smoke.sh <command>
#
#   ci                  what CI runs: content checks, prettier, release ledgers (offline)
#   catalog [findings]  vulnerability catalog vs the tool checkouts next to this repo;
#                       `findings` uses the <tool>/.worktrees/findings worktrees instead
#   cli                 CLI reference vs the flags of the tools (builds them with Go)
#   releases            pending releases, read-only, via `gh`; PR body -> $OUT/releases-body.md
#   diagrams <tool>     render diagrams/<tool>/ to SVG, screenshot every SVG to $OUT/
#   shot <file.svg>...  screenshot SVG files to $OUT/<name>.png
#   all                 ci + catalog + cli + releases
#
# Nothing is written to the repository, except `diagrams`, which re-renders
# tracked SVGs (review `git diff`, `git checkout -- docs/*/<tool>` to drop).
set -uo pipefail

cd "$(git rev-parse --show-toplevel)" || exit 1
SOURCES="${CERBERAUTH_SOURCES:-$(dirname "$PWD")}"
OUT="${OUT:-${TMPDIR:-/tmp}/docs-smoke}"
CHROME_PATH="${CHROME_PATH:-/usr/bin/google-chrome}"
TOOLS=(vulnapi jwtop baasguard proxyaudit cache-detective)
mkdir -p "$OUT"
status=0

step() { printf '\n== %s\n' "$*"; }
run() { "$@" || { echo "!! failed ($?): $*"; status=1; }; }

ensure_deps() { [ -d node_modules/yaml ] || npm ci --silent; }

shot() {
  for svg in "$@"; do
    local name; name="$(basename "${svg%.svg}")"
    [[ "$svg" == docs/fr/* ]] && name="fr-$name"
    [[ "$svg" == docs/es/* ]] && name="es-$name"
    "$CHROME_PATH" --headless --no-sandbox --disable-gpu --hide-scrollbars \
      --window-size=1400,1000 --screenshot="$OUT/$name.png" "file://$PWD/$svg" 2>/dev/null
    echo "screenshot  $OUT/$name.png"
  done
}

cmd_ci() {
  ensure_deps
  step "content checks";      run node scripts/check-content.mjs
  step "prettier";            run npx prettier --check .
  step "release ledgers";     run node scripts/release-sync.mjs --offline
}

cmd_catalog() {
  ensure_deps
  local args=()
  if [ "${1:-}" = findings ]; then
    for t in "${TOOLS[@]}"; do args+=(--tool "$t=$SOURCES/$t/.worktrees/findings"); done
  else
    args=(--sources "$SOURCES")
  fi
  step "vulnerability catalog (${1:-$SOURCES})"; run node scripts/vulnerability-sync.mjs "${args[@]}"
}

cmd_cli() {
  ensure_deps
  step "CLI reference"; GOTOOLCHAIN=auto run node scripts/cli-sync.mjs --sources "$SOURCES"
}

cmd_releases() {
  ensure_deps
  step "releases (GitHub)"; run node scripts/release-sync.mjs --body "$OUT/releases-body.md"
  echo "PR body     $OUT/releases-body.md"
}

cmd_diagrams() {
  local tool="${1:?usage: diagrams <tool>}"
  ensure_deps
  [ -x node_modules/.bin/mmdc ] && [ -d node_modules/playwright-core ] ||
    npm install --no-save --silent @mermaid-js/mermaid-cli playwright-core
  step "render diagrams/$tool"; CHROME_PATH="$CHROME_PATH" run node scripts/render-diagrams.mjs "$tool"
  step "screenshots"
  local svgs=()
  for src in diagrams/"$tool"/*.{mmd,excalidraw} diagrams/"$tool"/{fr,es}/*.{mmd,excalidraw}; do
    [ -e "$src" ] || continue
    local base; base="$(basename "${src%.*}")"
    local locale=en
    [[ "$src" == */fr/* ]] && locale=fr
    [[ "$src" == */es/* ]] && locale=es
    svgs+=("docs/$locale/$tool/$base.svg")
  done
  shot "${svgs[@]}"
  step "changed SVGs"; git status --short -- "docs/en/$tool" "docs/fr/$tool" "docs/es/$tool"
}

case "${1:-}" in
  ci) cmd_ci ;;
  catalog) shift; cmd_catalog "$@" ;;
  cli) cmd_cli ;;
  releases) cmd_releases ;;
  diagrams) shift; cmd_diagrams "$@" ;;
  shot) shift; shot "$@" ;;
  all) cmd_ci; cmd_catalog; cmd_cli; cmd_releases ;;
  *) sed -n '2,16p' "$0"; exit 2 ;;
esac
exit $status
