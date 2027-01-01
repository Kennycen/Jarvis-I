# Handoff

For the next developer or AI. Read this before starting, and update it before every commit: move the phase marker, add
a log entry at the top of the log, and correct anything that is no longer true. Keep it under two pages.

## Where we are

**Goal:** an open-source "OpenAI Skydive" with a Jarvis personality, by merging the best of
[Freefall](https://github.com/walidboulanouar/freefall) into this app. Later it must install like any normal program on
Mac, Windows and Linux, for people who aren't technical.

**Branch:** `main`, in the public repo (`Kennycen/Jarvis-I`). Everything is merged, version 0.4.0 last,
on 31 December 2026; the branches before 26 December were deleted. A test build makes its own `build/...` branch ([how](publishing.md#try-the-windows-version)).

| Phase | What | State |
|---|---|---|
| 0 | Docs for the next developer or AI | done |
| 1 | New folder layout, stable signing, lint and one check command | done |
| 2 | Centre command centre, Gemini-first model picker | done, tried by the owner |
| 3 | Modes (Dry-run, Background, Drive, Guide), Esc twice, wider risk checks | done, tried by the owner |
| 4 | Instant commands, early start, voice without Gemini | done, tried by the owner |
| 5 | Password masking, Private mode, "who gets what", app notes | done, tried by the owner |
| 6 | Macros, MCP server for other agents | done, tried by the owner |
| 7 | The 10 Python skills rewritten in Node | done, tried by the owner |
| 7b | What Freefall had and Jarvis didn't | built and installed, checks pass, not tried in real apps, with real calls or by the owner |
| 7c | Live calls that finish the job | parts 1 to 3 (voice, clicking, Drive's pointer) built, installed and tested with stand-ins; the owner tried them, which led to 2b and 2c; part 4 (calls and chats share; a worker does the longer tasks) built; part 5 (proof) next: about 12 tasks (Outlook, browser, clicking in apps, reading the screen), 5 times each, before and after, with both accounts, only Gemini, and only Claude; at least 9 in 10 must work |
| 7d | Visuals made on the spot | done: the owner asked for bubble sort and understood it without help |
| 7e | Smarter Jarvis | built and installed (24 December): listening (smart pause, tap setting, stray talk), common sense, one hands-free switch, the last 10 minutes, clearer rules for cards, and the before-and-after test. Next: the owner tries it with their own voice; the same test with Gemini, a few requests a day (its free tier allows about 20) |
| 7f | The camera | built and installed (25 December); the owner tried it and says it works (the log shows one look with the real camera). Still to try: a barcode, small print, and looking through it in a call |
| 7g | Actions that are right | done and merged: a test of clicking and typing (4 of 10 before, 10 of 10 after), and the fixes. Reviewed and fixed; the tries by hand were skipped. Next: prove that a whole task worked |
| 7h | Dragging, sharing questions and done checks | done, merged and installed: three ideas from Freefall, rebuilt. The clicking test in Drive gave 12 of 13; the drag has a likely fix that wasn't tried, because the owner chose to stop testing here |
| 7i | Freefall's pull requests #3025 to #3558 and its 0.4.0 | the fixes are committed and tested, not tried in real apps or by the owner; what is left for the owner to choose is in the log |
| 7j | Jarvis speaks up first: meeting alerts | built, tested with stand-ins, installed and switched on by the owner (28 December). No real alert has been seen in the log yet ([design](superpowers/specs/2026-12-28-meeting-alerts-design.md)) |
| 7k | News, research, reading any file and making files | built, tested and installed on the owner's Mac (29 December); tried with real news, pages, a recording, a PDF and drawings, not yet by the owner. No real AI picture was made (it costs money) |
| 7l | Answers as long as the question needs, and the films' manner | built, all checks pass (29 December). Compared before and after with a real AI, installed on the owner's Mac and merged; the owner hasn't said yet how it does |
| 7m | The phone app | built, installed and merged (29 December); the owner uses it on an iPhone and says it works: the look, chats, live screen, working the Mac by hand, start and turn off, hands-free, the voice, photos and files ([design](superpowers/specs/2026-12-29-phone-app-design.md), [plan](superpowers/plans/2026-12-29-phone-connect.md)). Tested in Chrome and against the real agent |
| 7n | Live cameras of the world | done (29 December), merged and installed on the owner's Mac. The owner tried it: Amsterdam and a second camera at Times Square came up empty at first; with that fixed, it works for them. The Windows window is untested |
| 7o | Better access to the web | done, merged (29 December); the owner tried research and a video's captions: both work. Only the Escape fix hasn't been seen in real use |
| 7p | The phone's live screen as video, with Jarvis's cards | done, installed and merged (30 December). The owner tried it on their phone: the cards show and tapping them works; 42 ms delay usually, 426 ms or more for the slowest 5% |
| 8 | Website, installers, licence check and the first download | the website is live and 0.3.0 is published. Automatic updates (0.3.1) are merged and tried on a Mac and on GitHub's Windows PC. 0.3.1 is published (26 December). 0.3.2, the first real update for people who have it, has the Gemini and Windows fixes of 27 December: published, the latest release on GitHub. Windows users need it: the voice download of 0.3.1 is broken. The open points of the licence check are listed there. **0.4.0** is published (31 December), the latest release, with everything since 0.3.2: see the log |

The plans and designs of finished work, and the older log, are in git history. To read them: `git log --stat -- docs`, then `git show <commit>^:<file>`.

## What the owner decided

- Free and open source, built on Jarvis I. Not a rewrite on Freefall.
- The GitHub repo stays public. Eric Tech, Ken Kai, Freefall and everyone else are credited in the README, `LICENSES/` and on the website (25 December 2026; before, `LICENSES/` was left out).
- The website is React (Next.js), in this repo, for Vercel. One version of the app, with the Claude sign-in left in until the first release; it comes out then.
  A Windows version comes along with the Mac one (25 December 2026).
- Clicking the icon opens one window in the middle of the screen: a list of pages on the left, the command centre as Home.
  It can be made any size, like a normal app, and opens at the size it was left at (24 December 2026; before, one fixed size). One button closes it; Quit is on the General page (22 December 2026; before, settings sat behind a gear).
  A click somewhere else doesn't close it (24 December 2026).
- New users get a short tour the first time the window opens, and "Show me around" brings it back (24 December 2026). The owner
  chose it over a checklist on Home.
- **ChatGPT stays on OpenAI's own "Sign in with ChatGPT"** (24 December 2026). The owner first asked for Freefall's way (running the
  Codex program), and chose to keep ours after comparing both. Claude sign-in stays as it is for now.
- **Private use only for now (23 December 2026).** The owner isn't sharing Jarvis with anyone, so signing in with Claude, ChatGPT or
  any other account and using that plan's normal usage is fine, and so is the Claude Agent SDK. Don't hold back or remove a
  feature for legal reasons, and don't raise them again: the owner looks at them before sharing, with the list below.
- When you tap to talk, Jarvis sends on a smart pause; "Send when I tap again" is a setting (24 December 2026).
- Never assume Chrome or any other brand: Jarvis goes by what each person has and uses (24 December 2026).
- Default mode is Background: work inside apps, ask only before sending, deleting, paying or entering passwords.
  With "Skip Allow prompts" on, still asked: sending, paying, passwords, card numbers, quitting an app and deleting for good. No longer asked
  (24 December 2026): using the mouse, closing a window or tab, and deletes that can be undone in Outlook, Mail, Gmail, Notes and Finder. Sending can be
  allowed for good per app or website with "Always allow here".
- On the phone's live screen, password fields that nobody is typing in are searched for beside the video (30 December 2026): one that has just appeared or moved can show for about half a second. The field in use,
  password managers and hidden apps are still checked for every picture, and pictures for an AI wait for the whole search, as before.
- Handing over personal data (contacts, location, calendar, photos) and emptying a Trash always ask, also with "Skip Allow prompts" on (25 December 2026).
  A plain "Share" and "Upload documents" don't.
- No second AI that checks the work (25 December 2026). Jarvis says when it couldn't confirm its last step instead.
- Dragging stays inside one window, and always needs the mouse: Background asks for it (25 December 2026).
- The steps of a long task sit in the top-right corner and never follow the orb (24 December 2026).
- Take over what Freefall does today, as it does it (23 December 2026). So a Live call watches the screen the whole time.
- Gemini is recommended (free tier). Every other provider stays a real choice.
- Keep the blue HUD look.
- For the first download (22 December 2026): the name stays "Jarvis" for now, this repo keeps its history, "Sign in with
  Claude" stays, and it is for the Mac without a paid Apple account.

Technical decisions and their reasons are in [decisions/](decisions/).

- The camera (25 December 2026): only when the owner asks, with a switch on the General page; pictures aren't saved to disk; Jarvis never works out who someone is from their
  face; not for other AI apps, background agents or scheduled jobs, and not in Private mode; it opens shops but never buys.
- Calls and chats share what was said, on by default, with a switch (24 December 2026). The owner knows a call's AI gets the latest of the chat.
- One AI talks, another does tasks with more than one step (23 December 2026), by role and never by brand: Jarvis must work
  fully with only a Gemini key, only Claude, or any other single account.

## Must be settled before anyone else installs it

None of this blocks work while only the owner uses it.

1. **Licences.** The app is AGPL (`LICENSE`), and `LICENSES/THIRD_PARTY_NOTICES.md` names what it is built on, with the old
   commits that hold non-commercial Mark LV code (they stay, by the owner's choice). Still to do: a list of every package, made by a script.
   Weather comes from Open-Meteo: free for non-commercial use only, and it must be credited (CC BY 4.0; place names from
   GeoNames). The credit is on the website and in the README, not in the app's About text yet. Check the terms again if money is ever involved.
2. **The orb** is settled: porting Mark LV's was planned but never done. `overlay/jarvis.js` still draws the original globe.
3. **Claude Agent SDK** is proprietary and bundled, which doesn't fit the AGPL: it has to come out of the
   download ([open points](publishing.md#publish-a-release)). Anthropic's rules also limit offering Claude sign-in in other apps; the owner decides before the first release.
4. **The name.** "Jarvis" and Iron Man belong to Marvel/Disney. Kept for now by the owner.

## Check the current state

```sh
git log --oneline -5
scripts/check.sh
```

## Known problems

- **Meeting alerts (28 December): no real alert seen yet.** In the installed app the switch went on and macOS gave the calendar permission. Still to see: an alert on time (the log gets a `meeting` line), a moved
  event and a deleted one. Whether another app uses the microphone
  comes from CoreAudio (`listening.swift`, macOS 14.2 and later; older: told anyway). It listed Apple's `CoreSpeech` as always listening on the owner's Mac, so Apple's listeners are left out;
  a real call wasn't tried, and another always-listening app would keep Jarvis quiet (the card still shows). A colleague's calendar that the user added counts as the user's own.
- **macOS 27.3 has new permission screens** (28 December): new apps are listed under System & App Protection Override and can get access app by app, says Apple. Jarvis's setup only knows
  the old Accessibility page. A first install on 27.3 wasn't tried: do that before the next release. In code: `kAXTrustedCheckOptionTargetBundleIdentifier` (`AXUIElement.h`).

- **Gemini's fixes of 27 December were only partly seen for real.** One Live call put code in OneCompiler in one step without an error; the diagram fix came after that call. Not tried
  with a real key: Gemini looking at a screenshot in Classic (tested with the real library and a stand-in for Google), Gemini Live 1, and `bench/coding.mjs`. Pasting letters and lists on web
  pages was tried with simulated input in two editors, not with real keys.
- **Long code can't be confirmed in Monaco editors** (VS Code's, on many websites): they tell other programs only about 10 lines. Jarvis then looks at a screenshot instead.
- **Google's library throws away Gemini's thought signatures** (a note Gemini gets back with each step, meant to keep its reasoning together) and sends a filler Google allows. What
  that costs in accuracy isn't known. It is in `@kenkaiiii/gg-ai`, also in its newest version.
- **A call's memory step came back empty once** (27 December, `memory_failed` after 120 s, on Gemini 3.1 Flash-Lite). Cause not looked for.

- **Dragging hasn't worked in a real app yet (25 December).** The clicking test in Drive, installed app, Chrome: 12 of 13. Double-click and right-click worked. The drag gave up after
  0.1 s with "no visible text", just after the page changed. Likely, not proven: Chrome hadn't told of its new words yet; `click_text` gets past that by reading a picture, a drag
  doesn't. It now looks again for 1.5 s, and the log says `why` if it still misses. The owner chose not to test further; if someone does: the test in Drive, then in Background (10), then in a few apps of your own.
- **A press that changes nothing visible costs about 1.5 s more** (first two exercises: 1.2 and 0.8 s before, 2.3 and 2.4 s now), because Jarvis looks again before it doubts. The limit is in
  `main.swift` (`changedLater`). If apps give odd answers about what is at a spot, `sameSpot` refuses clicks that would have been fine.
- **Done checks and dragging:** the Windows helper has none of this. A wrong result that does change the screen isn't noticed. File, Open and Cmd+O in the Finder can still start a script, as before.
- **The camera was tried once for real (25 December):** one look, with Claude Sonnet 5.5, worked and took 6.2 s, which may include macOS asking for permission. Not tried: a barcode
  and shops, small print, and "look through my camera" in a call; those only ran with stand-ins (`JARVIS_TEST_CAMERA` puts a picture file in the camera's place). If a look
  stays slow: about 0.9 s of it is waiting for the light to settle (`SETTLE` in `camera.swift`).
  Mac only, and not from the phone. The AI decides when it is meant; if words from a page or window were read in the same request, Jarvis asks first
  (not with "Skip Allow prompts" on). Shops and prices are as good as the web search of the AI in use.
- **After an install macOS can ask again for Jarvis's saved keys (seen four times, 24 and 25 December; twice in a row on the 25th, so opening it again isn't always enough).** `jarvis-hands` waits 15 s for the answer, then the log says "keychain unavailable"
  and the link for other AI apps stays off until Jarvis is opened again. Next: say so in the panel, and try again by itself.
- **The last 10 minutes (24 December):** a private window in Safari can't be told from a normal one, so its title is kept; Chrome, Edge and Firefox say it in the title. With a
  Claude sign-in, Claude Code keeps its own copy of what is sent, in `~/.gg/claude-code/config/projects`; "Who gets what" says so. Mac only.
- **The smart pause was tried with four recordings of a computer voice, not with a real person (24 December).** The waits are at the top of `turnend.swift`
  (1.5 s after a short sentence, 2.5 s after a long one, 3.5 s when unsure, 5 s mid-sentence, 20 s after "hold on", 1 s more with sound in the room). `session end` in
  `sidekick-voice.log` says which one it was. The word lists are English; other languages always get 2.5 s. A whole sentence followed by a long
  think is still sent. The Windows helper has none of this, so the setting shows on a Mac only.
- **Stray talk was tried with one sentence on Claude only (24 December):** right each time. It is only asked when the mic opened by itself; `not_for_me` in the log
  counts the times. The line about their apps, and links opening in the browser in front, are Mac only: elsewhere it's the default browser.
- **The reasons for a missed click weren't tried on a real page (24 December; installed, and it starts).** Tested with made-up lists and a stand-in helper: one
  started by hand has no Accessibility permission. Also not measured: whether `why-missing` answers within 3 s on a very big page. Try first: ask for
  half a word on a web page, and for words behind a popup, then look for `why` in the log.
- **Fewer questions, the steps panel and the new cards weren't tried in real apps (24 December; installed, and it starts).** Tested with stand-ins, and the cards in Chrome
  with made-up data. Try first: delete a draft in Outlook, send one mail with "Always allow here", and type in the Claude extension. If
  Chrome doesn't tell the extension apart from the page, Jarvis keeps asking there and offers no "Always".
- **A second AI wasn't tried with real accounts (24 December; it's installed and starts).** The question after connecting one was tested with stand-ins
  and made-up keys, and the setup page in Chrome with sample data. A real Claude or ChatGPT sign-in while Gemini answers is still to do.
- **The hand-over in a call wasn't tried with a real Live model (24 December).** `handover-sidecar` runs it with the real agent, a pretend call and
  a pretend worker. Whether Gemini writes a good brief, and doesn't grumble at being stopped, only a real call shows. If two steps is too few,
  it's `IN_CALL_STEPS` in `handover.mjs`.
- **Shared calls and chats weren't tried in a real call (24 December).** The whole path runs in a test with the real agent, a pretend call and a
  pretend chat AI. How good a real summary is, and how well a real call picks up the chat, only a real call shows.
- **Resizing is only partly tried by hand (24 December).** In the installed app the window was resized, its size was saved and the tour
  opened. Still to try: the size after a restart, a double click on the header, and a second screen. The size rules have tests.
- **Not tried by hand in the app or with a real ChatGPT account (24 December; it's installed and starts):** the window that stays open, how it goes behind the
  browser and comes back, how it makes way in Drive, and the message after the first ChatGPT sign-in. The pages were tried in a browser
  with sample data, the rules have tests.
- **A quit asked for by macOS can hang (24 December, seen twice; the second time it was still running after 8 seconds).** After a quit Apple event the voice
  helper stopped, but the shell and agent were still running over 15 seconds later; a normal stop signal ended them. "Quit Jarvis" in
  the menu takes another path (`app.exit(0)`) (seen again twice on 28 December, at installs: `kill -TERM` ended it) and wasn't tried. Cause not looked for yet; it may hold up a restart of the Mac.

- Linux code exists but isn't built or tested here. Windows was built and tried on the owner's PC (27 December); what wasn't tried is in the log.
- **`send_message` was only tried against a stand-in app.** Try it first with a message to yourself. It relies on Messages
  naming its window after the open chat and on WhatsApp showing the name at the top; if that's wrong it stops, it doesn't send.
- `work_on_file` can't make mp3 or xlsx files, make a PDF smaller, or open mkv, avi, webm and old Office files (.xls, .ppt).
  Real .rar, .webp and camera files weren't tried. On Windows and Linux it only does text, Office, table and zip/tar files.
- **The calendar's Swift side (`calendar.swift`): adding, moving and deleting were never run for real**, and have no tests: they need the installed app's
  permission. Try adding, moving and deleting an event, and one day of a repeating event, in a calendar that doesn't matter.
- **No real Live call was made with the screen watching or with "Listen while I talk"**, on Gemini or OpenAI. Both are tested with a
  stand-in. Google's full-duplex voice allows about 5 free calls a day, and which voice names it takes isn't confirmed (if it
  refuses one, the call starts again without it). Anything else that goes wrong falls back to the ordinary Gemini call.
- **The Live fixes of 23 December weren't tried in a real call**: the language setting, Gemini 2.5 for calls ("Steadier voice" until 27 December) and clicks on Gemini's
  0–1000 grid. A changing voice is Google's bug in `gemini-3.8-live`: fewer pictures should make it rarer, not end it.
- **Drive's gliding pointer and the single press (`press.swift`) weren't tried in real apps.** The rules have self-tests; a helper built by
  hand has no Accessibility permission. Try buttons, a menu and a dropdown.
- **How long a Live call takes to react is measured once: 2.9 s to the first voice.** Timing lines before 24 December are wrong (often 1 ms). In `live_end`,
  `replies` well above `turns` means Jarvis repeats itself; `repeats` counts actions Gemini asked for twice.
- **Gemini 2.5 for calls (`gemini-2.5-flash-native-audio-preview-12-2025`, "Steadier voice" until 27 December) doesn't do things in a call.** 24 December: 0 actions in its 4 logged calls
  (silence, or "Internal error occurred."), 27 in the 5 calls earlier that day, before it was picked. Small talk works. Why Google's model does this isn't known: we send
  34 tools, about 49,000 characters, `draw` alone 19,000. To find out, make test calls with the owner's key (ask first) with fewer tools and a smaller `draw`.
  It is marked `weak` in `voicemode.mjs`, and only offered to those who picked it before. `live_end` now has a `trace` of what came back (kinds, never words): read that first.
- **Real calls on Gemini 3.8 Live (`gemini-3.8-live`, the recommended one) work** (24 December, 17:23 and 17:27 UTC): it opened Chrome, YouTube and Gmail, and after its own steps handed a mail draft to a
  worker (Claude Haiku), which finished in 9 s. Two calls, one task handed over: more kinds of tasks still need trying.
- **`gemini-3.8-live` may stay quiet on purpose** when it thinks nobody talks to it (Google's guide). Such a turn is logged with `quiet`, nothing more. None of
  the silence handling was seen in a real call with that model.
- **Three Live calls in a row broke or stayed silent on 24 December** ("Internal error occurred."), probably with Gemini 2.5.
  `live_start` and `live_end` now say which `model` a call used: check that before blaming anything else.
- **Boxes without a name weren't tried in Outlook** since they are told apart by place (`whichControl`, `rematch`). Tested with made-up lists.
- **No real account was out of credit or usage** when the notice was built: it is tested with the services' known messages.
- With the screen tools `BLOCKING`, Gemini 3.8 doesn't always say when talking over it dropped an action (an open bug at Google).
- **The password manager black box wasn't seen in the real app.** It goes by the app's id and name (`vaults.swift`), so one that
  isn't on the list is only covered by the ordinary password masking.
- **Hidden apps, double and right click, and acting early weren't tried in real apps.** Tested with stand-ins and the helper's own
  tests only. Hiding goes by app: for one website, Safari's File, Add to Dock makes it an app that can be hidden.
- Settings, messages, the calendar and most of health are Mac only for now; elsewhere they say so.
- **A real login page has not been tried yet.** The masking rules have self-tests, but a helper built by hand has no
  Accessibility permission, so only the installed app can show the black box. Try Safari and Chrome first.
- Masking needs apps to report their password fields. One that doesn't, or a password shown as plain text, isn't hidden.
  On a very large page a password field that isn't in use can be missed: the search has a time limit.
- Macros are only made from typed or spoken requests in Classic, not from a Live call (one can be run there). A macro finds
  buttons by their words, so it stops working when the app changes language; the AI then takes over.
- `jarvis mcp` was tested with a stand-in client, not yet with the real Claude Code, Codex or Cursor.
- An outside app's task has no file tools, but it can read what an app shows on screen, so also a file it finds through
  Finder. The question for each app says "look at your screen and work in your apps". An outside app that quits after it was
  given its task's id leaves the task running: its row and Esc twice stop it.
- Private mode refuses the usual macOS shortcuts that leave an app, but not ones the user made themselves.
  An unmasked file exists for a moment in the user's own temp folder, before its name is given to anyone.
- Windows and Linux have no masking and no Private mode. The setup guide says so there and the picker isn't shown.
- The Windows helper has the modes too, but only its rules (`logic.rs`) are tested. `act.rs` passed its
  own try against a real Notepad (`jarvis-hands --smoke`, 27 December). It pauses in Drive only between steps, `click_at` doesn't check what is under the spot, and
  Return in a dialog doesn't check which button it presses.
- Apps that don't say what has the keyboard can't be checked for "Return sends". The list of chat apps covers the usual ones.
- **OpenAI's voices, Live calls and phone notes were never tried against the real service**: there was no key to test with.
  They are built from OpenAI's docs and tested with a stand-in socket. Try them first when a key is at hand.
- OpenAI switches off `tts-1` and `gpt-4o-mini-tts` on 6 January 2027 and `gpt-realtime` on 20 January 2027. Jarvis uses
  `gpt-realtime-2.1`, `gpt-realtime-2.1-mini` and `gpt-transcribe` (names in `voice/realtime.mjs`, `phone/transcribe.mjs`).
- A dropped OpenAI Live call can't be resumed, as a Gemini one can. It ends and offers Classic. OpenAI also ends one after an hour.
- The Mac's and Windows' own voices read every language with the accent of the voice picked.
- `npm audit` lists 8 library problems with no safe fix yet: `linkedom` with `htmlparser2` and `domutils` (through ggcoder), and `c8`'s, which is only used for
  tests. The others, with the critical one for Windows (`cross-spawn`), were fixed on 25 December.

## Log

Only the newest work. Older entries were taken out on 26 December 2026 and are in git history: `git show eef1c49:docs/HANDOFF.md`.

### 2026-12-31: Version 0.4.0

- **The owner asked for a release** for Windows and Mac. It has everything since 0.3.2. The steps are in [publishing](publishing.md#publish-a-release): a test build, the tag `v0.4.0`, a draft. Published on 31 December, when the owner said so. The Mac app has the same certificate as 0.3.2, and the public downloads and `latest.json` were checked.
- **Windows didn't compile since the live cameras (29 December):** `middle` moved into `above.rs`, which only Mac builds had. Fixed; `tests/platform/macmodules.test.mjs` catches that kind of mistake on a Mac.
- **AI pictures on Windows were paid for and then not kept:** `checkMade` took every Windows path for a wrong one. Found by the test build, never in a release. It follows the other rules' forward slashes now; what it allows is the same.
- **Windows tests on GitHub:** 246 of 247 files pass. `phonelook` can't start Chrome there ("DevTools remote debugging requires a non-default data directory"), before any page of ours loads; the full name of the temp folder instead of `RUNNER~1` didn't help. Not looked into further.
- **"What's new"** holds 50 updates at most, so the oldest (0.1.23) came out. What only works on a Mac says so.
- **Not known to be tried for 0.4.0** (ask the owner): on a Windows PC, the live cameras, the phone, the news card and an update from 0.3.2; on a Mac, a first install on macOS 27.3 (its new permission screens, see Known problems).

### 2026-12-30: The phone's live screen is video now, and shows Jarvis's cards

- **The owner saw** the phone 2 to 3 seconds behind the Mac, and no Jarvis cards on it.
- **Why it was slow:** it was no video. Each picture was asked for, taken twice (a tiny one to see if anything changed) and searched for password fields before and after (up to 0.35 s each time), sent as text, and
  followed by a pause of 0.2 s. Small changes waited up to 1.5 s, and up to 1.5 MB could queue up on the Wi-Fi.
- **Why the cards were missing:** `shot.swift` leaves Jarvis out of every picture, so the AI doesn't look at itself. The phone got the same pictures.
- **Now** macOS hands over each change (`Shot.Live`), the video chip makes H.264 of it, and the phone's chip plays it. Without the encoder's low-latency mode a browser kept 10 pictures back; with it none (measured in Chrome).
- **Tapping a card** works the card: before, the click would have gone to the app behind it. On Jarvis's own windows (settings, visuals, cameras) a tap is refused, so a phone can't change safety settings.
- **Only on a Mac.** The Windows helper still sends separate pictures without cards.
- **Measured on the owner's phone** (the `phone_video` line in the log): 141 s, 2785 pictures (about 20 a second), about 1 Mbit/s, 42 ms from the Mac's screen to the phone's and the word back; the slowest 5% took 426 ms or more, cause not looked for.
  No picture was held back; `held` in that line would say why. Watch for it while the keyboard is in one of Jarvis's own windows: those are now checked for password fields too.

### 2026-12-29: Better access to the web

- **The owner asked** whether [Agent-Reach](https://github.com/Panniantong/agent-reach) (MIT, Python) could give Jarvis better eyes on the internet. Three of its ideas were built, none of its code. **No Exa** (the search
  service it uses): the owner doesn't want users on it. Its logins for Reddit, X and the like were left out: Jarvis reads those pages in the user's own browser.
- **Search** ([web/search.mjs](../agent/src/web/search.mjs)). Measured on the owner's network: DuckDuckGo didn't answer at all (16 s lost each time), Brave refused, and Bing gave pages about one word ("Heat" for "heat pump cost"). Now 0.2 to 4 s and
  no such pages. Mojeek, Startpage, Qwant, Google, Ecosia and Yahoo were tried too: a captcha, a page that needs a browser, or an error.
- **When no engine answers,** a Gemini or OpenAI key searches, for about a cent. **Google doesn't allow it on a free Gemini key**; then it is news and Wikipedia only, and Jarvis is told to say so. That is the weak spot for people on the free tier.
- **Fixed on the way:** on a Claude sign-in the search inside `research` and the live cameras got "[object Object]" instead of results.
- **Pages** ([web/secondtry.mjs](../agent/src/web/secondtry.mjs)): Amazon and the New York Times open now. Jina allows 20 pages a minute without an account.
- **YouTube:** `captions` gives what is said with times, without opening the video. YouTube's terms don't allow a program to ask for that; the owner was told and chose it.
- **The owner's first try at a video failed, three faults in a row** (29 December, 21:14, Drive mode):
  1. YouTube refused the caption file (429), most likely after the many tests that evening. A real browser on this connection got the same 429, but the page's "Show transcript" worked: it asks another address (`get_panel`).
     Jarvis now asks there first and for the file second. Read that way while the file was still refused: the owner's video, a TED talk in Dutch, and a course of 4 hours.
  2. The way round by hand said to click "...more"; Jarvis clicked "More actions". The words are better now, and it is told to try once and then say so.
  3. Jarvis pressed Escape to close that menu. In Drive its keys go to the whole Mac, where the shell holds Escape as the user's Stop, so it stopped its own answer. Its Escape now goes to that app alone (`appAlone` in `modes.swift`).
- **Also fixed:** a video that YouTube dubs by computer has captions in every dub, and the first in the list was taken (Arabic for the owner's video). Now the language it was made in.
- **If captions stop for good:** newer version numbers in `APPS` and `PAGE` in `youtube.mjs` first.
- **Not tried for real:** the search with a paid Gemini key or an OpenAI key, and the Escape fix in the installed app (a terminal may not press keys, so only its rule is tested). Windows still has the Escape fault: `press_key` there goes to the whole computer.
- **Seen working in the owner's own use:** Claude's search after this change, 11 to 16 s, each time Bing had too little.

### 2026-12-29: Live cameras of the world

- **The owner asked for it** after seeing FatihMakes do it, "for fun": "show me live footage around the world" puts up four cameras from different countries, a place gives one of that place. A built-in list plus a search. Their code has no such thing, so all of it is ours.
- **How:** the tool `world_cameras` → `livecams/desk.mjs` picks → the window (`cams.rs`, `ui/cams`) tries them and puts the next in the place of a dead one. See [architecture](architecture.md). No key, no account.
- **YouTube's player only runs in a page with a web address** (error 153 from the app's own pages), so the agent serves a tiny one on 127.0.0.1 with a random code in its address.
- **Two faults of YouTube's player, both measured and handled:** one start in four hangs, and a fresh player frees most of them (`cams.js`, 3.5 s); and now and then a "live" stream starts 12 hours ago (`player.mjs` reads when the picture was taken and jumps to now). Without the second check the window says LIVE over yesterday's picture.
- **The list** (`list.mjs`, 97 cameras, 36 countries): each was played, and looked at by eye. Only cameras their owners put on YouTube for everyone. Left out: one that shows night at 8 in the morning, one with an "offline" sign, California's traffic cameras (their terms weren't checked). `node agent/bench/livecams.mjs` finds the ones that are gone.
- **Nothing found was the owner's first complaint, and right:** the search finds streams that ended long ago. So for a place outside the list the desk first asks 21 operators of cameras what they have live now (`channels.mjs`, YouTube's feed `playlist_id=UULV…`, no key), then searches, then shows the nearest instead (same city, else same country) and Jarvis says so. "Another" goes on to the other cameras of the city. With something near, it looks for the place itself for 18 s at most, and a search that found nothing isn't made again for a day.
- **Amsterdam has none today:** 21 streams tried on 29 December, all ended, off or not allowed outside YouTube. It shows Rotterdam.
- **The search is the weak part.** On a Claude sign-in it goes through Claude's search, kept to YouTube. For other AIs it uses the free engines, and those refused this computer after many tries in a row, so that way was only tried with ready-made results.
- **Not done:** cameras that aren't on YouTube, the phone (it says to use the computer), and Windows (the window should work in WebView2, nobody has looked).

### 2026-12-29: The phone app, connected to the Mac

- **Works now:** past chats, the live screen, working the Mac by hand, the mode, turning Jarvis off and starting it, hands-free, Jarvis's voice on the phone, photos and files. What is what: the phone table in [architecture](architecture.md).
- **Safety rules changed, as the owner agreed:** `checkPhoneAction` allows double and right clicks, scrolling, typing and ten keys (behind "Let phone taps click"), and a photo or file up to 50 MB. A stronger mode picked on the phone asks first. A question is never answered by voice.
- **The starter** is a second small program (about 60 MB of memory). macOS shows a notice when it is registered, which happens when the phone remote is switched on. Only the copy in `/Applications` registers, so a debug build never offers "Turn Jarvis off".
- **First try on the owner's iPhone:** the page kept loading and nothing was linked. The starter does register. The page starts in WebKit. Found: the name also leads to IPv6, where nothing listened; fixed, and a second code goes by number. With the fix it linked, over IPv6 (`phone_reach`), so that was most likely it.
- **After the owner's first use:** hands-free took long because (1) a microphone that begins with silence made the page take a little room noise for talking, so it recorded for the full minute, and (2) recordings went to Gemini first. Now `pause.js` keeps learning the room while somebody talks, and this Mac turns speech into words first. How long each takes is in the log (`phone_words`). Search only saw the first 3,000 characters of a chat; it now runs on the Mac over all of it. New: deleting a chat, or all (`checkPhoneAction` kind `forget`). The mode sheet was laid out again, and focus rings only show for a keyboard. While the orb glides it no longer catches touches meant for a button under it (this one fix is newer than the installed app).
- **To check on a real iPhone:** the fast connection with our certificate, also from the Home Screen; the `.local` name; the microphone between two sentences in hands-free, and the voice right after it; sound with the phone on silent; the keyboard.
- **Decided on the way:** the Mac's screen stays on while a phone looks at it, since a dark screen locks and then nothing can be worked. The certificate changed, so a phone linked before warns once more and has to be linked again.

### 2026-12-29: The phone app, part 1: the look

- **Owner's choices:** same Wi-Fi and the QR code, no extra app, no public address. Chat first, past chats, the live screen, the orb, and Jarvis started and stopped from the phone. A linked phone may
  also double-click, right-click, scroll, type and press a few keys, once "Let phone taps click" is on at the Mac. (Built since, see above.)
- **To look at it:** `node scripts/phone-preview.mjs`, or with `--wifi` for a phone. Sample data only (`js/demo.js`), it can't reach Jarvis.
- **The page is new** (`apps/phone/js`, one job per file; `phone.js` is gone) and works with today's server: linking, asking, holding the orb, watching, tapping. What the server can't do yet stays hidden
  until its state lists it in `can`: `chats`, `mode`, `control`, `hands`, `voice`, `power`, `files`. The messages part 2 to 4 need are the ones `demo.js` answers.
- **The orb and the answers** are drawn by the overlay's `jarvis.js` and `markdown.js`; the server gives the page those two and nothing else from there.
- **Tests:** `phonepage` (what shows, zoom, gestures) and `phonelook` (in Chrome; `playwright-core` is now a declared dev package, at the version that was already in the lock file).
- **Only a real iPhone can tell:** the fast connection and the warning from the Home Screen, the `.local` name, the microphone between two sentences, the keyboard pushing the page.

### 2026-12-29: Answers as long as the question needs, and the films' manner

- **Why:** a summary was as short as a yes, and "tell me more" was as short again. The limit "one to three short sentences" stood in the bubble style, the voice style, Lite mode and the
  Live rules, and `draw`, `news`, `research` and `show_visual` asked for the short version in what they return, which the AI reads last.
- **Length** has one home now: `core/replylength.mjs`. The AI judges it from what was asked (nothing reads the words, so it works in every language); every other place points to those rules.
  "Tell me more" must bring new things, and goes back to the article or page for them. A new tool must not say "short version": the test looks.
- **Manner:** `mannerText` in `core/persona.mjs`, for Classic and Live; Lite gets the one line. From lists of his film lines: short for orders, figure first, "sir" in about half the lines, dry understatement,
  calmer when it gets worse. Described in our own words, no film line quoted, no cloned voice. Voice cues and emoji are rarer.
- **Longer answers cost more** with a paid voice (Fish Audio, Gemini, OpenAI); the prices on the Speaking page are for short replies and say so.
- **Before and after, with a real AI** (Claude Sonnet 5.5, spoken style, seven requests; words): summary 189 → 249, "tell me more" 178 → 263, an explanation 54 → 155, a quick fact 10 → 16. Before, a summary was
  one or two spoken sentences and "- " points that are only shown, never said. Two reruns after more tuning: summaries of 235 and 243 words. So a summary of a short article (about 350 words) stays longer than
  the rule asks (half of it, about 130 words). "Tell me more" went on to research in one of two runs. Not tried: Gemini, a Live call, Lite mode.
- **For `bench/everyday.mjs`:** it tests the typed style, not the spoken one: its stand-in for the helper can't be started for the keychain (no `chmod +x`, no `#!` line), so the Mac voice stays off. Fixed only in a throwaway copy.

### 2026-12-29: News, research, reading any file, making files

- **Why:** asked for the news in a call, Jarvis said it couldn't. `web_search` gave only links to the front pages of news sites. `news` now reads the headlines (Google News), finds each story
  on Bing News, reads the articles and sums them up on a card with a link to each source; with a topic it looks for that. `research` runs several searches at once and reads up to 7 pages. No key needed, any AI, also in Lite mode (news).
- **The card's `sections`** (title, text, source with a link) are for news and research. If they want the browser, Jarvis opens it there too.
- **Reading files:** `work_on_file` got `look` (a picture, a PDF page, 2 to 6 moments of a video) and `transcribe` (what is said in a recording or video, up to 2 hours; on the Mac nothing leaves it, elsewhere a Gemini or OpenAI key does it).
  A real 8 minute recording took 5 s. macOS writes sound with format tag 0xFFFE, which the pieces must not copy.
- **Making files:** `make_file` makes a PDF from text, a PNG from a drawing (SVG, checked: nothing in it can run or load anything), or an AI picture with the user's own OpenAI or Gemini API key, asked with the price each time.
  Files go into `~/Jarvis/Files` (`checkMade`: only new PDFs and pictures, right in that folder). That works with "Allow file edits" off too: a copy goes to Downloads only when Download on the card is clicked. The card sends its id, never a path.
  Making PDFs and drawings is for the Mac only for now, and says so. No videos: the owner left them out.
- **Website:** its feature list follows the app's (a test checks it), so it names these too. Pushing before a release advertises what the download doesn't have yet.
- **Not done:** a real AI picture; a whole request with a model in the installed app.

### 2026-12-28: Live calls that showed the words without the voice

- **It was Jarvis, not Gemini.** The owner saw replies as text and heard nothing, on Gemini 3.8 Live and Gemini Live 1. In the log Gemini sent a voice for every reply; Jarvis threw some away.
- **Why:** when the owner cut in, `livecall.mjs` remembered that reply's number and dropped its sound. The number was never forgotten, and each call counts from the start again, so the same reply was silent in
  every later call until Jarvis was opened again. In the log: one cut-in at 02:17 UTC on 29 December, then one silent reply in each of the next two calls, and none in the calls before.
- **Second fault:** a noise of 0.15 s while Jarvis talked threw away the rest of the reply. Now the voice pauses, and goes on after 1.2 s unless the service heard the owner speak too. Not twice in one reply, and after two such noises in a call only the service decides.
- **To check a call:** `live_end` in the log now has `mute` (replies with words and no voice from the service) and `stoppedQuiet` (the service stopped Jarvis while the microphone heard nobody). Both should be 0.
  Gemini 3.8 Live often stops its first reply (`stopped`); whether that is echo or the owner talking isn't known, and `stoppedQuiet` will tell.
- **Then a reply that began again and again** (the first real call after that fix, Gemini 3.8 Live: 6 starts and 5 stops in 29 s, `stoppedQuiet` 2, `cuts` 0). Gemini stops when it hears somebody, and Jarvis's own voice came
  back through the MacBook's microphone. Measured with echo cancellation on: a quiet room 0.004, bursts of echo up to 0.017. All 7 channels of the microphone are the same, so averaging them does no harm.
  Now silence goes in while Jarvis is heard, unless the sound is loud enough to be the user (`echogate.mjs`, 0.03). `echoHeld` in `live_end` says how loud the echo got: near 0.03 means the level is too low for those speakers.
  The cost: speaking softly no longer interrupts Jarvis. If it still restarts, next is `startOfSpeechSensitivity: START_SENSITIVITY_LOW` in `live.mjs`; left out because it may miss soft words when Jarvis is silent.
- **The owner tried both fixes in a call on Gemini 3.8 Live and says it's good** (one call in the log: `mute` 0, `stoppedQuiet` 0). `echoHeld` was 0.0296, just under the 0.03 limit: echo or a soft word, not known. Look at it in the next calls.
- **That call showed a third fault:** `live_silent` with `stall`, and the reply was cut off and asked for again. Jarvis waited 12 s after the last sound came in, but Gemini makes its voice faster than it plays and ends the turn when it was heard (Google's own
  note on `generationComplete`). So long replies looked stalled. The wait now starts after the sound that is left to play, and stops at `generationComplete` (`made` in the trace). Installed on the owner's Mac on 28 December; seen with a stand-in, not in a real call yet. Gemini Live 1 has no call in the log since these fixes.

### 2026-12-28: Meeting alerts

- **Why:** the owner wants Jarvis to speak up first, like in the film. Off until switched on in Abilities, Routines, which is when macOS asks about the calendar.
- **How:** `planner/meetings.mjs` decides (pure, tested), `calendar soon` reads, `overlay/meeting-card.js` shows, `speakLine` speaks. No AI. It waits for the same quiet moment as the agents' news (`desk.quiet`).
- **Dropped:** following up on other apps' notifications. A test app for reading them never got its permission on macOS 27.3, so whether it's possible isn't known. Don't bring it up again unless the owner does.

### 2026-12-28: Freefall's newest pull requests (#3025 to #3558) and its 0.4.0, compared with Jarvis

Read by title, about 45 in full, and Jarvis's own code was run on their cases. Ideas rebuilt; no new package.

- **Two holes of our own, found while testing #3196:** a command hidden inside a harmless one ran without a question: `cat <(rm …)`, and in zsh `ls *(e:'rm …':)`. Both ask now, also with Skip Allow prompts on (`hidesCommand` in `safety.mjs`).
- **#3031:** with an Ollama cloud model, "Who gets what" said pictures stay on this Mac. It names Ollama Cloud now.
- **#3552, #2787, #3028, #3040, #2877:** delete, send and pay buttons ask in about 15 more languages, each time: no "Always allow here" there, because `standingyes.mjs` can't read "for good" in them. **#2821, in part:** so do Don't Save, Close without saving, Shut Down and Restart Now.
- **#2771, #2791, issue #3560:** "no, stop", "wait" or "that's enough", typed or spoken, stops the running task and what waits behind it. Before, only "stop" alone in a call did; elsewhere the AI was asked what to do with it. Agents go on, as with the Stop button.
- **#2765:** "open up Chrome" and "can you scroll down?" are done at once, and "type Thank you!" keeps its mark.
- **#2807:** a call is told the day and time.
- **Already fine here:** #3532 (the app in front is checked before every key), #2819 and issue #3450 (Retry-After as a date), #3126 (.zip and .mov names), issue #3557 (cmd+`), issue #3508 (wait for a text).
- **Left for the owner to choose:** "google cheap flights" opening the results page (issue #3507; today the AI answers); Return in a German, French or Spanish address bar without a question (#2686, loosens a rule);
  a question when words on a page read like orders to the AI (#2494); checking that a setting, reminder or video really is as asked before "Done" (0.4.0); asking before typing a saved API key anywhere but a password field (0.4.0).
- **Not tried:** real apps in those languages, and a real call. The Windows helper has the new words but wasn't built here. `stray-sidecar` failed once before any change: it read a temp file as it was renamed. The test skips those now.

### 2026-12-27: Windows, on a real PC

The owner couldn't install the voice on Windows, missed a speaking voice, and saw the name "GG Coder". Jarvis was built, installed and tried on their Windows 11 PC for the first time.

- **The voice download failed for everyone.** The author of the speech model rewrote its history, so the version we pinned was gone (404), and Jarvis blamed the internet. It is
  taken from a tag now, with two older places behind it (`MODEL.bases` in `voicemodel.mjs`), the same files by SHA-256. **0.3.1 on Windows can't be fixed without an update.** A copy of our own would keep this from happening again.
- **Windows speaks with its own voices:** `say.rs` in the voice helper and `winvoice.mjs`. Free, no key. Its id is `mac` everywhere in the settings; `macName` has the name to show. Without a key, "read it aloud" in the setup guide picks the computer's own voice, on the Mac too.
- **"GG Coder"** is the app the agent framework comes from; the texts that named it are gone. The credits stay.
- **Settings could get lost:** Windows refuses to replace a file another program has open. `replacefile.mjs` tries again for 3.6 s.
- **OneDrive has the Desktop and Documents on many PCs** (`winfolders.mjs`). "Open my desktop" and the AI know it now, and deleting all of OneDrive, or `%USERPROFILE%`, is blocked.
- **All agent tests pass on the owner's Windows PC,** also in a clean copy; 17 files failed before. In the v0.3.2 run two failed on GitHub's Windows computer, because animations are off there and Jarvis then keeps still, as it should. The tests' Chrome allows movement now, whatever the computer's setting. One was a real mistake: words in a visual were measured before the font was in, which cut long Arabic words.
- **Tried in the installed app:** the setup guide, the download (22 s), the Windows voice, typed questions with Claude, a picture of the screen, "open Notepad", and typing into it after a yes.
  **Not tried:** holding the talk keys and speaking, the wake word, circling, a Live call, the phone, an update to a next version, Windows 10, and a PC with two screens.
- **0.3.2** has this and the Gemini fixes. The owner approved it on 27 December. It is published and is the latest release on GitHub. The Gemini fixes were made on a Mac and not tried again there in this build.

### 2026-12-27: Gemini gets tasks right more often

The owner found Gemini, in Live calls and in Classic, much less accurate than Claude, most of all with code. Most of it was Jarvis, not the free key: a free key gets the same models, with lower limits.

- **Code was typed, and editors added their own indentation.** In the owner's call Gemini's code was right and three tries at typing it broke it. Code is pasted now (`paste.swift`), the old
  clipboard comes back, and the check after it sees lines and indentation; before, it called broken code fine. One-line boxes refuse code. Letters and lists on web pages are pasted too.
- **Gemini was blind in Classic and in background tasks.** The library sent the words "[image image/png]" for every screenshot a tool took. The picture goes along now (`geminisees.mjs`).
- **Diagrams failed.** In the same call Gemini's two drawings were refused for their form. Both real ones draw now (`drawloose.mjs`), and a refused call is in the log (`tool_refused`).
- **The smallest model was first in the list,** so it was easy to pick. The usual one comes first now, and the small ones say "small: talk only". Nobody's pick was changed.
- **After a limit per minute** a long task kept sending every old list of a window's controls. All but the newest two shrink now.
- **Gemini Live 1** (`gemini-live-1`) can be picked for calls, marked as new. Gemini 3.8 Live stays the default, and Classic stays on `gemini-3.8-flash` until `bench/coding.mjs` says otherwise.
- **The Speaking page was made clear,** because the owner couldn't tell what its choices meant. It shows only what the way in use needs: How we talk, then Live call, or in Classic When I answer.
  Each choice says what it means without hovering, and models have their real names. There is only ever one voice to pick. In Live it is the call's, and a switch says whether typed messages are read aloud in it too (`keepSame` in `sidekick.mjs`). Two voices from before stay until one press joins them.
  The call's model is called "Which Gemini you talk to", with a line on what it does and who gets the longer tasks (`callWords`): the owner took it for speech to text.
  Quality is Standard or Best, with the price, in Classic only; the new prices of 1 January 2027 are in `gemini.mjs` (`next`). Nobody's saved choices changed. The design: [superpowers/specs](superpowers/specs/2026-12-27-speaking-page-design.md).
- **Next:** the owner tries a call and Classic; then the coding test with the owner's yes (8 tasks, up to 24 requests; a free key has about 20 a day for each model). The plan, with what was
  found: [superpowers/plans](superpowers/plans/2026-12-27-gemini-accuracy.md).

### 2026-12-26: The website moves, official logos, and tidy docs

- **The first screen flows into a scene that stays in place while you scroll:** one request from voice to click, in four chapters (talk, plan, check, click). It replaces the
  how-it-works diagram. The orb of the first screen flies into the desktop. `components/Ride.tsx` draws it, and `lib/ride.ts` holds all its timing, with tests. It uses Motion
  (`motion`, MIT). Phones get their own layout; with less motion, in a low window or without script it stands finished.
- **Colour:** the page goes through one day: night with a sunrise, daylight, the red safety part, a sky from morning to night (`#day`, the sun moves with you), night. Blue stays the base.
- **Logos:** Apple, Microsoft and GitHub in `components/Icons.tsx`, the AI companies in `public/logos`, all unchanged. The word GitHub in the menu became GitHub's mark.
- **Docs:** the website's "Docs" and footer lead to `docs/` on GitHub. The guides for users moved there from the README ([index](README.md)). File names are lower case now, the example
  settings are in `examples/`, and the finished plans and FIRST-DOWNLOAD.md are gone; what was still open in it is in [publishing.md](publishing.md#publish-a-release).
- **Left as they were:** the README's pictures. `jarvis-how-it-works.png` shows the diagram the website no longer has; it still says it right.

### 2026-12-26: The website's third design, and new README pictures

- **The orb is the desktop's own look now:** `apps/website/lib/orb.js` draws it with the same colours, cells, dither, glow and opening as `overlay/jarvis.js` and `overlay/10-dither.js`.
  If the orb changes in the app, change it there too; a test compares the colours. The hero's orb follows the pointer and answers when you hold the button.
- **More on the page,** ordered like Freefall's website: the YouTube video (nothing loads from YouTube until someone presses play), six scenes, the orb's states, eight main jobs,
  modes and what it asks about, all 41 features, a day with Jarvis, and the AIs. The list of features is `lib/features.ts`; a test fails when the app's own list has another one.
- **Colour:** gold for what you press and what waits for a yes, one armour-red section. Blue stays the base, as the owner decided.
- **The page names Iron Man** as the inspiration, by the owner's wish, and says it has no connection with Marvel or Disney. See point 4 above before the app is shared more widely.
- **README:** the video, a moving picture of the orb (`docs/art/src/orb.html`), and new pictures. The scenes are taken from the website; they are drawn examples, not screenshots.

### 2026-12-26: Jarvis updates itself (0.3.1)

- **The owner asked for it.** The app part was already written and switched off. It is on now, except in debug builds: Jarvis looks for a new version, says so, and installs it when
  the person clicks Update. 0.3.0 can't do this, so its users download 0.3.1 by hand once.
- **Signed with the owner's key** (`~/.tauri/jarvis-updater.key`, not in the repo; it needs a backup and a GitHub secret, see [publishing.md](publishing.md#updates)). Each signature also names its version, so an
  old file can't pass for a new one.
- **Release build:** makes the signed files and `latest.json` (`scripts/update-feed.mjs`, which checks each signature as the app does), and stops without the key.
- **Windows:** the installer closes Jarvis's helpers during an update (`src-tauri/nsis/hooks.nsh`), because Windows can't replace running programs. The build now tries an update while
  Jarvis runs: every program was replaced.
- **Tried on a Mac** with two throwaway copies and a stand-in agent: 0.3.0 found 0.3.1, replaced itself and restarted. A changed file and an old version sold as new were both refused. Not tried: the
  Update button by hand, and a download from GitHub (both need a release after 0.3.1).
- **The key is on GitHub.** The Mac and Windows files of the test build passed the release's own check. The agent tests that failed on Windows were fixed on 27 December.
- **A fixed Mac certificate for releases.** The owner first left it out, then asked for it the same day, so people allow permissions once. It is new and only for releases
  ([where it is](publishing.md#updates)). Not proven on a real update yet: 0.3.2 will show it. If a permission is lost anyway, Jarvis says to remove it from the list and add it again.
