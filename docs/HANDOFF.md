# Handoff

For the next developer or AI. Read this before starting, and update it before every commit: move the phase marker, add
a log entry at the top of the log, and correct anything that is no longer true. Keep it under two pages.

## Where we are

**Goal:** an open-source "OpenAI Skydive" with a Jarvis personality, by merging the best of
[Freefall](https://github.com/walidboulanouar/freefall) into this app. Later it must install like any normal program on
Mac, Windows and Linux, for people who aren't technical.

**Branch:** `feat/freefall-merge`. One local commit per finished phase; nothing is pushed.

| Phase | What | State |
|---|---|---|
| 0 | Docs for the next developer or AI | done |
| 1 | New folder layout, stable signing, lint and one check command | done |
| 2 | Centre command centre, Gemini-first model picker | done, tried by the owner |
| 3 | Modes (Dry-run, Background, Drive, Guide), Esc twice, wider risk checks | built, waiting for the owner to try it |
| 4 | Instant commands, early start, voice without Gemini | |
| 5 | Password masking, Private mode, "who gets what", app notes | |
| 6 | Macros, MCP server for other agents | |
| 7 | The 10 Python skills rewritten in Node | |
| 8 | Licence check, public name, installers, website | later, separate plan |

The full plan is in [superpowers/plans/2026-12-22-freefall-merge.md](superpowers/plans/2026-12-22-freefall-merge.md).

## What the owner decided

- Free and open source, built on Jarvis I. Not a rewrite on Freefall.
- The GitHub repo stays public. `LICENSES/` comes back when the app is ready for other people to try.
- Clicking the icon opens a compact command centre in the middle of the screen. Full settings sit behind a gear.
- Default mode is Background: work inside apps, ask only before sending, deleting, paying or entering passwords.
- Gemini is recommended (free tier). Every other provider stays a real choice.
- Keep the blue HUD look.

Technical decisions and their reasons are in [decisions/](decisions/).

## Must be settled before anyone else installs it

1. **Licences.** The app is AGPL; `skills/` comes from Mark LV and is non-commercial. They can't be shipped together.
   Phase 7 replaces `skills/`. Then restore `LICENSES/` (`git checkout 7f74b39 -- LICENSES`), add Freefall's MIT notice,
   and decide what to do about old commits, which still hold the Mark LV code.
2. **The orb.** An old design note says it was modelled on Mark LV's. The code looks original; confirm it.
3. **Claude Agent SDK** is proprietary and is bundled. Check whether it may ship inside an AGPL app.
4. **The name.** "Jarvis" and Iron Man belong to Marvel/Disney.

## Check the current state

```sh
git log --oneline -5
scripts/check.sh
```

## Known problems

- Windows and Linux code exists but isn't built or tested here.
- Screenshots don't hide password fields yet (phase 5).
- The Windows helper has the modes too, but only its rules (`logic.rs`) are tested. `act.rs` was never compiled with them:
  do that first in phase 8. It pauses in Drive only between steps, `click_at` doesn't check what is under the spot, and
  Return in a dialog doesn't check which button it presses.
- Apps that don't say what has the keyboard can't be checked for "Return sends". The list of chat apps covers the usual ones.
- Live voice and phone voice notes only work with Gemini (phase 4).

- `npm audit` lists 4 old library problems (`cross-spawn`, `css-what`, `node-forge`, `semver`), all with a fix. The
  critical one, `cross-spawn`, only affects Windows. Update them in a commit of their own, before phase 8 at the latest.

## Log

### 2026-12-22: Phase 3

- Four modes, checked in `safety/modes.mjs` and again in the hands helper (`modes.swift`). Changed from the panel, the tray
  menu or by asking (`set_mode`). By voice, a mode that lets it do more always asks. Drive asks once before its first use.
  Task plan: [superpowers/plans/2026-12-22-phase-3-modes.md](superpowers/plans/2026-12-22-phase-3-modes.md).
- **Changed behaviour:** clicking and typing go by the mode. "Allow file edits and commands" covers only those two. An
  operator agent and phone taps no longer need it either.
- Risky words are in one list (`riskwords.mjs`, with Freefall's words) that also writes the Swift and Rust copies. Only
  action words: "sign in", "forward" and nouns like "payment" are left out, or it would ask all the time.
- New questions: Return in a message box, keys that delete, a button under a click by position, and typing a password.
- Questions count down from 45 seconds and end in no (`core/asks.mjs`). The buttons keep their names, "Allow" and "Don't
  allow"; the plan's "Now" would suggest that waiting also means yes.
- Esc twice stops everything, in any app, working agents included (`esc2.rs`).
- Fixed on the way: a stopped background agent left its hands helper running, which then finished its clicks alone.
- Reviewed by a fresh agent; its 11 findings are fixed, except the Windows gaps under Known problems. Worth knowing: a yes
  covers only the button or field it named (`said`), and Esc twice also ends commands with everything they started.
- "Skip Allow prompts" (off by default) also skips the questions before sending, deleting and paying. Its text says so now.

### 2026-12-22: Phase 2

- The icon opens a command centre in the middle of the screen: ask, model, output, microphone, Live voice, what's
  running. The settings pages are behind its Settings button. Task plan:
  [superpowers/plans/2026-12-22-phase-2-command-centre.md](superpowers/plans/2026-12-22-phase-2-command-centre.md).
- Gemini is listed first and is the automatic first pick (`models/pickorder.mjs`). A saved pick that works is never changed.
- `output:…` is one choice for what Settings splits in three (`voice/output.mjs`). Key fields now link to the page where
  the key is made (`keypage:…`).
- Reviewed by a fresh agent; its 11 findings are fixed. Worth knowing: a model that stops working is replaced by another
  from the same service first, and whether it's listening is part of the panel's state, not an event.
- Checked in the real app: it opens centred. The owner tried it and it works.

### 2026-12-22: Phase 1

- Moved everything to `apps/`, `agent/src` and `agent/tests` with `git mv`. No behaviour changes. The folder map is in
  [ARCHITECTURE.md](ARCHITECTURE.md); old and new names are easiest to match with `git log --follow <file>`.
- `scripts/local-identity.sh` (adapted from Freefall) makes a "Jarvis Self-Signed" certificate in its own keychain.
  `build.sh` uses it for release builds and puts the keychain search list back afterwards.
- Added ESLint, type checks for files that start with `// @ts-check`, clippy, and `scripts/check.sh`, which runs
  everything. ESLint found 16 leftovers (unused variables and the old pixel-letter code in `overlay/agent.js`); removed.
- **Differs from the plan:** `sidekick.mjs` is not split yet. Many tests match its source text, so each part is moved
  out in the phase that changes it. `cargo fmt` isn't part of the checks: it would rewrite 208 places in old files.

### 2026-12-22: Phase 0

- Compared both codebases and agreed the plan.
- Replaced `AGENTS.md` with `CLAUDE.md`; added this file, `CONTRIBUTING.md` and the decision pages.
- The test suite was red at the start: one test needed the deleted `LICENSES/` folder. It now checks the font credit
  only when that folder exists.
- `npm test` now runs files in parallel and reports every failure, not only the first.
- Baseline: 110 agent test files and 28 Rust tests pass.
