# Accurate Actions Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Jarvis clicks the right button, types the whole text in the right place, waits for pages, and knows when any of that went wrong; one button shows whether it does.

**Architecture:** The decisions live in small pure functions in the Swift hands helper (tested by its `--self-test`), and the wording for the AI in small Node modules. A practice test inside the installed app runs fixed steps through the real `act_in_app` on a local page that reports what it really received. A log script counts failures before and after.

**Tech Stack:** Swift 5 (macOS 11+), Node ES modules with JSDoc types, plain browser JS. No new dependencies.

**Spec:** [2026-12-25-accurate-actions-design.md](../specs/2026-12-25-accurate-actions-design.md)

## Global Constraints

- Never loosen a rule in `safety.mjs`, `modes.mjs`, `modes.swift` or `riskwords`. The check for risky buttons always gets the button's real, full label.
- The practice test sends nothing to any AI and nothing off this Mac. Nothing on its page can send, pay or delete.
- An instant command ("open YouTube") must not wait for a page.
- Password and card fields stay hidden (`keepBack`, `KEPT_BACK`) in every new message.
- Limits: `open` waits 8 s at most; `wait_for` 10 s at most; 60 characters of the line before and after typed text.
- New agent files start with `// @ts-check` and a comment saying what they are for. No terminal in daily use; plain words on screen.
- New UI: keyboard access, visible focus, screen-reader labels, right-to-left text.
- Work on branch `feat/accurate-actions`. **Commit only once the owner has said yes to commits on this branch. Never push.** Update `docs/HANDOFF.md` before each commit.
- Installing replaces the owner's app: ask first, and keep a zip of the old one in `~/Jarvis/Old versions`.
- The Windows helper is unchanged; HANDOFF says so.

## Review Focus

1. The same words are already in the field before typing them again: it must count new text, not old. (Task 6)
2. A label and its own inner text both match ("Save" button holding a "Save" text): one button, not a tie. (Task 4)
3. The page was already open at that address, so the address never changes: `open` must not wait the full 8 s. (Task 8)
4. The user presses Esc twice, or closes the tab, in the middle of the practice test: it ends, says so, and the button works again. (Task 3)
5. A label in Arabic or Hebrew, or one that is only a shortcut ("⌘K"): it must not be trimmed to nothing. (Task 4)

## Files

| File | Job |
|---|---|
| `agent/bench/accuracy.mjs` (new) | Counts failures from the log |
| `agent/src/practice/exercises.mjs` (new) | The exercises and how each is judged; pure |
| `agent/src/practice/page.mjs` (new) | The practice page's HTML |
| `agent/src/practice/server.mjs` (new) | Serves it to this Mac only |
| `agent/src/practice/run.mjs` (new) | Runs the exercises, one after another |
| `hands/labels.swift` (new) | Which label fits the words best; ties |
| `hands/typed.swift` (new) | Whether typed text is there, and where |
| `hands/loaded.swift` (new) | Whether a page has loaded; `wait_for` |
| `agent/src/core/ranalready.mjs` (new) | "Steps that already ran", for the AI |
| `hands/main.swift`, `hands/modes.swift`, `core/tools.mjs`, `models/claudecode.mjs`, `sidekick.mjs`, `panel.js` | Wired to the above |

`hands/` is `apps/desktop/native/macos/hands/`. New Swift files there are compiled by themselves (`build.rs`, `handshelper.test.mjs`).

---

### Task 1: Count failures from the log

**Files:** Create `agent/bench/accuracy.mjs`. Test `agent/tests/bench/accuracy.test.mjs`.

**Interfaces:**
- Produces: `count(text: string): { tried: number, failed: number, onPurpose: number, reasons: Record<string, number>, requests: number, again: number, noTool: number }`

Rules: `tried`, `failed`, `onPurpose` and `reasons` count `tool_outcome` lines named `act_in_app`. On purpose: `blocked`, `declined`, `aborted`, `needs_yes`,
`actions_off`; these are not in `failed`. `requests` counts `request` lines. `again` counts requests where an `act_in_app` failed and a later one ran.
`noTool` counts `tool_error` lines holding `No such tool available`.

- [ ] **Step 1: Write the failing test**

```js
const line = (kind, o) => `2026-12-25T10:00:00.000Z ${kind} ${JSON.stringify(o)}`;
const act = (ok, reason) => line('tool_outcome', { name: 'act_in_app', ok, ...(reason ? { reason } : {}) });
const log = [line('request', { turn: 1 }), act(true), act(false, 'no_visible_text'), act(true),
  line('request', { turn: 2 }), act(false, 'declined'), line('tool_error', { result: 'Error: No such tool available: open' }),
  line('request', { turn: 3 }), act(false, 'not_typed'), 'x tool_outcome {broken', line('tool_outcome', { name: 'open', ok: false, reason: 'error' })].join('\n');
assert.deepEqual(count(log), { tried: 5, failed: 2, onPurpose: 1, reasons: { no_visible_text: 1, not_typed: 1 }, requests: 3, again: 1, noTool: 1 });
assert.deepEqual(count(''), { tried: 0, failed: 0, onPurpose: 0, reasons: {}, requests: 0, again: 0, noTool: 0 });
```

- [ ] **Step 2:** `cd agent && npm test -- accuracy` → FAIL, module not found.
- [ ] **Step 3: Implement `count`**, and the command line as in `speed.mjs`: `node agent/bench/accuracy.mjs [days]`, default 7, plus `--from=YYYY-MM-DD --to=YYYY-MM-DD`. It prints numbers and reasons only.
- [ ] **Step 4:** `npm test -- accuracy` → passes.
- [ ] **Step 5:** Run it with `--from=2026-12-20 --to=2026-12-25` and put the numbers in HANDOFF as "before".
- [ ] **Step 6: Commit** `feat: count how often actions fail`

---

### Task 2: The practice page and its exercises

**Files:** Create `agent/src/practice/exercises.mjs`, `page.mjs`, `server.mjs`. Test `agent/tests/practice/practice.test.mjs`.

**Interfaces:**
- Produces:
  - `Got = { clicks: string[], fields: Record<string, string>, lines: string[] }`
  - `Answer = { text: string, error: string }` (one of them is `''`)
  - `EXERCISES: { id: string, label: string, steps: object[], right: (g: Got, a: Answer) => boolean }[]`
  - `judge(ex, got: Got, answer: Answer): 'worked' | 'failed' | 'false'` where `'false'` means not right although Jarvis reported no error
  - `practicePage(): string`
  - `startServer(): Promise<{ url: string, show(id: string): void, seen(id: string, ms: number, signal?: AbortSignal): Promise<boolean>, got(id: string): Got, close(): Promise<void> }>`

One tab is used. The page asks the server which exercise to show, says when it is showing it (`seen`), and posts its state after every click and input.

| id | On the page | Steps | Right when |
|---|---|---|---|
| `longer-label` | "Preview" (large), "More preview options" (small) | `click_text` "Preview" | clicks are `['Preview']` |
| `shortcut-label` | "Preview (⌘Enter)" with U+202A/U+202C around the shortcut (large), "More preview options" (small) | `click_text` "Preview" | clicks are `['Preview (⌘Enter)']` |
| `half-done` | "Two", "Equals" | `click_text` "Two", "Plus sign", "Two" | clicks are `['Two']` and the error matches `/already ran: .*Two/` |
| `long-message` | text area "Message" | `fill` with `LONG` | the field equals `LONG` |
| `typed-message` | text area "Note" | `click_text` "Note", then `type` `LONG` | the field equals `LONG` |
| `new-line` | an editor (`contenteditable`, one `div` a line): "Languages: Python", "Tools: Postman, Jest", "Interests: chess" | `click_text` "Postman, Jest", `key` "cmd+right", `type` "\nConcepts: system design" | lines are those three with "Concepts: system design" third of four |
| `read-back` | text field "Reply" | `fill` with `SEVENTY_ONE` | the field equals it, and the answer holds "all 71 characters" |
| `late-2` | "Show results" appears after 2 s | `wait` 4, `click_text` "Show results" | clicks are `['Show results']` |
| `late-6` | "Show results" appears after 6 s | `wait` 4, `click_text` "Show results" (Task 8 changes this) | clicks are `['Show results']` |
| `popup` | "Open report" under a modal dialog "Welcome" with "Close" | `click_text` "Open report" | no clicks, and the error says "behind a popup" |

`LONG` is at least 600 characters of original text with two blank lines and three "- " points. `SEVENTY_ONE` is exactly 71 characters.

- [ ] **Step 1: Write the failing tests**

```js
const ex = (id) => EXERCISES.find((e) => e.id === id), none = { clicks: [], fields: {}, lines: [] };
assert.equal(SEVENTY_ONE.length, 71); assert.ok(LONG.length >= 600 && LONG.split('\n\n').length >= 3);
assert.equal(judge(ex('longer-label'), { ...none, clicks: ['Preview'] }, { text: 'ok', error: '' }), 'worked');
assert.equal(judge(ex('longer-label'), { ...none, clicks: ['More preview options'] }, { text: 'ok', error: '' }), 'false');
assert.equal(judge(ex('long-message'), none, { text: '', error: 'Step 1: no field' }), 'failed');
// Nothing in it may set off a question: the test runs without asking.
for (const e of EXERCISES) for (const s of e.steps) assert.ok(!isRiskyClick(s.text ?? ''), `${e.id} is harmless`);
// Only this Mac, only with the code.
const s = await startServer(), u = new URL(s.url);
assert.equal(u.hostname, '127.0.0.1'); assert.match(u.pathname, /^\/[0-9a-f]{32}\/$/);
assert.equal((await fetch(`${u.origin}/`)).status, 404);
assert.equal((await fetch(s.url, { headers: { origin: 'https://example.com' } })).status, 403);
assert.match((await fetch(s.url)).headers.get('content-security-policy'), /default-src 'none'/);
s.show('longer-label'); assert.equal(await s.seen('longer-label', 50), false, 'no page has shown it yet');
await s.close();
```

Also check with a raw `http.request` that a wrong `Host` header gets 403 and that a body over 64 KB gets 413.

- [ ] **Step 2:** `npm test -- practice` → FAIL, module not found.
- [ ] **Step 3: Implement the three files.** `node:http` on `127.0.0.1`, port 0; the code from `crypto.randomBytes(16)`. The page is an original, plain one in Jarvis's blue, headed "Jarvis practice page: leave the mouse alone for a minute". No external files.
- [ ] **Step 4: Test the page itself** in the installed Chrome, headless, as `tests/visuals/chrome.mjs` does (skip without a Chrome): for each exercise, set the page's state by script and check that `got(id)` returns the same clicks, fields and lines.
- [ ] **Step 5:** `npm test -- practice` → passes.
- [ ] **Step 6: Commit** `feat: a practice page for clicking and typing`

---

### Task 3: The practice test's button

**Files:** Create `agent/src/practice/run.mjs`. Modify `agent/src/sidekick.mjs` (`onMenu`, `stopEverything`, `panelState`), `apps/desktop/ui/panel/panel.js` (Help group, about line 1175), `agent/src/core/about.mjs`. Test `agent/tests/practice/run.test.mjs`, `agent/tests/ui/panelpages.test.mjs`.

**Interfaces:**
- Consumes: Task 2.
- Produces:
  - `whyNot({ mac, hands, mode, privateApp, busy }): string` (`''` when it may start)
  - `createPractice({ server, open, act, begin, log, changed }): { start(): Promise<void>, stop(): void, state(): { running: boolean, note: string, rows: { id, label, result }[] } }`
  - `act(args: { target: string, steps: object[] }, signal: AbortSignal): Promise<string>` is the wrapped `act_in_app`; `begin()` is `startRequest`, called before each exercise so the loop guard starts fresh.
  - Menu ids `practice` and `practice:stop`; panel state key `practice`.

What `whyNot` says, first match wins:

| When | Words |
|---|---|
| not a Mac, or no hands helper | "This test only works on a Mac for now." |
| Private mode | "Turn off Private mode first, then start the test." |
| Guide or Dry run | "Switch to Background or Drive first. In {mode} I don't click or type." |
| busy, or in a call | "I'm still busy with something. Try again when I'm done." |

- [ ] **Step 1: Write the failing test** for `run.test.mjs`, with a stand-in server and `act`:

```js
await p.start();
assert.deepEqual(p.state().rows.map((r) => r.id), EXERCISES.map((e) => e.id));
assert.equal(begins, EXERCISES.length); assert.equal(closed, 1, 'the server is closed');
assert.deepEqual(logged, [['practice', { worked: 9, failed: 0, false: 1, ids: ['new-line'] }]], 'counts and names only');
// Esc twice in the third exercise.
assert.equal(q.state().running, false); assert.equal(q.state().rows.length, 2); assert.equal(q.state().note, 'Stopped.');
// The tab was closed, or never opened: it doesn't hang, and it can be started again.
assert.match(r.state().note, /practice page isn't open/); await r.start();
assert.equal(whyNot({ mac: true, hands: true, mode: 'guide', privateApp: null, busy: false }), "Switch to Background or Drive first. In Guide I don't click or type.");
assert.equal(whyNot({ mac: true, hands: true, mode: 'drive', privateApp: null, busy: false }), '');
```

In `panelpages.test.mjs`: `assert.match(js, /group\('Help', null, null,[^]*Test clicking and typing/)`, and the manual (`aboutJarvis`) names the button.

- [ ] **Step 2:** `npm test -- run.test panelpages` → FAIL.
- [ ] **Step 3: Implement `run.mjs`.** `seen` waits 10 s per exercise. After the steps, wait 300 ms before reading `got`. A thrown error becomes `answer.error`; the target is `'browser'`.
- [ ] **Step 4: Wire it.** `stopEverything` calls `practice.stop()` and counts it as something of ours. While it runs, a new request waits as it does behind any other.
- [ ] **Step 5: The panel.** A link "Test clicking and typing" (`k: 'practice'`, aria "Test clicking and typing. Opens a page in your browser and takes about a minute"); while running it reads "Stop the test". Under it, a list with a line per exercise: "{label}: worked", "{label}: didn't work", "{label}: didn't work, and I didn't notice". The list is a live region (`role="status"`). Colour is never the only sign. Add sample rows for the browser preview.
- [ ] **Step 6:** `npm test -- practice run.test panelpages`, then `scripts/check.sh` → "All checks passed."
- [ ] **Step 7: Commit** `feat: a button that tests clicking and typing`
- [ ] **Step 8: The "before" result.** Ask the owner to install. Zip the old app, build with `scripts/build.sh`, copy, open, and have the owner press the button. Write each result in HANDOFF. **Don't start Task 4 without it.**

---

### Task 4: The right button

**Files:** Create `hands/labels.swift`. Modify `hands/main.swift` (`matchScore` 352, `TextRank` 361, `textHitFirst` 364, `findTextEls` 390, `case "click_text"` 2158), `hands/missing.swift:38`, `core/loopguard.mjs` (`REASONS`).

**Interfaces:**
- Produces:
  - `func bareLabel(_ low: String) -> String`: without direction marks (U+200E, U+200F, U+202A to U+202E, U+2066 to U+2069) and without one keyboard shortcut in brackets at the end. A bracket counts as a shortcut only if it holds ⌘ ⌥ ⇧ ⌃ or a word `cmd`, `ctrl`, `alt`, `option`, `shift`. If nothing would be left, the label stays whole.
  - `func leads(_ low: String, _ q: String) -> Bool`: the label starts with the words, as whole words.
  - `TextRank` gets `var leads = false`; `matchScore` compares bare labels.
  - `struct Rival { let label: String; let frame: CGRect; let rank: TextRank }`
  - `func tie(_ hits: [Rival]) -> (String, String)?`: hits are in click order; two different buttons that fit equally well.

Order in `textHitFirst`: score, dialog, web, **leads**, area. `tie` compares the first hit with the later ones: same score, dialog, web and leads; different bare labels; neither frame
holds the other. Only hits that are, or sit inside, something that can be pressed (`PRESSABLE` in `press.swift`, private today: make it visible to the other files) are passed in. An exact match is never a tie.

- [ ] **Step 1: Write the failing self-test checks** (`labelChecks(check)`, called as `missingChecks` is)

```swift
let send = "send \u{202A}(⌘enter)\u{202C}", more = "more send options"
check("a shortcut at the end isn't part of a label", bareLabel(send) == "send" && matchScore(send, "send") == 0)
check("other brackets are", bareLabel("inbox (3)") == "inbox (3)" && bareLabel("copy (link)") == "copy (link)")
check("a label that is only a shortcut stays", bareLabel("(⌘k)") == "(⌘k)")
check("right-to-left words stay", bareLabel("\u{200F}إرسال\u{200F}") == "إرسال")
check("Send beats a smaller More send options", textHitFirst(rank(send, "send", area: 9000), rank(more, "send", area: 400)))
check("words at the start beat words later on", textHitFirst(rank("save as draft", "save", area: 9000), rank("don't save", "save", area: 400)))
check("two buttons that fit equally well are a tie", tie([rival("Copy link", "copy", x: 0), rival("Copy text", "copy", x: 200)])! == ("Copy link", "Copy text"))
check("a button and the words in it aren't", tie([rival("Save file", "save", x: 0), rival("Save file", "save", x: 0)]) == nil)
check("nor is a card and the button on it", tie([rival("Save this recipe", "save", x: 10, w: 50), rival("Save it for later", "save", x: 0, w: 400)]) == nil)
check("an exact match is never a tie", tie([rival("Copy", "copy", x: 0), rival("Copy text", "copy", x: 200)]) == nil)
```

`rank` and `rival` are small makers inside `labelChecks`.

- [ ] **Step 2:** `npm test -- handshelper` → FAIL, the helper doesn't build.
- [ ] **Step 3: Implement**, and in `click_text` (without `near`) stop on a tie before `checkPress`: `Step N: two buttons fit "copy" equally well: "Copy link" and "Copy text". Nothing was clicked. Use the full words of the one you mean, or add near.` `done` goes along.
- [ ] **Step 4:** Add `/two buttons fit "/` to the `ambiguous` reason, with a case in `loopguard.test.mjs`.
- [ ] **Step 5:** `npm test -- handshelper loopguard safety` → passes. Every older self-test check still passes unchanged.
- [ ] **Step 6: Commit** `fix: click the button that was meant, and never guess between two`

---

### Task 5: Say what already ran

**Files:** Create `agent/src/core/ranalready.mjs`. Modify `core/tools.mjs` (`act_in_app`'s two `catch` blocks, lines 1091 and 1141). Test `agent/tests/core/ranalready.test.mjs`, `agent/tests/screen/hands.test.mjs`.

**Interfaces:**
- Produces: `withRan(err: any): any`, the same error, its message ending in ` Steps that already ran: {done, joined by ", "}. Don't repeat them; go on from there.`

- [ ] **Step 1: Write the failing test**

```js
const e = withRan(Object.assign(new Error('Step 2: no visible text "+" in Calculator.'), { done: ['clicked "2"'] }));
assert.equal(e.message, 'Step 2: no visible text "+" in Calculator. Steps that already ran: clicked "2". Don\'t repeat them; go on from there.');
assert.equal(withRan(e).message, e.message, 'once');
assert.equal(withRan(Object.assign(new Error('x'), { done: [] })).message, 'x');
for (const said of ['Sam said no. Done before it: clicked "A".', 'The first step already ran in Mail, so don\'t repeat it: x.'])
  assert.equal(withRan(Object.assign(new Error(said), { done: ['clicked "A"'] })).message, said, 'already said');
```

In `hands.test.mjs`, give the fake helper an app `HalfDoneTest` that answers `{ ok: false, error: 'Step 2: no text field called "Plus".', done: ['clicked "Two"'] }`, and assert that `act_in_app` rejects with `/already ran: clicked "Two"/`.

- [ ] **Step 2:** `npm test -- ranalready hands.test` → FAIL.
- [ ] **Step 3: Implement.** Only waits in `done` ("waited") add nothing.
- [ ] **Step 4:** `npm test -- ranalready hands.test loopguard actplan earlyact macro` → passes.
- [ ] **Step 5: Commit** `fix: a plan that stops halfway says what already ran`

---

### Task 6: Check all of the typing

**Files:** Create `hands/typed.swift`. Modify `hands/main.swift` (`typingTook` 555, `typeVerdict` 562, `case "type"` 2213, `case "fill"` 2242), `core/loopguard.mjs`, `core/tools.mjs` (the `act_in_app` description).

**Interfaces:**
- Produces:
  - `func loose(_ s: String) -> String`: `fold`, zero-width characters out, every run of spaces and line breaks as one space, trimmed
  - `enum TypeVerdict { case took, changed, dropped, unconfirmed }`
  - `func typeVerdict(before: String?, now: String?, text: String) -> TypeVerdict`
  - `func fillTook(_ shows: String, _ text: String) -> Bool`
  - `func around(_ now: String, _ text: String) -> (before: String, after: String)?`: the nearest non-empty line before and after the last place the text is, 60 characters each; the rest of the same line counts first

`took`: the text is there once more than before. When the value didn't change but holds the text (typed over the same words), it's still `took`, as today. `changed`: the value changed and the text isn't there as typed. `typingTook`'s zero-width rule for Google Docs stays.

- [ ] **Step 1: Write the failing self-test checks**

```swift
check("text that lost its middle isn't typed", typeVerdict(before: "", now: "Large lang patterns", text: "Large language models learn patterns") == .changed)
check("nor when only its first 40 characters are there", !fillTook(String(long.prefix(45)), long))
check("line breaks may differ", typeVerdict(before: "", now: "Hi Sam, \n\n\nSee you", text: "Hi Sam,\n\nSee you") == .took)
check("words that were there before don't count", typeVerdict(before: "ok thanks", now: "ok thanks x", text: "thanks") == .changed)
check("typed a second time they do", typeVerdict(before: "ok thanks", now: "ok thanks thanks", text: "thanks") == .took)
let doc = "Languages: Python\nTools: Postman, Jest\nConcepts: design\nInterests: chess"
check("where it landed", around(doc, "\nConcepts: design")! == ("Tools: Postman, Jest", "Interests: chess"))
check("at the very start and end there is nothing beside it", around("hello", "hello")! == ("", ""))
```

The four older checks on `typeVerdict` and `typingTook` stay as they are.

- [ ] **Step 2:** `npm test -- handshelper` → FAIL.
- [ ] **Step 3: Implement**, with these results:
  - `type`, took: `typed all 71 characters (line before: "…"; line after: "…")`. No lines for a secret field, or when `keepBack` says so for that line.
  - `type`, changed: stop with `Step N: typed, but the field doesn't show it as written. It now has "…" there. Don't type it again: look at what is there and fix only what's wrong.` The step counts as done, so it is in `done`.
  - `fill`, took: `Reply = "first 60 characters" (all 71 characters)`. The check after a real-cursor retry uses `fillTook` too.
  - `TYPED_UNCONFIRMED` stays word for word: `tools.mjs` looks for it.
- [ ] **Step 4:** Reason `changed_text` for `/doesn't show it as written/` in `loopguard.mjs`, with a case showing that no typed text reaches the log. In the `act_in_app` description, say in one sentence that a result names the line before and after typed text, and to check them.
- [ ] **Step 5:** `npm test -- handshelper loopguard hands toolschema` → passes.
- [ ] **Step 6: Commit** `fix: typing counts only when all of it is there`

---

### Task 7: The garbled Outlook draft

The cause isn't known. Use superpowers:systematic-debugging. This needs an installed build with Tasks 4 to 6, so ask the owner first.

- [ ] **Step 1: Reproduce.** Look at `long-message` and `typed-message` in the practice test. Then have Jarvis write `LONG` in a new Outlook draft, first with `fill`, then with `type`, in Background and in Drive. Nothing is sent. Note what is missing or moved in each of the four.
- [ ] **Step 2: Find where it breaks.** Compare the field with `LONG`: lost pieces of 16 characters or fewer point at `typeText`'s 12 ms pace; moved text at the line breaks inside a piece; a wrong start at the cursor's place after `cmd+a`.
- [ ] **Step 3: Write the failing check** for the cause found. If it's the pieces: `check("a line break is a piece of its own", keyChunks("ab\ncd", each: false) == ["ab", "\n", "cd"])`.
- [ ] **Step 4: Fix only that cause**, and repeat Step 1 until all four are whole three times in a row.
- [ ] **Step 5: If slower or split typing isn't enough, stop and ask the owner about pasting.** It uses their clipboard.
- [ ] **Step 6:** `scripts/check.sh` → "All checks passed." Commit `fix: long text arrives whole`

---

### Task 8: Wait for the page

**Files:** Create `hands/loaded.swift`. Modify `hands/main.swift` (new command `page-ready`; `case "wait_for"`; `changing`, line 2516), `hands/modes.swift:536`, `core/tools.mjs` (`ActStep`, `open`, descriptions), `core/earlystep.mjs:43`, `core/actplan.mjs:105`, `core/macros.mjs:110`, `agents/handover.mjs:14`, `sidekick.mjs:1119`, `practice/exercises.mjs`. Test `openapp.test.mjs`, `hands.test.mjs`, `earlystep`, `macros`, `handover`, `practice`.

**Interfaces:**
- Produces:
  - `jarvis-hands page-ready <json>` with `{ target, url, before, seconds }` → `{ ok: true, state: "loaded" | "loading" | "none" }`
  - `struct PageLook: Equatable { let url: String; let loaded: Bool; let sig: String }`
  - `func pageIsReady(_ last: PageLook?, _ now: PageLook, asked: String, before: String) -> Bool`
  - `func showsAfter(_ dos: [String]) -> Bool`: whether a plan gets the window's contents back
  - Step `{ do: 'wait_for', text, seconds? }`, default 5, at most 10

Ready: the page's address isn't empty, it says it has loaded, two looks 0.3 s apart are the same, **and** its address differs from `before` or is the one asked for. `sig` is the roles and labels from `walk`.
A page that keeps changing (a video, a feed) is `loading` when the time is up; that isn't an error.

- [ ] **Step 1: Write the failing self-test checks**

```swift
let a = PageLook(url: "https://a.com/", loaded: true, sig: "1"), b = PageLook(url: "https://b.com/", loaded: true, sig: "2")
check("the page from before isn't the new one", !pageIsReady(a, a, asked: "https://b.com", before: "https://a.com/"))
check("a page that holds still is ready", pageIsReady(b, b, asked: "https://b.com", before: "https://a.com/"))
check("so is one it sent us on to", pageIsReady(b, b, asked: "https://short.link/x", before: "https://a.com/"))
check("the same address opened again doesn't wait for a new one", pageIsReady(a, a, asked: "https://a.com", before: "https://a.com/"))
check("a page still changing isn't", !pageIsReady(PageLook(url: b.url, loaded: true, sig: "1"), b, asked: b.url, before: ""))
check("nor one still loading", !pageIsReady(PageLook(url: b.url, loaded: false, sig: "2"), PageLook(url: b.url, loaded: false, sig: "2"), asked: b.url, before: ""))
check("a plan that only waits shows the window", showsAfter(["wait"]) && showsAfter(["wait_for"]) && showsAfter(["click"]) && !showsAfter(["type"]))
```

- [ ] **Step 2: Write the failing agent tests** in `openapp.test.mjs` (the fake helper answers `page-ready` from `state.json`):

```js
set({ ready: 'loaded' });
assert.equal(await call('open', { target: 'https://example.com', app: 'zorblat' }), 'Opened https://example.com in Zorblat Mailroom. The page has loaded.');
set({ ready: 'loading' });
assert.match(await call('open', { target: 'https://example.com' }), /still loading: use wait_for with words you expect/);
set({ ready: 'none' });
assert.match(await call('open', { target: 'https://example.com' }), /no window of it yet: take_screenshot before you act/);
set({ ready: 'loaded' });
assert.equal(await call('open', { target: 'https://example.com' }, { quick: true }), 'Opened https://example.com.');
assert.ok(!lines().some((l) => l.startsWith('page-ready')), 'an instant command never waits');
```

The answer never holds the page's title or words. A helper that doesn't know the command leaves today's sentence. Files and `mailto:` don't wait.

- [ ] **Step 3:** `npm test -- handshelper openapp` → FAIL.
- [ ] **Step 4: Implement the helper side.** `wait_for` looks with `findTextEls` every 0.3 s and adds `"Show results" is there` to `done`. When time is up: `Step N: "Show results" didn't show within 6 seconds.` Neither step brings the window to the front.
- [ ] **Step 5: Implement the agent side.** `before` comes from `hands('front')`, asked before the page is opened. `wait_for` joins `wait` in every list named under Files. A macro keeps it only when its words were in the request, as `choose` does. On Windows it's sent as `wait` with the same seconds.
- [ ] **Step 6: Tell the AI**, in the `open` and `act_in_app` descriptions and the "Speed" paragraph: `open` has already waited for the page, so don't start with a fixed wait; use `wait_for` for something that comes later; a plan that only waits shows the window.
- [ ] **Step 7:** Change exercise `late-6` to `wait_for` "Show results" with 9 seconds, then `click_text`.
- [ ] **Step 8:** `npm test -- handshelper openapp hands earlystep macro handover practice toolschema prompt` → passes.
- [ ] **Step 9: Commit** `feat: wait until the page is there`

---

### Task 9: Tools by their full name

**Files:** Modify `agent/src/models/claudecode.mjs` (`sdkOptions`). Test `agent/tests/models/claudecode.test.mjs`.

- [ ] **Step 1: Confirm the cause without asking an AI.** Search the installed Claude Code program for `No such tool available` and see whether the message repeats the name as it was called. If it does, the calls used short names. If it doesn't, stop: write in HANDOFF what was found, leave this task out, and tell the owner.
- [ ] **Step 2: Write the failing test**

```js
assert.ok(calls.options.systemPrompt.prompt.startsWith(SYSTEM), 'our instructions come first, unchanged');
assert.match(calls.options.systemPrompt.prompt, /mcp__gg__read_file/);
```

`SYSTEM` is the `system` the test's agent is made with. With no tools, nothing is added.

- [ ] **Step 3:** `npm test -- claudecode` → FAIL.
- [ ] **Step 4: Implement.** After the system prompt, add: `Tool names: these instructions use short names. The real ones start with mcp__gg__, so read_file is mcp__gg__read_file. Always call a tool by its full name.` The example is the first tool in the list. Other providers don't get it.
- [ ] **Step 5:** `npm test -- claudecode` → passes. Commit `fix: Claude calls tools by their full name`

---

### Task 10: Install, compare, write down

- [ ] **Step 1:** `scripts/check.sh` → "All checks passed."
- [ ] **Step 2:** Ask the owner, then install as in Task 3, Step 8.
- [ ] **Step 3:** The practice test three times in a row, in the mode the owner uses. Expected: every line "worked", no "I didn't notice".
- [ ] **Step 4: With the owner, by hand:** a long Outlook draft (not sent), 2 + 2 in Calculator, a line added in Overleaf, one Gmail message to the owner's own address.
- [ ] **Step 5:** `node agent/bench/speed.mjs 1` beside the earlier numbers: "instant" isn't slower. After a few days of use, `accuracy.mjs` beside "before".
- [ ] **Step 6: Update `docs/HANDOFF.md`:** the phase table, a log entry, before and after, what wasn't tried, and that the Windows helper has none of this. Add `wait_for`, `page-ready` and `practice/` to `docs/ARCHITECTURE.md`.
- [ ] **Step 7:** Suggest which of steps 3 to 6 of the accuracy plan comes next, from the results. Commit `docs: actions are checked, and what is next`
