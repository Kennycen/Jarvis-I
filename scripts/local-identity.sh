#!/bin/bash
# Prints the SHA-1 of a self-signed code signing certificate for builds on this Mac, making it the first time.
#
# Why: the basic ("ad-hoc") signature changes with every build, and macOS ties the screen, microphone and accessibility
# permissions to it, so each rebuild loses them. Signed with a fixed certificate, they survive rebuilds.
#
# It lives in its own keychain, not the login keychain. codesign may use its key without asking; the keychain's password
# is in a file only your user account can read. It isn't an Apple Developer ID: apps signed with it are for this Mac only.
# To remove it:
#   security delete-keychain ~/Library/Keychains/jarvis-signing.keychain-db
#   rm "$HOME/Library/Application Support/Jarvis-dev/signing-keychain.pass"
#
# Adapted from Freefall, app/scripts/local-identity.sh (https://github.com/walidboulanouar/freefall):
#   MIT License. Copyright (c) 2026 Freefall contributors
#   Permission is hereby granted, free of charge, to any person obtaining a copy of this software and associated
#   documentation files (the "Software"), to deal in the Software without restriction, including without limitation the
#   rights to use, copy, modify, merge, publish, distribute, sublicense, and/or sell copies of the Software, and to
#   permit persons to whom the Software is furnished to do so, subject to the following conditions:
#   The above copyright notice and this permission notice shall be included in all copies or substantial portions of the
#   Software.
#   THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO THE
#   WARRANTIES OF MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE AUTHORS OR
#   COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR
#   OTHERWISE, ARISING FROM, OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE SOFTWARE.
set -euo pipefail

NAME="Jarvis Self-Signed"
KC="$HOME/Library/Keychains/jarvis-signing.keychain-db"
SUPPORT="$HOME/Library/Application Support/Jarvis-dev"
PASSFILE="$SUPPORT/signing-keychain.pass"

identity() { security find-certificate -c "$NAME" -Z "$KC" 2>/dev/null | awk '/SHA-1/{print $3; exit}'; }

if [ -f "$KC" ] && [ -f "$PASSFILE" ]; then
  if security unlock-keychain -p "$(cat "$PASSFILE")" "$KC" 2>/dev/null; then
    id="$(identity || true)"
    if [ -n "$id" ]; then echo "$id"; exit 0; fi
  fi
fi
if [ -f "$KC" ]; then
  echo "The signing certificate for this Mac is damaged. Run these two lines, then try again:" >&2
  echo "  security delete-keychain \"$KC\"" >&2
  echo "  rm -f \"$PASSFILE\"" >&2
  exit 1
fi

WORK="$(mktemp -d)"
DONE=""
# Stopped halfway: take the unfinished keychain away, so the next build starts clean.
cleanup() {
  rm -rf "$WORK"
  if [ -z "$DONE" ]; then
    security delete-keychain "$KC" >/dev/null 2>&1 || true
    rm -f "$PASSFILE"
    echo "Could not make the signing certificate for this Mac. To build without it: APPLE_SIGNING_IDENTITY=- scripts/build.sh" >&2
  fi
}
trap cleanup EXIT
cat > "$WORK/cs.cnf" <<CNF
[req]
distinguished_name=dn
x509_extensions=ext
prompt=no
[dn]
CN=$NAME
[ext]
basicConstraints=critical,CA:false
keyUsage=critical,digitalSignature
extendedKeyUsage=critical,codeSigning
CNF
openssl req -x509 -newkey rsa:2048 -nodes -days 3650 -config "$WORK/cs.cnf" -keyout "$WORK/key.pem" -out "$WORK/cert.pem" 2>"$WORK/openssl.log" || { cat "$WORK/openssl.log" >&2; exit 1; }
P12PASS="$(openssl rand -hex 16)"
# OpenSSL 3 needs -legacy for a file that `security import` can read; LibreSSL has no such flag.
openssl pkcs12 -export -legacy -inkey "$WORK/key.pem" -in "$WORK/cert.pem" -name "$NAME" -out "$WORK/id.p12" -passout "pass:$P12PASS" 2>/dev/null \
  || openssl pkcs12 -export -inkey "$WORK/key.pem" -in "$WORK/cert.pem" -name "$NAME" -out "$WORK/id.p12" -passout "pass:$P12PASS"

mkdir -p "$SUPPORT"
( umask 077; openssl rand -hex 24 > "$PASSFILE" )
KCPASS="$(cat "$PASSFILE")"
security create-keychain -p "$KCPASS" "$KC"
security set-keychain-settings "$KC" # never locks by itself
security unlock-keychain -p "$KCPASS" "$KC"
security import "$WORK/id.p12" -k "$KC" -P "$P12PASS" -T /usr/bin/codesign >/dev/null
security set-key-partition-list -S apple-tool:,apple: -s -k "$KCPASS" "$KC" >/dev/null # codesign needn't ask
ID="$(identity || true)"
[ -n "$ID" ] || exit 1
DONE=1
echo "local-identity: made the certificate \"$NAME\" in $KC" >&2
echo "$ID"
