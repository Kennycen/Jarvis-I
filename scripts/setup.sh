#!/bin/bash
# One-time (and safe to repeat) setup for JARVIS on a Mac with Apple silicon.
# It checks what is missing, installs it, builds the app and puts Jarvis.app in /Applications.
# Each stage prints one plain line. If something fails, it says what to do and stops.
set -uo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
cd "$ROOT"

step() { echo "▸ $*"; }
fail() { echo; echo "✗ $1"; [ -n "${2:-}" ] && echo "  $2"; exit 1; }

[ "$(uname)" = "Darwin" ] || fail "JARVIS builds on a Mac only." "This folder is set up for macOS."
[ "$(uname -m)" = "arm64" ] || fail "This needs a Mac with Apple silicon (M1 or newer)." ""

# Only Jarvis.app is installed, so skip the .dmg: making it can fail on its own ("Resource busy" unmounting).
export TAURI_BUNDLES="${TAURI_BUNDLES:-app}"
[ -f "$HOME/.cargo/env" ] && . "$HOME/.cargo/env"

step "Checking Xcode command line tools"
xcode-select -p >/dev/null 2>&1 || fail "Apple's command line tools are missing." "Run  xcode-select --install  , wait for it to finish, then run this script again."

step "Checking Node.js"
if ! command -v node >/dev/null 2>&1; then
  fail "Node.js is missing." "Install it from https://nodejs.org (version 22 or newer), then run this script again."
fi
[ "$(node -p 'process.versions.node.split(".")[0]')" -ge 22 ] || fail "Node.js is too old ($(node -v))." "Install version 22 or newer from https://nodejs.org, then run this script again."

step "Checking Rust"
if ! command -v cargo >/dev/null 2>&1; then
  echo "  Rust is not installed; installing it now (this takes a few minutes)."
  curl --proto '=https' --tlsv1.2 -sSf https://sh.rustup.rs | sh -s -- -y >/dev/null 2>&1 || fail "Could not install Rust." "Install it from https://rustup.rs, then run this script again."
  . "$HOME/.cargo/env"
fi

step "Checking the Tauri tool"
if ! cargo tauri --version >/dev/null 2>&1; then
  echo "  Installing the Tauri tool (first time only, a few minutes)."
  cargo install tauri-cli --version "^2" --locked >/dev/null 2>&1 || fail "Could not install the Tauri tool." "Check your internet connection and run this script again."
fi

step "Installing the assistant's parts (npm)"
( cd agent && npm ci --no-audit --no-fund >/dev/null 2>&1 ) || fail "Could not install the assistant's parts." "Check your internet connection and run this script again."

step "Signing with this Mac's own certificate, so permissions survive rebuilds (macOS asks once more after this change)"

step "Building JARVIS (the first time takes several minutes)"
"$ROOT/scripts/build.sh" >/tmp/jarvis-build.log 2>&1 || fail "The build failed." "The details are in /tmp/jarvis-build.log"
APP="$(ls -d "$ROOT"/apps/desktop/src-tauri/target/release/bundle/macos/Jarvis.app 2>/dev/null | head -1)"
[ -n "$APP" ] || fail "The build finished but Jarvis.app was not found." "Look in /tmp/jarvis-build.log"

step "Copying Jarvis to Applications"
rm -rf /Applications/Jarvis.app
ditto "$APP" /Applications/Jarvis.app || fail "Could not copy Jarvis.app to /Applications." ""

echo
echo "✓ Done. Open Jarvis from Applications (or Spotlight) to start the setup guide."
