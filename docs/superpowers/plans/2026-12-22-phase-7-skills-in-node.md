# Phase 7: the Python skills, written again in Node

Goal: no Python on the user's computer, and nothing left from Mark LV (non-commercial) in the app. Each ability is written
from a **behaviour list** (what the tool is called, what it takes, what it says back: the public face of the old tool) and
from the **public docs of the service it talks to**. Nobody opens `skills/*.py` to write these, and nothing is translated. The old tools'
names, descriptions and arguments were read once to make the list; the new texts and arguments are our own.

## What each one becomes

| Old skill | Now | Notes |
|---|---|---|
| `web_search` | dropped | Jarvis already has `web_search` and `web_fetch` (keyless engines, side search). Same name, so nothing changes for the model |
| weather | `weather.mjs`, tool `weather` | Open-Meteo: free, no key |
| system monitor | `health.mjs`, tool `computer_health` | the computer's own commands |
| video player, YouTube | `youtube.mjs`, tool `youtube` | plays a link, or opens the search page for words; says what a video is about. A video file is what `open` is for |
| flight finder | `flights.mjs`, tool `find_flights` | Google Flights has no public API: opens the search, and the model reads the page |
| computer settings | `computersettings.mjs`, tool `computer_settings` | volume, dark mode, Wi-Fi, lock, sleep, restart. Keys, tabs and windows are `act_in_app`'s |
| send message | `messages.mjs`, tool `send_message` | works the chat app through `act_in_app`; always asks, with the text and the person |
| file processor | `filework.mjs`, tool `work_on_file` | reads and converts. Summaries and translations are the model's own work, on the text this gives it |
| Google Calendar | `calendar.mjs`, tool `calendar` | the Mac's own calendars (Google ones too, when added in System Settings). **Differs from the plan:** Google's web service needs a file from its developer console, which users can't be asked for. No saved sign-in existed |

## How they plug in

`skills/builtin/index.mjs` lists them. `builtin.mjs` (one level up) turns each into a tool with the same rules as every other
tool: the mode (`modes.mjs`), Private mode, the question for what can't be undone, the loop guard, the log. A skill is
`{ name, description, parameters (zod), risk, dryRun?, question?, activity?, execute(args, env) }`:

- `risk`: `'read'` (looks only: allowed in every mode), `'change'` (acts: Background and Drive only), `'danger'` (acts and asks
  first, every time). A function of the arguments is allowed (`youtube` plays or only reads).
- `env`: everything a skill needs from outside, so tests never touch the network, the real computer or the keychain:
  `fetch` (checked like `web_fetch`), `run`, `open`, `act`, `look`, `confirm`, `checkRead`, `mayWrite`, `hands`, `home`,
  `platform`, `userName`, `now`, `signal`. What each does is in `builtin.mjs`.
- `reachesApps`: whether Private mode refuses it. Left out, that is everything that does more than look.
- It returns plain text for the model, or throws an `Error` whose message says what to do in plain words.

## Rules for the new files

- `// @ts-check`, a comment at the top saying what the file is for, JSDoc types on exports, no new dependency without a reason
  written in the file header (size, licence, does it run offline).
- Anything that sends data out is added to `safety/whogets.mjs`.
- Mac first and tested; Windows and Linux say plainly "not available on this computer yet" where a command differs.
- Tests first, with a fake `env`. No test reaches a real service, the real keychain, the real screen or `~/Jarvis/Data`.

## Then

- Delete `skills/`, `skills/markskills.mjs`, the Python step in `scripts/setup.sh`, and `GEMINI_FROM_JARVIS` in `mcp.mjs`.
- On start, take the old `mark-skills` entry out of the user's `mcp.json` (once, with a note in the log).
- `CLAUDE.md`, README, ARCHITECTURE, HANDOFF, the about text and the licence notes: Mark LV's code is gone.
- Hand checks: each ability asked by voice on a Mac account with no Python.
