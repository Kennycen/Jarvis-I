# Live calls that finish the job

> **For agentic workers:** built in this session with superpowers:test-driven-development. Steps use checkboxes.

**Goal:** a Live call keeps one language, clicks the right thing, and finishes tasks in apps, close to OpenAI Skydive.

**Approved by the owner on 23 December 2026:** one AI talks, another does tasks with more than one step ("option B"), by
role and never by brand, starting with parts 1 and 2.

## What was wrong (the owner's Outlook call, 24 December 01:48 UTC in the log)

| Seen | Cause | Sure? |
|---|---|---|
| Switches to Spanish | No language was sent to Google, and the prompt let it switch | Cause likely, not reproduced |
| Another voice for a whole reply | Google's bug in `gemini-3.8-live`; far more often when a call gets pictures | Google confirmed it, no setting fixes it |
| "Outlook" not found | The app is "Microsoft Outlook"; the error said to give up | Yes |
| Clicks land beside the button | Gemini answers on a 0-1000 grid; the grid was picked by the chat model, not the Live one | Yes |
| Two clicks at once | A Live call ran every tool call in parallel | Yes |
| "Not Now" not found | The error didn't say what was there instead | Cause unknown; it says now |
| Pointer doesn't move in Drive | Buttons and words are pressed through Accessibility in Drive too | Yes |

**Ruled out:** averaging the mic's 7 channels. Measured on the owner's Mac: all 7 carry the same signal, and echo
cancelling works (0.0006 when quiet, 0.0025 at most with sound playing). Yet the mic was "loud" within 4 ms of 10 of 13
replies, so `live_end` now logs how loud it was. Read that before touching the mic or the cut-in level.

## Rules for every part

- No safety rule gets looser. An app found by part of its name passes `checkOpen` again under its full name.
- Never change a model the user picked. Never need two accounts. A screen never goes to a service the user didn't set up.
- Test first. `npm test -- <word>` while working, `scripts/check.sh` at the end.

## Part 1: Voice

- [x] **Language.** `createLive({ language })` sends `speechConfig.languageCode`, only for `gemini-3.8-live` (`takesLanguage`
  in `voicemode.mjs`). Refused before the call is up: the call opens again without it. With a language picked, the prompt says to
  speak only that until asked in words; "auto" keeps today's wording.
- [x] **Fewer pictures while Jarvis talks.** `livewatch.speaking(on)`: none while it talks, unless a tool is running.
- [x] **A steadier voice to pick.** `LIVE_MODELS`, `setLiveModel`, `liveModelOf(config, now)` in `voicemode.mjs`; "Live voice model"
  on the Speaking page. `gemini-2.5-flash-native-audio-preview-12-2025` ends 31 March 2027; after that 3.8 is used.
- [x] **Loudness in the log.** `live_end` gets `micQuiet`, `micWhileTalking`, `cuts`, `cutsReal`. Numbers only.

## Part 2: Clicking

- [x] **Grid.** `scaleFor(model)` in `pointing.mjs`: `norm1000` for every Gemini model. A Live call uses its own model's.
- [x] **Apps by part of their name.** `platform/macapps.mjs`: `pickApp(names, want)`; `open` and `act_in_app` use it when macOS
  doesn't know the name. Two equally good: both are named in the error. `open` waits up to 3 s for the window and says so.
- [x] **One action at a time.** `open`, `act_in_app`, `take_screenshot` and `read_window` run in the order asked in a Live call. Quick
  tools are declared `BLOCKING`: on 3.8 the default became `NON_BLOCKING`.
- [x] **A miss says what is there.** `click_text` that finds nothing names the other window that has the words, or the buttons in this one.

## Part 2b: Said and done twice (the owner's second try, 24 December 02:44 UTC)

| Seen | Cause | Sure? |
|---|---|---|
| The voice breaks off and starts again | The player cut off a reply as soon as the next one came, and Gemini makes them faster than they play | Yes |
| The same thing said 2 or 3 times | Three places told Jarvis to announce itself, before every step; screen tools were `NON_BLOCKING`, so it also talked during and after each | Yes in the code; not heard since |
| Opened twice | A press answered with an error was pressed again, though it had worked (measured with a test window) | Likely; the log shows `open` only once |
| Slow to start | Not measured: the timing line forgot when the user stopped talking. Fixed; read `timing` lines from now on | Open |

- [x] Live replies queue; talking over the end of one stops it.
- [x] One short line before a task and one after. The screen tools wait their turn (`BLOCKING`).
- [x] The same action asked for again while it runs is done once.
- [x] `press.swift`: one press, never a second way after an answer that may mean it worked.

## Part 2c: The owner's third try (24 December 03:00 UTC)

- [x] Out of credit or usage is said and shown, for replies, Live calls and the spoken voice (`core/outage.mjs`).
- [x] Boxes without a name are found by kind and place, before the first step of a plan.
- [x] A Live call that breaks before it can be resumed opens again, once. The log says which voice model it used.

## Part 3: Drive mode

- [x] The real pointer glides to every button, field and menu item, then clicks. Whether the click would land on the thing itself is
  found out before; if not, accessibility presses it. Never both. Same questions, same pause when the user moves the mouse.

## Part 4: The talker and the worker (built)

| They have | Talks | Does tasks |
|---|---|---|
| Gemini and Claude | Gemini Live | Claude |
| Only Gemini | Gemini Live | a regular Gemini model, same key |
| Only Claude, a ChatGPT sign-in or a local model | Classic, the Mac's voice | that one |
| Only an OpenAI key | OpenAI Live | an OpenAI model |

The worker is the "Computer use" model if picked, else the chat model, else whatever can run. It looks, acts, checks and goes
on. When it runs out, only backups the user turned on take over; otherwise it stops and says why. One icon per task. Live
without a key opens in Classic and says a free Gemini key adds it. Settings says who talks and who works.

### How (24 December; built, the owner tries it next)

What is there: in a call the Live model does every step itself. It may hand a long task to an "operator" agent on the chat model
(`send_agent`, `agents.mjs`), which has the screen tools, the same safety, questions, Stop and news back into the call. That is only
advice in the prompt (`LIVE_VOICE_LINE`), and the log on the owner's Mac shows no agent ever started. So the worker is the operator,
made reliable; no second system.

**Bug to fix first:** a handed-over task quotes "their exact words", which win over the brief. Those come from `turnWords`, set only by typed
and Classic requests. From a call it would quote the last request before the call.

**4a. Calls and chats know about each other**
- Call to chat: the pass that runs after a call (`memoryPass`, which already sends the call's words to the chat AI) also writes a summary of
  at most 5 lines: what was asked, what was done, what is open. It goes into the chat's prompt and shows on Recent, "From our calls" (the app has no page with the chat itself). If no
  chat AI can run or it fails, nothing is added and the call's facts are handled as today.
- Chat to call: a new call starts with the last few typed messages and the last summary, at most about 1,500 characters, from today
  only, text and no pictures. New conversation clears both.
- One switch under General, "Calls and chats share what we said", on by default. "Who gets what" says that the chat AI gets the words
  of a call afterwards (true today, not said clearly), and that the call's AI gets the latest typed messages (new).

**4b. The worker does the longer tasks**
- One click, scroll, link or question stays with the Live model. After two changing steps for one request, `act_in_app` stops and tells it to
  hand the rest over: enforced in code, since the advice wasn't followed. Without a worker, it carries on as today.
- The worker's model: the "Computer use" pick, else the chat model. Today it uses the "Background agents" pick.
- It gets their real words from the call, the last things said, and the facts a form needs.
- Out of credit or usage: backups only if switched on, else it stops, and the call says why.
- No safety rule changes. Mode, questions, Stop, hidden apps and one operator at a time stay as they are.

**4c. Say who does what**
- Home during Live: "Gemini talks. Claude does longer tasks and answers what you type." Setup's optional line says the same.
- Live without a key opens in Classic and says a free Gemini key adds it.

Order: the owner asked for 4a, 4b and 4c together, then to try them; then part 5. Tests first for each rule. Calls are tested with
stand-ins; whether the Live model really hands over well only shows in a real call.

## Part 5: Proof (next)

About 12 tasks (Outlook, browser, clicking in apps, reading the screen), 5 times each, before and after, with both accounts,
only Gemini, and only Claude. At least 9 in 10 must work.
