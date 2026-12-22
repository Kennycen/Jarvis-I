#!/bin/bash
# Fails if anything still points at a folder that has moved: showcase/ (first became app/) and app/ (now apps/ and agent/).
# Design notes, plans, decisions and the handoff log talk about the past, so they may name the old folders.
cd "$(dirname "$0")/.."
hits="$(git grep -nIE '(^|[^A-Za-z0-9_@/.-])(showcase/|app/(tauri|jarvis|panel|onboarding|phone|desktop\.html))' -- . \
  ':!docs/design' ':!docs/superpowers' ':!docs/decisions' ':!docs/HANDOFF.md' ':!scripts/check-paths.sh' || true)"
if [ -n "$hits" ]; then echo "FAIL: old folder paths found:"; echo "$hits"; exit 1; fi
echo "PASS: no old folder paths"
