#!/bin/bash
# Syncs the shared web files into dist/, then bundles with the Tauri CLI.
# scripts/build.sh        release bundle (Jarvis.app on macOS)
# scripts/build.sh dev    debug binary only, faster
# Works from any folder: it moves to apps/desktop first, where the paths below start from.
# Signing on a Mac: see below. APPLE_SIGNING_IDENTITY=- forces the basic signature.
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
cd "$ROOT/apps/desktop"
rm -rf dist && mkdir -p dist
cp -R ui/. dist/
"$ROOT/agent/scripts/bundle.sh"
# Ship a Node.js runtime with the app, for the target being built (--target <triple>, else this machine).
TARGET=""; prev=""; for a in "$@"; do [ "$prev" = "--target" ] && TARGET="$a"; prev="$a"; done
"$ROOT/agent/scripts/fetch-node.sh" ${TARGET:+"$TARGET"}
# Windows helpers: voice (Parakeet speech on the PC) and hands (windows, capture, UI Automation, OCR); macOS
# builds its Swift twins in build.rs. Linux has the voice helper only (the same Rust one as Windows).
# Always optimised: a debug voice build is far too slow at reading speech.
TRIPLE="${TARGET:-$(rustc -vV | sed -n 's/^host: //p')}"
case "$TRIPLE" in
  *-windows-*)
    mkdir -p src-tauri/binaries
    # ONNX Runtime in the voice helper needs the Visual C++ runtime, which a fresh Windows can lack (#121): it's
    # installed beside the helpers (app-local, as Microsoft allows), copied from this build machine.
    mkdir -p src-tauri/vcruntime
    sys32="$(cygpath -u "${SYSTEMROOT:-C:\\Windows}")/System32"
    for dll in msvcp140.dll msvcp140_1.dll vcruntime140.dll vcruntime140_1.dll; do cp "$sys32/$dll" src-tauri/vcruntime/; done
    for h in voice hands; do
      cargo build --release --locked --manifest-path "native/windows/$h/Cargo.toml" --target "$TRIPLE"
      cp "native/windows/$h/target/$TRIPLE/release/jarvis-$h.exe" "src-tauri/binaries/jarvis-$h-$TRIPLE.exe"
    done ;;
  *-linux-*)
    mkdir -p src-tauri/binaries
    cargo build --release --locked --manifest-path native/windows/voice/Cargo.toml --target "$TRIPLE"
    cp "native/windows/voice/target/$TRIPLE/release/jarvis-voice" "src-tauri/binaries/jarvis-voice-$TRIPLE" ;;
esac
cd src-tauri
# macOS signing: APPLE_SIGNING_IDENTITY if set, else the first Developer ID Application certificate in the keychain, else
# this Mac's own certificate (scripts/local-identity.sh makes it the first time). A stable certificate keeps the macOS
# permissions across rebuilds. Tauri signs the app and every externalBin helper with it, the hardened runtime and
# Jarvis.entitlements. A debug build isn't signed.
MODE="${1:-}"; [ $# -gt 0 ] && shift
keychains() { security list-keychains -d user | sed -e 's/^[[:space:]]*"//' -e 's/"[[:space:]]*$//'; }
set_keychains() { local list=(); while IFS= read -r k; do [ -n "$k" ] && list+=("$k"); done; security list-keychains -d user -s ${list[@]+"${list[@]}"}; }
if [ "$(uname)" = "Darwin" ] && [ "$MODE" != "dev" ] && [ -z "${APPLE_SIGNING_IDENTITY:-}" ]; then
  APPLE_SIGNING_IDENTITY="$(security find-identity -v -p codesigning 2>/dev/null | sed -n 's/.*"\(Developer ID Application: [^"]*\)".*/\1/p' | head -1)"
  if [ -z "$APPLE_SIGNING_IDENTITY" ]; then
    # codesign only looks in the keychains on the user's search list: ours is on it while this script runs, then the
    # list is put back as it was (making the keychain adds it too, so the list is read first).
    OLD_KEYCHAINS="$(keychains | grep -v '/jarvis-signing\.keychain-db$' || true)" # ours may be left over from a killed build
    trap 'printf "%s\n" "$OLD_KEYCHAINS" | set_keychains' EXIT
    APPLE_SIGNING_IDENTITY="$("$ROOT/scripts/local-identity.sh")"
    printf '%s\n%s\n' "$OLD_KEYCHAINS" "$HOME/Library/Keychains/jarvis-signing.keychain-db" | set_keychains
  fi
  export APPLE_SIGNING_IDENTITY
fi
# scripts/build.sh release --target <triple> builds for one target (used by the release workflow).
if [ "$MODE" = "dev" ]; then cargo build; else cargo tauri build ${TAURI_BUNDLES:+--bundles $TAURI_BUNDLES} "$@"; fi
