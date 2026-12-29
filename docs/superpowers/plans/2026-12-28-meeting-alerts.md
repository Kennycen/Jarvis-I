# Meeting Alerts Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Jarvis says one sentence and shows a card before each event in the calendar.

**Architecture:** The Mac helper gets one read-only command, `calendar soon`, that also says how long nobody touched the computer and whether another app uses the microphone. A pure module decides what to say and when; `sidekick.mjs` connects it to the voice, the card and the settings.

**Tech Stack:** Swift (EventKit, CoreAudio), Node ES modules, plain browser JS.

**Spec:** [the design](../specs/2026-12-28-meeting-alerts-design.md)

## Global Constraints

- Leads: 5, 10, 15 or 30 minutes; 10 to start with. The switch starts off. Mac only.
- No AI. The background look never brings up a macOS question. No safety rule changes.
- Away: `idle` of 120 seconds or more. Told again once, until 10 minutes after the start.
- [Join] only for https links to Zoom, Google Meet, Teams or Webex. The overlay sends an id, never a link.
- Tests first. Commit only when the owner has agreed to it.

## Review Focus

1. The same meeting in two calendars: told once. (Task 2)
2. A title with brackets, line breaks, a link or 500 letters: shown and spoken as plain, short text. (Task 2)
3. The Mac wakes up just after a meeting began: told that it started, not that it starts. (Task 2)
4. A link such as `https://zoom.us.example.com/j/1` or `https://zoom.us@example.com/j/1`: no Join. (Task 2)
5. The calendar permission is taken away while it's on: no question, no repeated errors, the setting says what to do. (Tasks 3 and 5)

### Task 1: The helper tells what's coming up

**Files:** modify `native/macos/hands/calendar.swift`, `main.swift` (self-test), `src-tauri/Info.plist` (why Jarvis reads the calendar); create `native/macos/hands/listening.swift`.

**Produces:** `calendar soon '{"from":s,"to":s}'` → `{ ok, access, idle, mic, events }`. `access: false` and no events without permission. `mic`: true, false, or null where macOS can't say (before 14.2). An event has `id, title, start, end, allDay, people, place?, links[], cancelled, declined, free`. Subscribed and birthday calendars are left out.

- [ ] Self-tests for `isCall(bundle:name:)` (a browser and FaceTime count; Jarvis, Siri and Apple's speech service don't) and `webLinks(in:)`; run `jarvis-hands --self-test`: fails to compile
- [ ] Implement; self-test passes; `calendar soon` run from here says `access: false` without a macOS question

### Task 2: What to say, and when

**Files:** create `agent/src/planner/meetings.mjs`; test `agent/tests/planner/meetings.test.mjs`.

**Produces:** `LEADS`, `leadOf(n)`, `meetingLink(links)`, `sentence(events, now)`, `cardOf(events)`, and `createMeetings({ read, on, lead, quiet, inCall, say, card, now })` → `{ look(), speak(), link(id), dismiss(id), wait(), access() }`. `look` reads and decides, `speak` runs every second, `wait` is how long until the next look.

- [ ] One test for each row of the design's table and for Review Focus 1 to 4; they fail
- [ ] Implement; they pass

### Task 3: Into the agent

**Files:** modify `agent/src/sidekick.mjs`, `safety/whogets.mjs`, `core/about.mjs`; tests `safety/whogets.test.mjs`, new `e2e/meetings-sidecar.test.mjs`.

**Consumes:** Task 2. **Produces:** settings `meetingAlerts`, `meetingLead`; panel actions `meetingalerts`, `meetinglead:<n>`; overlay message `{ kind: 'meeting', id, items: [{ title, when, place }], join }` (no items: put it away); from the overlay `{ type: 'meeting', id, do: 'join' | 'dismiss' }`; panel state `meetings: { on, lead, leads, asking, denied } | null`.

- [ ] End-to-end test with a stand-in helper: off reads nothing, on tells once and shows the card, no request goes to the AI, denied stays quiet; it fails
- [ ] Implement; it passes

### Task 4: The card

**Files:** create `apps/desktop/ui/overlay/meeting-card.js`; modify `desktop.html`, `overlay/agent-home.js`, `overlay/host.js`; test `agent/tests/ui/meetingcard.test.mjs`.

- [ ] Test: loads before `agent-home.js`, titles go in as text, buttons have labels, clicks send the id; it fails
- [ ] Implement like `steps.js`; it passes; look at it in a browser, also right to left

### Task 5: The setting and the lists

**Files:** modify `ui/panel/panel.js`, `ui/panel/features.js`, `apps/website/lib/features.ts`, the user guide, `docs/handoff.md`.

- [ ] Tests for the row, the menu of minutes and the "no permission" text; they fail, then pass
- [ ] `scripts/check.sh` passes
- [ ] With the owner: install, then a test event told on time, one moved, one deleted
