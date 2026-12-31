# Architecture

JARVIS is one desktop app (a Tauri app) and an optional phone page.

```mermaid
flowchart LR
  Overlay["Overlay (apps/desktop/ui/overlay)<br/>orb, drawing, cards"] <--> Shell["Shell (apps/desktop/src-tauri)<br/>Rust windows + macOS helpers"]
  Setup["Setup guide (apps/desktop/ui/onboarding)"] <--> Shell
  Settings["Panel (apps/desktop/ui/panel)"] <--> Shell
  Shell <--> Agent["Agent (agent/)<br/>Node: brain, tools, safety"]
  Agent <--> Gemini["Gemini (free key)"]
  Agent <-->|MCP| Connections["Apps and services<br/>the user connects"]
  Agent <-->|HTTPS + WebSocket, Wi-Fi only| Phone["Phone page"]
```

## Folders, in plain words

| Folder | Plain meaning |
|---|---|
| `apps/desktop/src-tauri` | **Shell** (Rust) |
| `apps/desktop/native` | **Helpers** for each system: `macos/` (Swift), `windows/` (Rust) |
| `apps/desktop/ui/overlay` | **Overlay** |
| `apps/desktop/ui/visual` | **Visuals**: the sealed window and the kit its programs draw with |
| `apps/desktop/ui/onboarding` | **Setup** guide |
| `apps/desktop/ui/panel` | **Panel**: command centre and settings |
| `apps/desktop/ui/shared` | Fonts used by all pages |
| `apps/phone` | **Phone** page |
| `agent/` | **Agent** (Node): `src/`, `tests/`, `scripts/` |
| `scripts/` | Setup and build |
| `docs/` | Guides for users, this page, decisions, the handoff, publishing, and the README's pictures |

`src-tauri` keeps its name because the Tauri tools expect it. Until December 2026 everything lived in `app/`: the agent was called `sidecar` and the overlay `jarvis`. Comments may still say "sidecar" for the agent.

Inside `agent/src`, `sidekick.mjs` is the program itself and `agentrun.mjs` runs one background agent. The rest is sorted by job: `core` (tools, replies, persona), `models` (providers), `voice`, `screen`, `memory`, `planner` (jobs, reminders), `agents`, `skills`, `safety` (rules, keychain), `connections` (MCP), `platform` (Mac, Windows and Linux differences) and `phone`. `agent/tests` has the same folders, plus `ui/` for the web pages and `e2e/`.

**Shell (`apps/desktop/src-tauri`).** The Rust program that owns the windows, the global keys and the menu bar icon. `build.rs` compiles the small Swift helpers in `native/macos`: `hands/` (finds real buttons through macOS accessibility and clicks) and `voice/` (microphone and speech). `native/windows` and the Linux code are Eric's and are not built here.

**Agent (`agent/`).** A Node program started by the shell. It runs the conversation (`sidekick.mjs`), Live calls (`live.mjs`), the voices (`speaker.mjs`), the tools (`tools.mjs`), the safety checks that every risky action must pass (`safety.mjs`), memory, jobs and MCP connections (`mcp.mjs`). Its tests run with `npm test`.

**Overlay (`apps/desktop/ui/overlay`).** Plain browser JavaScript drawn full-screen over the desktop: the orb, the pointing, the drawings and the cards (mind map, flow, timeline, map and so on). The steps of a longer task (`steps.js`) and the background agents (`agent-home.js`) share the top-right corner. The forecast card (`weather-card.js`) is sent by the weather ability, not drawn by the model. It talks only to the shell.

**Visuals (`agent/src/visuals`, `apps/desktop/ui/visual`).** For "how does this work", the AI calls `show_visual` with what to show. `desk.mjs` asks the
AI once more for a small program, and the visual's own window runs it in a sealed frame: no network, no files, no way to the rest of Jarvis
([decision 5](decisions/0005-ai-programs-in-a-sealed-window.md)). The program only says what is in each step; the kit (`ui/visual/kit`) draws it, moves it and
checks that nothing overlaps or is cut off. What's wrong goes back to the AI once; if it's still wrong, Jarvis uses a quick card or words.
`visual.rs` owns the window and closes one that stops answering. `node agent/bench/visuals.mjs` tries ten questions and saves pictures.

**Live cameras (`agent/src/livecams`, `apps/desktop/ui/cams`).** "Show me live footage around the world" calls `world_cameras`. `desk.mjs` picks cameras from the
built-in list (`list.mjs`) and the ones that worked before; for a place with none it asks the operators of cameras what they have live
(`channels.mjs`), searches YouTube, and at last shows the nearest one instead and says so. The window gets more cameras
than it shows, tries them, and tells the agent which play. Each plays in YouTube's own player, in a small page the agent serves on this computer (`player.mjs`).
`cams.rs` owns the window and lets it go nowhere but there. Nothing is drawn over the players, and none is smaller than 200 by 200: YouTube's rules.

**Setup (`apps/desktop/ui/onboarding`).** The first-run guide: asks your name, takes the Gemini key in a window, and demos what JARVIS can do.

**Panel (`apps/desktop/ui/panel`).** The window the icon opens, in the middle of the screen. One window that can be any size from `PANEL_MIN` up (`main.rs`; `PANEL_SIZE` is the first size, the user's own is kept in `Data/panel.json`): a list of pages beside the open one. `room.js` decides whether a page needs its scrollbar, and `tour.js` is the short tour that opens by itself once. Home is the command centre (`command.js`: ask, Classic or a Live call with only the settings that way uses, mode, Private mode, microphone, what's running), "What I can do" lists every ability with words to try (`features.js`: a new ability gets a row there), and `panel.js` draws the rest (what I did, then the settings). `src/panel_place.rs` works out where it goes, and `panel_ask` closes it before a question is sent, so JARVIS sees the screen behind it. It floats on top and stays open until the user closes it (X, Esc or the icon). Two exceptions, both in `main.rs`: `panel_low` puts it behind a page or dialog it opened, and `panel_aside` hides it before the real pointer is used (`core/panelaside.mjs`), since the hands helper doesn't count JARVIS's own windows as in the way of a click. The agent owns every value: it sends the whole state (`panelState()` in `sidekick.mjs`) and gets back one action per change.

**Abilities (`agent/src/skills/builtin/`).** Weather, calendar, messages, computer settings, computer health, YouTube, flights and work on files. One file each; `skills/builtin.mjs` turns them into tools with the same rules as every other tool. `skills/skills.mjs` is something else: the how-tos the user teaches Jarvis.

**The web (`agent/src/web/`).** Three ways round what refuses a program. `search.mjs` is behind `web_search` and `research`: the free engines, one started after the other without waiting for a dead one, then the user's own Gemini or OpenAI key (`aisearch.mjs`), then news and Wikipedia. With a Claude sign-in `web_search` asks Claude first. `secondtry.mjs` wraps `web_fetch`: a page that refuses or comes back empty is read through Jina Reader, unless its address looks private. What is said in a YouTube video is in `skills/builtin/youtube.mjs`.

**Phone (`apps/phone` + `agent/src/phone/`).** `apps/phone` is the page the phone opens (plain HTML, CSS and JS, no inline scripts): `js/view.js` decides what shows, `js/app.js` draws it, `js/link.js` is the line to the Mac, and `js/demo.js` stands in for the Mac with sample data (`node scripts/phone-preview.mjs`). It draws the orb and the answers with the overlay's `jarvis.js` and `markdown.js`. The agent serves it, only once the user switches it on (Settings → Phone or the setup guide), over HTTPS on the local network (port 8443). It uses the same agent, so the phone shares memory and tools with the desk. The parts, one file each:

| File | Does |
|---|---|
| `phone/control.mjs` | on/off, QR code, linked phones; what the panel and the guide show (`phone.state()`) |
| `phone/server.mjs` | HTTPS + WebSocket server, long-poll fallback, screen frames only while a phone is watching |
| `phone/chats.mjs` | past chats from the saved sessions: what was said, without what the app added for the AI |
| `phone/film.mjs` | the live screen as video: `jarvis-hands stream` (`hands/stream.swift`, H.264 from the Mac's video chip) kept open while a phone looks. The page plays it in `js/film.js` |
| `phone/viewers.mjs` | which phones get the video, and its pace: a phone tells which picture it has shown, and at most three are on their way. The log says how it went (`phone_video`: `ms` is the usual delay from the Mac's screen to the phone's and back, `slow` the worst 5%) |
| `phone/eye.mjs` | the live screen in separate pictures, for a phone or a Mac that can't do video: `jarvis-hands watch cards`, or a screenshot at a time |
| `phone/touches.mjs` | a tap on one of Jarvis's own cards: the overlay's page (`overlay/touch.js`) says whether one is there and does it |
| `phone/hand.mjs` | working the Mac by hand from the phone: `checkPhoneAction`, then a plan with `hand: true` for the hands helper, one at a time |
| `phone/pairing.mjs` | 8-letter codes (5 minutes, 10 wrong tries), device tokens kept only as SHA-256 hashes |
| `phone/cert.mjs` | the self-signed certificate (openssl) for the Mac's `.local` name and address, in `~/Jarvis/Data/phone/` |
| `phone/lan.mjs` | picks the Wi-Fi address (skips VPN and virtual adapters) and reads the Mac's `.local` name |
| `phone/starter.mjs`, `phonestarter.mjs` | opens Jarvis for a linked phone while it is closed: a small program of its own on the same port. macOS keeps it running (`launchd/*.plist`, registered by `phone_starter` in `main.rs`) only while the phone remote is on. It writes nothing, and lets go of the port when Jarvis asks |
| `phone/findchats.mjs` | finds past chats by any words said in them; the phone only gets the line that was found |
| `phone/listen.mjs` | opens the port on IPv4 and IPv6 (the `.local` name leads to both) and hangs up on anyone who isn't on the home network. The log says how far a phone got: `phone_reach`, `phone_trusts` or `phone_refused`, `phone_join` |
| `phone/files.mjs` | the page's files, served by both |
| `phone/awake.mjs` | `caffeinate` while a phone is connected |
| `phone/voiceroute.mjs` | sends the voice of an answer to the phone that asked instead of to the overlay |
| `phone/files-in.mjs` | photos (to the AI, not kept) and files (to `~/Jarvis/Files/From phone`, new names only, marked as from outside) |
| `phone/feed.mjs` | turns the agent's messages into the phone's chat feed |
| `phone/transcribe.mjs`, `phone/devicespeech.mjs` | phone voice notes to text: speech recognition on this Mac; when it can't, Gemini, else OpenAI. The log says who did it and how long it took (`phone_words`) |
| `core/earlystep.mjs` | Reads a plan for `act_in_app` while the model still writes it, and says when its first step can start |
| `core/instant.mjs`, `core/instantrun.mjs` | "scroll down" and the like, done without a model. The first reads the words, the second runs them through the normal tools |
| `core/macros.mjs`, `core/macrorun.mjs`, `core/macrodesk.mjs` | macros: what is kept of a task, replaying it, and the offer plus the `macro` tool |
| `connections/mcpserver.mjs`, `connections/mcpbridge.mjs`, `connections/outside.mjs` | other AI apps using Jarvis: the protocol, `jarvis mcp`, and the running app's end |
| `voice/realtime.mjs`, `voice/openaivoice.mjs`, `voice/openailive.mjs` | OpenAI's voices and Live calls. `openailive.mjs` makes OpenAI look like Gemini to `live.mjs` |
| `native/macos/voice/turnend.swift` | when a take that was started with a tap is over: how long a pause may be, by the last words. `jarvis-voice --test-turnend` checks it |
| `core/lately.mjs` | what was in front on the screen in the last 10 minutes, in memory only, for the AI |
| `core/stray.mjs` | talk the mic caught after it opened by itself, that wasn't meant for Jarvis: the AI marks it, and nothing is shown |
| `platform/sites.mjs`, `platform/usualapps.mjs` | "open YouTube" without such an app is the website; and the line that tells the AI which browser, email app and other apps this person has |
| `platform/macapps.mjs` | the Mac app meant by part of its name ("Outlook"), when macOS doesn't know it |
| `native/macos/hands/press.swift` | presses a thing once and never twice; in Drive with the real pointer, which glides there in view |
| `native/macos/hands/drag.swift` | dragging inside one window with the real pointer, and taking it back when the user takes the mouse or presses Stop |
| `native/macos/hands/opens.swift` | whether a double click, the menu of a right click or a drop in the Finder would start a program: refused, or asked when it can't be told |
| `native/macos/hands/changed.swift`, `core/donecheck.mjs` | whether the last press changed anything, and what follows when it didn't: a note for the AI, a line for the user, a refused `finish` |
| `agents/handover.mjs` | who does what in a Live call: after two steps in an app `act_in_app` stops and the rest goes to an operator agent, when that is another AI than the call's (else the call does it all); what that agent is told about the call; the line on Home |
| `voice/sharedtalk.mjs` | what Live calls and the chat know of each other: a call's summary (from the pass that runs after it) and the latest of today's chat. Kept on the session, put into the prompt's memory section |
| `voice/livewatch.mjs` | when a Live call gets a new picture of the screen: none while Jarvis talks, unless a tool is running. The pictures come from `jarvis-hands watch`: one question a line, one answer a line |
| `screen/camera.mjs`, `native/macos/hands/camera.swift` | `look_through_camera`: one look when they ask, or in a Live call until they say stop. The first holds the rules for the AI, the second the camera (`jarvis-hands camera`, `camera-watch`) |
| `voice/geminiduplex.mjs`, `voice/stopwords.mjs` | "Listen while I talk": Google's full-duplex voice made to look like an ordinary Gemini call, with that call as the way back. The second knows a spoken "stop" |
| `core/limits.mjs`, `core/outage.mjs` | an AI that can't answer. The first picks the next model (backups); the second only tells the user it is out of credit or usage, until it works again |
| `core/firstlook.mjs` | the welcome page's demo: reads an instant command and says what it would do |
| `voice/macvoice.mjs`, `voice/winvoice.mjs` | the Mac's own voice (`say`), and Windows' (`jarvis-voice --say`), which takes its place in the settings |
| `platform/replacefile.mjs`, `platform/winfolders.mjs` | Windows: replacing a file another program has open, and where OneDrive keeps the Desktop and Documents |
| `core/turnclock.mjs` | where a request's time went (pictures, tools, the AI), for the `timing` lines |
| `bench/everyday.mjs` | 25 everyday requests to a real AI, scored, with tools that only pretend; `--old=` puts an older copy beside it |
| `bench/coding.mjs` | eight small Python tasks to a real AI through Jarvis's own instructions; the code is run in a sealed box and counted as right, wrong or broken |
| `models/geminisees.mjs`, `models/geminipace.mjs` | what Gemini is sent in Classic and background tasks: the pictures its tools took, which the library leaves out, and less of the conversation after a limit per minute |
| `screen/drawloose.mjs`, `core/badargs.mjs` | drawings an AI got nearly right are put right; anything else it can't have meant is said back in a line, and logged as `tool_refused` |
| `hands/layout.swift`, `hands/paste.swift` | code is pasted, never typed, and only counts as in when its lines and indentation are right |
| `bench/speed.mjs` | how fast Jarvis was, from the `timing` lines in its log |
| `bench/accuracy.mjs` | how often an action in an app failed, and why, from the same log |
| `src/practice/` | "Test clicking and typing" in General, Help: eleven exercises on a page this Mac serves to itself. The page says what it really received. No AI is asked |
| `phone/quick.mjs` | the quick buttons (play/pause, volume, mute, lock) |

Every phone action is checked by `checkPhoneAction` in `safety.mjs`; a tap also goes through the hands helper's `HANDS_OFF` list. Masked asks (keys) never reach a phone.

**From before phase 7.** The abilities were Python programs by another author, run as a connection called `mark-skills`. They were rewritten, not translated ([decision 4](decisions/0004-skills-in-node.md)). `forgetOldSkills` in `mcp.mjs` takes the old entry out of the user's list.

**Length of a reply (`agent/src/core/replylength.mjs`).** The only place that says how long an answer is, by kind of request: a quick fact, a summary, an explanation, "tell me more". The bubble, the voice, Live calls and what tools return point to it, and give no limit of their own.

**Persona (`agent/src/core/persona.mjs`).** The JARVIS look's manner (calm, dry, British) and how it addresses you (Sir, Ma'am or your name, picked in the guide or Settings → Appearance). The voice is Gemini's Charon (`GEMINI_LOOK_VOICES` in `gemini.mjs`) with a British-accent style prompt, not a copy of the film voice.

**Scripts.** `scripts/setup.sh` does the one-time install; `scripts/build.sh` builds the app (`scripts/build.sh dev` for a quick debug build); `scripts/check.sh` runs every check and test; `scripts/check-paths.sh` fails if an old folder path creeps back; `scripts/icons.mjs` draws every icon (app, menu bar, Windows, Linux, phone): change the drawing there, never the pictures; `scripts/local-identity.sh` makes the certificate that keeps macOS permissions across rebuilds (`build.sh` runs it).

## Modes, questions and stopping

| Mode | Acting in apps | Files, commands, links | Where it's decided |
|---|---|---|---|
| Guide | refused | refused | `modes.mjs`, and the helper |
| Dry run | finds each place and numbers it on screen | refused, saying what it would have done | same |
| Background (default) | without the pointer; asks before a step that needs it | "Allow file edits and commands" and `safety.mjs` | same |
| Drive | real pointer; pauses while the user moves the mouse or types | same as Background | same |

A plan (`act_in_app`) can stop halfway. The helper answers `{ok:false, needs, at, done}`: `needs:'yes'` before something
that sends, deletes, pays, quits, closes or types a password or card number, `needs:'drive'` before a step that needs the pointer. `actplan.mjs` asks
the user and sends the remaining steps with `borrow`, or with `said`: exactly which buttons and fields the user said yes
to. If the helper finds another one, it stops again. The model can't set either itself.

An action counts as done only when the helper can see that it is (all in `native/macos/hands`): typed text has to be in the field in full (`typed.swift`), of two buttons that fit
equally well none is clicked (`labels.swift`), and `click_text` doesn't press a button behind a popup (`missing.swift`). When a plan stops halfway, the AI is told which steps already ran (`core/ranalready.mjs`).

Pages take time. `open` asks the helper (`page-ready`, in `loaded.swift`) and answers once the page has loaded, after 8 seconds at most. The step `wait_for` waits until given words
show. Instant commands never wait for a page. All of this is macOS only; on Windows `wait_for` is a plain wait.

The helper also says `where` it stopped: the app, the website, the words of a dialog. `safety/standingyes.mjs` decides from that
whether a question is needed at all: with "Skip Allow prompts" on, not for the pointer, closing, or a delete that can be undone;
and not where the user pressed "Always allow here" (`alwaysAllow` in the settings, per kind, app and website). Paying,
passwords, cards, quitting and permanent deletes are always asked.

Questions wait 45 seconds (`asks.mjs`), and no answer means no. A background agent's question waits in the corner without
a time limit, because the user may be away.

Esc twice within a second is seen by the shell (`esc2.rs`, in the cursor loop, so other apps keep their Esc) and sent as
`stop_all`. `stopEverything()` in `sidekick.mjs` ends the turn, what is queued, the hands helper, running commands with
everything they started (`proctree.mjs`), speech, a Live call, open questions and working agents. The Mac helper lets go of any key or button it holds before it exits.

## Privacy: what may be seen, and by whom

**Pictures.** Only `native/macos/shared/shot.swift` may take one; a test fails if anything else does. It asks `mask.swift`
for the password fields on screen, before and after the picture, and paints them black. The field with the keyboard fails
closed: if it can't be checked (no Accessibility permission, a page that is still loading, too many fields), there is no
picture. The others are searched for within a time limit, so on a very large page one can be missed. When there is no
picture, the answer carries `held` with the reason in plain words, and the agent passes that on instead of trying another way.
Pictures come from ScreenCaptureKit; Apple's `screencapture` tool is the way back, with a time limit, because it hangs when Spotlight does.

**Acting early.** In the chat, on the Mac, the first step of an `act_in_app` plan can run while the model writes the rest: only a click on
words or filling a named field, only the first tool call of a reply, never anything risky or secret, and only in Background and
Drive. The letters come from `claudecode.mjs` or `models/plantap.mjs`; `tools.mjs` sends the step (`startEarly`), and the full call
takes over from step two (`claimEarly`). A step that would need a yes or the pointer does nothing early: the whole plan then runs the
ordinary way. If the plan never comes, the next message tells the model what was done.

**Hidden apps** (General page) use the same code as password managers, below: `JARVIS_HIDE_APPS` for `jarvis-hands`, the `hide` command
for `jarvis-voice` (always before `only`, which lets it take pictures), and a message to agents already running. Their window titles are
left out too. It goes by app, so one website in a browser can't be hidden.

**Password managers.** `shared/vaults.swift` knows them by id and name. The parts of their windows that show are painted black, a picture
of such a window itself is refused, and `handsOff` keeps clicks and keys out of them.

**Live calls** send pictures for as long as they last, through the same `shot.swift`. To tell whether anything changed, the helper compares
tiny grey copies that never leave its memory. `whogets.mjs` says who gets the pictures.

**The camera** (Mac only) is opened in `hands/camera.swift` and nowhere else; a test fails if anything else does. `checkCamera` in `safety.mjs` says whether it may:
the switch on the General page, never in Private mode (the helper refuses too), never from the phone, and a question first when words from outside were
read in the same request. Only the chat and a call have the tool. The picture stays in memory. QR codes aren't read, since they hold links and words.

**Private mode** (Mac only). `config.privateApp` is the one app Jarvis may see and use. Only the panel can change it. The
agent keeps it in its own environment (`JARVIS_ONLY_APP`), so every hands helper and background agent it starts has it; the
voice helper gets it as `only` and takes no pictures until it has. The helper leaves every other window out of its list,
checks what is really on top before it uses the pointer (`offLimits`), and presses no keys that lead out of the app
(`leavesApp`). Switching it ends what is running, and nothing started before the switch is used after it (`privateTurn`).
`safety/privateapp.mjs` refuses the tools that could reach around it: `open`, commands and connections.

**Who gets what.** `safety/whogets.mjs` turns the picked model, voice, Live and phone settings into sentences. The setup
guide shows the full list and the command centre a short version. A new provider or a new way to send something out belongs in there.

**App notes.** `memory/appnotes.mjs` keeps up to 5 notes for each of 10 apps. The model gets them with a look at that app.
They are the user's wishes, never permission: no safety check reads them. When the model wants to save one, the user sees
the exact words first, because a page could have suggested it.

## Macros

`tools.mjs` reports every `act_in_app` and `open` that worked (`onDid`). `macros.mjs` turns a finished request into calls made
of names: words on a button, a field's name, and which words of the request went into it. Whatever can't be kept that way
ends the macro there, and the AI does the rest. Anything that reads like a secret, or a password field in any step, makes the
whole task unfit: the request is stored too, and the password may be in it.

`macrorun.mjs` replays the calls through the same tools, behind the mode and safety checks but without the loop guard (waiting
for a slow page looks like a loop). How it ends matters: a step that isn't there goes to the AI; an error marked `declined` or
`refused` never does, because the AI would look for a way round it. Neither does a mode lowered on the way.

## Other AI apps

```
Claude Code --stdio--> jarvis mcp (mcp.rs, mcpbridge.mjs) --socket + token--> outside.mjs --> an operator agent
```

Off by default; only the panel switches it on. The socket is `~/Jarvis/Data/mcp.sock` (a named pipe on Windows), the token is
in the keychain and new each time it is switched on. Each app is asked about once per start of Jarvis. Its name is only what it
calls itself, and any program running as the user could start `jarvis mcp`, so the question is the real gate.

A task runs with `outside` set in `agents.mjs`: no file tools or commands, `open` takes only apps and web pages, "Skip Allow
prompts" doesn't count, and nothing of the user's conversation goes in. Its result goes back to the app; the user's chat only
learns which app has a task and its state, never words that app wrote. Its questions are answered on its row, not through the
model. It does work in apps, so it can read whatever an app shows, a document in Finder's preview included.

Questions about apps come one at a time. Esc twice ends their tasks and each app has to be allowed again; a cancelled
`run_task` stops its task. A call answers within 50 seconds, the question included, because clients give up after about a minute.

## Where to add a skill

Add a file to `agent/src/skills/builtin/` and list it in `index.mjs` there. It exports one `skill`: a name, a description for
the model, its arguments, and `execute(args, env)`. Everything from outside (web, commands, apps, files) comes from `env`, which
already holds the safety checks, so a test can hand it stand-ins.

`risk` decides the rest: `read` works in every mode, `change` only in Background and Drive, `danger` asks the user every time.
Something that sends, deletes or pays is `danger`, or calls `env.confirm` itself when the question needs facts it has to look
up first (`calendar.mjs`). If it sends data to a new company, add that to `safety/whogets.mjs`.

A tool that needs the screen or the overlay goes in `agent/src/core/tools.mjs` instead.

## Where data lives

Keys: the macOS keychain. Everything else (memory, settings, phone certificate and pairings): `~/Jarvis/Data`. Nothing secret belongs in this folder.
