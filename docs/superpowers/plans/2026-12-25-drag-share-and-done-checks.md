# Dragging, Sharing Questions and Done Checks Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Jarvis can drag, double-click and right-click by itself, asks before a button hands over personal data or empties a Trash, and doesn't say "done" when its last step visibly did nothing.

**Architecture:** The Swift hands helper gets the new clicks, the drag and one new answer: whether the last press changed the window. The agent turns that answer into a note for the AI, a line for the user when the AI ignores it, and a refusal in a worker's `finish`. The new questions are words in the one existing list, so both helpers get them.

**Tech Stack:** Swift 5 (macOS 11+), Node ES modules with JSDoc types, plain browser JS. No new dependencies.

**Spec:** the section "Decisions" below. The ideas come from [Freefall](https://github.com/walidboulanouar/freefall) (MIT): `brain/loop.py` (`done_check`), `brain/prompt.py` (`drag`), `decide/local.py` (`_HANDS_OVER`, `EMPTY_LABEL`), read at commit `a85dec9`. They are rebuilt here; no code is copied.

## Decisions

**Clicking and dragging**
- `how: 'double' | 'right'` on `click`, `click_text` and `click_at`; a new step `drag` with a `to`. The helper already does double and right clicks for the instant commands; the AI's `how` is thrown away today (`ownStep` in `tools.mjs`).
- Background keeps its promise: a double or right click first tries without the pointer, a drag always needs it, so the user is asked as for any other step (`askPointer`).
- A drag stays inside the window it started in: never to the Dock, the desktop or another app.
- The user takes the mouse, or presses Stop, in the middle of a drag: the thing goes back to where it was. Nothing is dropped halfway.
- A drop on a Trash or Bin asks like a delete.
- A double click in the Finder can start a program. `open` refuses scripts, installers and apps outside Applications, so this refuses them too. When the file can't be told, it asks.
- Mac only. On Windows and Linux these steps are refused in plain words, never done as a single click.

**Sharing personal data**
- Ask for buttons that name what is handed over: contacts, address book, location, calendar, phone number, health data, access to photos or files. Not for a plain "Share", "Upload files" or "Upload documents": those would ask in every job application.
- "Empty" as the whole label asks. So do "Reenviar" and the words for "move to the Trash" in Spanish, French, German, Portuguese and Italian.
- "Skip Allow prompts" doesn't skip the sharing and emptying questions. Moving to the Trash is treated as "Move to Trash" is today.

**Done checks**
- No second AI checks anything (the owner's choice, 25 December 2026).
- Two doubts: the last press changed nothing Jarvis can read in the window, or the same text was typed as in the plan before.
- A doubt ends when the AI looks (`take_screenshot`, `read_window`) or a later step works.
- Left at the end of a chat reply, the user sees and hears: "I couldn't check that the last step worked."
- A worker's `finish` is refused once; if it still doesn't look, its row says "Check it: I couldn't confirm the last step."
- In a Live call only the note goes out, because the call's AI does the talking.
- Not covered: a wrong result that does change the screen. Only a test of whole tasks shows those.

## Global Constraints

- Never loosen a rule in `safety.mjs`, `modes.mjs`, `modes.swift` or `riskwords.mjs`. Every rule change gets a case in `agent/tests/safety/safety.test.mjs`.
- After a change to `riskwords.mjs`: `node scripts/risk-words.mjs`.
- The log gets codes and counts, never words from the screen or what was typed.
- New agent files start with `// @ts-check` and a comment saying what they are for. Words people see are short and plain.
- Work on branch `feat/drag-share-done`. **Commit only once the owner has said yes to commits on this branch. Never push.** Update `docs/HANDOFF.md` before each commit.
- Installing replaces the owner's app: ask first, and keep a zip of the old one in `~/Jarvis/Old versions`.

## Review Focus

1. The user grabs the mouse in the middle of a drag: the thing goes back, and Jarvis says so. (Task 3)
2. A file whose ending the Finder hides turns out to be a script: a double click doesn't run it. (Task 2)
3. A click into an empty text field changes nothing readable: that is no doubt. (Task 5)
4. "Copy link", "Save" or "Play" worked but shows nothing: no doubt line. (Task 6)
5. "Upload documents" on a job site: no question. (Task 1)

## Files

| File | Job |
|---|---|
| `agent/src/safety/riskwords.mjs`, `scripts/risk-words.mjs` | New words, `SHARES`, `BINS`, `RUNS` |
| `hands/drag.swift` (new) | The drag: its path, its events, taking it back |
| `hands/opens.swift` (new) | Whether a double click in the Finder would start a program |
| `hands/changed.swift` (new) | Whether the last press changed the window |
| `agent/src/core/donecheck.mjs` (new) | The doubts: when one starts, ends, and what is said |
| `hands/main.swift`, `hands/modes.swift`, `core/tools.mjs`, `core/actplan.mjs`, `core/macros.mjs`, `core/earlystep.mjs`, `agents/handover.mjs`, `sidekick.mjs`, `agentrun.mjs`, `practice/*` | Wired to the above |

`hands/` is `apps/desktop/native/macos/hands/`; the rest is under `agent/src/`. New Swift files there are compiled by themselves. The helper's own tests are the `check("…", …)` lines run by `--self-test`; `npm test -- handshelper` (in `agent/`) builds it and runs them. Each new Swift file has its own `…Checks(_ check:)`, called beside `loadedChecks(check)` in `main.swift`.

---

### Task 1: Ask before personal data is handed over

**Files:** Modify `agent/src/safety/riskwords.mjs`, `agent/src/safety/standingyes.mjs`, `agent/src/safety/safety.mjs:485`, `agent/src/core/actplan.mjs` (`riskQuestion`), `scripts/risk-words.mjs`, `hands/modes.swift` (`checkPress`). Generated: `riskwords.swift`, `riskwords.rs`. Tests: `riskwords`, `standingyes`, `safety`, `actplan`.

**Interfaces — Produces:**
- `SHARES: string[]`, part of `WORDS`; `isShare(kind: string): boolean`, which also knows the spelling without accents
- `BINS: string[]`; Swift `isBin(_ label: String) -> Bool`, whole label, read with `readings` and trimmed of non-letters like `ALONE`
- `RUNS: string[]`: the endings in today's `RUNNABLE`, lower case; `safety.mjs` builds `RUNNABLE` from it
- In `riskwords.swift` only: `RISK_BINS: Set<String>`, `RUNS_WHEN_OPENED: Set<String>`

- [ ] **Step 1: Write the failing tests**

`riskwords.test.mjs`, added to the two lists there:

```js
for (const l of ['Share my contacts', 'Upload your contacts', 'Share live location', 'Allow access to your contacts', 'Give access to photos', 'Share your phone number', 'Compartir ubicación', 'Kontakte hochladen',
  'Empty', 'Empty (3)', 'Vider', 'Leeren', 'Reenviar', 'Mover a la papelera', 'In den Papierkorb verschieben']) assert.ok(isRiskyClick(l), `"${l}" needs a yes`);
for (const l of ['Share', 'Share screen', 'Share photos', 'Upload files', 'Upload documents', 'Upload your resume', 'Contacts', 'Location', 'Allow', 'Sync contacts', 'Empty cart', 'Papelera', 'Trash', 'Forward'])
  assert.ok(!isRiskyClick(l), `"${l}" is a normal click`);
assert.ok(isShare(riskyKind('Share my contacts')) && isShare('compartir ubicacion') && !isShare('send'));
```

`standingyes.test.mjs`: with `skip: true` in Mail (`com.apple.mail`), `Share my contacts` and `Empty` give `yes: ''` and `offer: null`; `Mover a la papelera` gives `yes: 'kept'`.
`actplan.test.mjs`: `riskQuestion({ kind: 'share my contacts', label: 'Share my contacts', app: 'Safari', step: { do: 'click_text' } })` is `Click "Share my contacts" in Safari? It would hand over personal data.`
`safety.test.mjs`: one case each for sharing, "Empty" and "Reenviar", and that `checkOpen` still blocks `~/Downloads/x.command`, `x.PKG` and `x.app`.

- [ ] **Step 2: Run them.** `cd agent && npm test -- riskwords standingyes actplan safety`. Expected: FAIL, `isShare` is not exported.

- [ ] **Step 3: Add the words**

```js
export const SHARES = list(`
  {share,upload} {,my,your,all my,all your} {contacts,contact list,address book}|share {,my,your} {location,live location,current location,precise location,calendar}|
  share {my,your} {phone number,email address,personal data,personal information,personal details,health data}|
  {allow,give,grant} access to {,my,your,all my,all your} {contacts,contact list,address book,location,photos,files,documents,calendar,calendars}|{allow,give,grant} {contacts,location,photos,calendar} access|
  compartir {,mis,tus} contactos|compartir {,mi,tu} ubicación|partager {,mes,vos} contacts|partager {,ma,votre} position|kontakte {teilen,hochladen}|standort teilen|compartilhar {,meus,seus} contatos|condividi {,i miei} contatti`);
export const BINS = list('trash|trash can|bin|recycle bin|wastebasket|deleted items|papelera|corbeille|papierkorb|lixeira|lixo|cestino|prullenbak|корзина|ゴミ箱|废纸篓|垃圾桶|휴지통');
```

To `WORDS`: `...SHARES`, and `reenviar|mover a la papelera|{déplacer vers,mettre à} la corbeille|in den papierkorb {verschieben,legen}|mover para {a lixeira,o lixo}|sposta nel cestino|vaciar {,la }papelera|vider la corbeille|papierkorb {leeren,entleeren}|esvaziar {,a }lixeira|svuota {,il }cestino`.
To `WHOLE`: `empty|empty now|empty all|empty folder|vaciar|vider|leeren|entleeren|esvaziar|svuota`. To `INSIDE`: `ゴミ箱を空に|휴지통 비우기`.
To `DELETE` in `standingyes.mjs`: the five "move to the Trash" phrases only. To `SEND`: `reenviar`.

- [ ] **Step 4: Change the wording.** `riskQuestion` gives the sentence from Step 1 when `isShare(kind)`. In `checkPress`, "it could delete, pay, send or sign out" becomes "it could delete, pay, send, share personal data or sign out". Add self-tests: `isBin("Trash (3)")`, `isBin("Papelera")`, not `isBin("Trash day")`.
- [ ] **Step 5: Generate and run.** `node scripts/risk-words.mjs && cd agent && npm test -- riskwords standingyes actplan safety handshelper earlystep`. Expected: PASS.
- [ ] **Step 6: Commit** `feat: ask before a button hands over personal data or empties the Trash`

---

### Task 2: Double-click and right-click

**Files:** Create `hands/opens.swift`. Modify `hands/main.swift` (cases `click`, `click_text`, `click_at`), `core/tools.mjs` (`ActStep`, `ownStep`, `runAct`, the description), `core/actplan.mjs`, `core/macros.mjs` (`keepStep`), `core/earlystep.mjs` (`mayStartEarly`), `agents/handover.mjs` (`stepWords`). Tests: `toolschema`, `actplan`, `macros`, `earlystep`, `handover`, `handshelper`, `hands`.

**Interfaces**
- Consumes: `RUNS_WHEN_OPENED`; `click(_ p: CGPoint, _ how: ClickHow)`; `askFirst(kind:label:at:_:)`.
- Produces:
  - `ActStep.how: 'single' | 'double' | 'right'`, optional. `ownStep` keeps `double` and `right` on the three clicks and drops everything else.
  - Swift `enum Opens { case fine, runs, unknown }` and `func opensWhat(path: String?, isFolder: Bool, isProgram: Bool) -> Opens`
  - `stepsOnlyMac(steps): string`: why these steps can't run here, or `''` (exported from `tools.mjs`, takes the platform as second argument)

- [ ] **Step 1: Write the failing tests**

Swift, in `opensChecks`:

```swift
check("a document or folder opens", opensWhat(path: "/Users/a/notes.pdf", isFolder: false, isProgram: false) == .fine && opensWhat(path: "/Users/a/Taxes", isFolder: true, isProgram: true) == .fine)
check("a script, an installer and a downloaded app would run", ["/Users/a/x.command", "/Users/a/x.PKG", "/Users/a/Downloads/x.app"].allSatisfy { opensWhat(path: $0, isFolder: $0.hasSuffix("app"), isProgram: false) == .runs })
check("so would a program without an ending", opensWhat(path: "/Users/a/tool", isFolder: false, isProgram: true) == .runs)
check("an installed app just starts", opensWhat(path: "/Applications/Notes.app", isFolder: true, isProgram: false) == .fine && opensWhat(path: "/System/Applications/Mail.app", isFolder: true, isProgram: false) == .fine)
check("no file to be seen: not sure", opensWhat(path: nil, isFolder: false, isProgram: false) == .unknown)
```

Node:
- `actplan`: `Open` written once, then with `how: 'double'`, isn't the same click twice. `riskQuestion({ kind: 'run', label: 'Setup', app: 'Finder', step })` is `Open "Setup" in Finder? I can't tell whether it's a program.` `dryRunText` says `double-click "Setup"` and `right-click "Setup"`; for that `dryPlan` passes `how` on.
- `macros`: a kept `click_text` with `how: 'right'` still has it after saving and loading.
- `earlystep`: `mayStartEarly({ target: 'front', step: { do: 'click_text', text: 'Notes', how: 'double' } })` is `false`.
- `handover`: `stepWords` says `double-clicked "Notes"`.
- `toolschema`: `stepsOnlyMac([{ do: 'click_text', text: 'a', how: 'right' }], 'win32')` is `Double clicks, right clicks and dragging only work on a Mac for now, so nothing was done.`; on `darwin`, and for a plain click, it is `''`.
- `hands`: when `click_text` with `how: 'right'` isn't found and the words are read off the pixels, the `click_at` that is sent has `how: 'right'`.

- [ ] **Step 2: Run them.** `cd agent && npm test -- toolschema actplan macros earlystep handover handshelper hands`. Expected: FAIL.
- [ ] **Step 3: The helper.** In `click` and `click_text`, a step with `how` skips `pressOnce`/`pressText` and calls `click(centre, how)` after the same `checkPress`, `handsOff` and "two buttons fit" checks. `done` says `double-clicked "…"` or `right-clicked "…"`. An unknown `how` is the error `click_at` gives today.
- [ ] **Step 4: The Finder rule.** Before a double click in `com.apple.finder` that isn't on the user's own pointer: read `AXURL` from the element or up to 4 parents, then `opensWhat`. `.runs` ends the plan with `Blocked for safety: "<name>" is a script, installer or app that would run, so I won't open it. The user can open it if they trust it.` `.unknown` calls `askFirst(kind: "run", …)`.
- [ ] **Step 5: The agent.** As in the tests. `stepsOnlyMac` is asked in `act_in_app` before anything is sent. Added to the description, after `click_text`:
  `Add how:'double' to a click to open something (a file in a list), or how:'right' for its menu, then click_text the menu item.`
- [ ] **Step 6: Run the tests from Step 2.** Expected: PASS.
- [ ] **Step 7: Commit** `feat: the AI can double-click and right-click`

---

### Task 3: Dragging

**Files:** Create `hands/drag.swift`. Modify `hands/main.swift` (case `drag`, `reactWaits`), `hands/loaded.swift` (`showsAfter`), `hands/modes.swift` (`letGo`, `dryPlan`), `core/tools.mjs` (`ActStep`, mapping, `CHANGING`, dry-run marks, description), `core/actplan.mjs`, `agents/handover.mjs`. Tests: `handshelper`, `toolschema`, `actplan`, `handover`, `hands`.

**Interfaces**
- Consumes: `isBin`, `glidePath`, `withRealCursor`, `mayPost`, `UserWatch.idle()`, `topWindow(at:)`, `offLimits`, `stepsOnlyMac`.
- Produces:
  - The step `{ do: 'drag', text | id | x, y, to: { text | id | x, y } }`; `ActStep.to` is optional with the fields `text`, `id`, `x`, `y`. Both ends in pixels go through `shotPoint`, both ends by `id` through `live()`.
  - `func dragPath(from: CGPoint, to: CGPoint) -> [CGPoint]`
  - `enum DragEnd { case dropped, putBack, notStarted }`; `func drag(from: CGPoint, to: CGPoint) -> DragEnd`
  - `func dropRisk(_ label: String) -> String?`: `"delete"` for a bin, else `riskyWord(label)`

- [ ] **Step 1: Write the failing tests**

```swift
let way = dragPath(from: .zero, to: CGPoint(x: 300, y: 0))
check("a drag ends exactly on the spot", way.last == CGPoint(x: 300, y: 0))
check("even a short one has enough moves for the app to notice", dragPath(from: .zero, to: CGPoint(x: 12, y: 0)).count >= 10)
check("it never goes past the spot", way.allSatisfy { $0.x >= 0 && $0.x <= 300 && $0.y == 0 })
check("dropping on the Trash is deleting", dropRisk("Trash") == "delete" && dropRisk("Papierkorb") == "delete" && dropRisk("Done") == nil)
check("a drag shows the window afterwards", showsAfter(["drag"]))
```

Node: `actplan`: `riskQuestion({ kind: 'delete', label: 'Trash', app: 'Mail', step: { do: 'drag', text: 'Invoice' } })` is `Drop "Invoice" on "Trash" in Mail? That deletes it.`; `dryRunText` says `drag "Invoice" to "Done"`. `handover`: `stepWords` says `dragged "Invoice"`. `toolschema`: a drag without `to` is refused with `drag needs to: where to drop it.`; `stepsOnlyMac` refuses a drag on `win32`. `hands`: `x, y` of both ends arrive as screen points; a dry run marks both ends with the same number.

- [ ] **Step 2: Run them.** `cd agent && npm test -- handshelper toolschema actplan handover hands`. Expected: FAIL.
- [ ] **Step 3: Write `drag.swift`.** `drag` runs inside `withRealCursor`: glide to the start, `mayPost()`, button down, 0.15 s, `.leftMouseDragged` along the path at `GLIDE_STEP`, 0.2 s on the spot, button up. Before each move: `UserWatch.idle() < 1` means drag back to the start, button up there, `.putBack`. For the whole drag `heldMouse` is the start and a new `heldDrag` is true; `letGo()` then posts a move to the start before the button up, so Stop puts it back too.
- [ ] **Step 4: The step in `main.swift`.** Find both ends the way `click_text`, `click` and `click_at` do. Then, in this order, nothing is pressed when:
  - an end isn't there: the "no visible text" error of `click_text`, naming that end
  - both can't be seen at once: `Step N: "A" and "B" aren't both visible, so nothing was dragged. Scroll until both show, or make the window bigger.`
  - an end isn't in this app's window (`topWindow(at:)?.pid != w.pid`) or is off limits: `Step N: I only drag inside one window, so nothing was dragged.`
  - `dropRisk` of the drop's label has no yes: `askFirst`

  `.putBack` gives `Step N: the user took the mouse in the middle of the drag, so it was put back. Tell them, and offer to finish when they're free.` `.dropped` adds `dragged "A" to "B"` to `done`.
- [ ] **Step 5: The agent and the dry run**, as in the tests. `sameClick` also compares `to`, and counts `drag` as a click. Macros don't keep a drag (`keepStep` gives `null`), so there the AI takes over. Added to the description:
  `{do:'drag', text, to:{text}} drags one thing onto another in the same window (a card, a file, a slider); each end can be text, id or x, y. It needs the real mouse.`
- [ ] **Step 6: Run the tests from Step 2.** Expected: PASS.
- [ ] **Step 7: Commit** `feat: the AI can drag`

---

### Task 4: Practice exercises for the new clicks

**Files:** Modify `practice/exercises.mjs`, `practice/page.mjs`, `practice/run.mjs`, `sidekick.mjs:1447`. Tests: `practice`, `run`.

**Interfaces — Produces:** `Exercise.drive?: true`; `createPractice` takes `mode: () => string`.

These three need the real pointer on a web page. In Background they would set off a question, so they only run in Drive.

- [ ] **Step 1: Write the failing tests.** `run.test.mjs`: in Background 10 rows, and the note ends with `Switch to Drive and run it again to test dragging, double clicks and right clicks.`; in Drive 13 rows and no such sentence. `practice.test.mjs`: each new exercise is `worked` for the first `clicks` below and `false` for `[]`.

| id | label | steps | `clicks` that count as right |
|---|---|---|---|
| `double-click` | Double-clicking | `click_text` "Notes folder", `how: 'double'` | `['double Notes folder']` |
| `right-click` | Using a right-click menu | `click_text` "Notes folder", `how: 'right'`; `wait_for` "Rename"; `click_text` "Rename" | `['right Notes folder', 'Rename']` |
| `drag` | Dragging | `drag` "Invoice" to "Done pile" | `['Invoice → Done pile']` |

- [ ] **Step 2: Run them.** `cd agent && npm test -- practice run`. Expected: FAIL.
- [ ] **Step 3: Build them.** The page reports `dblclick`; `contextmenu` (its own menu instead of the browser's, with a "Rename" button); and an HTML5 `drop` of a `draggable` card.
- [ ] **Step 4: Run the tests.** Expected: PASS.
- [ ] **Step 5: Commit** `test: practice exercises for dragging, double and right clicks`

---

### Task 5: The helper says whether the last press did anything

**Files:** Create `hands/changed.swift`. Modify `hands/main.swift` (the loop over the steps, the last answer). Tests: `handshelper`.

**Interfaces — Produces:**
- `struct WindowLook: Equatable { let win: Int, title: String, controls: [String], texts: [String] }`. A control is all of its info except `id` and anything about the keyboard focus: a button that was pressed gets the focus, and that alone is no result.
- `func lastPress(_ steps: [[String: Any]]) -> Int?`: the last step that isn't a wait, if it is `click`, `click_text`, `click_at`, `press_button`, `drag`, or `key` with return, enter or space
- `func didChange(_ before: WindowLook?, _ after: WindowLook, inField: Bool) -> Bool?`
- In the answer of `act`: `"changed": true | false`, left out when it isn't known

- [ ] **Step 1: Write the failing tests**

```swift
let a = WindowLook(win: 1, title: "Inbox", controls: ["AXButton|Send"], texts: ["Hello"]), b = WindowLook(win: 1, title: "Inbox", controls: ["AXButton|Send"], texts: ["Sent"])
check("the same window: nothing changed", didChange(a, a, inField: false) == false)
check("other words, or another window: changed", didChange(a, b, inField: false) == true && didChange(a, WindowLook(win: 2, title: "Inbox", controls: a.controls, texts: a.texts), inField: false) == true)
check("a click into a text field changes nothing to read", didChange(a, a, inField: true) == nil)
check("a page that shares no words can't be judged", didChange(WindowLook(win: 1, title: "", controls: [], texts: []), WindowLook(win: 1, title: "", controls: [], texts: []), inField: false) == nil)
check("no look before: not known", didChange(nil, a, inField: false) == nil)
check("the last press counts, waits don't", lastPress([["do": "fill"], ["do": "click_text"], ["do": "wait"]]) == 1 && lastPress([["do": "click"], ["do": "type"]]) == nil)
check("Return is a press, Cmd+C isn't", lastPress([["do": "key", "key": "return"]]) == 0 && lastPress([["do": "key", "key": "cmd+c"]]) == nil)
```

- [ ] **Step 2: Run them.** `cd agent && npm test -- handshelper`. Expected: FAIL.
- [ ] **Step 3: Build it.** The look before is taken right before step `lastPress(steps)`; the look after is the `settle` and `pageText` the answer already makes. `inField`: something editable has the keyboard afterwards and it isn't what had it before. No look for `quick` and `more` plans, nor when the plan's first `walk` took longer than 0.15 s: on a page that big the extra look costs too much, and `changed` is left out.
- [ ] **Step 4: Run the test.** Expected: PASS.
- [ ] **Step 5: Commit** `feat: the hands helper says whether the last press changed the window`

---

### Task 6: The doubts, and the note for the AI

**Files:** Create `agent/src/core/donecheck.mjs`, `agent/tests/core/donecheck.test.mjs`. Modify `core/tools.mjs` (`createTools` takes `doubts`; `finish(res)`; `screenshot` and `readWindow` when they worked), `sidekick.mjs` (`startRequest`, `createTools`), `agentrun.mjs` (`createTools`). Test also: `hands`.

**Interfaces**
- Consumes: `changed` from Task 5.
- Produces: `createDoubts({ log? }): { start(): void, acted(o: { steps: Step[], changed?: boolean }): string, looked(): void, open(): 'still' | 'twice' | null }`. `acted` returns the note, or `''`. Default in `createTools`: `doubts = createDoubts()`.

- [ ] **Step 1: Write the failing test**

```js
const click = (text) => [{ do: 'click_text', text }], type = (text) => [{ do: 'type', text }];
const d = createDoubts();
assert.equal(d.acted({ steps: click('Next'), changed: true }), ''); assert.equal(d.open(), null);
assert.equal(d.acted({ steps: click('Next'), changed: false }), STILL_NOTE); assert.equal(d.open(), 'still');
d.looked(); assert.equal(d.open(), null, 'the AI looked, so it knows');
d.acted({ steps: click('Next'), changed: false }); d.acted({ steps: click('Next'), changed: true });
assert.equal(d.open(), null, 'a later step worked');
for (const l of ['Copy link', 'Save', 'Play', 'Pause', 'Mute', 'Refresh']) assert.equal(d.acted({ steps: click(l), changed: false }), '', `"${l}" often shows nothing`);
assert.equal(d.acted({ steps: click('Next') }), '', 'not known is no doubt');
d.acted({ steps: type('Best, Sam') }); assert.equal(d.acted({ steps: type('Best, Sam') }), TWICE_NOTE); assert.equal(d.open(), 'twice');
d.start(); assert.equal(d.open(), null); assert.equal(d.acted({ steps: type('Best, Sam') }), '', 'a new request starts over');
d.acted({ steps: type('ok') }); assert.equal(d.acted({ steps: type('ok') }), '', 'two letters are often typed again on purpose');
```

And that `log` gets `('doubt', { why: 'still' })` and nothing else. In `hands.test.mjs`: with `changed: false` from the helper, the result of `act_in_app` has the note before `\nNow showing: `.

- [ ] **Step 2: Run it.** `cd agent && npm test -- donecheck hands`. Expected: FAIL.
- [ ] **Step 3: Write `donecheck.mjs`.** `acted` first ends an open doubt, then may start a new one. Quiet labels, as whole words in the last step's `text` or `label`: copy, save, play, pause, mute, refresh. Typed text counts from 3 characters, `type` steps only (`fill` replaces), against the plan right before. The notes:

```js
export const STILL_NOTE = "\nNot confirmed: nothing I can read in the window changed after the last step. Look with take_screenshot before you say it worked. If it didn't, try another way; if you can't tell, say so.";
export const TWICE_NOTE = '\nNot confirmed: this is the same text as you typed the time before, so it may be there twice. Look at the field before you say it is done, and take out the copy if there is one.';
```

- [ ] **Step 4: Wire it.** `startRequest` calls `doubts.start()`. The built-in abilities (`env.act`) don't go through `finish(res)`, so they raise no doubts.
- [ ] **Step 5: Run.** `cd agent && npm test -- donecheck hands loopguard messages macrorun talk-sidecar`. Expected: PASS.
- [ ] **Step 6: Commit** `feat: Jarvis tells the AI when its last step seems to have done nothing`

---

### Task 7: No "done" with an open doubt

**Files:** Modify `core/donecheck.mjs`, `sidekick.mjs` (right before `reply.finish()`), `agentrun.mjs` (`finish`). Tests: `donecheck`, `agentrun`, `e2e-classic`.

**Interfaces**
- Consumes: `doubts.open()`.
- Produces: `DOUBT_LINE = "I couldn't check that the last step worked."`; `DOUBT_ROW = "Check it: I couldn't confirm the last step."`; `gateFinish(doubts): { refuse(): string, mark<R extends { needs_you: string | null }>(result: R): R }`

- [ ] **Step 1: Write the failing tests**

```js
const doubts = createDoubts(), gate = gateFinish(doubts);
assert.equal(gate.refuse(), '');
doubts.acted({ steps: click('Next'), changed: false });
assert.match(gate.refuse(), /^Not finished yet: .*take_screenshot/); assert.equal(gate.refuse(), '', 'refused once, never stuck');
assert.equal(gate.mark({ needs_you: null }).needs_you, DOUBT_ROW); assert.equal(gate.mark({ needs_you: 'Sign in' }).needs_you, 'Sign in');
doubts.looked(); assert.equal(gate.mark({ needs_you: null }).needs_you, null);
assert.ok(DOUBT_ROW.length <= 70);
```

`agentrun`: a pretend worker whose last click changed nothing is refused by `finish` once; after `take_screenshot`, `finish` is taken with no `needs_you`. `e2e-classic`: a pretend AI that clicks (helper: `changed: false`) and answers "Done." ends with `DOUBT_LINE`; one that takes a screenshot in between doesn't. Keep both inside that file's short deadlines.

- [ ] **Step 2: Run them.** `cd agent && npm test -- donecheck agentrun e2e-classic`. Expected: FAIL.
- [ ] **Step 3: The chat.** When `doubts.open()`, no worker was launched and nothing was stopped or stalled: `reply.push(' ' + DOUBT_LINE)`, which shows and says it. Don't add it to `lastReply`, which decides whether the mic opens. Log `unconfirmed` with `{ turn, why }`.
- [ ] **Step 4: The worker.** `finish` throws `gate.refuse()` when it isn't empty, else sends `gate.mark(result)`. The refusal: `Not finished yet: nothing shows that your last step worked. Look with take_screenshot, put it right if it didn't, then call finish again.`
- [ ] **Step 5: Run the tests.** Expected: PASS.
- [ ] **Step 6: Commit** `feat: no "done" when the last step couldn't be confirmed`

---

### Task 8: Check, write down, install, try

**Files:** Modify `docs/HANDOFF.md`, `docs/ARCHITECTURE.md`, `ui/panel/features.js` (a row for dragging under working in apps).

- [ ] **Step 1: Everything.** `scripts/check.sh`. Expected: all pass. `core/instant.test.mjs` can miss its 100 ms limit in a full run; if only that fails, run it alone.
- [ ] **Step 2: HANDOFF.** A log entry; a new phase row 7h; the decisions above under "What the owner decided". Under "Known problems": the Windows helper has none of this; File, Open and Cmd+O in the Finder can still start a script, as before; what wasn't tried.
- [ ] **Step 3: Ask the owner before installing.** Zip the old app first, then `scripts/build.sh` and copy it to `/Applications`.
- [ ] **Step 4: Practice test, twice.** Background: 10 of 10. Drive: 13 of 13. Compare "sent → first action done" in `node agent/bench/speed.mjs 1` with the version before; if it is more than 0.2 s slower, lower the 0.15 s limit in Task 5.
- [ ] **Step 5: By hand, with the owner.**
  - Finder: "right-click <a test file> and rename it"; "drag <a test file> into <a folder>". Then again, grabbing the mouse halfway: the file stays where it was.
  - Finder: "double-click test.command" (a file that only prints a line). It is refused.
  - A calendar that doesn't matter: drag an event to another hour.
  - A page with a button that does nothing: Jarvis doesn't claim it worked.
  - One ordinary mail draft and one web form: no new questions and no doubt line.
- [ ] **Step 6: Commit** `docs: dragging, sharing questions and done checks`
