#!/bin/bash
# Disk hygiene for the Walker Pro site: lists (and with --apply, deletes) regenerable output this repo left on the Mac.
#
#   scripts/clean.sh            # dry run: list everything with its size, delete nothing
#   scripts/clean.sh --apply    # delete the items under "Will delete"
#   scripts/clean.sh --deep     # dry run that also lists slow-to-rebuild items (bundler's vendor/, node_modules)
#   scripts/clean.sh --deep --apply
#
# It only touches paths named here, inside this repo (the main checkout and its .worktrees). It never touches
# source, tracked files, uncommitted work, shared caches (~/.npm, ~/.gem, ~/.bundle) or other projects.
# Works with macOS's bash 3.2.
set -u

APPLY=0; DEEP=0
for arg in "$@"; do
  case "$arg" in
    --apply) APPLY=1 ;;
    --deep) DEEP=1 ;;
    -h|--help) sed -n '2,10p' "$0"; exit 0 ;;
    *) echo "Unknown option: $arg (use --apply and/or --deep, or nothing for a dry run)"; exit 2 ;;
  esac
done

HERE="$(cd "$(dirname "$0")/.." && pwd)"
# The main checkout, even when this runs from a worktree
MAIN="$(cd "$(git -C "$HERE" rev-parse --path-format=absolute --git-common-dir)/.." && pwd)"
case "$MAIN" in
  */walker-pro-site) ;;
  *) echo "Expected the walker-pro-site checkout, found $MAIN: stopping"; exit 1 ;;
esac
DISK=/System/Volumes/Data
[ -d "$DISK" ] || DISK=/

kb() { du -sk "$1" 2>/dev/null | awk '{print $1}'; }
human() { awk -v k="${1:-0}" 'BEGIN { if (k >= 1048576) printf "%.1f GB", k/1048576; else if (k >= 1024) printf "%.1f MB", k/1024; else printf "%d KB", k }'; }
free_kb() { df -k "$DISK" | awk 'NR==2 {print $4}'; }

DELETE=(); NOTES=(); SIZES=(); REVIEW=()
add_delete() { # path note
  [ -e "$1" ] || return 0
  # Never anything git tracks
  if [ -n "$(git -C "$(dirname "$1")" ls-files -- "$(basename "$1")" 2>/dev/null | head -1)" ]; then
    REVIEW+=("$(printf '%10s  %s\n           %s' "$(human "$(kb "$1")")" "$1" "tracked by git: never deleted")"); return 0
  fi
  DELETE+=("$1"); NOTES+=("$2"); SIZES+=("$(kb "$1")")
}

# ---------------------------------------------------------------- processes
# Jekyll, wrangler or node runs from this repo
ACTIVE=()
while read -r pid command; do
  [ "$pid" = "$$" ] && continue
  case "$command" in *clean.sh*|*clean.test.sh*) continue ;; esac
  case "$command" in *"$MAIN"*) ;; *) continue ;; esac
  case "$command" in *jekyll*|*wrangler*|*node*|*ruby*|*workerd*) ACTIVE+=("$pid  $(printf '%s' "$command" | cut -c1-110)") ;; esac
done < <(ps -axo pid=,command=)
# A process started inside the repo with a relative command line only shows the repo in its working folder
for pid in $(pgrep -f 'jekyll|wrangler|workerd' 2>/dev/null); do
  cwd="$(lsof -a -d cwd -p "$pid" -Fn 2>/dev/null | sed -n 's/^n//p')"
  case "$cwd" in "$MAIN"|"$MAIN"/*) ACTIVE+=("$pid  $(ps -o command= -p "$pid" | cut -c1-110) (in $cwd)") ;; esac
done

# ---------------------------------------------------------------- the checkouts
CHECKOUTS=("$MAIN")
if [ -d "$MAIN/.worktrees" ]; then
  for w in "$MAIN"/.worktrees/*/; do [ -d "$w" ] && CHECKOUTS+=("${w%/}"); done
fi

for c in "${CHECKOUTS[@]}"; do
  label="${c#$MAIN}"; label="${label#/}"; [ -z "$label" ] && label="main checkout"
  add_delete "$c/_site" "Jekyll's built site ($label)"
  add_delete "$c/.jekyll-cache" "Jekyll cache ($label)"
  add_delete "$c/.sass-cache" "Sass cache ($label)"
  add_delete "$c/.jekyll-metadata" "Jekyll incremental-build metadata ($label)"
  add_delete "$c/contact-worker/.wrangler" "wrangler's local dev state and bundles ($label)"
  for p in "$c/scripts/__pycache__"; do add_delete "$p" "Python bytecode cache ($label)"; done
  if [ -d "$c/scratch" ]; then
    for item in "$c"/scratch/* "$c"/scratch/.[!.]*; do
      [ -e "$item" ] && add_delete "$item" "scratch file ($label)"
    done
  fi
  if [ $DEEP = 1 ]; then
    add_delete "$c/vendor" "bundler's gems (--deep; bundle install brings them back) ($label)"
    add_delete "$c/contact-worker/node_modules" "npm packages (--deep) ($label)"
    add_delete "$c/tests/node_modules" "the tests' npm packages (--deep; scripts/test.sh brings them back) ($label)"
    add_delete "$c/tests/old-browsers/node_modules" "npm packages for the old-browser tests (--deep) ($label)"
  fi
  if [ "$c" != "$MAIN" ]; then
    dirty="$(git -C "$c" status --porcelain 2>/dev/null | wc -l | xargs)"
    branch="$(git -C "$c" branch --show-current 2>/dev/null)"
    REVIEW+=("$(printf '%10s  %s\n           %s' "$(human "$(kb "$c")")" "$c" "worktree on ${branch:-detached HEAD}, $dirty uncommitted change(s): git worktree remove it once its task is done")")
  fi
done

# ---------------------------------------------------------------- report
echo "Walker Pro site disk hygiene ($([ $APPLY = 1 ] && echo apply || echo dry run)$([ $DEEP = 1 ] && echo ', deep'))"
echo "Free on $DISK: $(human "$(free_kb)")"
echo
echo "Biggest folders in the repo:"
du -sk "$MAIN"/* "$MAIN"/.git "$MAIN"/.worktrees 2>/dev/null | sort -rn | head -6 | while read -r k p; do printf '%10s  %s\n' "$(human "$k")" "$p"; done
echo
if [ ${#ACTIVE[@]} -gt 0 ]; then
  echo "Running from this repo (nothing is deleted while these run):"
  printf '  %s\n' "${ACTIVE[@]}"; echo
fi

total=0
echo "Will delete (regenerable):"
if [ ${#DELETE[@]} -eq 0 ]; then
  echo "  nothing"
else
  i=0
  while [ $i -lt ${#DELETE[@]} ]; do
    printf '%10s  %s\n           %s\n' "$(human "${SIZES[$i]}")" "${DELETE[$i]}" "${NOTES[$i]}"
    total=$((total + ${SIZES[$i]:-0})); i=$((i + 1))
  done
fi
echo "  Total: $(human $total)"
echo
[ $DEEP = 0 ] && echo "Keeping: vendor/ and node_modules (slow to rebuild; --deep includes them)" && echo
if [ ${#REVIEW[@]} -gt 0 ]; then
  echo "Needs your call (listed only, never deleted by this script):"
  printf '%s\n' "${REVIEW[@]}"
  echo
fi

if [ $APPLY = 0 ]; then
  echo "Dry run: nothing deleted. Run scripts/clean.sh --apply to delete the items above."
  exit 0
fi
if [ ${#ACTIVE[@]} -gt 0 ]; then
  echo "Not deleting: a preview server or wrangler run from this repo is still running. Stop it and try again."
  exit 1
fi

before="$(free_kb)"
i=0
while [ $i -lt ${#DELETE[@]} ]; do
  p="${DELETE[$i]}"
  case "$p" in
    "$MAIN"/*) rm -rf -- "$p" && echo "Deleted $p" ;;
    *) echo "Skipped $p (outside the repo)" ;;
  esac
  i=$((i + 1))
done
after="$(free_kb)"
echo
echo "Freed $(human $((after - before))) (estimated $(human $total)). Free on $DISK: $(human "$after")"
