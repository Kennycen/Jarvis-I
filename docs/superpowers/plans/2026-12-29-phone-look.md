# Phone App, Part 1: The Look

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** the new phone page, complete to look at and use with sample data, and still working with today's server.

**Architecture:** plain scripts in `apps/phone/js`, one job each, sharing `window.Jarvis`. Pure decisions (what shows, zoom, gestures) sit in files without DOM so they are tested in Node. `?demo` swaps the link to the Mac for a scripted one that sends the same messages. What today's server can't do yet is hidden unless it says it can (`state.can`).

**Tech stack:** browser JS, CSS, `<dialog>`; tests in Node with `vm`, and Playwright (`playwright-core`, a dev dependency) for the page.

**Spec:** [phone app design](../specs/2026-12-29-phone-app-design.md). Parts 2 to 4 of its order get their own plans after the owner has seen this one.

## Global constraints

- No framework, no build step, no inline scripts or styles (the server's CSP). Colours and fonts are the HUD's: Saira, Martian Mono.
- Touch targets 44 px. Keyboard access, visible focus, screen-reader labels, reduced motion, right-to-left text.
- Text is short and plain. No capitals for labels.
- Sample data shows only in `?demo`, and says so.
- Don't commit until the owner agrees.

## The look

- **One bold thing:** the orb, drawn by the desktop's own code. There is one, and it travels: large in the middle of a new chat, into the message bar once a chat runs, large again in hands-free, into the side bar in full screen. Everything else is quiet.
- **Colour:** Void `#020810`, Panel `#04111d`, Deep `#0b3550`, Meta `#4fa6cc`, Arc `#6fd6ff`, Ice `#e4f8ff`; Rose `#ff8b98` only for stop and trouble.
- **Shape:** filled surfaces with the HUD's two cut corners, no outlines around everything. Jarvis's answers are plain text on the background; only the user's own words sit in a shape.
- **Type:** Saira, 16/1.5 for reading, 28 for the greeting, 13 for small things. Martian Mono only for the pairing code and code.
- **On its side:** controls stand left and right of the Mac's picture, so the picture gets the full height.

## Review focus

- A reply that streams while the user has scrolled up: the page must not jump. (Task 3)
- The keyboard opens: message bar stays above it, orb moves out of the way. (Task 3)
- A question arrives in full screen: it shows on top and is answered there. (Task 4)
- A tap in the black bars beside the picture must not click on the Mac. (Task 2)
- Text from the Mac with HTML in it is shown as text. (Task 3)

### Task 1: Shared drawing and a preview

**Files:** Modify `agent/src/phone/server.mjs` (serveFile), `agent/src/phone/control.mjs`, `agent/src/sidekick.mjs`, `agent/scripts/bundle.sh`. Create `scripts/phone-preview.mjs`. Test `agent/tests/phone/phoneserver.test.mjs`.

**Produces:** `startPhone({ …, sharedDir })` serves exactly `/shared/markdown.js` and `/shared/jarvis.js` from the overlay folder. `node scripts/phone-preview.mjs [--wifi]` prints the address of the page with sample data.

- [x] Test: both files answer 200, `/shared/agent.js` and `/shared/../x.js` answer 404. Run `npm test -- phoneserver`: fails.
- [x] Implement; run: passes.

### Task 2: What shows, zoom and gestures

**Files:** Create `apps/phone/js/view.js`, `zoom.js`, `gestures.js`. Test `agent/tests/phone/phonepage.test.mjs`.

**Produces:**
- `Jarvis.view({ link, busy, step, inApp, screenPick, full, hands, recording, speaking, typed, focused, empty })` → `{ orb, place, line, stop, screen, send }`. `link`: `on|connecting|lost|off`; `place`: `home|dock|talk|full`; `screenPick`: `null|'open'|'closed'`, a choice by hand that wins over `inApp`.
- `Jarvis.zoom.fit(box, pic)`, `.pinch(z, at, by, box, pic)`, `.pan(z, dx, dy, box, pic)`, `.at(z, point, box, pic)` → `{ x, y }` as 0 to 1, or null beside the picture. `z`: `{ s, x, y }`, `s` 1 to 5.
- `Jarvis.gestures({ on, now, setTimer, clearTimer })` → `{ down, move, up, cancel }`; calls `on` with `tap`, `double`, `hold`, `scroll`, `pinch`, `pan`.

- [x] Tests for each rule above; run: fail. Implement; run: pass.

### Task 3: The chat

**Files:** Rewrite `apps/phone/index.html`, `phone.css`; create `js/base.js`, `orb.js`, `link.js`, `chat.js`, `talk.js`, `app.js`, `demo.js`; delete `phone.js`. Test `agent/tests/phone/phonelook.test.mjs` (Playwright, skipped without a browser).

**Consumes:** Task 1's shared files, Task 2's `Jarvis.view`. **Produces:** `Jarvis.link.start({ on, state })`, `.send(msg)`; `Jarvis.chat.on(msg)`; `Jarvis.app.set(patch)` redraws from `Jarvis.view`.

- [x] Tests at 390x844: a new chat shows the greeting; sending text moves the orb to the bar; steps show, then the answer as a list; `<b>` from the Mac stays text; scrolled up, new text doesn't move the page; no target under 44 px; no sideways scroll at 320.
- [x] Implement; run: pass. Look at the pictures.

### Task 4: Live screen, full screen, past chats, sheets

**Files:** Create `js/screen.js`, `history.js`, `sheets.js`, `screen.css`.

**Consumes:** `Jarvis.zoom`, `Jarvis.gestures`, `Jarvis.app.set`. **Produces:** `Jarvis.screen.frame(jpeg)`, `Jarvis.sheets.ask(msg)`.

- [x] Tests: the picture slides in when Jarvis works in an app and leaves after; closed by hand it stays closed; full screen at 844x390 gives the picture the full height; a question in full screen can be answered; past chats open, are searched, and one can be continued; "Jarvis is off" shows one button.
- [x] Implement; run: pass. Look at the pictures at 390x844, 320x568, 844x390 and 820x1180, and with reduced motion.

### Task 5: Checks and handing over

- [x] `scripts/check.sh`: all pass. Update `docs/handoff.md` and `docs/architecture.md`.
- [x] Show the owner the page. Stop there: their verdict comes before part 2.
