#!/bin/sh
# Builds the engines the MCP server runs, from pinned commits of the tool repos:
#   engines/tournament  social_tournament as WASM for Node (tournament_cards_client/wasm)
#   engines/drill       the DOM-free modules of the Drill Designer (tt-exercises-vis/src/js)
# Needs git, a Rust toolchain with the wasm32-unknown-unknown target and wasm-pack.
set -eu

TOURNAMENT_REPO=https://github.com/Flocksserver/tournament_cards_client.git
TOURNAMENT_REF=572917a2a347029a8838eab207c80f2cf9ddf8ea
DRILL_REPO=https://github.com/Flocksserver/tt-exercises-vis.git
DRILL_REF=67659a1f4a3199fb568a81079c19e9449016956b
DRILL_MODULES="i18n notation geometry resolver replies sequence examples renderer"

cd "$(dirname "$0")/.."
ROOT=$(pwd)
CACHE="$ROOT/.cache"
mkdir -p "$CACHE"

checkout() { # name repo ref
  dir="$CACHE/$1"
  if [ ! -d "$dir/.git" ]; then git init -q "$dir"; git -C "$dir" remote add origin "$2"; fi
  if [ "$(git -C "$dir" rev-parse -q --verify HEAD 2>/dev/null || true)" != "$3" ]; then
    git -C "$dir" fetch -q --depth 1 origin "$3"
    git -C "$dir" checkout -q --detach FETCH_HEAD
  fi
}

checkout tournament "$TOURNAMENT_REPO" "$TOURNAMENT_REF"
rm -rf engines/tournament
wasm-pack build --release --target nodejs --no-pack --out-dir "$ROOT/engines/tournament" "$CACHE/tournament/wasm"
rm -f engines/tournament/.gitignore
# wasm-pack emits CommonJS; this package is ESM.
echo '{ "type": "commonjs" }' > engines/tournament/package.json

checkout drill "$DRILL_REPO" "$DRILL_REF"
rm -rf engines/drill
mkdir -p engines/drill
for m in $DRILL_MODULES; do cp "$CACHE/drill/src/js/$m.js" engines/drill/; done
cp "$CACHE/drill/README.md" engines/drill/notation.en.md
cp "$CACHE/drill/README.de.md" engines/drill/notation.de.md

printf 'tournament_cards_client %s\ntt-exercises-vis %s\n' "$TOURNAMENT_REF" "$DRILL_REF" > engines/VERSIONS
echo "engines built:"; ls engines/tournament engines/drill
