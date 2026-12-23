#!/bin/bash
# Tests for scripts/clean.sh, run against a throwaway copy of the repo layout in a temp folder:
#   scripts/clean.test.sh
# It only ever deletes the temp folder it made.
set -u
SCRIPT="$(cd "$(dirname "$0")" && pwd)/clean.sh"
SANDBOX="$(mktemp -d "${TMPDIR:-/tmp}/walkerprosite-cleantest-XXXXXX")"
trap 'rm -rf -- "$SANDBOX"' EXIT
FAILS=0
check() { if eval "$2"; then echo "ok   $1"; else echo "FAIL $1"; FAILS=$((FAILS + 1)); fi; }

REPO="$SANDBOX/walker-pro-site"
mkdir -p "$REPO/scripts" "$REPO/_site" "$REPO/.jekyll-cache" "$REPO/scratch" "$REPO/vendor/bundle" \
  "$REPO/contact-worker/.wrangler/tmp" "$REPO/tests/node_modules/playwright" "$REPO/assets" "$REPO/scripts/__pycache__"
cp "$SCRIPT" "$REPO/scripts/clean.sh"
echo page > "$REPO/_site/index.html"; echo c > "$REPO/.jekyll-cache/x"; echo s > "$REPO/scratch/shot.png"
echo g > "$REPO/vendor/bundle/gem"; echo w > "$REPO/contact-worker/.wrangler/tmp/b.js"; echo p > "$REPO/scripts/__pycache__/i.pyc"
echo n > "$REPO/tests/node_modules/playwright/index.js"
echo source > "$REPO/assets/site.css"; echo "keep me" > "$REPO/scratch/tracked.txt"
git -C "$REPO" init -q && git -C "$REPO" add assets scripts/clean.sh && git -C "$REPO" add -f scratch/tracked.txt
git -C "$REPO" -c user.email=t@t -c user.name=t commit -qm init

out="$("$REPO/scripts/clean.sh")"
check "dry run deletes nothing" '[ -e "$REPO/_site/index.html" ] && [ -e "$REPO/scratch/shot.png" ]'
check "dry run lists the built site" 'printf "%s" "$out" | grep -q "_site"'
check "dry run keeps vendor without --deep" '! printf "%s" "$out" | grep -q "$REPO/vendor"'
check "tracked files are never listed for deletion" 'printf "%s" "$out" | grep -q "tracked by git: never deleted"'

"$REPO/scripts/clean.sh" --apply >/dev/null
check "apply removes the build output" '[ ! -e "$REPO/_site" ] && [ ! -e "$REPO/.jekyll-cache" ] && [ ! -e "$REPO/contact-worker/.wrangler" ] && [ ! -e "$REPO/scripts/__pycache__" ]'
check "apply empties scratch" '[ ! -e "$REPO/scratch/shot.png" ]'
check "apply keeps source and tracked files" '[ -e "$REPO/assets/site.css" ] && [ -e "$REPO/scripts/clean.sh" ] && [ -e "$REPO/scratch/tracked.txt" ]'
check "apply keeps vendor and the tests' packages without --deep" '[ -e "$REPO/vendor/bundle/gem" ] && [ -e "$REPO/tests/node_modules/playwright/index.js" ]'

"$REPO/scripts/clean.sh" --deep --apply >/dev/null
check "deep apply removes vendor and the tests' packages" '[ ! -e "$REPO/vendor" ] && [ ! -e "$REPO/tests/node_modules" ]'

OTHER="$SANDBOX/another-project"; mkdir -p "$OTHER/scripts" "$OTHER/_site"; cp "$SCRIPT" "$OTHER/scripts/clean.sh"
git -C "$OTHER" init -q
"$OTHER/scripts/clean.sh" --apply >/dev/null 2>&1; code=$?
check "refuses to run in another checkout" '[ $code -ne 0 ] && [ -e "$OTHER/_site" ]'

[ $FAILS -eq 0 ] && echo "All passed" || { echo "$FAILS failed"; exit 1; }
