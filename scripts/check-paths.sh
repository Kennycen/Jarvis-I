#!/bin/bash
# Fails if anything still points at the old "showcase/" folder (it is now "app/").
# The word "showcase" on its own (the setup guide's demo, e.g. the variable in sidekick.mjs) is fine:
# only the path form "showcase/" is checked. Prose that names the old folder in backticks (`showcase/`) is fine too.
cd "$(dirname "$0")/.."
hits="$(grep -rIn --exclude-dir=node_modules --exclude-dir=target --exclude-dir=dist --exclude-dir=.venv \
  --exclude=check-paths.sh "showcase/" app scripts docs CLAUDE.md CONTRIBUTING.md README.md 2>/dev/null \
  | grep -v '^docs/design/' | grep -v '`showcase/`' || true)"
if [ -n "$hits" ]; then
  echo "FAIL: old 'showcase/' paths found:"; echo "$hits"; exit 1
fi
echo "PASS: no old 'showcase/' paths"
