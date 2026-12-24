#!/bin/bash
# Every test of the site, on this computer, as GitHub runs them before a change goes live (.github/workflows/site.yml):
#   scripts/test.sh                        # builds the site, then all of it (half an hour; GitHub shares it out)
#   scripts/test.sh unit                   # no browsers: setup codes, drawings, translations, links, the Worker (seconds)
#   scripts/test.sh browser [options]      # the browser tests; options go to Playwright, e.g. --project=iphone -g "colours"
#   scripts/test.sh live                   # a new visitor's path on the live site itself
# With only one Chromium installed: PW_CHROMIUM=/path/to/chromium scripts/test.sh
set -eu
cd "$(dirname "$0")/.."
what="${1:-all}"
[ $# -gt 0 ] && shift
case "$what" in all|unit|browser|live) ;; *) sed -n '2,8p' "$0"; exit 2 ;; esac
[ -d tests/node_modules ] || (cd tests && npm ci --no-fund --no-audit)
if [ "$what" != unit ] && [ -z "${PW_CHROMIUM:-}" ]; then (cd tests && npx playwright install chromium webkit firefox >/dev/null); fi
[ "$what" = live ] || scripts/build.sh
case "$what" in all|unit) (cd tests && npm run --silent unit) ;; esac
case "$what" in all|browser) (cd tests && npm run --silent browser -- "$@") ;; esac
if [ "$what" = live ]; then (cd tests && npm run --silent live -- --project=desktop --project=iphone "$@"); fi
