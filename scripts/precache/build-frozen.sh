#!/bin/bash
# Build a frozen production copy of the client at one commit, for the precache measure (punch list #455).
# Usage: bash scripts/precache/build-frozen.sh <repo> <out-root> <sha>...   (<repo> holds node_modules; <out-root> is outside the repo)
# No type check (vite build only), no share cards, made-up Supabase address: the precache does not depend on any of them.
set -u
REPO="$1"; OUT="$2"; shift 2
for SHA in "$@"; do
  SHORT=$(git -C "$REPO" rev-parse --short=9 "$SHA")
  WT="$OUT/wt-$SHORT"; DEST="$OUT/dist-$SHORT"
  [ -f "$DEST/sw.js" ] && { echo "$SHORT already built"; continue; }
  git -C "$REPO" worktree add --detach "$WT" "$SHA" >/dev/null 2>&1 || { echo "$SHORT worktree failed"; continue; }
  ln -s "$REPO/node_modules" "$WT/node_modules"
  START=$(date +%s)
  ( cd "$WT" && HELP_SHARE_CARDS=0 VITE_SUPABASE_URL=https://example.supabase.co VITE_SUPABASE_ANON_KEY=made-up-anon-key \
      node --max-old-space-size=8192 node_modules/vite/bin/vite.js build > "$OUT/build-$SHORT.log" 2>&1 )
  RC=$?
  if [ $RC -eq 0 ] && [ -f "$WT/dist/sw.js" ]; then
    rm -rf "$DEST"; mv "$WT/dist" "$DEST"; echo "$SHORT" > "$DEST/FROZEN_AT"
    echo "$SHORT built in $(( $(date +%s) - START ))s"
  else
    echo "$SHORT FAILED rc=$RC (see build-$SHORT.log)"
  fi
  rm -f "$WT/node_modules"; git -C "$REPO" worktree remove --force "$WT" >/dev/null 2>&1
done
echo ALL DONE
