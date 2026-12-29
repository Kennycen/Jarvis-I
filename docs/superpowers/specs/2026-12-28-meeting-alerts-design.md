# Meeting alerts

**Approved by the owner on 28 December 2026.**

**Why.** The owner wants Jarvis to speak up first, like the one in the film. A meeting coming up is the first thing worth speaking up for. Following up on missed notifications was dropped the same day.

## What the user gets

Ten minutes before a meeting, Jarvis says one sentence and shows a small card:

> "Your meeting with the design team starts in 10 minutes."
>
> **Design review** · 14:00 · Room 2   [Join] [Dismiss]

| Situation | What Jarvis does |
|---|---|
| At the computer | Says it once and shows the card |
| Away from the computer | Says it, then once more when they're back, until 10 minutes after the start |
| Jarvis is listening, answering or asking something | Shows the card at once and speaks when it's quiet |
| Another app is using the microphone, or a Live call is open | Shows the card, says nothing |
| Focus block | Still tells them: a meeting is a reason to stop |
| Private mode | Nothing: Jarvis doesn't look at the calendar then |
| Two meetings at the same time | One sentence for both |
| Meeting moved | A new alert for the new time |
| Meeting cancelled, or declined by the user | Nothing |

**What counts:** every event with a start time, also without other people in it, such as the dentist. Not whole-day events, and not ones marked "free" in the calendar.

**Settings**, in Abilities, Routines: a switch, "Meeting alerts", and how long before: 5, 10, 15 or 30 minutes. It starts off. Switching it on is when macOS asks about the calendar, so that question never comes out of nowhere.

## Rules

- **No AI is involved.** The Mac makes the sentence from the title and time. This works with any account, or none, and costs nothing.
- **A voice made online gets the sentence**, title included, to read it out. "Who gets what" says so. With the Mac's own voice nothing leaves the computer.
- **An invitation is text from someone else.** Its words are shown and read out, never followed as instructions.
- **Jarvis never joins by itself.** [Join] shows only for https links to Zoom, Google Meet, Teams or Webex, and goes through the existing link check. No safety rule changes.
- **Looking never asks.** Checking in the background never brings up a macOS question. If the permission is taken away, the setting says how to give it back.
- Alerts already given are remembered until Jarvis closes. After a restart, one may come twice.

## Not in this version

Notifications from other apps, preparing for a meeting, "time to leave" with travel time, alerts on the phone, Windows (the calendar only works on the Mac so far), and sentences in other languages than English. The Calendar app's own alerts stay as they are.

## Approaches

1. **Jarvis checks the calendar and says a fixed sentence: recommended.** Private, free and predictable. The wording varies little.
2. **The AI words each alert.** More in character, but every meeting title goes to the AI company, it costs a request each time, and it can fail just when it matters.
3. **Turn meetings into Jarvis reminders.** Least to build, but copies go wrong when a meeting is moved or cancelled, and they fill up the user's own list.

## How

- `native/macos/hands/calendar.swift`: a new `calendar soon`, which only reads and never asks for permission. Besides what `list` gives: the meeting link, and whether it's cancelled, declined or marked free.
- `agent/src/planner/meetings.mjs` (new, pure): which meetings to alert for and when, the sentence, and which links count as meeting links.
- `sidekick.mjs`: looks every minute (it said five; a minute also catches a meeting made at the last moment), and again just before speaking if it had to wait, so a moved or cancelled meeting is caught. It speaks through the same quiet check as the agents' news (`canNudge`).
- Being away comes from the `idle` time the helper already reports: two minutes or more.
- The hands helper says whether another app is using the microphone. This is new.
- Overlay: the card, with keyboard access, visible focus, screen-reader labels, reduced motion and right-to-left text.
- Also: the setting in `panel.js`, rows in `features.js` and `whogets.mjs`, and `docs/handoff.md` (which still calls 0.3.2 a draft: it's published).

## Risks to settle first

1. **The calendar code has never run for real.** Before the rest is built, it has to read one test event on the owner's Mac.
2. **Telling whether another app uses the microphone** hasn't been tried, and Jarvis's own listening mustn't count. If it doesn't work well, Jarvis speaks during calls too, and that comes back to the owner before it goes in.

## Done when

- Tests, written first, cover every row of the table, the clock change, sleep and wake, and links that only look like meeting links.
- `scripts/check.sh` passes.
- On the owner's Mac, a test event is spoken and shown on time, a moved one alerts at its new time, and a deleted one stays quiet.
