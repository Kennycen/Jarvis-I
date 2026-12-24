# Visuals Made on the Spot: Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Ask Jarvis to explain something and it makes a clear, interactive visual for that question, in its own sealed window.

**Architecture:** The talking AI calls a small tool, `show_visual`. The agent asks the Main AI, in a separate request, for a short program written against the Jarvis kit. The shell opens a window of its own, where that program runs in a sandboxed frame; the kit lays it out and checks it before the user sees it.

**Tech Stack:** Rust (Tauri 2.12), plain browser JS, SVG and MathML, Node ES modules, zod. No new dependencies.

**Spec:** [2026-12-24-visuals-on-the-spot-design.md](../specs/2026-12-24-visuals-on-the-spot-design.md)

## Global Constraints

- The program never gets the network, Jarvis's commands, files, storage, camera or microphone. Frame: `sandbox="allow-scripts"` and nothing else.
- The builder AI sees only the brief: never the screen, the chat, files or memory.
- One visual at a time. It stays until closed. Two tries at most, then a quick card.
- Any single account must do. Never change a model the user picked.
- Limits: program 40,000 characters, 60 steps, 400 things on screen, title 60 characters, summary 600, 90 s per try.
- Smallest text 13 px. Colours and fonts from the variables in `ui/onboarding/onboarding.css`. Colour never carries meaning alone.
- Keyboard, visible focus, screen-reader labels, reduced motion, right-to-left text. Text people see: short, plain, no jargon.
- New `.mjs` files start with `// @ts-check` and a comment saying what the file is for. UI is plain scripts on `window.Jarvis`.
- Work on branch `feat/visuals`. Approving this plan approves one local commit per task. **Nothing is pushed.** Update `docs/HANDOFF.md` in every commit.
- Never quit, replace or reinstall the owner's running Jarvis, or use their AI account, without asking first.

## Review Focus

1. A change ("use ten numbers") that can't be made: the visual that was up stays as it was. (Task 5)
2. The user closes the window while it says "Drawing…": the request stops and the window doesn't come back. (Task 5)
3. A second question arrives while the first is still being built: only the second one ever appears. (Task 5)
4. The window is covered by another, or the Mac slept: it isn't taken for stuck and closed. (Task 1)
5. Long German words, big numbers or Arabic in cells and boxes: they wrap or shrink to 13 px, never cut off. (Tasks 2, 3)

## Files

| File | Job |
|---|---|
| `apps/desktop/src-tauri/src/visual.rs` | The window: open, close, which commands and addresses it may use, spotting a stuck one |
| `apps/desktop/src-tauri/examples/visual_proof.rs` | Tries to break out of the sealed box, without touching the running Jarvis |
| `apps/desktop/ui/visual/index.html`, `visual.css`, `visual.js` | The window's page: header, "Drawing…", swapping one visual for the next |
| `apps/desktop/ui/visual/frame.js` | Builds the sealed frame's page as text |
| `apps/desktop/ui/visual/kit/core.js`, `steps.js`, `things.js`, `check.js`, `kit.css` | The kit, which runs inside the frame |
| `agent/src/visuals/prompt.mjs`, `examples.mjs`, `parse.mjs` | What the builder AI is told, and reading its answer |
| `agent/src/visuals/desk.mjs`, `tool.mjs` | Two tries, replacing, closing; the `show_visual` tool |
| `apps/desktop/ui/overlay/flowlines.js` | Straight lines for today's `flow` card, moved out of `ink.js` |

## Messages

All go through the shell as JSON lines. `id` is a new number for each program.

| From → to | Message |
|---|---|
| Agent → page | `{type:'visual', do:'open', title}` · `{do:'load', id, title, program, lang}` · `{do:'show', id}` · `{do:'close'}` |
| Page → agent | `{type:'visual', what:'checked', id, problems: string[]}` · `{what:'closed'}` |
| Page → shell only | `{what:'alive'}` · `{what:'asleep'}` · `{what:'awake'}` |
| Shell → agent | `{type:'visual', what:'stuck'}` · `{what:'window', error}` |
| Host page ↔ frame | host `{ping}`; frame `{pong}`, `{checked, problems}`. Anything else is dropped |

---

### Task 1: The sealed window, and proof that it holds

**This is a gate.** If any check in Step 6 fails and can't be fixed inside this design, stop and tell the owner.

**Files:** Create `visual.rs`, `examples/visual_proof.rs`, `ui/visual/index.html`, `visual.js`, `frame.js`, `docs/decisions/0005-ai-programs-in-a-sealed-window.md`. Modify `src-tauri/src/main.rs` (module, `invoke_handler`, `handle_sidecar`), `docs/decisions/README.md`. Test: tests inside `visual.rs`, `agent/tests/visuals/frame.test.mjs`.

**Interfaces — Produces:**
- Rust: `pub const LABEL: &str = "visual"`; `pub fn may(label: &str, command: &str) -> bool`; `pub fn stays(url: &str) -> bool`; `pub struct Watch` with `new()`, `alive(now_ms: u64)`, `asleep(on: bool, now_ms: u64)`, `stuck(now_ms: u64) -> bool`; `pub fn handle(app: &AppHandle, msg: &Value)`; command `visual_say(window, msg: Value)`.
- JS: `Jarvis.visualFrame.page({ kit, css, program, lang, reduced, fonts }) → string`.

- [ ] **Step 1: Write the failing tests**

```rust
#[test] fn only_its_own_commands() {
    for c in ["visual_say", "drag_window"] { assert!(may("visual", c)); }
    for c in ["sidecar_send", "panel_ask", "open_settings", "relaunch", "pick_folder", "set_typing"] { assert!(!may("visual", c)); }
    assert!(may("overlay-1-0", "sidecar_send"));
    assert!(!may("panel", "visual_say"));
}
#[test] fn never_leaves_its_page() {
    for u in ["tauri://localhost/visual/index.html", "http://tauri.localhost/visual/index.html", "about:srcdoc", "about:blank"] { assert!(stays(u)); }
    for u in ["https://example.com/", "tauri://localhost/panel/index.html", "file:///etc/hosts", "data:text/html,x", "javascript:1"] { assert!(!stays(u)); }
}
#[test] fn stuck_after_three_missed_beats() {
    let mut w = Watch::new(); w.alive(1_000);
    assert!(!w.stuck(3_900)); assert!(w.stuck(4_100));
}
#[test] fn covered_or_asleep_is_not_stuck() {
    let mut w = Watch::new(); w.alive(1_000); w.asleep(true, 1_500);
    assert!(!w.stuck(60_000)); w.asleep(false, 60_000);
    assert!(!w.stuck(62_000)); assert!(w.stuck(63_100));
}
```

```js
// frame.test.mjs: page() run with vm, as charts.test.mjs does
assert.match(html, /default-src 'none'/); assert.doesNotMatch(html, /https?:\/\/(?!www\.w3\.org)/);
assert.ok(html.indexOf('Content-Security-Policy') < html.indexOf('<script'), 'the policy comes before any script');
const tricky = page({ kit: '', css: '', program: 'a("</script><!--<script>")', lang: 'en', reduced: false, fonts: '' });
assert.equal((tricky.match(/<\/script>/g) ?? []).length, 2, 'the program cannot end its own script');
assert.match(readFileSync(visualJs, 'utf8'), /setAttribute\('sandbox', 'allow-scripts'\)/);
```

- [ ] **Step 2: Run them, see them fail.** `cd apps/desktop/src-tauri && cargo test visual` and `cd agent && npm test -- visuals`. Expected: `visual` and `frame.js` don't exist.
- [ ] **Step 3: Write `visual.rs`.** It stands alone (no `use crate::`), so the example can load it with `#[path]`. Window: undecorated, transparent, always on top, no taskbar entry, 760 × 520, at least 420 × 320, on the screen with the pointer, `on_navigation(|u| stays(u.as_str()))`. In `main.rs` wrap `generate_handler!`: when `may` says no, reject and return true. A stuck window is destroyed, not asked to close.
- [ ] **Step 4: Write `frame.js` and a bare `visual.js`.** Policy: `default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data:; font-src data:; form-action 'none'; base-uri 'none'`. Two scripts: the kit, then the program. The host pings the frame each second and calls `visual_say({what:'alive'})` only after a pong. It accepts messages only when `event.source` is the current frame. On `visibilitychange` it says `asleep` or `awake`.
- [ ] **Step 5: Run the tests.** Expected: pass.
- [ ] **Step 6: Prove it.** `scripts/build.sh dev`, then `cargo run --example visual_proof`. The example opens the visual window, a second window with a 100 ms ticker (standing in for the overlay), and TCP and UDP listeners on 127.0.0.1. It prints one PASS or FAIL line each and exits 1 on any FAIL:
  - Network, 0 connections: fetch, image, script, CSS import, font, WebSocket, EventSource, beacon, prefetch, worker, form, `RTCPeerConnection`.
  - Pages: `location`, `top.location`, `window.open`, a nested frame by address and by `srcdoc`, all without a connection.
  - Commands: `__TAURI__`, `__TAURI_INTERNALS__`, `webkit.messageHandlers.ipc`, `fetch('ipc://localhost/…')`: no command runs.
  - `while (true) {}`: the window is gone within 5 s, the ticker never pauses for more than 500 ms, and the window's web process has ended.
- [ ] **Step 7: Write decision 0005:** the one exception to "no model-written code runs", its limits, and the proof's output.
- [ ] **Step 8: Run `scripts/check.sh`, update HANDOFF, commit** (with the design and this plan): `feat: a sealed window for visuals`

---

### Task 2: The kit's core: steps, cells, controls and the check

**Files:** Create `kit/core.js`, `steps.js`, `things.js`, `check.js`, `kit.css`. Test: `agent/tests/visuals/chrome.mjs` (helper), `kit.test.mjs`.

**Interfaces — Produces** the API the AI writes against. The program runs from the top with `k`, and again whenever a control changes.

```js
k.text(words)                                  // one line above or below things
k.step(line, change?)                          // a moment; change() edits things; marks clear at each new step
const c = k.cells(values, { label, columns })  // c.mark(indexes, meaning) .swap(i, j) .set(i, value) .note(i, words)
k.slider(label, { min, max, step, value })     // → the number now
k.choice(label, options)  k.switch(label, on)  // → the option now · true or false
k.button(label)                                // → how many times it was pressed
k.side(left, right)                            // two functions, side by side
// meaning: 'look' | 'change' | 'done' | 'warn' | 'off': each has a colour and a sign
JarvisKit.check()                              // → string[]: what is wrong, at every step, in words the AI can act on
```

Test helper: `runInChrome(html, { width, height, reduced }) → object | null`. It starts an installed Chrome with `--headless=new --dump-dom` on a temp file and reads JSON from `#result`. Without Chrome it returns null and the test prints "skipped: no Chrome".

- [ ] **Step 1: Write the failing tests.** Each runs a small program and asserts:

```js
// bubble sort of [5, 2, 8, 1, 9], one step per comparison
assert.deepEqual(r.values.at(-1), [1, 2, 5, 8, 9]);
assert.deepEqual(r.afterBack, r.values.at(-2), 'Back restores the step before');
assert.deepEqual(r.problems, []);
// controls
assert.equal(r.cellsAfterSlider, 10, 'the program runs again with the new value');
assert.equal(r.focusAfterSlider, 'Numbers', 'the control keeps the keyboard');
// the check finds: text over text, text cut off, a thing outside, 61 steps, a thrown error with its message
for (const [name, words] of BAD) assert.match(r[name].join(' '), words);
// long words, 1234567890 and Arabic in cells, at 420 × 320 and 1000 × 640
assert.deepEqual(r.problems, []); assert.ok(r.smallestText >= 13);
// keyboard: → next, ← back, space plays; the step's line is in an aria-live region; reduced motion moves nothing
```

- [ ] **Step 2: Run, see them fail.** `npm test -- visuals/kit`. Expected: `kit/core.js` doesn't exist.
- [ ] **Step 3: Write the kit.** Run every step's `change` once at the start and keep a snapshot after each; Back, Next and Play move between snapshots. `check()` goes through all snapshots without animation. The step bar shows Back, Play or Pause, Next and speed (0.5 to 2), and only when there are steps.
- [ ] **Step 4: Run the tests.** Expected: pass.
- [ ] **Step 5: Look at bubble sort in Chrome** at both sizes against the sketch in the spec, and fix what reads badly.
- [ ] **Step 6: Commit:** `feat: the kit for visuals, with steps and controls`

---

### Task 3: The rest of the kit

**Files:** Modify `kit/things.js`, `kit.css`. Test: `agent/tests/visuals/things.test.mjs`.

**Interfaces — Produces:**

```js
k.boxes([{ id, text }], [{ from, to, label }], { dir: 'down' | 'right' })   // .mark(id, meaning) .send(from, to): a dot travels
k.chart({ kind: 'line' | 'bars', x, series: [{ name, values }], unit })     // .mark(index, meaning) .set(series)
k.timeline([{ when, text }])                                                // .mark(index, meaning)
k.formula('A = P(1 + r/n)^(n t)')                                           // + - * / ^ _ ( ) sqrt() and Greek names, drawn as MathML
const s = k.scene({ width: 100, height: 60 })  // own units, y down: s.circle s.box s.line s.arrow s.path s.label s.svg(text)
// each shape: .move({ x, y, turn, scale }) .mark(meaning)
```

- [ ] **Step 1: Write the failing tests:** box arrows have only horizontal and vertical parts and cross no box or label; a loop runs outside the boxes; a chart starts bars at zero, shows its unit and doesn't show bare values above 9,999 without separators; `formula` turns `1/2`, `x^2`, `sqrt(x)` and `pi` into `mfrac`, `msup`, `msqrt` and `π`, and names the place of a mistake; a shape moved off the scene is reported by `check()`; German compound words and Arabic in boxes give no problems at 420 × 320.
- [ ] **Step 2: Run, see them fail.** `npm test -- visuals/things`
- [ ] **Step 3: Write them.** Chart ticks and units: load `overlay/charts.js` into the frame before the kit and use it, don't copy it.
- [ ] **Step 4: Run the tests, then commit:** `feat: boxes, charts, formulas and moving shapes for visuals`

---

### Task 4: Asking the AI for a visual

**Files:** Create `agent/src/visuals/prompt.mjs`, `examples.mjs`, `parse.mjs`. Modify `agent/src/core/brain.mjs`. Test: `agent/tests/visuals/prompt.test.mjs`, `parse.test.mjs`, `examples.test.mjs`.

**Interfaces — Produces:**
- `visualPrompt() → string`
- `visualInput({ what, goal, facts, change, before, problems }) → string` (`before`: the program to change or repair)
- `EXAMPLES: { ask: string, answer: string }[]`: bubble sort (cells and steps), compound interest (slider and chart), the water cycle (scene)
- `parseVisual(text) → { title, summary, program }`, throwing words the AI can act on
- `exactShot({ system, text, provider, model, cc, credsFor, cwd, signal, chatThinking, timeoutMs }) → Promise<string>` in `brain.mjs`: one turn on exactly that model, not the cheaper summary one

The AI answers with `TITLE: …`, `SUMMARY: …`, then one fenced `js` block.

- [ ] **Step 1: Write the failing tests**

```js
assert.deepEqual(parseVisual('Sure!\nTITLE: Bubble sort\nSUMMARY: Five numbers.\n```js\nk.text("hi")\n```\nEnjoy'), { title: 'Bubble sort', summary: 'Five numbers.', program: 'k.text("hi")' });
assert.throws(() => parseVisual('no code'), /one js block/);
assert.throws(() => parseVisual(withProgram('x'.repeat(40_001))), /40,000/);
assert.throws(() => parseVisual(withProgram('k.text("')), /line 1/, 'a typing mistake is found before a window opens');
// every k.* and thing method in the kit is in the prompt, and every one in the prompt is in the kit
// every rule under "Rules for a clear visual" in the spec has its line in the prompt
// visualInput never contains anything but its own arguments
for (const e of EXAMPLES) assert.deepEqual((await runInChrome(pageFor(parseVisual(e.answer)))).problems, []);
```

- [ ] **Step 2: Run, see them fail.** `npm test -- visuals`
- [ ] **Step 3: Write them.** Find typing mistakes with `new vm.Script(program)`, which reads the program and never runs it. The prompt says: texts in the language of the request, real small examples, no invented facts or figures.
- [ ] **Step 4: Run the tests, then commit:** `feat: how the AI is asked for a visual`

---

### Task 5: From question to window

**Files:** Create `agent/src/visuals/desk.mjs`, `tool.mjs`, `ui/visual/visual.css`. Modify `ui/visual/index.html`, `visual.js`, `agent/src/sidekick.mjs` (next to `tools.push(macros.tool)`, the message switch, `stopEverything`), `agent/src/core/tools.mjs` (`SLOW_TOOLS`). Test: `agent/tests/visuals/desk.test.mjs`, `tool.test.mjs`, `page.test.mjs`, `agent/tests/e2e/visual-sidecar.test.mjs`.

**Interfaces:**
- Consumes: `visualPrompt`, `visualInput`, `parseVisual`, `exactShot`, the messages above.
- Produces: `createVisualDesk({ ask, send, log, checkMs = 8000 })` with
  `run({ what, goal, facts, change }, { signal, lang }) → Promise<{ ok: true, title, summary } | { ok: false, why }>`, `why` one of `'closed' | 'replaced' | 'stopped' | 'no-reply' | 'problems' | 'window'`; `onPage(msg)`; `close()`; `up → { title, summary, program } | null`.
- `visualTool({ desk, here, ready }) → tool` named `show_visual`, arguments `op: 'show' | 'change' | 'close'`, `what`, `goal`, `facts`, `change`.

- [ ] **Step 1: Write the failing desk and tool tests,** with a pretend AI and page:

```js
'opens at once, before the AI answers'                  // first send is {do:'open'}
'shows only after a clean check'                        // load → checked [] → show
'problems go back to the AI once, then it gives up'     // ask called twice, second input holds the problems; why 'problems'
'an endless loop gets the second try'                   // stuck while loading → the input says it never finished
'a first one that fails closes the window'
'a change that fails leaves the old one up'             // no close, up is unchanged
'closed while drawing: the request stops'               // signal aborted, nothing sent after; why 'closed'
'a second question replaces the first'                  // the late answer is never loaded; why 'replaced'
'an answer for an old id is ignored'
```

  The tool: a failure tells the AI to draw a quick card with `draw` and say so in one line; `closed`, `replaced` and `stopped` tell it to do nothing more; the summary is in a good result; `change` with nothing up says so; from the phone it says to answer in words; with no AI connected it says which page to open. Description and arguments together stay under 1,200 characters, since a call already carries 34 tools.
- [ ] **Step 2: Run, see them fail.** `npm test -- visuals`
- [ ] **Step 3: Write `desk.mjs` and `tool.mjs`.**
- [ ] **Step 4: Wire it in.** Model: the "Drawing" pick when hybrid models are on, else `defaultSpecPick()`, with `claudeCodeRoute(provider)`. Add `show_visual` to `SLOW_TOOLS`, so a Live call keeps talking while it's made. `stop_all` closes the visual. If one freezes after it was shown, Jarvis says "That visual froze, so I closed it."
- [ ] **Step 5: Finish the page,** test first (`page.test.mjs`, in Chrome): "Drawing bubble sort…" at once; the old visual stays visible until `show`; buttons for full screen and close with names for screen readers; Esc closes while the window has the keyboard; the title is set as text, never as HTML; a drag on the header moves the window.
- [ ] **Step 6: End to end** (`visual-sidecar.test.mjs`, built like `handover-sidecar.test.mjs`): the real agent with a pretend AI. "Explain bubble sort" gives `open`, `load`, `show` and a spoken line. The builder's request holds the brief and nothing from the chat, memory or screen. In a pretend call, talk goes on while it's made.
- [ ] **Step 7: Run `scripts/check.sh`, commit:** `feat: ask Jarvis for a visual`

Esc doesn't close a visual while another app has the keyboard: holding Esc all that time would take it from every app, and today's cards don't either. "Close it", Esc twice and the ✕ do.

---

### Task 6: When Jarvis uses it, and where it's listed

**Files:** Modify `sidekick.mjs` ("Show, don't just tell"), `core/tools.mjs` (`draw`'s text on `flow` and `deep`), `core/route.mjs`, `activity.mjs`, `macros.mjs`, `safety/modes.mjs`, `safety/whogets.mjs`, `ui/panel/features.js`, `whatsnew.json`. Test: the test file beside each.

- [ ] **Step 1: Write the failing tests**

```js
assert.equal(kindOfTool('show_visual'), 'draw');
for (const m of ['guide', 'dry-run', 'background', 'drive']) assert.equal(checkMode('show_visual', { op: 'show' }, m).level, 'safe');
assert.ok(!toolsFor('operator', all).some((t) => t.name === 'show_visual')); // background agents; the same for the MCP server's list
assert.match(whoGets({ model, visuals: model }).lines.find((l) => l.id === 'visuals').text, /never your screen/);
assert.match(prompt, /how something works.*show_visual/is); assert.match(prompt, /quick fact.*don't/is);
// draw's description is no longer than before
```

- [ ] **Step 2: Run, see them fail.** `npm test -- route modes agents connections/mcp whogets prompt activity macros features`
- [ ] **Step 3: Make the changes.** `show_visual`: how something works or happens, step by step, or what changes when a number changes. `draw`: marks on the screen, and quick cards (table, bars, map, timeline, list, quiz). Never both for one answer. Features row: "Explain it with a visual", to try: "Show me how bubble sort works".
- [ ] **Step 4: Run `scripts/check.sh`, commit:** `feat: Jarvis explains with visuals`

---

### Task 7: Tidy lines on today's flow card

Needs none of the other tasks.

**Files:** Create `ui/overlay/flowlines.js`. Modify `ui/overlay/ink.js` (`layoutFlow`, `drawFlow`), `ui/desktop.html` (load it before `ink.js`). Test: `agent/tests/ui/flowlines.test.mjs`.

**Interfaces — Produces:** `Jarvis.flowLayout(m, right, wrapW, { textW, wrapRows }) → { W, H, nodes, links }`, the shape `layoutFlow` returns today; `links[].pts` are the corners of the line.

- [ ] **Step 1: Write the failing tests** with the nine-box bubble sort from the design work, a small loop, a link that skips two layers and a 16-node flow, both ways round: every part of a line is horizontal or vertical; no line crosses a node or a label; no two lines share a stretch; a loop runs outside all the nodes; everything is inside `W` × `H`.
- [ ] **Step 2: Run, see them fail.** `npm test -- flowlines`
- [ ] **Step 3: Move `layoutFlow` out and write the routing.** Corners with a 6 px radius, no `handPath`. Loops ignore the lanes in `via` and get their own lane outside, 14 px apart.
- [ ] **Step 4: Run the tests and look at the bubble sort in Chrome** beside today's version. Commit: `fix: flow diagrams have straight, tidy lines`

---

### Task 8: Real questions, then hand over

- [ ] **Step 1: Ask the owner** before using their AI account: 10 questions, up to 20 requests, on the free Gemini model first.
- [ ] **Step 2: Run the spec's ten questions** with `agent/bench/visuals.mjs` (create it; the user's own key, saves each program and a picture to a temp folder). Look at every one. Write down first try, second try or fallback, how long it took, and whether it explains the thing.
- [ ] **Step 3: Fix what fails in the kit or the prompt,** test first, never with a rule for one question. If the free model needs the fallback for more than 2 of 10, show the owner the results before going on.
- [ ] **Step 4: Ask the owner before installing,** then `scripts/build.sh`. In the installed app: ask for bubble sort by typing and in a Live call, "use ten numbers", close while drawing, cover the window for a minute, sleep and wake the Mac, Esc twice.
- [ ] **Step 5: Docs:** HANDOFF (state, what the owner decided, what wasn't tried), ARCHITECTURE, README's "Shows you things", and the comment at the top of `draw.mjs`. Run `scripts/check.sh`, commit: `docs: visuals made on the spot`
- [ ] **Step 6: The owner asks for bubble sort.** It's done when they understand it without help. Next: the design for changing the subtitles by voice.
