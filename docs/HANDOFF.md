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
| 1 | New folder layout, stable signing, lint and one check command | **next** |
| 2 | Centre command centre, Gemini-first model picker | |
| 3 | Modes (Dry-run, Background, Drive, Guide), Esc twice, wider risk checks | |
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
cd app/tauri/sidecar && npm test
cd app/tauri/src-tauri && . "$HOME/.cargo/env" && cargo test
```

## Known problems

- Windows and Linux code exists but isn't built or tested here.
- Screenshots don't hide password fields yet (phase 5).
- In the background, Jarvis still borrows the real pointer for some steps (phase 3).
- Live voice and phone voice notes only work with Gemini (phase 4).

## Log

### 2026-12-22: Phase 0

- Compared both codebases and agreed the plan.
- Replaced `AGENTS.md` with `CLAUDE.md`; added this file, `CONTRIBUTING.md` and the decision pages.
- The test suite was red at the start: one test needed the deleted `LICENSES/` folder. It now checks the font credit
  only when that folder exists.
- `npm test` now runs files in parallel and reports every failure, not only the first.
- Baseline: 110 agent test files and 28 Rust tests pass.
