# Fewer questions, steps in the corner, better cards

24 December 2026. Asked for by the owner after a long task (find a job on a website, edit a resume in Overleaf).

## Why

- The list of steps hung on the orb and moved about with it, over the work.
- With "Skip Allow prompts" on, Jarvis still asked every time it needed the mouse, deleted a draft in Outlook or typed in
  a browser extension.
- A forecast came as text, and graphs had bare numbers.

## Approaches to sending

| | What | Trade-off |
|---|---|---|
| **A (chosen)** | "Always allow here" on the question, kept per app, and per website in a browser | The first message in each place is still asked about |
| B | Never ask before sending | A wrong message goes out unseen |
| C | Keep asking every time | What the owner wanted to be rid of |

## 1. Fewer questions

The helper still stops at every risky step, and now also says where it is: app, website, dialog. `safety/standingyes.mjs` then
decides whether that needs a question.

- **No question with Skip Allow on:** using the mouse, closing a window or tab, and deleting or discarding in Outlook, Mail,
  Notes, Finder, Gmail, Outlook and Yahoo on the web, which keep what's deleted.
- **"Always allow here":** sending, and deleting elsewhere. Kept for that kind of step in that app and website, never for a browser as a
  whole. Listed under General, where "Ask again" takes it back.
- **Always asked:** paying, passwords, card numbers, quitting, signing out, submitting, publishing, deleting for good, accounts, and
  anything whose place or name isn't known.
- Another AI app's task always asks. A model's answer never sets "always".

## 2. Steps

A small panel in the top-right corner, above the background agents, only for tasks with three or more parts. It folds to one line
and leaves a few seconds after the end.

## 3. Cards

- **Weather:** the ability draws its own card from the service's figures. The model can't draw one, so it can't invent numbers.
  Not shown for a request from the phone or to a background agent.
- **Graphs:** round numbers, light lines, the unit, the value at the end of each line, names for days and months, and colours that
  stay apart for colour-blind eyes. The pointer reads out any point.
- **Bars:** the same units, square at the start and rounded at the end.
- Not for a quick fact: when to draw stays as it was.
