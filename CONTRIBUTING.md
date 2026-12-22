# Contributing

Start with [CLAUDE.md](CLAUDE.md) (layout, rules, traps) and [docs/HANDOFF.md](docs/HANDOFF.md) (what is going on now).
[docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) explains how the parts fit together.

## Set up

You need a Mac with Apple silicon, Xcode's command line tools, Node 22 or newer and, until phase 7, Python 3.12.

```sh
./scripts/setup.sh
```

## Make a change

1. Write a test that fails for the right reason.
2. Make it pass with the smallest change that reads well.
3. Run `npm test` in `app/tauri/sidecar`, and `cargo test` in `app/tauri/src-tauri` if you touched Rust or Swift.
4. Try it in the real app: `scripts/build.sh dev`, then run `app/tauri/src-tauri/target/debug/jarvis`.
5. Update `docs/HANDOFF.md`, and the docs that describe what you changed.

Commit messages say what changed and why: `feat: open the panel in the middle of the screen`.

## Where things go

| To add | Put it in | Also |
|---|---|---|
| A tool the model can use | `app/tauri/sidecar/tools.mjs` | A check in `safety.mjs` and a case in `test/safety.test.mjs` |
| A safety rule | `app/tauri/sidecar/safety.mjs` | Tests for what it blocks and for what it must still allow |
| A chat model provider | Nothing, if the `gg-core` library knows it | Its key page in `KEY_LINKS`, `providers.mjs` |
| A voice service | A module like `gemini.mjs` or `fish.mjs` | Wire it in `speaker.mjs`; add it to the Speaking page |
| A settings page | `app/panel/panel.js` and a button in `index.html` | `panelpages.test.mjs` |
| A card or drawing | `app/jarvis/ink.js` | Its shape in `draw.mjs`, with tests in `draw.test.mjs` |
| Something the Mac must do | `app/tauri/src-tauri/hands/main.swift` | A `check(...)` in its `--self-test` |

## Code from elsewhere

Say where it came from. Code ported from Freefall keeps its MIT notice in the file header. Don't add anything with a
non-commercial licence.
