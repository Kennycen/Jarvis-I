# Say why words weren't found on a page

24 December 2026. Approved by the owner, after a look at Freefall's pull requests #728 and #742 (reading and working a page
through Chrome's developer connection).

## Why

On a job site Jarvis twice couldn't find words in Chrome. The answer it got listed 20 things, nearly all Chrome's toolbar and
bookmarks, so its next try was a guess. The first time it had asked for "New Grad Software Eng", words cut off on the screen:
half a word is refused on purpose ("Follow" must not click "Following"), but nothing said so.

## Approaches

| | What | Trade-off |
|---|---|---|
| **A (chosen)** | A better answer when words aren't found, and the reason in the log | Pages that share nothing with macOS still need a screenshot |
| B | A separate Chrome for Jarvis, worked through its developer connection | Much more work; sign in everywhere again; other programs on the Mac could reach that Chrome too |
| C | The same connection to the user's own Chrome | Chrome asks every time; it opens every account to Jarvis |

B is worth another look if the log keeps showing `empty_page`.

## What it does

When `click_text` finds nothing, the answer says the first of these that is true, and the log gets its code as `why`:

| Code | Said |
|---|---|
| `covered` | The words are there, behind a popup: close it first |
| `longer` | They are only part of longer words: which ones |
| `other_window` | They are in another window (as before) |
| `popup` | A popup is open and may hide the page |
| `long_page` | The page is too long to have been read to the end |
| `empty_page` | The page shares no words: use a screenshot |
| `not_there` | None of these |
| `unknown` | The helper didn't answer in time |

After the last five comes what is there, in this order: the popup, the page, and the browser's own buttons only when the page has none.

## Limits

- What may be clicked doesn't change, and no safety rule does.
- The log gets the code only, never words from the screen.
- The helper answers in 3 seconds or the hint goes without it. The Windows helper doesn't know the new question yet, so there the
  hint is as before.

## Steps

1. `agent/src/core/misshint.mjs`: picks the reason and words the answer. Tests: `tests/core/misshint.test.mjs`.
2. `hands/missing.swift`: `why-missing <target> <words>`, and `web` and `popup` on each control. Tests: the helper's self-test.
3. `tools.mjs` asks both; `loopguard.mjs` logs `why`. Tests: `screen/openapp`, `core/loopguard`.
4. `scripts/check.sh`, then HANDOFF.
