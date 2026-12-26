# Contributing

Thank you for helping. For anything bigger than a small fix, [open an issue](https://github.com/Kennycen/Jarvis-I/issues) first, so
nobody does work that can't be used. Security problems go through [SECURITY.md](SECURITY.md), not an issue.

Start with [CLAUDE.md](CLAUDE.md) (layout, rules, traps) and [docs/HANDOFF.md](docs/HANDOFF.md) (what is going on now).
[docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) explains how the parts fit together.

## Set up

You need a Mac with Apple silicon, Xcode's command line tools and Node 22 or newer.

```sh
./scripts/setup.sh
```

## Make a change

1. Write a test that fails for the right reason.
2. Make it pass with the smallest change that reads well.
3. Run `scripts/check.sh`: lint, types, every test and the path check, in about a minute and a half. While you work,
   `npm test -- safety` in `agent/` runs only the test files with "safety" in their path.
4. Try it in the real app: `scripts/build.sh dev`, then run `apps/desktop/src-tauri/target/debug/jarvis`.
5. Update `docs/HANDOFF.md`, and the docs that describe what you changed.

6. Open a pull request about one thing. The form asks what changed and how you know it works. AI-written code is welcome if
   you read it, ran it and can explain it.

Commit messages say what changed and why: `feat: open the panel in the middle of the screen`.

## Where things go

| To add | Put it in | Also |
|---|---|---|
| A tool the model can use | `agent/src/core/tools.mjs` | A check in `safety.mjs`, a case in `agent/tests/safety/safety.test.mjs`, and a place in `modes.mjs`: `FREE` if it only looks, `ACTS` if it does something. A tool in neither is refused in Guide and Dry run |
| An ability (weather, calendar...) | `agent/src/skills/builtin/`, and list it in `index.mjs` there | [How](docs/ARCHITECTURE.md#where-to-add-a-skill). Its risk decides the mode and the question |
| A safety rule | `agent/src/safety/safety.mjs` | Tests for what it blocks and for what it must still allow |
| A risky word ("delete", "send") | `agent/src/safety/riskwords.mjs`, then `node scripts/risk-words.mjs` | A case in `agent/tests/safety/riskwords.test.mjs` |
| A chat model provider | Nothing, if the `gg-core` library knows it | Its key page in `KEY_LINKS`, `agent/src/models/providers.mjs` |
| A voice service | `agent/src/voice/`, like `gemini.mjs` or `fish.mjs` | Wire it in `speaker.mjs`; add it to the Speaking page |
| A command centre control | `apps/desktop/ui/panel/command.js` | Its choices in a `…Picker` function, tested in `command-panel.test.mjs` |
| A settings page | `apps/desktop/ui/panel/panel.js` and a button in `index.html` | `panelpages.test.mjs` |
| A card or drawing | `apps/desktop/ui/overlay/ink.js` | Its shape in `draw.mjs`, with tests in `draw.test.mjs` |
| The website | `apps/website` ([how](apps/website/README.md)) | `npm run check` there |
| Something the Mac must do | `apps/desktop/native/macos/hands/main.swift` | A `check(...)` in its `--self-test` |

## Style checks

ESLint only reports real mistakes (`agent/eslint.config.mjs`); it doesn't judge formatting. To have a new `.mjs` file's
JSDoc types checked, put `// @ts-check` on its first line. Older files aren't checked. Don't run `cargo fmt` on existing
Rust files: they were never formatted with it, and it would bury your change.

## Code from elsewhere

Say where it came from. Code ported from Freefall keeps its MIT notice in the file header. Don't add anything with a
non-commercial licence. Add it to [LICENSES/THIRD_PARTY_NOTICES.md](LICENSES/THIRD_PARTY_NOTICES.md) too.

Your own changes are shared under this project's licence, the [AGPL-3.0](LICENSE).
