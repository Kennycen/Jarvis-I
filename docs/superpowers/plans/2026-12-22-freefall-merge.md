# Jarvis I + Freefall: merge plan

## Context

Jarvis I should become an open "OpenAI Skydive" with an Iron Man personality: you talk, it sees the screen and acts. It already has the voice, orb, cards, memory and phone remote. [Freefall](https://github.com/walidboulanouar/freefall) (MIT) is stronger at acting safely and fast. This plan brings Freefall's best parts into Jarvis, replaces the top-right panel with a centre command centre, and tidies the folders. It also removes what would block a normal one-click download later.

**Your decisions**
- Free and open source. Jarvis I stays the base.
- The GitHub repo stays public. Licence files come back when the project is ready to share, not now.
- Centre panel: the compact command centre, with full settings behind the gear.
- Default mode: Background. Ask first before sending, deleting, paying or entering passwords.
- Gemini is the recommended AI because it has a free tier; every other provider stays a real choice.
- `CLAUDE.md` (100 lines at most) replaces `AGENTS.md`, and a handoff doc tells the next AI what has been done.
- Agents may be used to build this, and best practices matter so future developers can work on it.

**My calls (tell me if you disagree)**
- **Keep Rust + Node + Swift; no switch to Python.** The app already bundles its own Node, so users install one thing. Freefall's Python logic is ported to JavaScript; its Swift pieces are adapted directly.
- **New agent code stays `.mjs`, with JSDoc types.** No TypeScript conversion.
- **Rewrite the 10 Python skills in Node** (phase 7). This removes both the non-commercial licence and the need for Python on users' computers.
- **Ported files carry Freefall's MIT notice in their header**, because MIT requires it.

## What gets merged

| Freefall feature | Jarvis today | Phase |
|---|---|---|
| Command box with mode, mic, model, status | Settings panel under the menu bar icon | 2 |
| Dry-run / Background / Drive / Guide | Works in the background, but sometimes borrows the pointer; no modes | 3 |
| Esc twice stops everything | One Esc, only while Jarvis is on screen | 3 |
| Wider multi-language risk checks | `RISKY_CLICK` in `safety.mjs` | 3 |
| Instant commands with no AI call | None | 4 |
| Acts while you are still talking | Waits for key release | 4 |
| Password fields hidden from screenshots | Not hidden in captures | 5 |
| One-app Private mode, "who gets what" line | None | 5 |
| Notes per app | None | 5 |
| Saved replayable routines | Learned skills and scheduled jobs only | 6 |
| MCP server for other agents | MCP client only | 6 |
| Any provider for every feature | Chat: yes. Live voice and phone voice notes: Gemini only. Spoken replies: Gemini, Fish Audio or VoiceStudio | 2 (picker), 4 (voice) |

**Not porting:** the Python brain and CLI, the SwiftUI app, the Dexter pointer lane, and the separate decision model. Any-model chat (Gemini, OpenAI, Anthropic, OpenRouter, DeepSeek, Ollama, LM Studio and more), ChatGPT/Claude sign-in and on-device speech-to-text already exist in Jarvis.

## How we work

- Branch `feat/freefall-merge`. **Approving this plan also approves one local commit per finished phase.** Nothing is pushed.
- Each phase starts with its own short task plan in `docs/superpowers/plans/`, tests first, and ends with you trying the built app.
- **Agents** are used where work splits cleanly: separate skills in phase 7, Swift masking alongside panel work in phase 5, and one fresh reviewer at the end of each phase. The folder move and safety code are done by one agent in order, to avoid conflicts.
- **`docs/HANDOFF.md` is updated before every phase commit**, so any new AI or developer can pick up from it.
- `npm test` stays green after every change. Every safety rule gets a test.
- Skills used: `frontend-design` for the panel, `test-driven-development`, `verification-before-completion`; `taste-skill` for the download website later, since it is made for websites.

## Phase 0: Docs for the next developer or AI (first)

- **`CLAUDE.md`, 100 lines at most, replaces `AGENTS.md`.** Concrete only: what the app is, the folder map, exact build and test commands, how a request flows (shell → agent → tools → safety → hands helper), rules that must not be broken (safety gate, no secrets in files, tests green, no installers before the licence check), known traps (permissions after rebuilds, plain-script UI files, tests that read source text), and links to the docs below.
- **`docs/HANDOFF.md`**: current phase, what is done, what is next, decisions and why, known problems, how to check the current state. Newest first, kept short. It starts with today's findings and your decisions.
- **`docs/decisions/`**: one short page per big decision (keep Rust/Node/Swift, port instead of embed Freefall, modes enforced twice, skills in Node).
- **`CONTRIBUTING.md`**: setup, code style, where a new tool, provider or skill goes, and how to test it.
- Remove `AGENTS.md` and fix the links in `README.md` and `scripts/check-paths.sh`. The `AGENTS.md` mentions in `secondbrain.mjs`, `sidekick.mjs`, `panel.js` and their tests stay if they refer to the user's own notes folder, which is a separate feature.

## Phase 1: Foundation and folders

Record a baseline first (`npm test`, `cargo test`, `scripts/build.sh dev`). If it isn't green, fix that before moving anything.

```
Jarvis-I/
├── apps/
│   ├── desktop/
│   │   ├── src-tauri/          Rust shell (name kept for the Tauri tools)
│   │   ├── native/macos/       hands/ voice/ shared/   (Swift)
│   │   ├── native/windows/     hands/ voice/           (Rust)
│   │   └── ui/                 overlay/ panel/ onboarding/ shared/ (fonts, tokens)
│   └── phone/                  phone page
├── agent/                      was app/tauri/sidecar
│   ├── src/                    core/ models/ voice/ screen/ skills/ memory/
│   │                           safety/ connections/ phone/ platform/
│   └── tests/                  same folders as src/
├── skills/                     Python, until phase 7
├── scripts/   docs/
```

- Move with `git mv` only and fix paths, with no behaviour changes. About 120 agent files hold relative paths, plus `build.rs`, `src/sidecar.rs`, `tauri*.conf.json`, `bundle.sh`, `fetch-node.sh`, `scripts/*.sh` and `.gitignore`. A one-off script rewrites the imports.
- `sidekick.mjs` (3,328 lines): split out only the parts later phases touch: the ask pipeline, panel state and message routing.
- `scripts/check-paths.sh` also fails on old `app/tauri/sidecar`-style paths.
- Add `scripts/local-identity.sh`, adapted from Freefall: a self-signed "Jarvis Self-Signed" certificate in its own keychain. `build.sh` already looks for that name; `setup.sh` stops forcing the ad-hoc signature. **macOS then stops asking for permissions after every rebuild.**
- **Quality checks:** add ESLint (JavaScript), JSDoc type checking for new files, `cargo fmt` and `clippy`. `scripts/check.sh` runs all of them plus every test with one command. Existing files are only fixed where the linter finds real problems, with no mass reformatting.
- Update `README.md`, `CLAUDE.md` and `docs/ARCHITECTURE.md` with the new paths. The old "private, never publish" rule becomes: the repo is public, but no releases or installers before the phase 8 licence check.

## Phase 2: Centre command centre

```
┌──────────────────────────────────────────┐
│ (orb)  JARVIS   ● Ready            ⚙  ✕  │
│ ┌──────────────────────────────────────┐ │
│ │ (mic)  Ask, or hold ⌃⌥ to talk       │ │
│ └──────────────────────────────────────┘ │
│ MODEL        Gemini Flash            ▾   │
│ OUTPUT       Voice · Charon          ▾   │
│ MICROPHONE   MacBook Pro Mic  ▮▮▮▯▯  ▾   │
│ LIVE VOICE                       ( on )  │
│ NOW   Opening Safari…    0:04   [Stop]   │
└──────────────────────────────────────────┘
```
(The mode row arrives in phase 3 and the "Screen → Google" line in phase 5, so no control appears before it works.)

- **Shell (`main.rs`):** `place_panel` centres the window on the display that holds the clicked icon, else the one with the pointer, inside the usable area. A new `panel_view` command resizes it between command view and settings view, still centred. The header drags it. Click-again, click-away and Esc still close it; the existing `show_panel`/`hide_panel` logic is reused. If the icon is hidden by the notch, `jarvis --panel` and reopening the app still open it.
- **UI:** a new `ui/panel/command.js` and `command.css`; `panel.js` keeps the 12 settings pages behind the gear, with a Back button. Keep the blue HUD tokens, Saira and Martian Mono, cut corners and the live orb.
- **Agent:** reuse existing messages (`voice_mics`, `replies:`, model picks, `menu: stop`, `live_toggle`). Add `panel_ask {text}` through the normal ask pipeline, and forward the voice helper's existing `level` event while the panel is open.
- **Model picker:** Gemini comes first, tagged "Recommended · free tier", then connected providers, then "Add another" (OpenAI, Anthropic, OpenRouter, DeepSeek, local Ollama/LM Studio, ChatGPT or Claude sign-in). The setup guide uses the same order. A model you already picked is never changed. The automatic first pick (now Anthropic, OpenAI, Gemini in `sidekick.mjs`) becomes Gemini first when nothing was chosen and its key is there. The text says plainly that free tiers have limits.
- Works by keyboard alone, with visible focus, labels for screen readers, reduced motion and right-to-left text.
- Update `panelpages.test.mjs`; add `command-panel.test.mjs`, plus Rust tests for placement (small screen, second display, mixed scaling).

## Phase 3: Modes and stopping

New config `mode: 'dry-run' | 'background' | 'drive' | 'guide'`, default `background`, changed from the panel, by voice or from the tray menu.

| Mode | Behaviour |
|---|---|
| Dry-run | Finds the targets and draws where it would act; posts nothing |
| Background | Acts inside apps, never moves your pointer. If a step needs it, Jarvis asks to use Drive for that one task |
| Drive | Uses the real pointer; moving the mouse or typing pauses it. Needs a one-time opt-in |
| Guide | Explains, points and draws; never acts |

- **Enforced twice:** a new `checkMode(tool, args, mode)` in `safety.mjs`, and again in the hands helper, which gets the mode with every plan and refuses on its own. It covers `act_in_app`, `open`, `write_file`, `run_command`, MCP calls, phone taps and background agents.
- **Behaviour change:** clicking and typing in apps now follows the mode. "Allow file edits and commands" covers only files and commands, and stays off by default.
- **Pointer borrowing:** `withRealCursor` in `hands/main.swift` returns "needs Drive" in Background mode instead of taking the pointer.
- **Risk checks:** merge Freefall's `decide/local.py` word lists into `RISKY_CLICK`/`riskyKind`, plus pressing Return in a message box and password entry. No answer means no.
- **Confirmation:** the existing Allow prompt gains a countdown with Cancel and Now. It cancels when the time runs out.
- **Esc twice within 1 second:** a small state machine `src/esc2.rs` beside `tap.rs`, fed by the shell's existing 8 ms key loop, so other apps keep their Esc. It aborts the turn, kills the hands helper, releases held keys, and stops speech, Live, queued asks and background agents.
- Windows helper: same mode field and refusals in `hands-win`, with unit tests. Not built or tried on Windows until phase 8.

## Phase 4: Speed and voice choice

- **Instant commands:** `agent/src/core/instant.mjs`, ported from `instant.py` with its test cases (English and Spanish): scroll, next tab, zoom, press keys, click, type, open app/folder/site, "again". Checked before any model call, and run through the same tools, mode and safety checks. Anything unclear goes to the model.
- **Early start:** while you hold the talk key, use the existing `partial` transcripts to warm the model and prepare the screenshot. Only harmless instant commands (scroll, tab, zoom) may run before you let go, once the words stop changing.
- **Timing log:** key release → first feedback → first action → done, in local logs. `agent/bench/speed.mjs` prints the median and the slow end, before and after. Target: instant commands under 100 ms from the final transcript.
- **Voice without Gemini:** add the Mac's built-in voice (free, no key) and OpenAI for spoken replies, OpenAI Realtime as a second Live provider (`live.mjs` already takes its connection as a parameter), and the user's own provider or on-device speech for phone voice notes. If a feature isn't available with the chosen provider, the panel says so and offers the options that are.
- **Trial, kept only if the numbers justify it:** run each `act_in_app` step as the model writes it, instead of waiting for the whole call.

## Phase 5: Privacy

- **Password masking:** `native/macos/hands/mask.swift`, adapted from `SecureFieldMask.swift`. It blacks out password fields before an image is saved. If the focused field can't be checked, no image is sent and Jarvis says why. It covers every capture path: `hands` capture, `shared/shot.swift`, `voice/ink.swift`, `snapshot.rs` and phone screen frames.
- **Private mode:** pick one app; only its windows are captured, read or acted on. If its window is gone, nothing is sent.
- **Who gets what:** a line in the panel ("Screen → Google when you ask", "Voice → stays on this Mac") built from the active model, voice and Live settings, plus one first-run consent screen.
- **App notes:** `~/Jarvis/Data/app-notes.json`, up to 10 apps with 5 notes each, sent only while that app is in use. Edited in Settings and by voice.

## Phase 6: Macros and other agents

- **Macros** (Freefall calls them routines; Jarvis already uses that word for scheduled jobs): after a task works, offer "Save this as a macro?". It stores named buttons and fields, never coordinates, typed text or passwords. "Run <name>" replays it through the normal checks and hands over to the model when a step no longer matches. Lives in Abilities.
- **MCP server:** `jarvis mcp` lets Claude Code, Codex or Cursor use the running app: `observe`, `run_task`, `task_status`, `point`, `stop`. Off by default, this computer only, with a token in the keychain. Outside agents can never raise the mode or answer a confirmation.

## Phase 7: Skills without Python

- Rewrite weather, web search, YouTube, system settings, system monitor, messages, flights, documents, video and Google Calendar as `agent/src/skills/*.mjs`. **Written from a behaviour list and the services' public docs, without copying or translating the Python code.** Library choices are checked against current docs then.
- Risky ones (send message, shutdown, Wi-Fi) go through `safety.mjs` and the mode.
- Then delete `skills/`, `markskills.mjs` and the Python step in `setup.sh`, and remove the old `mark-skills` entry from the user's `mcp.json`. Keys and calendar sign-in are kept.

## Phase 8: Public download (later, separate plan)

1. **Licence check, before inviting anyone:** restore `LICENSES/` (still in git at `7f74b39`), add Freefall, confirm no Mark LV code is left (including the orb, which an old design note says was modelled on theirs), and review the proprietary Claude SDK that ships inside an AGPL app. Old commits will still contain the Mark LV code, so decide whether to publish from a clean history.
2. **Name:** "Jarvis" and Iron Man belong to Marvel/Disney; choose a public name and icon.
3. **Installers:** Mac DMG (an Apple Developer account, $99 a year, avoids the "can't be opened" warning), Windows installer, Linux AppImage, with signed updates.
4. **Real testing on Windows and Linux**, including modes and masking there.
5. **Website** that detects the visitor's system and offers the right download.

## Verification

**Phase 0:** `wc -l CLAUDE.md` is 100 or less, every command in it has been run, and every path in it exists.

**Every later phase:** `scripts/check.sh` (lint, types, `npm test`, `cargo test`, the hands helper's `--self-test`, `check-paths.sh`), then `scripts/build.sh dev` and a run of the real app.

| Phase | Checked by hand in the app |
|---|---|
| 1 | Setup, talk, draw, cards, phone and settings behave as before; permissions survive a rebuild |
| 2 | Panel preview in a browser at several sizes, then the real app: icon opens it in the centre, every picker changes the real setting, second display, keyboard only |
| 3 | The same request in all four modes in TextEdit and Safari; the pointer stays still in Background; "Send" and "Delete" ask first; Esc twice stops a long task, including mid-typing |
| 4 | Speed script before and after; "scroll down" works with Wi-Fi off; talk and hear replies with only an OpenAI key, and with only a local model |
| 5 | A login page in Safari and Chrome: the saved image shows a black box; Private mode never shows another app |
| 6 | Save and replay a macro, then move a button; connect Claude Code and confirm it can't change the mode |
| 7 | Each skill asked by voice on a Mac account with no Python |

## Main risks

- **The folder move touches almost everything.** It is one commit with no behaviour changes, so it is easy to undo.
- **Background-only acting will fail in some apps** (date pickers, custom controls). Jarvis offers Drive for that task instead of failing silently.
- **Password masking depends on apps reporting their fields.** Where they don't, holding the image can be annoying; the message says what to do.
- **Until phase 7, the public repo holds the mixed-licence code** without its licence files. You chose this; phase 8 is where it must be settled.
