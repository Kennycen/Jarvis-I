# Phase 3: modes and stopping

Goal: the user decides how Jarvis may act, Jarvis asks before anything that can't be undone, and Esc twice stops all of it.

## Behaviour

| Mode | What Jarvis does |
|---|---|
| Guide | Explains, points and draws. Never acts |
| Dry-run | Finds each step's target and draws where it would act. Does nothing |
| Background (default) | Acts inside apps without the pointer. A step that needs the pointer asks to use it for that one task |
| Drive | Uses the real pointer. Moving the mouse or typing pauses it. Asks once before it is first used |

- **Clicking and typing follow the mode.** "Allow file edits and commands" covers files and commands only, and stays off by default.
- **Checked twice.** `checkMode` stops the tool before it runs (chat, Live calls, connections and background agents). The
  hands helper gets the mode with each plan and refuses by itself. A plan without a mode counts as Background.
- **Guide and Dry-run only allow tools on a list.** A new tool is refused there until someone puts it on the list.
- **Going to a stronger mode by voice asks first**, so words on a web page can't switch it. Going to a weaker one doesn't.
- **Asks before:** risky buttons (Freefall's word lists added), Return in a message box, typing with a line break there,
  a dialog's risky default button, deleting the selected item, and anything typed in a password field.
- **No answer means no.** Every Allow prompt counts down and closes as "Don't allow". The buttons keep their names: "Now"
  would suggest that waiting also means yes.
- **Esc twice within a second** stops the request, helper, speech, Live call, open questions and background agents.
  Other apps still get their Esc.

## How a plan stops halfway

The helper can't ask, so it stops *before* the step and answers `{ ok: false, at, needs: 'drive' | 'yes', kind, done }`.
`tools.mjs` asks, then sends the remaining steps with `borrow: true` or that step `confirmed: true`.

## Tasks, tests first

1. `safety/riskwords.mjs`: one word list. `scripts/risk-words.mjs` writes the Swift and Rust copies; a test compares them.
2. `safety/modes.mjs`: `checkMode`, `gateTools`, the words for each mode. Cases in `safety.test.mjs`.
3. `hands/main.swift` and new `hands/modes.swift`: modes, needs, dry-run, pausing, letting go of keys when stopped.
4. `core/tools.mjs`: send the mode, ask and carry on, draw a dry run, stop the helper.
5. `sidekick.mjs`, `agents.mjs`, `agentrun.mjs`: setting, voice tool, tray menu, phone taps, stop everything.
6. `src-tauri/src/esc2.rs` and the key loop.
7. Overlay: the countdown. Panel: the Mode row. Settings texts.
8. Windows helper: same mode field and refusals. Only its pure logic is tested until phase 8.
9. Docs, `scripts/check.sh`, a fresh reviewer, release build, one commit.

Also fixed here: Stop, and stopping an agent, left the helper running, so a plan already started still finished its clicks.
