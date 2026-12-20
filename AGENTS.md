# AGENTS.md

JARVIS is a private fork of Eric Tech's Jarvis (itself based on Roamies), merged with the skills of Mark LV. Layout:
`app/` is the desktop app: a Tauri 2 Rust shell in `app/tauri/src-tauri`, the Node agent ("sidecar") in
`app/tauri/sidecar`, the overlay's browser JS in `app/jarvis`, the setup guide in `app/onboarding` and the settings
window in `app/panel`. macOS Swift helpers are built by `src-tauri/build.rs`. `skills/` is the Python MCP skills
server. `scripts/` holds setup and build. `docs/ARCHITECTURE.md` explains each part in plain words.

The Windows and Linux code (`voice-win`, `hands-win`, `linux.rs`) is Eric's and stays, but only macOS on Apple silicon
is built and supported here.

## Commands

```sh
scripts/setup.sh                          # one-time: Rust, npm, Python venv, build, install to /Applications
cd app/tauri/sidecar && npm ci            # install sidecar deps
npm test                                  # sidecar tests (reply stream, storage, pointing, safety, ...)
npm run build                             # bundle the sidecar into dist/
scripts/build.sh dev                      # web files + sidecar + debug `cargo build` (works from any folder)
scripts/build.sh                          # release bundle (Jarvis.app)
scripts/check-paths.sh                    # fails if an old `showcase/` path is back
```

Rust must be on PATH (`. "$HOME/.cargo/env"`). Build with `APPLE_SIGNING_IDENTITY=-` (ad-hoc signature); macOS asks
for permissions again after each rebuild. There is no linter configured.

## Rules

- This fork is private: never publish it. No pushing, no releases, no installers pointing at a public repo.
- No secrets in the project folder: keys live in the macOS keychain (`secrets.mjs`), other data under `~/Jarvis/Data`.
  Never write a key, token or certificate into a file here.
- Every tool that touches files, commands, URLs or other apps goes through `app/tauri/sidecar/safety.mjs`
  (tested in `test/safety.test.mjs`); the hands helpers also refuse to type or click in the apps in `HANDS_OFF`
  (by bundle id in `hands/main.swift`, by program name in `hands-win/src/logic.rs`).
  Add a test case with every rule change.
- Keep `npm test` in `app/tauri/sidecar` green after every change.
- Don't commit unless the owner asks; don't commit experiments (prototypes, test pages, design tools).
- Licences: Jarvis is AGPL-3.0, Mark LV is CC BY-NC 4.0 (`LICENSES/`). Keep `LICENSES/THIRD_PARTY_NOTICES.md` current.
