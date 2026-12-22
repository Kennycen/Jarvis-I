# CLAUDE.md

Jarvis is a voice-and-screen assistant for the Mac with an Iron Man personality: you talk, it sees the screen, points,
draws and acts. It is a fork of Eric Tech's Jarvis (AGPL) with Python skills from Mark LV (non-commercial), and it is
being merged with the best of [Freefall](https://github.com/walidboulanouar/freefall) (MIT).

**Read [docs/HANDOFF.md](docs/HANDOFF.md) first.** It says which phase the merge is in, what is done and what is next.
Update it before every commit.

## Layout

| Folder | What it is |
|---|---|
| `app/tauri/src-tauri` | Shell: Rust (Tauri 2). Windows, tray icon, global keys. `build.rs` compiles the Swift helpers |
| `app/tauri/src-tauri/hands`, `voice`, `shared` | macOS helpers in Swift: clicking/reading apps, microphone and speech |
| `app/tauri/src-tauri/hands-win`, `voice-win` | The Windows twins in Rust. Kept, not built or tested here |
| `app/tauri/sidecar` | Agent: Node, ES modules. Conversation, models, tools, safety, memory. Tests in `test/` |
| `app/jarvis` | Overlay: the orb, pointing, drawings and cards, in plain browser JS |
| `app/panel`, `app/onboarding`, `app/phone` | Settings window, first-run guide, phone page |
| `skills/` | Python MCP server with 10 skills. Being replaced by Node |

## Commands

```sh
scripts/setup.sh                       # once: installs everything, builds, copies Jarvis.app to /Applications
scripts/build.sh dev                   # web files + agent bundle + debug build
scripts/build.sh                       # release Jarvis.app
cd app/tauri/sidecar && npm ci         # agent dependencies
cd app/tauri/sidecar && npm test       # all agent tests, about 30 s; `npm test -- safety mcp` runs only those files
cd app/tauri/src-tauri && cargo test   # shell tests (first: . "$HOME/.cargo/env")
```

Open `app/panel/index.html` or `app/onboarding/index.html` in a browser to see the UI with sample data, without the app.

## How a request flows

1. `voice/main.swift` hears the talk keys and turns speech into text. Typed text comes from the overlay or the panel.
2. The shell (`src/main.rs`, `src/voice.rs`) passes it to the agent as one JSON line per message.
3. `sidekick.mjs` runs the turn: picks the model, streams the reply, sends drawing and speech events back.
4. The model calls tools from `tools.mjs`. Every risky one passes `safety.mjs` first: `SAFE`, `ASK` or `BLOCK`.
5. Clicks and typing go to the `jarvis-hands` helper, which checks again and refuses the apps in `HANDS_OFF`.

Gemini Live calls skip steps 1 and 3: `live.mjs`, `livebrain.mjs` and `livecall.mjs` use the same tools and safety.

## Rules

- **Safety gate.** Any tool that touches files, commands, links or other apps goes through `safety.mjs`. Every rule
  change gets a case in `test/safety.test.mjs`. Never loosen a rule to make something work; ask the owner.
- **No secrets in this folder.** Keys live in the macOS keychain (`secrets.mjs`), other data in `~/Jarvis/Data`.
- **Tests stay green** after every change. Write the failing test first.
- **Gemini is the recommended model** because it has a free tier. Never make a feature Gemini-only without saying so in
  the UI, and never change a model the user picked.
- **No releases or installers** until the licence check in HANDOFF is done. The repo is public by the owner's choice,
  and `LICENSES/` is left out on purpose until then.
- **Don't push.** Commit only when the owner has agreed to it. Don't commit experiments.
- **Ported Freefall code** keeps its MIT notice in the file header. Never copy or translate code from `skills/`.
- The user isn't a developer: nothing in daily use may need a terminal, and errors must say what to do in plain words.

## Code style

- Agent: `.mjs`, small files with one job, a comment at the top saying what the file is for. JSDoc types on new exports.
  Pure logic goes in its own module so it can be tested without the app.
- UI: plain scripts, no framework, no bundler. Colours and fonts come from the variables in `onboarding/onboarding.css`.
- New UI needs keyboard access, visible focus, screen-reader labels, reduced motion and right-to-left text.
- Text people see: short, plain, no jargon.

## Traps

- With the basic (ad-hoc) signature, macOS forgets the screen, microphone and accessibility permissions after a rebuild.
- Many tests read source files as text and match exact lines. If one fails after a harmless edit, read what it guards.
- UI files are loaded by `<script>` order and share `window.Jarvis`; a file can't use what loads after it.
- `sidekick.mjs` is bundled into one file, so paths built from `import.meta.url` must work from source and from `dist/`.
- `e2e-live` and `e2e-classic` have short deadlines. The test runner runs them alone; don't add them to the parallel pool.
- `AGENTS.md` in `secondbrain.mjs` and `panel.js` means a file in the user's own notes folder, not this project.

## More

[Architecture](docs/ARCHITECTURE.md) · [Contributing](CONTRIBUTING.md) · [Decisions](docs/decisions/) · [Older design notes](docs/design/)
