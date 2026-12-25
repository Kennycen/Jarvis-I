# Accurate actions: measure, then click and type correctly

25 December 2026. Steps 1 and 2 of the accuracy plan. Status: **approved by the owner on 25 December 2026**.

## Why

The owner wants Jarvis to do what is asked, more reliably: opening apps, writing text, research, browser work and anything
else. The log and chats of 20 to 25 December show that the AI mostly understands, but the action goes wrong, and Jarvis
often can't tell. 19 of 93 `act_in_app` calls failed (5 of those were interrupted or refused).

## Goals

- The faults below no longer happen, each held by a test that failed first.
- When an action goes wrong, Jarvis knows it and the AI is told exactly what did and didn't happen.
- One button shows whether clicking and typing work on this Mac, without a terminal.
- It works the same with every AI account.

**Not in this part:** checking whole tasks before saying "done", better hearing, research, and learning from corrections (steps 3 to 6).
Each gets its own design, in the order the test results suggest.

**Must not happen:** a looser safety rule, a slower "open YouTube", or a message sent by a test.

## Approaches

| | What | Trade-off |
|---|---|---|
| **A (picked by the owner)** | Fix the actions, then add checks | More work first, but it helps every AI |
| B | A stronger AI, or more thinking | Quick to try, but slower and dearer, and it meets the same faults |
| C | A second AI checks every step | Most careful, but slows down simple requests |

## Part 1: measure

### 1a. The practice test

The helper that clicks only has permission inside the installed app: started from a terminal, macOS says it isn't trusted
(checked on 25 December). So the test runs from the app.

- **Where:** a "Test clicking and typing" button on the General page, beside "Save diagnostics".
- **What happens:** the agent serves a practice page from this Mac only (`127.0.0.1`, a random port and a one-time code in
  the address) and opens it in the default browser. Fixed steps run through the real `act_in_app`. No AI is asked, so it costs nothing.
- **How it's judged:** the page reports what it really received (which button, which text in which field). The test compares
  that with what Jarvis *said* it did. "Failed but Jarvis said it worked" is counted apart: that is the worst kind.
- **Result:** a line per exercise in the panel ("Typing a long message: worked"), and counts in the log. It takes about a minute
  and says "Leave the mouse alone until it's done". Esc twice stops it.
- **Safety:** it goes through the same mode and safety checks as any task. Nothing on the page can send, pay or delete. It
  doesn't start in Dry run, Guide or Private mode, and says why.

| Exercise | Comes from |
|---|---|
| "Preview" beside a smaller "More preview options" | Gmail's "More send options" |
| A button whose label ends in a shortcut, "Preview (⌘Enter)" | Gmail's Send button |
| Three steps where the second can't work, then the rest | Calculator, 22 + 2 |
| A long message with blank lines and "- " points | the garbled Outlook draft |
| A new line after a named line in a text editor | Overleaf |
| Text of 71 characters, read back in full | the VS Code message |
| A page whose button appears after 2 seconds, and one after 6 | Jobright, Gmail |
| A popup over the button | Jobright |

A web page can't stand in for Outlook or Calculator. Those two are tried by hand after installing (see "Done when").

### 1b. A weekly count

`agent/bench/accuracy.mjs` reads the log, as `speed.mjs` does: actions tried, failed by reason, refused on purpose (counted
apart), and requests that needed a second try. It prints only counts. Run on the days before this work, it gives the "before" numbers.

## Part 2: click and type correctly

### 2a. The right button

Today "send (⌘enter)" and "more send options" both count as "contains the word", so the smaller one wins (`matchScore` and
`textHitFirst` in `hands/main.swift`).

1. A keyboard shortcut at the end of a label, and invisible direction marks, are ignored. "Send (⌘Enter)" is then exactly "Send".
2. Among labels that only contain the words, one that **starts** with them comes before one that has them later.
3. If two different buttons still fit equally well, nothing is clicked. The AI gets both labels and picks one.

The check for risky buttons still uses the button's real, full label. The Gmail pair becomes a case in the helper's self-test.

### 2b. What already ran

When a plan stops halfway, the helper already knows which steps ran, but in most cases the AI isn't told. Every such error now ends with:
`Steps that already ran: clicked "2". Don't repeat them; go on from there.` This is added in one place in `tools.mjs`, and not
twice when the message already says it.

### 2c. Typing

- **Check all of it.** Today typing counts when *anything* in the field changed, and `fill` compares 40 characters. Now the
  whole text has to be there (spaces and line breaks compared loosely).
- **Say what was checked.** "All 71 characters are in the field" instead of the first 60 characters, so Jarvis has no reason to guess.
- **Say where it landed.** After `type`, the result has the line before and the line after the new text, 60 characters each. Password and
  card fields stay hidden, as now.
- **Changed, but not as typed:** the plan stops before the next step (which may be Return) and the AI sees what is there. It is
  told not to type it again, because some editors change text on purpose, such as closing a bracket or making a bullet.
- **The garbled Outlook draft:** the cause isn't known yet. Reproduce it first, then fix it. If slower typing isn't
  enough, pasting is the next option, but it touches the owner's clipboard, so ask first.

### 2d. Waiting for the page

- **`open` waits for a web page:** until the browser window is there and has stopped changing, 8 seconds at most. It answers "loaded", "still
  loading" or "no window found". It doesn't return the page's words. A bare "open YouTube" from an instant command doesn't wait.
- **A new step, `wait_for`:** waits until given words show, 10 seconds at most, and says if they never came.
- **A plan that only waits** gets the window's contents back. Today the AI gets "waited." and has to ask again; this
  happened at least 10 times in the log. Plans that ask for a "screenshot" step, which is dropped today, get the same.

### 2e. "No such tool available"

Five calls in three requests failed this way, all with a Claude sign-in. The errors name `run_command` and `open`, while Claude knows them as
`mcp__gg__run_command` and `mcp__gg__open`. So Claude most likely used the short names our own instructions use. Confirm this with a test
of the bridge, then tell Claude the full form once, only on that route. `accuracy.mjs` counts whether it stops.

## Order of work

1. `accuracy.mjs` and the "before" numbers.
2. The practice page and button, installed once **before** the fixes, so there is a real "before" result.
3. 2a and 2b, then 2c, then 2d, then 2e. Each starts with a failing test.
4. Install, run the practice test again, and compare.

## Done when

- `scripts/check.sh` passes.
- The practice test passes three times in a row, with no "failed but Jarvis said it worked".
- By hand in the installed app: a long Outlook draft (not sent), 2 + 2 in Calculator, a line added in Overleaf, and one Gmail message to the owner.
- `speed.mjs` shows that opening a site by instant command isn't slower.

## Left to the builder

The look of the practice page (an original page in Jarvis's own style), exact wording, and file names. New agent code goes in small
files with types. New buttons need keyboard access and screen-reader labels.

## Risks

- **Stopping more often.** 2a and 2c stop where Jarvis used to carry on. If the practice test or the log shows stops on
  work that was fine, loosen that check, never the safety gate.
- **Apps that share no text** (Google Docs, some native apps) can't be read back. Jarvis keeps saying "couldn't confirm" there.
- **Windows:** the Windows helper isn't built or tested here, so it doesn't get these changes yet. HANDOFF must say so.
