#!/usr/bin/env bash
# Sync a local Obsidian vault into this repo and ingest it into the automata DB.
#
# Default source (Casey's iCloud Obsidian BJJ vault):
#   /Users/hellbentactual/Library/Mobile Documents/iCloud~md~obsidian/Documents/BJJ/BJJ
#
# Usage (on your Mac, from the repo root):
#   ./scripts/sync-obsidian-vault.sh
#   ./scripts/sync-obsidian-vault.sh "/path/to/other/vault"
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
DEFAULT_VAULT="/Users/hellbentactual/Library/Mobile Documents/iCloud~md~obsidian/Documents/BJJ/BJJ"
SRC="${1:-$DEFAULT_VAULT}"
DEST="$ROOT/notes/obsidian/vault"

if [[ ! -d "$SRC" ]]; then
  echo "Vault not found: $SRC" >&2
  echo "Open this repo on the machine that has the Obsidian vault, or pass the correct path." >&2
  exit 1
fi

mkdir -p "$DEST"
echo "Syncing:"
echo "  from: $SRC"
echo "  to:   $DEST"

if command -v rsync >/dev/null 2>&1; then
  rsync -a --delete \
    --exclude '.obsidian/' \
    --exclude '.trash/' \
    --exclude '.git/' \
    --exclude '*.mp4' \
    --exclude '*.mov' \
    --exclude '.DS_Store' \
    "$SRC"/ "$DEST"/
else
  rm -rf "$DEST"
  mkdir -p "$DEST"
  cp -R "$SRC"/. "$DEST"/
  rm -rf "$DEST/.obsidian" "$DEST/.trash" "$DEST/.git" 2>/dev/null || true
fi

NOTE_COUNT="$(find "$DEST" -type f -name '*.md' | wc -l | tr -d ' ')"
echo "Copied $NOTE_COUNT markdown notes."

node "$ROOT/scripts/ingest-obsidian.mjs" "$DEST" --label personal-obsidian

echo
echo "Done. Review data/obsidian-ingest-report.json, then commit if it looks right:"
echo "  git add data app/public/game-automata.json notes/obsidian"
echo "  git commit -m \"Ingest personal Obsidian BJJ vault\""
