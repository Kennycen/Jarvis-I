# CLAUDE.md

Jarvis is a voice-and-screen assistant for the Mac with an Iron Man personality: you talk, it sees the screen, points,
draws and acts. It is a fork of Eric Tech's Jarvis (AGPL), and it is
being merged with the best of [Freefall](https://github.com/walidboulanouar/freefall) (MIT).

**Read [docs/handoff.md](docs/handoff.md) first.** It says which phase the merge is in, what is done and what is next.
Update it before every commit.

## Layout

| Folder | What it is |
|---|---|
| `apps/desktop/src-tauri` | Shell: Rust (Tauri 2). Windows, tray icon, global keys. `build.rs` compiles the Swift helpers |
| `apps/desktop/native/macos` | Swift helpers: `hands` (clicking, reading apps), `voice` (microphone, speech), `shared` |
| `apps/desktop/native/windows` | Their Windows twins in Rust: `cargo test` in each, on a Windows PC |
| `apps/desktop/ui` | Plain browser JS: `overlay` (orb, drawings, cards), `visual` (visuals made on the spot, in a sealed window), `cams` (live cameras of the world), `panel` (command centre, settings), `onboarding` (first run) |
| `apps/phone` | The page the phone opens |
| `apps/website` | The website people download from: Next.js and React, for Vercel. Not part of the app |
| `agent/src` | Agent: Node, ES modules, sorted by job (`core`, `models`, `voice`, `screen`, `safety`, ...) |
| `agent/tests` | Its tests, in the same folders, plus `ui` and `e2e` |
| `docs` | User guides ([index](docs/README.md), linked from the website), and the pages for developers |

## Commands

```sh
scripts/setup.sh                       # once: installs everything, builds, copies Jarvis.app to /Applications
scripts/build.sh dev                   # web files + agent bundle + debug build
scripts/build.sh                       # release Jarvis.app, signed with this Mac's own certificate
scripts/check.sh                       # every check: lint, types, all tests, old paths. About 90 s
cd agent && npm ci                     # agent dependencies
cd agent && npm test                   # agent tests, about 30 s; `npm test -- safety mcp` runs only those files
node agent/bench/speed.mjs              # how fast Jarvis was this week, from its own log
cd apps/desktop/src-tauri && cargo test   # shell tests (first: . "$HOME/.cargo/env")
```

Open `apps/desktop/ui/panel/index.html` (or `onboarding`) in a browser to see the UI with sample data, without the app.

## How a request flows

1. `native/macos/voice/main.swift` hears the talk keys and turns speech into text. Typed text comes from the overlay or the panel.
2. The shell (`src/main.rs`, `src/voice.rs`) passes it to the agent as one JSON line per message.
3. `sidekick.mjs` runs the turn: picks the model, streams the reply, sends drawing and speech events back.
4. The model calls tools from `tools.mjs`. The mode (`modes.mjs`: guide, dry-run, background, drive) decides first, then
   `safety.mjs`: `SAFE`, `ASK` or `BLOCK`.
5. Clicks and typing go to the `jarvis-hands` helper with the mode. It checks again, refuses the apps in `HANDS_OFF`, and
   stops for a yes or the pointer (`needs`); `actplan.mjs` asks and sends the rest.

Instant commands ("scroll down") skip the model: `core/instant.mjs` reads them, the same tools and safety run them.
Macros ("run <name>", `core/macros.mjs`) replay saved steps through the same tools. Other AI apps come in through `jarvis mcp`
and `connections/outside.mjs`; their tasks run as operator agents.
Live calls (Gemini or OpenAI) skip steps 1 and 3: `live.mjs`, `livebrain.mjs` and `livecall.mjs` use the same tools and safety.

## Rules

- **Safety gate.** Any tool that touches files, commands, links or other apps goes through `safety.mjs`. Every rule
  change gets a case in `tests/safety/safety.test.mjs`. Never loosen a rule to make something work; ask the owner.
- **Pictures of the screen** are taken only in `native/macos/shared/shot.swift`: it hides password fields and keeps to
  Private mode's app. Anything new that sends data out goes into `safety/whogets.mjs`.
- **The camera** is opened only in `native/macos/hands/camera.swift`, only when the user asks, and its pictures are never written to a file.
- **Other AI apps** never get a tool that changes the mode, answers a question or reaches the user's own conversation.
- **No secrets in this folder.** Keys live in the macOS keychain (`secrets.mjs`), other data in `~/Jarvis/Data`.
- **Tests stay green** after every change. Write the failing test first.
- **Gemini is the recommended model** because it has a free tier. Never make a feature Gemini-only without saying so in
  the UI, and never change a model the user picked.
- **Private use for now:** signing in with Claude, ChatGPT or any other account is fine. Legal questions wait until the
  owner wants to share the app; they don't block features.
- **No releases or installers** until the licence check in [publishing](docs/publishing.md) is done. The repo is public by the owner's choice.
  Credits are in `LICENSES/THIRD_PARTY_NOTICES.md`: add to it when you port code or add a package.
- **Don't push.** Commit only when the owner has agreed to it. Don't commit experiments.
- **Ported Freefall code** keeps its MIT notice in the file header. Never bring back code from the old Python
  `skills/` folder (in git history): its licence is non-commercial.
- The user isn't a developer: nothing in daily use may need a terminal, and errors must say what to do in plain words.

## Code style

- Agent: `.mjs`, small files with one job, a comment at the top saying what the file is for. JSDoc types on new exports.
  New files start with `// @ts-check`. Pure logic goes in its own module so it can be tested without the app.
- UI: plain scripts, no framework, no bundler. Colours and fonts come from the variables in `ui/onboarding/onboarding.css`.
- New UI needs keyboard access, visible focus, screen-reader labels, reduced motion and right-to-left text.
- Text people see: short, plain, no jargon.

## Traps

- A debug build isn't signed with our certificate, so macOS may ask for its permissions again after a rebuild.
  Release builds keep them.
- Many tests read source files as text and match exact lines. If one fails after a harmless edit, read what it guards.
- The risky words in `riskwords.swift` and `riskwords.rs` are generated: `node scripts/risk-words.mjs`.
- UI files are loaded by `<script>` order and share `window.Jarvis`; a file can't use what loads after it.
- `sidekick.mjs` is bundled into one file, so paths built from `import.meta.url` must work from source and from `dist/`.
- `e2e-live`, `e2e-classic` and `phonelook` have short deadlines. The test runner runs them alone; don't add them to the parallel pool.
- `AGENTS.md` in `secondbrain.mjs` and `panel.js` means a file in the user's own notes folder, not this project.

## More

[Architecture](docs/architecture.md) · [Contributing](CONTRIBUTING.md) · [Publishing](docs/publishing.md) · [Decisions](docs/decisions/)
