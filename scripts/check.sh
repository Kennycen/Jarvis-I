#!/bin/bash
# Every check in one command: old paths, lint, types, agent tests, shell tests and the hands helper's own tests.
# They run side by side; each prints one line, and a failing one prints its output.
set -uo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
cd "$ROOT"
[ -f "$HOME/.cargo/env" ] && . "$HOME/.cargo/env"
LOGS="$(mktemp -d)"; trap 'rm -rf "$LOGS"' EXIT

names=(); pids=()
start() { local name="$1"; shift; ( "$@" ) >"$LOGS/$name" 2>&1 & names+=("$name"); pids+=($!); }
finish() {
  for i in "${!names[@]}"; do
    if wait "${pids[$i]}"; then echo "ok    ${names[$i]}"; else echo "FAIL  ${names[$i]}"; cat "$LOGS/${names[$i]}"; failed=1; fi
  done
  names=(); pids=()
}
failed=0

shell_checks() {
  cd apps/desktop/src-tauri || return 1
  cargo clippy --all-targets -- -D warnings && cargo test || return 1
  [ "$(uname)" = "Darwin" ] || return 0
  local host; host="$(rustc -vV | sed -n 's/^host: //p')"
  "binaries/jarvis-hands-$host" --self-test && "binaries/jarvis-voice-$host" --test-turnend
}

website_checks() {
  [ -d apps/website/node_modules ] || { echo "skipped: run npm ci in apps/website first"; return 0; }
  npm --prefix apps/website run --silent check
}

start paths scripts/check-paths.sh
start website website_checks
start lint npm --prefix agent run --silent lint
start types npm --prefix agent run --silent types
start shell shell_checks
finish
# On their own: some have short deadlines, and compiling beside them makes them miss.
start agent-tests npm --prefix agent test
finish

[ "$failed" = 0 ] && echo "All checks passed."
exit "$failed"
