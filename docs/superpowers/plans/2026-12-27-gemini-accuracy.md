# Gemini Accuracy Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Code that Jarvis puts into an editor arrives exactly as written, and Live calls and Classic on a Gemini key get coding tasks right about as often as Claude does.

**Architecture:** First make the Mac helper deliver code by pasting and check its layout, because that fault hits every model. Then measure the models on the same coding tasks. Only then change which model writes code in a call, and which Gemini models are the defaults.

**Tech Stack:** Swift (`jarvis-hands`), Node ES modules (agent), Tauri 2 shell, `@google/genai` 3.6.1.

**Spec:** the "What was found" section below; there is no separate design document.

## What was found (27 December 2026)

| # | Finding | How sure |
|---|---|---|
| 1 | Jarvis types text in pieces of up to 16 characters (`keyChunks`, `hands/main.swift`). Code editors add their own indentation after each line break, on top of the code's own. Simulated in a browser: Monaco (0.45 and 0.52) gave indentation that grows with every line; Ace, CodeMirror 5 and 6 were right. | Seen in the owner's call of 27 December: three tries, each reported as not as written |
| 2 | A paste event with the same code was exact in Monaco, Ace, CodeMirror 5 and 6. | Same |
| 3 | In a one-line box the line breaks become spaces: the whole program on one line. | Reproduced; whether this is what happened in the owner's call is not known |
| 4 | The check after typing ignores all white space (`fold`). The real `typeVerdict` and `fillTook` accept growing indentation and one-line code, and tell the AI "typed all 180 characters". So the AI is told that broken code is fine. | Proven with the real Swift code |
| 5 | With only a Gemini key, the voice model does the whole task itself (`callWorker` returns null). With another AI connected it still does the first 2 steps (`IN_CALL_STEPS`), which can include writing the code. | Read in the code |
| 6 | Calls use `gemini-3.8-live` without a thinking level; Google says that model takes none. Google now recommends `gemini-live-1`, which has a free tier and thinking levels. | Google's docs |
| 7 | Classic starts on `gemini-3.8-flash` (September). `gemini-4-hydrogen` (November) also has a free tier and is already in our model library. Thinking is already on high for Gemini, so that is not the cause. | Google's docs and the code |
| 8 | A free key gives the same model names as a paid one; Google lists limits as the difference. Each request carries about 20,000 tokens of instructions and tools. After a limit per minute, Jarvis sends at most 20,000 tokens of the conversation for 10 minutes (`TIGHT_TOKENS`), so a long task can lose its beginning. | Docs and a measurement (characters ÷ 4) |

| 9 | In Classic and background tasks Gemini never got a screenshot: the library sends the words "[image image/png]" for a picture from a tool. | Proven with the real library and a stand-in for Google |
| 10 | Drawings in a call were refused for their form (boxes as loose marks, or on the call itself), so no diagram came. | Seen in the owner's call; both are tests now |
| 11 | The call's helper ran on `gemini-3.1-flash-lite`: the smallest model was first in the list of models. | Seen in the log |

Finding 8 is only half right: a single long task kept its beginning, but its old window lists were sent again every time.

Task 5 waits: in the owner's call the voice model's code was right, so nothing shows yet that another model should write it.

Not known yet: how much worse Gemini's own code is than Claude's. Task 4 measures it.

Sources: [Gemini Live 1](https://ai.google.dev/gemini-api/docs/models/gemini-live-1), [Thinking in the Live API](https://ai.google.dev/gemini-api/docs/live-api/thinking), [Gemini Hydrogen](https://ai.google.dev/gemini-api/docs/models/gemini-4-hydrogen), [rate limits](https://ai.google.dev/gemini-api/docs/rate-limits).

## Global Constraints

- Never loosen a safety rule. A paste passes the same checks as typing: `checkTyping`, `HANDS_OFF`, modes, Private mode.
- Never change a model the user picked. Never make a feature Gemini-only without saying so in the UI.
- Design by role: everything works with only a Gemini key, only Claude, or any other single account.
- Write the failing test first; `scripts/check.sh` passes after every task.
- Text people see is short and plain. New agent files start with `// @ts-check` and a line on what they are for.
- Real AI requests use the owner's accounts and daily limits: ask before every measured round.
- Work on the branch `fix/gemini-accuracy`. Commit only after the owner agrees, update `docs/handoff.md` before each commit, and don't push.

## Review Focus

1. The user copies something while Jarvis pastes: their new copy stays, and the old one isn't put back over it. (Task 2)
2. The clipboard held a picture or files, not text: it is back afterwards, unchanged. (Task 2)
3. The editor already has code in it: only the new part is judged, and `fill` replaces the old code. (Tasks 1 and 2)
4. The editor turns tabs into spaces or adds an empty last line: that counts as right. (Task 1)
5. The page refuses pasting, or shows only part of the code to the helper: Jarvis says it couldn't confirm, and never says it worked. (Task 2)

---

### Task 0: Jarvis on this Mac, and the fault seen for real

**Files:** none changed.

- [ ] **Step 1:** Create the branch `fix/gemini-accuracy`. Run `scripts/check.sh` and keep the result as the starting point.
- [ ] **Step 2:** Run `scripts/setup.sh`. Expected: "✓ Done." and `/Applications/Jarvis.app`. The owner gives the macOS permissions and enters the Gemini key in the app.
- [ ] **Step 3:** The owner asks the same thing in Classic with Gemini, Classic with Claude and a Live call: "Open an online Python compiler and write a two sum solution". Note the site, the steps used (`fill`, `type`), and what the editor shows.
- [ ] **Step 4:** From `~/Jarvis/Data/logs` and `read_window`, note whether the editor is an `AXTextArea` or `AXTextField`, and whether its value holds all the code. If the code was already on one line in the tool call, finding 3 is the model's fault, and Task 5 matters more.

### Task 1: A check that sees line breaks and indentation

**Files:**
- Create: `apps/desktop/native/macos/hands/layout.swift`
- Modify: `apps/desktop/native/macos/hands/typed.swift` (`fillTook`, `typingTook`, `typeVerdict`), `main.swift` (`--self-test` calls `layoutChecks(check)`). `build.rs` picks up new Swift files by itself

**Interfaces:**
- Produces: `func hasLayout(_ text: String) -> Bool`: true when a line after the first starts with a space or tab and has words
- Produces: `func sameLayout(_ shows: String, _ text: String) -> Bool`: `text`'s lines stand in `shows`, in order and next to each other, with the same indentation

- [ ] **Step 1: Write the failing checks** in `layoutChecks`

```swift
let code = "def f(n):\n    if n:\n        return 1\n    return 0"
check("code has a layout", hasLayout(code) && !hasLayout("Hi Sam,\n\nSee you") && !hasLayout("  one line"))
check("code as written", sameLayout(code, code) && sameLayout("# old\n" + code + "\n\n", code))
check("indentation that grows is wrong", !sameLayout("def f(n):\n        if n:\n                return 1\n                    return 0", code))
check("all on one line is wrong", !sameLayout(code.replacingOccurrences(of: "\n", with: " "), code))
check("tabs may become spaces", sameLayout(code, code.replacingOccurrences(of: "    ", with: "\t")))
check("the typing check sees it", typeVerdict(before: "", now: "def f(n):\n        if n:\n                return 1\n                    return 0", text: code) == .changed)
check("so does the fill check", !fillTook(code.replacingOccurrences(of: "\n", with: " "), code) && fillTook(code, code))
```

- [ ] **Step 2:** Build with `scripts/build.sh dev` and run the helper with `--self-test`. Expected: the new checks fail.
- [ ] **Step 3:** Implement both functions. Compare line by line: indentation with one tab width (2, 4 or 8) used for the whole text; the rest of the line with `loose`. Ignore spaces at line ends, empty lines at the end and `\r`. `fillTook`, `typingTook` and `typeVerdict` use `sameLayout` when `hasLayout(text)`; all other text is judged as before.
- [ ] **Step 4:** Run `--self-test` again. Expected: everything passes, the old typing checks too.
- [ ] **Step 5:** Commit: `fix: code counts as typed only when its lines and indentation are right`.

### Task 2: Code goes in by pasting

**Files:**
- Create: `apps/desktop/native/macos/hands/paste.swift`
- Modify: `main.swift` (the `type` step and `typeInto`)
- Modify: `agent/src/practice/exercises.mjs`, `agent/src/practice/page.mjs`
- Test: `agent/tests/practice/practice.test.mjs`, the helper's `--self-test`

**Interfaces:**
- Consumes: `hasLayout`, `sameLayout` (Task 1); `pressMenuShortcut`, `shortcutRoute`, `withRealCursor`, `pressKey`
- Produces: `func pasteText(_ s: String, _ app: AXUIElement) -> Bool`: false when nothing could be pasted
- Produces: `func mayRestore(countAfterOurs: Int, countNow: Int) -> Bool`

- [ ] **Step 1: Write the failing practice exercise** `code`. The page gets a `<textarea aria-label="Code">` that, on `beforeinput` of type `insertText` or `insertLineBreak` with a line break in it, adds the current line's indentation, as Monaco does. Pasted text goes in unchanged.

```js
export const CODE = 'def two_sum(nums, target):\n    seen = {}\n    for i, n in enumerate(nums):\n        if target - n in seen:\n            return [seen[target - n], i]\n        seen[n] = i\n    return []';
{ id: 'code', label: 'Putting code in an editor', steps: [{ do: 'fill', field: 'Code', text: CODE }], right: (g) => g.fields.Code === CODE },
```

Test: `judge` gives `worked` for `CODE`, and `false` for `CODE` with its line breaks as spaces. Add `code` to the list of ids after `read-back`.

- [ ] **Step 2:** Add helper checks: `mayRestore(countAfterOurs: 5, countNow: 5)` is true, `mayRestore(countAfterOurs: 5, countNow: 6)` is false.
- [ ] **Step 3:** Run `cd agent && npm test -- practice` and the helper's `--self-test`. Expected: both fail.
- [ ] **Step 4:** Implement `pasteText`: save every item and type on the clipboard; put the text there marked `org.nspasteboard.TransientType` and `org.nspasteboard.ConcealedType`, so clipboard managers skip it; paste through the existing Cmd+V route; wait until the field changes, 1 second at most; put the old clipboard back only if `mayRestore`.
- [ ] **Step 5:** Use it in `type` and `typeInto` when `hasLayout(text)`, after `checkTyping`. `fill` selects everything in the field first. If the paste changed nothing, stop with: `Pasting didn't work here, so nothing was put in.` Never fall back to typing code.
- [ ] **Step 6:** A one-line box (`AXTextField`, `AXSearchField`, `AXComboBox`) refuses such text before anything is touched: `This box holds one line, so the code would lose its line breaks. Find the code editor itself.`
- [ ] **Step 7:** A field that shows only part of the code gives the existing "couldn't confirm" result, which makes the AI take a screenshot.
- [ ] **Step 8:** Run both tests again (pass), then the practice test in the installed app, in Background and in Drive. Try by hand on the site from Task 0, once with a picture on the clipboard.
- [ ] **Step 9:** Add the clipboard use to `docs/privacy.md`, then commit: `fix: code is pasted, so editors don't change its indentation`.

### Task 3: The AI is told how to work with code

**Files:**
- Modify: `agent/src/core/tools.mjs` (`act_in_app` description), `agent/src/voice/livebrain.mjs` (`LIVE_GUIDANCE`)
- Test: `agent/tests/voice/livebrain.test.mjs`, `agent/tests/core/prompt.test.mjs`

- [ ] **Step 1:** Write tests that the `act_in_app` description contains the first text below and `LIVE_GUIDANCE` the second. Run them: they fail.

```text
Code: put the whole program in one fill or type step, with real line breaks and its indentation; never one line at a time. Replace what the editor holds unless they want it kept. Then run it, read the output, and fix what is wrong before you say it works.
```

```text
Code is never read aloud: say in a few words what it does and whether it ran.
```

- [ ] **Step 2:** Add the texts, run `npm test -- livebrain prompt`, expect a pass, and commit: `feat: Jarvis runs the code it writes before saying it works`.

### Task 4: Measure the models on the same coding tasks

**Files:**
- Create: `agent/bench/coding.mjs`
- Test: `agent/tests/bench/coding.test.mjs`

**Interfaces:**
- Produces: `TASKS: { id: string, say: string, check: string }[]`, 8 Python tasks; `check` is Python that ends with an error when the answer is wrong
- Produces: `score(code: string, task): 'right' | 'wrong' | 'broken'`; `broken`: Python can't read it, as with lost indentation

- [ ] **Step 1:** Write tests for `score` with fixed answers, no AI: a right two sum, one with a wrong result, and one on a single line give `right`, `wrong` and `broken`. Run them: they fail.
- [ ] **Step 2:** Implement it. The AI gets Jarvis's real instructions and tools through `caught` and `answer` from `everyday.mjs`; the code is taken from its `act_in_app` step. Run it with `sandbox-exec`, without network or writing files, 5 seconds at most. `MAX=` limits the requests, as in the other benches.
- [ ] **Step 3:** After the owner's yes, run `gemini:gemini-3.8-flash`, `gemini:gemini-4-hydrogen` and the owner's Claude model. The repo's notes say a free key allows about 20 requests a day per model, so spread the rounds over days if needed.
- [ ] **Step 4:** Write the three scores in `docs/handoff.md` and commit: `test: how well each model writes code for Jarvis`.

### Task 5: In a call, the chat model writes the code

Do this if Task 0 or Task 4 shows that the voice model writes worse code than the chat model.

**Files:**
- Create: `agent/src/voice/callcode.mjs`
- Modify: `agent/src/sidekick.mjs` (add the tool beside `visualTool`), `agent/src/voice/livebrain.mjs` (`LIVE_GUIDANCE`), `agent/src/safety/whogets.mjs`
- Test: `agent/tests/voice/callcode.test.mjs`

**Interfaces:**
- Consumes: `exactShot` (`core/brain.mjs`), `act_in_app`'s own `execute`
- Produces: `codeTool({ ask, act, inCall })`: the tool `write_code` with `{ brief: string, language: string, target?: string, field?: string }`
- Produces: `codeOnly(reply: string): string`: the reply without its Markdown fence, with the indentation untouched

- [ ] **Step 1:** Write failing tests with stand-ins for `ask` and `act`:
  - `codeOnly` keeps the first line's indentation.
  - The code reaches `act` as one `fill` step, unchanged.
  - The answer to the voice model says how many lines went in, and doesn't contain the code.
  - An error from `ask` puts nothing in the editor and is passed on in plain words.
  - Outside a call the tool isn't offered.
- [ ] **Step 2:** Implement it. `ask` uses the "code" model if one is picked, else the chat's model, the way `visualPick` does. The step goes through `act_in_app`, so mode and safety rules stay the same.
- [ ] **Step 3:** Add to `LIVE_GUIDANCE`: `For more than one line of code use write_code; never write it into an app yourself.`
- [ ] **Step 4:** Run `npm test -- callcode livebrain whogets` (pass), then repeat the call from Task 0 five times. Commit: `feat: in a call, the chat's AI writes the code`.

### Task 6: Newer Gemini models, chosen by results

**Files:**
- Modify: `agent/src/voice/voicemode.mjs` (`LIVE_MODELS`, `mayStayQuiet`, `takesLanguage`), `agent/src/sidekick.mjs:180` (`FAST.gemini`)
- Test: `agent/tests/voice/voicemode.test.mjs`, `agent/tests/voice/live.test.mjs`

- [ ] **Step 1:** Write the failing test: `gemini-live-1` is in `LIVE_MODELS` and can be picked, and a saved `gemini-3.8-live` stays as it is.
- [ ] **Step 2:** Add `{ id: 'gemini-live-1', name: 'Live 1' }` without a thinking level, so tools stay `BLOCKING` as now. The default stays `gemini-3.8-live`.
- [ ] **Step 3:** Try real calls with both, the same 5 tasks each. Google lists 5 requests a minute, 65,000 tokens a minute and 20 requests a day for a free `gemini-live-1` key. Find out whether a call or every turn counts as a request; if it is every turn, it can't be the default for free keys.
- [ ] **Step 4:** Make `gemini-live-1` the default for new users only if it finishes more tasks and the free limit is enough for daily use.
- [ ] **Step 5:** Set `FAST.gemini` to `gemini-4-hydrogen` only if it scored higher in Task 4. People who already use Gemini keep their model and can pick the new one on the AI models page.
- [ ] **Step 6:** Commit: `feat: newer Gemini models for calls and chat`.

Left out for now: thinking levels in calls. They need every tool to be `NON_BLOCKING` and a new way to tell when a turn has ended (`interactionStatus`). Our code notes that such tools made Jarvis talk over its own steps. It gets its own plan if Tasks 5 and 6 aren't enough.

### Task 7: Proof, then a release

- [ ] **Step 1:** Run the same 10 tasks 3 times each in Classic with Gemini, Classic with Claude and a Live call: 5 coding tasks on 2 sites, 5 everyday ones. Goal: at least 9 in 10 work, and no code with wrong indentation.
- [ ] **Step 2:** The owner uses the installed build for a few days. `node agent/bench/accuracy.mjs` shows what failed.
- [ ] **Step 3:** Follow "Publish a release" in `docs/publishing.md`: version 0.3.2, `whatsnew.json`, a tag, a draft release, a test of the draft, and only then publish. The open points listed there, such as the Claude sign-in, are the owner's to decide first. Version 0.3.1 is already published (26 December), so 0.3.2 is the first real update for people who have it. `docs/handoff.md` still calls 0.3.1 a draft: correct that.
