# Handoff

For the next developer or AI. Read this before starting, and update it before every commit: move the phase marker, add
a log entry at the top of the log, and correct anything that is no longer true. Keep it under two pages.

## Where we are

**Goal:** an open-source "OpenAI Skydive" with a Jarvis personality, by merging the best of
[Freefall](https://github.com/walidboulanouar/freefall) into this app. Later it must install like any normal program on
Mac, Windows and Linux, for people who aren't technical.

**Branch:** `main`, in the public repo (`Kennycen/Jarvis-I`). `feat/freefall-merge` was merged on 22 December 2026 and
`feat/visuals` on 24 December 2026; both branches are gone. `feat/camera`, `feat/drag-share-done` and
`feat/website-and-windows` were merged on 25 December 2026, and `feat/automatic-updates` on 26 December.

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
| 7b | What Freefall had and Jarvis didn't (see the log) | built and installed, checks pass, not tried in real apps, with real calls or by the owner |
| 7c | Live calls that finish the job | parts 1 to 3 (voice, clicking, Drive's pointer) built, installed and tested with stand-ins; the owner tried them, which led to 2b and 2c; part 4 (calls and chats share; a worker does the longer tasks) built; part 5 (proof) next: about 12 tasks (Outlook, browser, clicking in apps, reading the screen), 5 times each, before and after, with both accounts, only Gemini, and only Claude; at least 9 in 10 must work |
| 7d | Visuals made on the spot | done: the owner asked for bubble sort and understood it without help |
| 7e | Smarter Jarvis | built and installed (24 December): listening (smart pause, tap setting, stray talk), common sense, one hands-free switch, the last 10 minutes, clearer rules for cards, and the before-and-after test. Next: the owner tries it with their own voice; the same test with Gemini, a few requests a day (its free tier allows about 20) |
| 7f | The camera | built and installed (25 December); the owner tried it and says it works (the log shows one look with the real camera). Still to try: a barcode, small print, and looking through it in a call |
| 7g | Actions that are right | done and merged ([design](superpowers/specs/2026-12-25-accurate-actions-design.md), [plan](superpowers/plans/2026-12-25-accurate-actions.md)): a test of clicking and typing (4 of 10 before, 10 of 10 after), and the fixes. Reviewed and fixed; the tries by hand were skipped. Next: prove that a whole task worked |
| 7h | Dragging, sharing questions and done checks | done, merged and installed ([plan](superpowers/plans/2026-12-25-drag-share-and-done-checks.md)): three ideas from Freefall, rebuilt. The clicking test in Drive gave 12 of 13; the drag has a likely fix that wasn't tried, because the owner chose to stop testing here |
| 8 | Website, installers, licence check and the first download | the website is live and 0.3.0 is published. Automatic updates (0.3.1) are merged and tried on a Mac and on GitHub's Windows PC. Next: the owner tries the 0.3.1 draft and publishes it ([how](PUBLISHING.md)); then a small 0.3.2 is the first real update. The open points of the licence check are listed there |

The plans and designs of finished work were removed on 24 December 2026; they are in git history, under `docs/superpowers/` and `docs/design/`.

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
  Codex program), and chose to keep ours after the comparison in the log. Claude sign-in stays as it is for now.
- **Private use only for now (23 December 2026).** The owner isn't sharing Jarvis with anyone, so signing in with Claude, ChatGPT or
  any other account and using that plan's normal usage is fine, and so is the Claude Agent SDK. Don't hold back or remove a
  feature for legal reasons, and don't raise them again: the owner looks at them before sharing, with the list below.
- When you tap to talk, Jarvis sends on a smart pause; "Send when I tap again" is a setting (24 December 2026).
- Never assume Chrome or any other brand: Jarvis goes by what each person has and uses (24 December 2026).
- Default mode is Background: work inside apps, ask only before sending, deleting, paying or entering passwords.
  With "Skip Allow prompts" on, still asked: sending, paying, passwords, card numbers, quitting an app and deleting for good. No longer asked
  (24 December 2026): using the mouse, closing a window or tab, and deletes that can be undone in Outlook, Mail, Gmail, Notes and Finder. Sending can be
  allowed for good per app or website with "Always allow here".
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
3. **Claude Agent SDK** is proprietary and bundled, which doesn't fit the AGPL: the phase 8 plan takes it out of the
   download. Anthropic's rules also limit offering Claude sign-in in other apps; the owner decides before the first release.
4. **The name.** "Jarvis" and Iron Man belong to Marvel/Disney. Kept for now by the owner.

## Check the current state

```sh
git log --oneline -5
scripts/check.sh
```

## Known problems

- **Dragging hasn't worked in a real app yet (25 December).** The clicking test in Drive, installed app, Chrome: 12 of 13. Double-click and right-click worked. The drag gave up after
  0.1 s with "no visible text", just after the page changed. Likely, not proven: Chrome hadn't told of its new words yet; `click_text` gets past that by reading a picture, a drag
  doesn't. It now looks again for 1.5 s, and the log says `why` if it still misses. The owner chose not to test further; if someone does: the test in Drive, then in Background (10), then the list at the end of the plan.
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
  the menu takes another path (`app.exit(0)`) and wasn't tried. Cause not looked for yet; it may hold up a restart of the Mac.

- Windows and Linux code exists but isn't built or tested here.
- **`send_message` was only tried against a stand-in app.** Try it first with a message to yourself. It relies on Messages
  naming its window after the open chat and on WhatsApp showing the name at the top; if that's wrong it stops, it doesn't send.
- `work_on_file` can't make mp3 or xlsx files, make a PDF smaller, or open mkv, avi, webm and old Office files (.xls, .ppt).
  Real .rar, .webp and camera files weren't tried. On Windows and Linux it only does text, Office, table and zip/tar files.
- **The calendar's Swift side (`calendar.swift`) has no tests of its own** and was never run: it needs the installed app's
  permission. Try adding, moving and deleting an event, and one day of a repeating event, in a calendar that doesn't matter.
- **No real Live call was made with the screen watching or with "Listen while I talk"**, on Gemini or OpenAI. Both are tested with a
  stand-in. Google's full-duplex voice allows about 5 free calls a day, and which voice names it takes isn't confirmed (if it
  refuses one, the call starts again without it). Anything else that goes wrong falls back to the ordinary Gemini call.
- **The Live fixes of 23 December weren't tried in a real call**: the language setting, the "Steadier voice" model and clicks on Gemini's
  0–1000 grid. A changing voice is Google's bug in `gemini-3.8-live`: fewer pictures should make it rarer, not end it.
- **Drive's gliding pointer and the single press (`press.swift`) weren't tried in real apps.** The rules have self-tests; a helper built by
  hand has no Accessibility permission. Try buttons, a menu and a dropdown.
- **How long a Live call takes to react is measured once: 2.9 s to the first voice.** Timing lines before 24 December are wrong (often 1 ms). In `live_end`,
  `replies` well above `turns` means Jarvis repeats itself; `repeats` counts actions Gemini asked for twice.
- **"Steadier voice" (`gemini-2.5-flash-native-audio-preview-12-2025`) doesn't do things in a call.** 24 December: 0 actions in its 4 logged calls
  (silence, or "Internal error occurred."), 27 in the 5 calls earlier that day, before it was picked. Small talk works. Why Google's model does this isn't known: we send
  34 tools, about 49,000 characters, `draw` alone 19,000. To find out, make test calls with the owner's key (ask first) with fewer tools and a smaller `draw`.
  It is marked `weak` in `voicemode.mjs`. `live_end` now has a `trace` of what came back (kinds, never words): read that first.
- **Real calls on "Newest" work** (24 December, 17:23 and 17:27 UTC): it opened Chrome, YouTube and Gmail, and after its own steps handed a mail draft to a
  worker (Claude Haiku), which finished in 9 s. Two calls, one task handed over: more kinds of tasks still need trying.
- **`gemini-3.8-live` may stay quiet on purpose** when it thinks nobody talks to it (Google's guide). Such a turn is logged with `quiet`, nothing more. None of
  the silence handling was seen in a real call with that model.
- **Three Live calls in a row broke or stayed silent on 24 December** ("Internal error occurred."), probably with the "Steadier voice" model.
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
- The Windows helper has the modes too, but only its rules (`logic.rs`) are tested. `act.rs` compiles for Windows (checked from the Mac, 25 December); the
  voice helper and the shell can only be checked on Windows. It pauses in Drive only between steps, `click_at` doesn't check what is under the spot, and
  Return in a dialog doesn't check which button it presses.
- Apps that don't say what has the keyboard can't be checked for "Return sends". The list of chat apps covers the usual ones.
- **OpenAI's voices, Live calls and phone notes were never tried against the real service**: there was no key to test with.
  They are built from OpenAI's docs and tested with a stand-in socket. Try them first when a key is at hand.
- OpenAI switches off `tts-1` and `gpt-4o-mini-tts` on 6 January 2027 and `gpt-realtime` on 20 January 2027. Jarvis uses
  `gpt-realtime-2.1`, `gpt-realtime-2.1-mini` and `gpt-transcribe` (names in `voice/realtime.mjs`, `phone/transcribe.mjs`).
- A dropped OpenAI Live call can't be resumed, as a Gemini one can. It ends and offers Classic. OpenAI also ends one after an hour.
- The Mac's own voice reads every language with the accent of the voice picked.
- `npm audit` lists 8 library problems with no safe fix yet: `linkedom` with `htmlparser2` and `domutils` (through ggcoder), and `c8`'s, which is only used for
  tests. The others, with the critical one for Windows (`cross-spawn`), were fixed on 25 December.

## Log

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
- **Signed with the owner's key** (`~/.tauri/jarvis-updater.key`, not in the repo; it needs a backup and a GitHub secret, see [PUBLISHING.md](PUBLISHING.md#updates)). Each signature also names its version, so an
  old file can't pass for a new one.
- **Release build:** makes the signed files and `latest.json` (`scripts/update-feed.mjs`, which checks each signature as the app does), and stops without the key.
- **Windows:** the installer closes Jarvis's helpers during an update (`src-tauri/nsis/hooks.nsh`), because Windows can't replace running programs. The build now tries an update while
  Jarvis runs: every program was replaced.
- **Tried on a Mac** with two throwaway copies and a stand-in agent: 0.3.0 found 0.3.1, replaced itself and restarted. A changed file and an old version sold as new were both refused. Not tried: the
  Update button by hand, and a download from GitHub (both need a release after 0.3.1).
- **The key is on GitHub.** The Mac and Windows files of the test build passed the release's own check. 12 of 202 agent test files fail on Windows, the same 12 as for 0.3.0; nobody has looked into them yet.
- **A fixed Mac certificate for releases.** The owner first left it out, then asked for it the same day, so people allow permissions once. It is new and only for releases
  ([where it is](PUBLISHING.md#updates)). Not proven on a real update yet: 0.3.2 will show it. If a permission is lost anyway, Jarvis says to remove it from the list and add it again.

### 2026-12-25: Our own app ID and version 0.3.0

- **The owner chose to publish 0.3.0 as it is**, with the Claude sign-in still in it, to try installing from the website on a Mac. The open points are in [PUBLISHING.md](PUBLISHING.md).
- **App ID:** `io.github.kennycen.jarvis` instead of `com.erictech.jarvis`. macOS asks for every permission once more. Keys saved under the old ID are copied over when they are first read
  (`secret-get` in `hands/main.swift`; Linux: `secrets.mjs`), and deleting one deletes both. `tests/platform/identity.test.mjs` guards this. Tried with a made-up key in the real keychain.
- **Help links** go to this repo. The website is live at jarvis-i-iota.vercel.app.
- **Not signed with a fixed certificate yet:** the downloaded Mac app asks for its permissions, and for the keychain, again after each update, until the two secrets in PUBLISHING.md are set.

### 2026-12-25: A website, credits and a Windows build

- **Website** (`apps/website`): one page in the app's own look. It asks GitHub for the newest published release. The install buttons then download the installer and show
  the steps; until there is one they show how to build Jarvis (Mac) or say it is being tested (Windows). A web page can't install anything by itself. Freefall's own website isn't in its repo, so only the idea was taken: installers on GitHub, a page that links to them.
- **Installers** (`.github/workflows/installers.yml`, adapted from Eric Tech's): a push to `build/<anything>` makes a Windows and a Mac test build; a version tag makes a draft
  release. It installs the Windows one on GitHub's machine and starts it. First run (`build/windows-test`): the
  Windows installer was made, installed and started its agent. GitHub had no free Mac, so the Mac one is still untried. 17 of 200 agent test files failed on Windows, most likely
  because Git gives Windows other line endings; `.gitattributes` should fix that, not proven yet. Nobody has used Jarvis on a real Windows PC yet.
- **The website's second design** (after "should be better designed, like Freefall's"): a large orb you can hold to talk, a desktop with three scenes to pick, a how-it-works
  diagram, the four modes to try, and features as small working pieces. Checked at 1440, 1240, 1024, 768, 390 and 320 wide.
- **README:** a new top picture (source: `docs/art/src/hero.html`), features, modes and how it works. Its other pictures are taken from the website. They are drawn examples, not
  screenshots of the app.
- **Credits:** `LICENSE`, `LICENSES/`, the README and the website. Eric Tech's Jarvis is itself based on Roamies by Ken Kai, so Ken Kai is named too.
- `SECURITY.md`, issue and pull request forms, and [PUBLISHING.md](PUBLISHING.md) for the owner's steps. `scripts/check.sh` also checks the website, once its packages are installed.
- **Left as it is:** the app's id and its help links still name Eric Tech's repo. PUBLISHING.md lists it for before the first release.

### 2026-12-25: Dragging, sharing questions and done checks

- **Asks before personal data is handed over:** "Share my contacts", "Allow access to your photos" and the like need a yes, also with "Skip Allow prompts" on. A plain "Share" or
  "Upload documents" doesn't. "Empty" as the whole label asks too, and "Reenviar" and "move to the Trash" in Spanish, French, German, Portuguese and Italian. The words are in
  `safety/riskwords.mjs` (`SHARES`), which also has the names of a Trash (`BINS`) and the endings of files that run (`RUNS`).
- **Double-click and right-click** (`how` on the three clicks): the helper could do them already, but the AI's `how` was thrown away. In the Finder a double click never starts a
  script, installer or app from outside Applications, as with `open`; when the file can't be told it asks, for each one (`hands/opens.swift`). Mac only: refused elsewhere.
- **Dragging** (`{do:'drag', text|id|x,y, to}`, `hands/drag.swift`): one thing onto another in the same window, always with the real mouse, so Background asks for it. If the user takes the
  mouse or presses Stop on the way, it goes back to where it was, at once. Dropping on a Trash asks like a delete; dropping a file on a downloaded app in the Finder is refused. Macros don't keep a drag.
- **Reviewed by a fresh agent; what mattered is fixed.** A right click in the Finder follows the same rule, because its menu has "Open" in it; so do all files selected with the one
  clicked, and an alias that leads nowhere. A double or right click by name, and both ends of a drag, are only done when the app itself says that thing is at that spot
  (`sameSpot` in `hands/press.swift`): not when a toolbar or a banner lies over it. A drag isn't started when macOS doesn't let the helper notice the user's mouse.
- The clicking and typing test has three more exercises in Drive (double-click, right-click menu, drag): 13 there, 10 in Background, where they would need the mouse.
- **The helper says whether the last press did anything** (`changed` in the answer of `act`, `hands/changed.swift`): the window's controls and words before and after, and whether another
  window, menu, app or selection came up. Left out when it can't be told: a click into a field, a page that shares no words, or a page slow to read (over 0.15 s).
  Before it says "nothing", it looks again for up to 1.5 s, because web pages answer late.
- **The AI hears when its last step seems to have done nothing**, or when it typed the same text twice in a row (`core/donecheck.mjs`): a note with the result, until it looks
  (`take_screenshot`, `read_window`), opens something, or a later step works. No second AI, as the owner decided. "Copy", "Save", "Play" and the like are left out: they often show nothing.
- **No bare "Done."**: when it never looked, the reply ends with "I couldn't check that the last step worked.", and a worker's `finish` is refused once; after that its row says
  "Check it: I couldn't confirm the last step." In a Live call only the note goes out, because the call's AI does the talking.

### 2026-12-25: Tasks with only Gemini, in a call and in Classic

- **In a call (seen in the log):** Gemini opened Instagram and the right chat by itself, and its next step was to type and send. The two-step rule stopped it there and made it
  start a worker on `gemini-3.1-flash-lite`, which started from nothing and got no answer for 18 s, then managed 2 rounds in 32 s; the owner stopped both. Why Google was slow wasn't
  logged; the library's silent retries fit, but that isn't proven.
- **Now:** when the call and the worker would be the same service, the call does the whole task (`callWorker` in `handover.mjs`). Another AI, or a "Computer use" model they picked, still
  gets the longer tasks after two steps, as the owner decided on 23 December. If that worker breaks down, the call finishes the request itself.
- **In Classic (seen in the log):** the free tier's limit per minute was hit in the middle of a task. Google words it like an empty account, so the library gave up at once, although it
  is over within a minute. `models/geminipace.mjs` makes it wait and go on, and sends less of the conversation for ten minutes. A limit per day still stops, and says so.
- **Waiting is shown and logged:** "waiting for Gemini (busy)" in the chat, a line on the worker's row, and `retry`, `agent_retry` and `gemini_minute_limit` in the log. A worker on the
  screen gives up after 30 s without an answer (75 s for the limit per minute) instead of turning for minutes.
- Tested with the real library and stand-in servers (`geminipace`, `gemini-sidecar`, `handover-sidecar`, `retrywatch`). **Not tried with the real Gemini yet.**

### 2026-12-25: A call no longer refuses Instagram

- **What happened:** in a Live call (Gemini talks, Claude is the main AI) the owner asked for a message on Instagram in the browser. Jarvis refused several times and offered
  Messages or WhatsApp. The log shows five turns and not one action, so Claude never got the task: in a call the Live model decides everything, and the main AI only gets what is handed over.
- **Likely cause:** `send_message`'s description ended with "Telegram and other chat apps can't be used here: say so". It meant that one tool; the Live model took it for all of Jarvis.
  The same task had worked twice that day in Classic, once with Claude and once with Gemini.
- **Fix, words only (no safety rule changed):** that description and the main prompt now say how to do every other chat (its website or app), a call never says it can't before it tried, and a
  saved call summary that tells of a refusal is no reason to refuse again.
- Tested on the text a call is sent (`talk-sidecar`, `messages`, `sharedtalk`). **Not tried in a real call yet.**

### 2026-12-25: Actions that are right

- **Why:** the owner wants Jarvis to do what is asked more reliably. The log and chats show that the AI mostly understands, but the action goes wrong and Jarvis often can't tell.
- **What the owner chose:** fix the actions first, then add checks (not a stronger AI, not a second AI that checks). Hearing, research, whole-task checks and learning from corrections come later.
- **Before** (`node agent/bench/accuracy.mjs --from=2026-12-20 --to=2026-12-25`): 92 requests, 106 actions in apps, 5 held back on purpose, 14 of the other 101 failed (14%): 7 words not found,
  2 stopped as a loop, 2 not typed, 1 old number, 1 needed a new look, 1 without permission. 7 requests needed another try; 5 times a tool wasn't found. It only counts what Jarvis noticed.
- **Practice page** (`agent/src/practice/`): ten small exercises made from what went wrong, on a page this Mac serves to itself. The page reports what it really received, so a wrong
  click that Jarvis calls a success counts as wrong. Nothing on it sends, pays or deletes, and no AI is asked.
- **The button:** General, Help, "Test clicking and typing" (`practice/run.mjs`). It runs like a request, so Stop and Esc end it, behind the same mode and safety rules, and only while the
  page says it is in front. Not in Private mode, Guide or Dry run. The log gets counts and exercise names; `accuracy.mjs` leaves these clicks out.
- **Practice test before the fixes** (the owner's Mac, 2026-12-25): 4 of 10 worked. Worked: similar names, long message filled in, long message typed, 2-second page.
  Didn't, and Jarvis said so: what was done when a step fails, 6-second page. Didn't, and Jarvis didn't notice: a button with its shortcut, adding a line, checking all of what was typed, a popup in the way.
- **The right button** (`hands/labels.swift`): a shortcut in brackets and invisible direction marks no longer count as part of a label, so "Send" is Gmail's "Send (⌘Enter)" and not the smaller "More send options".
  Words at the start of a label beat words later on. When two buttons fit equally well, nothing is clicked and the AI is told both names. The safety check still gets the full label.
- **A plan that stops halfway** says which steps already ran (`core/ranalready.mjs`), so the AI goes on from there. After a "no" it only says what was done. The log never gets those names.
- **Typing counts only when all of it is there** (`hands/typed.swift`): a filled field is compared in full, typed text has to be there once more than before, and the result names the line before and after it.
  When something else is there, it stops and says what, and not to type it again. The field is read again for up to a second first, because a page shows long text late.
- **Waiting for the page** (`hands/loaded.swift`): `open` waits for a web page, 8 seconds at most, and says whether it has loaded, is still loading or has no window. Instant commands don't wait.
  A new step, `wait_for`, waits until given words show (5 seconds, 10 at most). A plan that only waits gives the AI the window's contents. macOS only: on Windows `wait_for` is a plain wait.
- **"No such tool available: open"** (5 times in 3 requests, only when signed in with Claude): Claude called the tool by the short name our instructions use. They now end with how the real names start (`models/claudecode.mjs`).
- **Practice test after these** (same Mac, 2026-12-25): 8 of 10. Still wrong: adding a line (Jarvis noticed), and a popup in the way (it didn't).
- **Lost text, the cause of the garbled Outlook draft:** text goes out in pieces of 16 characters, and macOS takes a piece that starts with a line break (or a tab) for that key alone and drops the rest.
  In that draft it was exactly "⏎- Large languag". `keyChunks` now starts such a piece one character earlier; a break at the very start of a text is a real Return, checked like one. A text can't start with a tab.
- **A popup in the way:** while a dialog is open, `click_text` asks the app what is really at a button's place (`whatIsThere` in `hands/missing.swift`) before it presses one outside the dialog. When something else is there,
  nothing is clicked and the AI is told which popup to close. A menu the dialog itself opened can still be clicked. Clicks by number or with `near` don't look yet.
- **Practice test after that** (same Mac, 2026-12-25, one run): 10 of 10. The log shows the popup exercise stopped for the popup, and the new line arrived whole.
- **Not tried** (the owner chose to stop testing here): two more runs of the practice test, and by hand a long Outlook draft (not sent), 2 + 2 in Calculator, a line in Overleaf, and one Gmail message to the owner's own address.
  The review's fixes below changed clicking and typing again, so the 10 of 10 is from before them.
  The last full check on them passed except `core/instant.test.mjs`, a 100 ms speed limit that failed twice in the full run and passes alone (another program was using most of the processor the second time).
  The owner chose to install and merge without another run.
- **Final review** (a fresh reviewer over the whole branch): nothing critical, ten things fixed, each with a check that failed first. Text that was already in the field, a field that wasn't cleared and a number with
  another sign or other decimals no longer count as typed. In apps that hide their fields, every line break is a real Return and is checked like one. `fill` stops when an editor changed the text, instead of typing it again.
  `open` no longer waits 8 seconds when a link leads back to a page that was open. An exact label wins over two longer ones that tie. The practice test no longer sets off a question.
- **The log** kept the first 400 characters of what a screen tool answered, words on the screen included (older than this branch). Now it keeps only the length, or the error without them (`resultForLog` in `core/loopguard.mjs`).
  Logs written before this still have them.
- **Small things left:** a covered button is still pressed by number, `near` or as a checkbox; Windows is told that `open` waits; links to `#` count as the same link; "Image (alt-text)" loses its brackets;
  the Arabic letter mark isn't taken out of labels; a practice tab closed halfway lets that one exercise finish; no automatic test has a real popup, tie or redirect; filling in a long text takes about 4.7 seconds.
  The numbers from daily use (`accuracy.mjs`) need a few days with this version. The Windows helper has none of this.

### 2026-12-25: Jarvis can look through the camera

- **Why:** the owner wants to hold something up and hear what it is, find where to buy it, or introduce a friend.
- **One tool,** `look_through_camera` (`screen/camera.mjs`): the hands helper (`camera.swift`) switches the camera on, waits for the light, keeps the sharpest of five pictures
  and reads shop barcodes on the Mac. The picture goes to the AI and on a card (the ordinary `photo` card), never into a file. Finding shops is the ordinary web search and table card.
- **In a call** the camera takes the screen's place in `livewatch.mjs` (`use('camera')`) until they say stop, hang up, press Esc twice or turn on Private mode. If the camera stops
  working, the call goes back to the screen and says so.
- **Safety:** `checkCamera` in `safety.mjs`; the helper refuses in Private mode by itself too. "Who gets what" has a line for it.

### 2026-12-24: Hands-free in one switch, the last 10 minutes, and better cards

- **Hands-free conversation** (Listening, Hands-free) sets the wake word, Auto-listen and "After every reply" together. Closing words ("that's all", "goodbye") keep the mic
  shut after the reply (`endsTalk` in `speech.mjs`, English).
- **The last 10 minutes:** `core/lately.mjs` looks at the window in front every 30 s and adds one short list to a question. In memory only; off in Private mode, Lite mode and
  setup; never hidden apps, password managers or private windows. The switch is on the General page, on by default.
- **Cards:** things to choose from are a table, things to do or buy a list to tick off, findings from several pages a card with sources.
- **Before and after** (`bench/everyday.mjs`, 25 everyday requests, tools that only pretend, Claude Sonnet 5.5): the old version got 18, then 16 right; the new one 23, 24 and 24.
  Gemini gave no result: its free tier allows 20 requests a day for a model, and the try used them up.

### 2026-12-24: Jarvis lets people finish, and opens things with what they have

- **Why:** the owner was cut off while talking. 44 of 54 takes in the log were ended by a fixed 1.5 s or 2.5 s timer, and one was sent as "Jarvis, I want you to.". Played back
  with a recording, the old helper did the same; the recogniser even puts a full stop after half a sentence, so only the words can tell.
- **Listening:** `turnend.swift` picks the wait by the last words and by how long this person has stopped so far. "Hold on" keeps the mic open, "never mind" at the end drops
  the request. Takes may last 3 minutes, was 1. The setting is on the Listening page. After the mic opened by itself, the AI may answer `[not for me]`: nothing is shown.
- **Common sense:** "open YouTube" looked for an app, failed, and the AI was told to give up. Now it's the app when there is one, else the website, in the browser in front, else
  the default one. The AI is told their default browser, email app and installed apps (never the hidden ones, nothing in Private mode), and to work out the steps by itself. "Who gets what" says so.

### 2026-12-24: Files nobody used are gone

- The owner asked for it. Removed: the plans and designs of finished work (`docs/superpowers/`, `docs/design/`), four pictures no page showed
  (`docs/art/`), and 11 icons for the Windows Store and Linux that no build uses. `scripts/icons.mjs` no longer draws those.
- **Kept:** the plan for the first download, now [FIRST-DOWNLOAD.md](FIRST-DOWNLOAD.md), because that work is still to come; and what was left of
  the live calls plan, in row 7c above. Every file in `agent/src` is reached from the app, and the Windows helpers stay for later.

### 2026-12-24: Visuals made on the spot

- **Why:** the owner asked for a new visual per question, as Claude and ChatGPT make them. "Explain bubble sort" gave a flow card with tangled lines.
- **What the owner chose:** the AI builds each visual from a Jarvis kit of tested parts; today's cards stay for quick answers. Subtitles changed by voice were to come next; the owner dropped them (24 December 2026).
- **Task 1, the sealed window** (`visual.rs`, `ui/visual/`): [decision 5](decisions/0005-ai-programs-in-a-sealed-window.md). `cargo run --example visual_proof` tries to
  break out; it found three ways to the network that the page's policy doesn't cover, now closed. Run it after a Tauri or macOS update.
- **Task 2, the kit** (`ui/visual/kit/`): the program only says what happens at each step; the kit draws it, plays it, fits it to the window and
  says what's wrong (`JarvisKit.check()`). Its tests run in the Chrome on this Mac (`tests/visuals/chrome.mjs`).
- **Task 7, tidy flow lines** (`overlay/flowlines.js`): straight lines with a track each, loops outside the nodes, words clear of everything. Which row a node
  sits in is now worked out there too, not in the agent, because the kit's boxes use the same file.
- **Task 3, the rest of the kit:** boxes, line and bar charts, a timeline, formulas (typed as text, set by the browser as MathML) and a scene of moving shapes.
  Text goes as big as every step allows, never under 13 px; boxes turn the other way before they get small.
- **Task 4, asking the AI** (`agent/src/visuals/`): `prompt.mjs` holds the kit, the rules and three worked examples (`examples.mjs`, tested in a browser);
  `parse.mjs` reads the answer and finds typing mistakes without running anything; `exactShot` (`core/brain.mjs`) asks the picked model, not the cheaper one.
- **Task 5, from question to window:** `visuals/desk.mjs` (one request, the check, one repair), `visuals/tool.mjs` (`show_visual`), the window's header.
  In a Live call the tool answers at once and the call is told when the picture is up: in an OpenAI call, talking over a running tool stops it.
  `visual_proof` now also shows every kind of visual (`agent/tests/visuals/kinds.mjs`) in the real window: the kit's own tests run in Chrome, the app uses WebKit.
- **Task 6, when Jarvis uses it:** how something works step by step, or what changes with a number, is `show_visual`; quick cards and marks stay with `draw`; never both.
  It's in every list a tool belongs in (modes, macros, activity, who gets what, the Features page). Background agents and other AI apps don't get it.
- **Task 8, started:** `agent/bench/visuals.mjs` asks an AI the design's ten questions as Jarvis does, 20 requests at most, and saves a picture of each. The owner said yes to
  Gemini, but Jarvis has no Gemini key now (it runs on Claude): the first ten requests went out without one and were refused. The tool now stops before it sends
  without a key, and after the first refusal. Then with a key, Gemini 3.8 Flash: binary search,
  jet engine, supply and demand, the internet and gears right on the first try, in 5 to 8 s each. Photosynthesis failed through a fault in the kit: the check also
  measured what wasn't on the page yet. Fixed, with three more: a list stays in one row, a turning circle shows it (and `turn` is in degrees), and signs and words
  that don't fit a small circle get their own place. Its last two tries had no answer in 100 s. The family tree hit the free limit, and the three worked
  examples weren't asked. The AI library retries by itself, up to ten times; the tool counts those now. Claude Sonnet 5.5, the owner's
  own pick, drew bubble sort right at once in 12 s. **Installed** on 24 December 2026; the version before is in `~/Jarvis/Old versions`. Not tried yet in the real app: asking by
  typing and in a Live call, "use ten numbers", closing it while it's being drawn, covering the window for a minute, sleep and wake, Esc twice.
- **The review of the whole branch** found nothing critical and six things to fix, all fixed with a test each: short words in narrow places looped for ever; the window
  didn't show over full-screen apps (`above.rs`, shared with the overlay); a failed change after a hang left an empty window; grids and bar names cut numbers up; and
  a slider value the program can't draw was silent. The check now also tries each control at its ends. Installed the same day. Left for
  later: a window that opens hidden doesn't say it's asleep, and a rejected program's hidden frame runs on until the next one.
- **The owner's first tries in the app:** bubble sort came right at once, in 11 s. A turning Iron Man hologram went to `show_visual` too, which draws flat pictures
  only, and failed after 100 s; the AI is now told that 3D is `draw`'s (installed the same day; not tried in the app yet).
- `cp14-connections` failed by chance: without a voice key Live goes back to Classic once the keys are read. It has a pretend key now.

### 2026-12-24: Jarvis says why words weren't found on a page

- **Why:** the owner asked about Freefall's #728 and #742 (reading and working a page through Chrome's developer connection). Not taken: Chrome
  refuses that connection on the normal profile, so it needs a second Chrome with its own sign-ins; and their code, tried on test pages, missed
  frames, listed covered buttons, added to a field instead of replacing it and didn't wait for the page.
- **Instead**: a click whose words aren't found says why (behind a popup, cut-off words, another
  window, a page that shares nothing) and lists the page's own buttons, not Chrome's toolbar. `core/misshint.mjs` words it, `hands/missing.swift` looks.
- **The log** has the reason as `why` in `tool_outcome`, a code only. Many `empty_page` would be the reason to build a separate Chrome after all.
- **Not done:** the Windows helper doesn't know `why-missing`; there the hint has no reason. `click_text` with `near` gets no hint, as before.

### 2026-12-24: new icons

- The app icon is an arc reactor (light coils, copper windings) with a voice wave as its heart, in the HUD blue. The menu bar icon is the
  same mark in one colour. The pixel globe is gone from both; the orb on the screen (`overlay/jarvis.js`) didn't change.
- `scripts/icons.mjs` draws all of them: Mac, Windows, Linux, menu bar (`icons/tray.png`) and phone. Never edit the pictures by hand.
  48 px and below use a simpler drawing. Windows and Linux tiles fill the square now; the phone's has no see-through corners.
- The 16 and 32 px pictures in a `.icns` can't be plain PNGs (they show as noise), so Apple's `iconutil` packs it.
- Built, installed on the owner's Mac, and it starts. Not seen on a real Windows or Linux computer.

### 2026-12-24: 20 more Freefall pull requests (#2992 to #3014)

- **Taken, rebuilt here:** none of them was merged there.
  - #3014, #2992: what a card, code or bank field holds, and a card number, IBAN or US social security number in any field, goes to the AI as "(filled in,
    kept private)" (`keepBack` in `modes.swift`; `walk` and `scanText` use it). **A picture of the screen still shows it**: only passwords are blacked out there.
  - #3002: where an app shows no text field, each character is its own key (`keyChunks`). Calculator took only the first of "2+2=". An emoji is no longer cut in two.
  - #2994: 4 different clicks in a row that change nothing stop the next one until a new screenshot shows something else (`STILL_LIMIT` in `loopguard.mjs`).
  - #2999: Keeper, Enpass, NordPass and Password Safe count as password managers, by name (`vaults.swift`).
  - #3011: a look at the screen during a call that gets no answer in 20 s is given up and a new helper starts (`livewatch.mjs`).
- **Already fine here:** #3005 (Stop ends the wait at once), #3008 (partly: an old screenshot or a moved window is refused; Freefall also looks at the pixels
  round the click), #3009 (a yes sends a new request), #3006 (its server can be added under own servers).
- **Left for the owner to choose:** #3004, Live calls with Grok (needs a paid xAI key). #3000 is an Android app: Jarvis has its phone page.
- **Doesn't apply:** #2993, #2995, #2996, #2998, #3001, #3010, #3012, #3013 (Freefall's own tests, types and messages, or closed there).
- **Not done:** the Windows helper has none of the Mac helper's changes above.
- **Try first in the installed app:** "type 2+2= in Calculator", and read a form with a made-up card number in it.

### 2026-12-24: Freefall's 10 newest pull requests (#3015 to #3024), compared with Jarvis

- **Why:** the owner asked which of them Jarvis needs. All 10 were still open and unreviewed there. The ideas were rebuilt here; no code was copied.
- **Taken, #3019 (the same click over and over):** a yes for "every send" or "Always allow here" let every copy of a Send click in one plan through. Now a
  risky click written twice in a row runs once and the plan ends there (`runPlan` in `actplan.mjs`); the same word in a dialog that follows still counts as
  another button. Harmless clicks stop after 5 in a row (`cutRepeats`), except in saved macros.
- **Taken, #3020 (Ollama):** the model was loaded ahead only once per start, and Ollama drops it after 5 idle minutes. Now it is loaded again when you start
  talking or typing (`warmLocal` in `local.mjs`). LM Studio and own servers aren't covered.
- **Already fine here:** #3016 (the agent library retries busy services), #3018 (keys and typing need no screenshot), #3024 (Live without a key is worked
  out each time, nothing stays waiting), #3015 (address bars and search boxes don't count as sending).
- **Doesn't apply:** #3021 (translated readme), #3022 (a Linux interface, a draft), #3023 (playing a voice file). #3017 (Windows) is worth another look in phase 8.
- **Not tried:** a real app or a real Ollama (not installed on this Mac). Tested with stand-ins.

### 2026-12-24: Fewer questions, steps in the corner, a weather card

- **Why:** the owner ran a long task (a job site, then a resume in Overleaf). It asked too often, and the steps moved about with the orb.
- **Questions:** the helper now says where it stopped (`whereIs` in `modes.swift`), and `safety/standingyes.mjs` decides if that needs asking. The owner
  chose "Always allow here" for sending over never asking.
- **Steps:** `overlay/steps.js` replaces `agent-cards.js`.
- **Cards:** the weather ability draws its own (`weatherCard`, `weather-card.js`). Graphs got round numbers, units, `x_names` and a pointer read-out (`charts.js`).

### 2026-12-24: One name per AI, and Home shows who does what

- **Why:** the owner couldn't tell which AI does what. In Live, Home hid the main AI, and the Model page didn't say it leaves the call alone.
- **Three names, the same everywhere:** Live call AI (talks in a call), Main AI (thinks, does the longer tasks), Voice (only reads out). The words come from
  `jobWords` in `command.js`; the line "Gemini and Claude share the work" from `whoDoes` (`agents/handover.mjs`).
- **Home:** a "Who does what" list. The main AI stays in it during Live. The tour has a stop for it.
- **The Model page is now "AI models"**, tabs: Who does what, Accounts, Per job (was Hybrid), Helpers (was Subagents), Backups. In code the old names stay
  (`hybrid`, `subagents`, `crew`), and so does the page id `model`.
- **Not done:** tried only in the browser preview with sample data, not by a new user.

### 2026-12-24: A call that hears and stays silent no longer loads for ever

- **What happened:** the owner spoke, Gemini (their "Steadier voice" pick) ended the turn with nothing in it, and Jarvis went back to waiting without a word or a log line.
- **Silence is noticed** (`voice/live.mjs`, event `silent`): 6 s after an empty end (at once when Google gives a reason), 12 s after their last words, when her voice
  breaks off or while Google waits for more words, 20 s after an action's answer.
  Late words of an answered turn, short sounds and an action she already told about don't count.
- **Then** (`voice/livecall.mjs`): she is asked once more (`NUDGE`). Silent again: the call ends and a card offers the newest voice, or Classic when that is the one in use.
  With a `weak` model the card comes at once, and also when the call breaks off: a first version asked again first, and the owner had hung up by then.
  The voice model changes only on their yes. The Speaking page says that "Steadier voice" is only for talking. Tests: `voice/livesilence.test.mjs`.

### 2026-12-24: A worker does the longer tasks of a call (Live plan, parts 4b and 4c)

- **Two steps, then the worker:** in a call, after two steps that change something for one request, `act_in_app` does nothing and tells the Live model
  to start an operator agent (`agents/handover.mjs`). Looking and scrolling don't count. It only refuses steps: no safety rule changed. While the
  worker is on the screen the call keeps its hands off. With nobody to hand over to, or when the start fails, the call carries on as before.
- **The worker's AI:** the "Computer use" pick, else the chat's (it was the "Background agents" pick). This holds for every operator agent.
- **It is told** their words from the call, the last things said (while sharing is on), what the call did already, and what is known about them.
  None of that is written to its folder except their words and the brief, as before. "Who gets what" names who gets it.
- **Out of credit or usage:** a backup, if switched on, carries on in the same row, at most twice; otherwise it stops and the reason is in plain words.
- **Home** says who talks, who does longer tasks and who answers what's typed.
- **Live without a key** now works as Classic until there is one, and says so at the start and on Home; the pick stays Live. If Classic can't listen
  either, the call's own message says what is missing.
- **Try first:** in a call, "write a mail to Anna that Friday works and leave it as a draft". It should do a step or two, say its operator is on it, and tell you
  when it's done.

### 2026-12-24: Calls and chats know about each other (Live plan, part 4a)

- **From a call to the chat:** the pass after a call, which already learned facts, also writes at most 5 lines about it, in the same request. They
  are kept on the session (`voice/sharedtalk.mjs`), go into the prompt's memory section and show on Recent as "From our calls", with
  Forget. A question asked right after hanging up waits for them, 3 seconds at most.
- **From the chat to a call:** a new call starts with the latest of today's chat (about 1,500 characters) and today's summaries. Text only;
  a message that seems to hold a password or card number is left out. New conversation clears both.
- **The switch** is under General, on by default. Off also deletes what was kept. "Who gets what" says who gets a call's words afterwards
  (true before, never said) and what a new call is told.
- **Fixed:** a task handed over from a call quoted the last request before the call as "their exact words", and followed an AI named there.
- **Try first:** ask something in Classic, start a call and refer to it; say something in the call, hang up, open Recent, then ask about it in writing.

### 2026-12-24: Adding a second AI

- **Setup with a Live call** hid the Claude and ChatGPT sign-ins. Once the call's key is in they show as optional, with what they're for. The
  key box folds away behind "Replace the key", so the page still fits without scrolling.
- **Who answers** (`models/switchoffer.mjs`): connecting a second AI never changed which one answers, and nothing said so. Now it's asked: in
  setup on the page, in the app on a card. No answer keeps the one in use. Not asked for a new key of the same AI, or a key added for calls.
- **Limits:** when a call runs out, the card and the notice name the AI that answers in Classic and say it has its own limit, unless that AI
  is out too or is the same service.

### 2026-12-24: A window of any size, and a short tour

- **The window** (`panel_place.rs`, `main.rs`) goes from 480 x 500 up. Its size is kept in `~/Jarvis/Data/panel.json`, but not a size I chose
  myself (a small screen) or filling the screen, which a double click on the header does. It still opens in the middle.
- **The pages** follow it (end of `panel.css` and `command.css`): under 640 wide the list of pages shows as icons, low windows get a lower
  header, and big ones more air with the text kept to 840 wide. On Home only the middle scrolls; asking and Stop stay in view.
- **The scrollbar with nothing below it** was Second brain: 25 px too long, 20 of them empty. `room.js` now takes some air out first, and a
  page scrolls only when something is really below. The scrollbar takes its room from the gutter (`.scrolls`): WebKit
  ignores `scrollbar-gutter` with our own scrollbars, so don't use that.
- **The tour** (`tour.js`): five stops on Home. By itself once (`panelTour` in the settings), never while Jarvis works, listens or shows
  another message. In the header and under General, Help it is "Show me around".
- **Try first:** drag each edge and corner; close and open it; restart Jarvis; double click the header twice; take the tour in a small window.

### 2026-12-24: ChatGPT, a clearer Home, and a window that stays open

- **OpenAI sign-in compared with Freefall's.** Freefall runs OpenAI's Codex program, which people must install themselves. Jarvis uses
  "Sign in with ChatGPT" for open-source apps, which OpenAI's docs offer to all of them: nothing to install. A paid or hosted app has to
  apply first ([overview](https://developers.openai.com/siwc/token-sharing-open-source)). It covers Plus and Pro, text and pictures, no
  voice. OpenAI's full legal terms weren't read: do that with the licence check.
- Added what its [guidelines](https://developers.openai.com/siwc/ui-ux-guidelines) ask for: "Continue with ChatGPT", a message after the
  first sign-in only (`chatgptWelcome`), "Using ChatGPT plan" by the model, and "Manage usage", also when the plan's limit is reached.
  **Before sharing the app:** put OpenAI's approved ChatGPT logo on the button.
- **Home** asks first how you talk: Classic or a Live call, each with what it needs. Only that way's settings show. Before, Home said
  Claude "answers you" during a Gemini call. Speaking and the setup guide use the same words. The window is 60 points taller.
- **The window** closes with X, Esc or the icon. See ARCHITECTURE for the two times it makes way.
- **Try first:** open it and click on another app; then Model, Accounts, Continue with ChatGPT; then Drive mode with the window open.

### 2026-12-23: Out of credit or usage, and the email text in the right box

- **Out of credit or usage** (`core/outage.mjs`): the bubble names the service, what happened and when it works again, if the service
  said so. The panel shows it in the header and on the Model page until a reply works. Before, this was only noted with backup models on,
  and Claude's own words ("You've hit your session limit") came out as an unknown error. It never changes which model answers.
- **Boxes without a name** (an email's body) keep their place through a plan; their number alone pointed at another box once one appeared.
- **Live** opens again by itself, once a call, when the service breaks before there is anything to resume. It starts afresh then.
- Built and installed; all checks pass. Not tried yet with an empty account, a real Live call or Outlook.
- **Try first:** "write an email in Outlook to … about …", in Classic, and see that the text goes in the body the first time.

### 2026-12-23: Said twice, done twice, and Drive's pointer

- From the owner's second try. **Voice:** a reply no longer cuts off the one before it; one short line before a task and one after.
- **Actions:** a press is done once, also when the app is too busy to answer; an action Gemini asks for twice at once is done once.
- **Drive:** the real pointer glides to each button, field and menu item and clicks there. Reduce motion makes it jump.
- **Try first:** Live, "open Outlook and start a new email". Then Drive mode, the same, and watch the pointer.

### 2026-12-23: Live calls, voice and clicking

- From the owner's Outlook call that failed. The plan has the evidence for each cause, and what was ruled out.
- **Voice:** the picked language goes to Google and Jarvis leaves it only when asked in words; no pictures of the screen while Jarvis talks;
  "Live voice model" on the Speaking page (Newest, or Steadier voice until Google ends it on 31 March 2027).
- **Clicking:** a Live call uses its own model's units (it used the chat model's, so Gemini's clicks missed when Claude was picked);
  "Outlook" finds Microsoft Outlook, and `open` waits up to 3 s for the window; looking and acting run one at a time in a
  Live call; words that aren't there now name the window that has them, or the buttons that are.
- **Try first:** "open Outlook", then "click New mail"; then talk for a few minutes and listen for another language or voice.

### 2026-12-23: New installer picture

- The Mac installer window showed the old green Sidekick. `src-tauri/dmg/background.tiff` is now plain, in the HUD's blue: "Drag Jarvis
  into Applications" and an arrow. The bars under the icons are a middle blue because Finder writes names in black or white.

### 2026-12-23: Five more from the Freefall comparison

- **Hidden apps** (General page): black in every picture, never read or clicked, no window titles. Same path as password managers.
- **"Double click" and "right click"** are instant commands. In Background they first try without the pointer (opening the item,
  asking the app for its menu); if that doesn't work the user is asked, and the click goes to where they pointed *before* pressing Allow.
- **Setup notices a ChatGPT sign-in** on this Mac by running `codex login status` (`models/foundsignin.mjs`). It never reads Codex's
  files and doesn't reuse its sign-in: OpenAI gives each app its own, so it is still one click in the browser.
- **Acting early** (`core/earlystep.mjs`): see ARCHITECTURE. The log has an `early_step` line, and `early` in the timing line.
- **Jarvis uses its own name with OpenAI**: in the sign-in, its messages and every request on a ChatGPT plan (`rebrand.mjs`, so in the
  built app only), with its own registration in `~/Jarvis/Data/openai-client.json`. Kimi and OpenCode still get the library's name.

### 2026-12-23: What Freefall had and Jarvis didn't

- Compared with Freefall 0.3.1 (MIT). Built, in this order:
  1. **Live calls see the screen** while they last (`voice/livewatch.mjs`, `jarvis-hands watch`). At most a picture a second for Gemini;
     for OpenAI every two seconds, more often just after Jarvis acts. Every three seconds when it's quiet. Only when something changed. Same masking and Private mode as every picture.
  2. **"Listen while I talk"**: Google's `gemini-live-duplex-1` (`voice/geminiduplex.mjs`). Off by default, Gemini only, and says so.
     Saying "stop" ends what Jarvis is doing but not the call.
  3. **Password managers** are blacked out of pictures, and Jarvis doesn't read, click or type in them.
  4. **More questions first**: quit, close, card numbers, and risky buttons in Hindi written with Latin letters.
  5. **"See it work first"** on the welcome page: three instant commands read for real, nothing done, no key needed.
  6. **"Steady pointer"** (General page, off by default): in Drive, small drift from a head pointer or joystick doesn't pause Jarvis.
- **Differs from Freefall:** whole pictures, not only the part that changed; no extra "sensitive" pointer level; username fields and
  "Sign in" buttons don't ask, because the owner's list doesn't have them.
- **Left out:** its Windows and Linux apps, installers, command line, the separate model that judges safety, and picking a model by itself.
- **Try first:** a Gemini Live call ("what am I looking at?", then switch windows and ask again), then the same with "Listen while I
  talk", then 1Password or Passwords open beside another app and "what's on my screen?".

### 2026-12-23: Why Jarvis was slow

- **Cause: 53 to 55 seconds for every picture of a window.** Apple's `screencapture` saves it in 0.1 s, then tags the file for
  Spotlight. Spotlight was stuck on the owner's Mac, so the tool hung until that timed out, and the helper waited for it. In
  the five finished tasks of 22 December that took such pictures it was 90% of the time. Pictures of the whole screen never
  used the tool. macOS' own log shows it: `log show --predicate 'process == "screencapture"'` (`MDItemSetAttributes failed`).
- Window pictures now come straight from ScreenCaptureKit (`direct` in `shot.swift`), between the same password searches and
  with the same Private mode checks. Nothing new is sent to anyone. The tool stays for older macOS, as the way back and for
  the crosshair, and is ended once its picture is saved, or after 6 s without one.
- Before macOS 26 a window's child windows are left out of its picture: there they are squeezed into the same size, which would
  put a password's black box beside its field. That path was tried on macOS 27 only, on a test window.
- `timing` lines now also say `look` (taking pictures), `tools` and `ai` (waiting for the model), and Live calls have lines of
  their own (`core/turnclock.mjs`). When someone stopped talking in a Live call is a guess from how loud the microphone was.
- **Not tried in the real app yet:** the checks pass and the new build is installed, but no window picture was taken with it. Ask
  "what's in this window?", then run `node agent/bench/speed.mjs 1`: "taking pictures" should be about a second or less.
- **Measured, not changed:** about 1.7 s for each trip to the model (Sonnet, thinking on high), 2 to 5 trips a task; 0.4 to 0.5 s
  writing an `act_in_app` call, so acting while it's written isn't worth it. Not measured: a spoken Classic request (none in
  the log yet) and thinking on low. **Waiting for the owner:** `open` handing back the app's buttons and text (one trip less,
  but it sends more to the provider), and a lower thinking level.

### 2026-12-22: One window, and a page for what Jarvis can do

- The owner found two ways to close side by side (Quit and the X), a window that changed size, and too many features to
  find. Now: one `PANEL_SIZE`, the pages in named groups with icons, Quit and updates on the General page, and the gear, Back
  and `panel_view` are gone. The old Home list is the page Recent.
- "What I can do" (`ui/panel/features.js`): every ability in five tabs with a search. Try it fills Home's ask field and sends
  nothing; a row that needs something first says so and leads there. **A new ability needs a row there**, and
  `tests/ui/features.test.mjs` checks that every row leads somewhere.
- Tried in a browser with sample data (no AI, Guide mode, Windows, an update, a low screen), then by the owner in the real app: it all works.

### 2026-12-22: Phase 7

- The Python skills are gone. Eight abilities took their place in `agent/src/skills/builtin/`: `weather`, `calendar`,
  `send_message`, `computer_settings`, `computer_health`, `youtube`, `find_flights`, `work_on_file`. How they plug in and what
  a new one needs is at the top of `skills/builtin.mjs`; they follow the mode, Private mode and the questions like any tool.
- **Differs from the plan:** the calendar is the Mac's own (EventKit, `hands/calendar.swift`), not Google's web service, which
  needs a file from a developer console. A Google calendar is there once it's added in System Settings. The old web search was
  dropped, the agent has one. The video player is part of `youtube` and `open`.
- YouTube's terms forbid programs reading its pages, so words open the search page and the model clicks the video there.
  Trending lists and downloads were left out for the same reason; captions are read from the page's own transcript.
- Google Flights has no public API. The link that fills in the search isn't documented; it was tried in a real browser and
  works except for premium economy, which the model picks on the page.
- `send_message` works Messages and WhatsApp through `act_in_app`. It only sends when the open chat has exactly the name asked
  for, asks with the person and the words, and presses Return once. Telegram is left out: its chat can't be checked.
- `work_on_file` uses only Node and what macOS comes with. It never writes over a file; making one needs "Allow file edits".
- A yes an ability asked for itself now belongs to that one call (`preapproved` in `tools.mjs`), and an ability that runs out
  of time is told to stop (`signal`).
- On start, Jarvis takes the old `mark-skills` connection out of `mcp.json`, only when it is exactly what Jarvis wrote.
- Reviewed by a fresh agent; its 11 findings are fixed. Worth knowing: `expect` on a key step makes the hands helper compare the
  whole text box and the window's name in the moment it presses the key; a yes/no question is now drawn whole (it was cut
  after 7 lines), so a message is 500 characters at most; Stop ends a helper an ability is waiting for; and a table whose
  numbers look like 1.234 gives no sums until the user says what the point means.

### 2026-12-22: Phase 6

- Macros: "run <name>" repeats a task without the AI (`core/macros.mjs`, rules adapted from Freefall's routines). New Macros
  tab under Abilities, a `macro` tool for doing it by voice.
- `jarvis mcp`: Claude Code, Codex or Cursor can use the running app (`connections/outside.mjs`). Switch and setup text under
  Abilities > Connections. Their tasks run as operator agents with fewer rights than the user's own.
- Errors now say what kind they are: `declined` (the user said no) and `refused` (mode, Private mode or a safety rule).
- **Differs from the plan:** a macro is offered the second time the same steps are done, not after every task; a question each
  time would be a nuisance. The last task can always be saved from the page or by asking.
- A review by a fresh agent found 12 problems, all fixed with a test where one was possible. The worst: a sign-in could be saved
  with its password in the request, an outside task could open the user's files, and Esc twice let an outside app start again.
- `open` now also checks the app a link is opened in, so a program can't be started by its path that way.

### 2026-12-22: Phase 5

- One place takes pictures (`shared/shot.swift`) and it hides password fields first (`shared/mask.swift`, adapted from
  Freefall). No check possible means no picture, with the reason (`held`). Covers screenshots, window pictures, circled
  areas, the area snap, Live calls and the phone's screen view.
- Private mode: one app, picked under "What I can see". Kept in the hands helper and in `safety/privateapp.mjs`.
- Who gets what: a line in the command centre and a step in the setup guide ("I agree"), both from `safety/whogets.mjs`.
- App notes: by voice (`app_note`, shown and asked before saving) or on the Memory page.
- The panel now marks its messages with `via: 'panel'`. Private mode only listens to those; the mode picker no longer makes
  Jarvis say the new mode aloud when it is changed there.
- Two older bugs fixed on the way: a background agent stopped in the middle of acting could start one more helper, which
  then clicked on alone (`leaving` in `agentrun.mjs`); and two processes taking a picture in the same millisecond used one file.
- Reviewed by a fresh agent; its 14 findings are fixed. Worth knowing: a window list without the hidden apps can't tell
  what a click would really hit, so `topWindow` and `offLimits` look at all of them; switching Private mode ends what is
  running and drops what was started before; a router is never said to pass a request to the maker of the model.
- **Differs from the plan:** `mask.swift` is in `shared/`, because the voice helper takes pictures too. `snapshot.rs` takes none.

### 2026-12-22: Phase 4

- Instant commands in English and Spanish (`core/instant.mjs`, ported from Freefall). They run outside the model's queue but
  through the same mode, questions and helper. Double and right clicks, and anything unclear, go to the model.
- While the talk keys are held, scroll, tab and zoom start once the words hold still for 350 ms. The model is told what was
  already done. No screenshot is taken ahead: requests don't carry one, the model asks for it.
- `quick` plans in the Mac helper skip reading the window. The Windows helper ignores `quick`, so a click by voice there goes
  to the model.
- Spoken replies also by OpenAI and by the Mac's own voice; Live calls also with OpenAI; phone notes also by OpenAI or on this
  Mac. Gemini stays first. New setups start on Gemini's voice; a saved pick is never changed.
- "Skip Allow prompts" no longer skips sending, deleting, paying and passwords (`always` in `safety.mjs` and `tools.mjs`).
  For commands it works the other way round: only programs known to be harmless (`MAKES`, `MAKES_WITH`) skip the question.
  Scripts, inline code, unreadable commands and unknown programs always ask, because their text doesn't show what they do.
- `timing` lines in the log and `agent/bench/speed.mjs`. Measured so far: 3 ms from words to the helper, about 35 ms for the
  helper to start. There are no numbers from before this phase: the log didn't have them.
- **Not built: acting while the model still writes.** `write` in the timing lines says how much it could save; decide after
  some days of real use.
- Reviewed by a fresh agent; its 13 findings are fixed. Worth knowing: an early command is matched by what it does, not by its
  words, so "next tab… please" runs once; a yes to use the mouse never carries over to an instant command; in an OpenAI call
  nothing is said while they speak, since OpenAI answers their words by itself.

### 2026-12-22: Phase 3

- Four modes, checked in `safety/modes.mjs` and again in the hands helper (`modes.swift`). Changed from the panel, the tray
  menu or by asking (`set_mode`). By voice, a mode that lets it do more always asks. Drive asks once before its first use.
- **Changed behaviour:** clicking and typing go by the mode. "Allow file edits and commands" covers only those two. An
  operator agent and phone taps no longer need it either.
- Risky words are in one list (`riskwords.mjs`, with Freefall's words) that also writes the Swift and Rust copies. Only
  action words: "sign in", "forward" and nouns like "payment" are left out, or it would ask all the time.
- New questions: Return in a message box, keys that delete, a button under a click by position, and typing a password.
- Questions count down from 45 seconds and end in no (`core/asks.mjs`). The buttons keep their names, "Allow" and "Don't
  allow"; the plan's "Now" would suggest that waiting also means yes.
- Esc twice stops everything, in any app, working agents included (`esc2.rs`).
- Fixed on the way: a stopped background agent left its hands helper running, which then finished its clicks alone.
- Reviewed by a fresh agent; its 11 findings are fixed, except the Windows gaps under Known problems. Worth knowing: a yes
  covers only the button or field it named (`said`), and Esc twice also ends commands with everything they started.

### 2026-12-22: Phase 2

- The icon opens a command centre in the middle of the screen: ask, model, output, microphone, Live voice, what's
  running. The settings pages are behind its Settings button.
- Gemini is listed first and is the automatic first pick (`models/pickorder.mjs`). A saved pick that works is never changed.
- `output:…` is one choice for what Settings splits in three (`voice/output.mjs`). Key fields now link to the page where
  the key is made (`keypage:…`).
- Reviewed by a fresh agent; its 11 findings are fixed. Worth knowing: a model that stops working is replaced by another
  from the same service first, and whether it's listening is part of the panel's state, not an event.
- Checked in the real app: it opens centred. The owner tried it and it works.

### 2026-12-22: Phase 1

- Moved everything to `apps/`, `agent/src` and `agent/tests` with `git mv`. No behaviour changes. The folder map is in
  [ARCHITECTURE.md](ARCHITECTURE.md); old and new names are easiest to match with `git log --follow <file>`.
- `scripts/local-identity.sh` (adapted from Freefall) makes a "Jarvis Self-Signed" certificate in its own keychain.
  `build.sh` uses it for release builds and puts the keychain search list back afterwards.
- Added ESLint, type checks for files that start with `// @ts-check`, clippy, and `scripts/check.sh`, which runs
  everything. ESLint found 16 leftovers (unused variables and the old pixel-letter code in `overlay/agent.js`); removed.
- **Differs from the plan:** `sidekick.mjs` is not split yet. Many tests match its source text, so each part is moved
  out in the phase that changes it. `cargo fmt` isn't part of the checks: it would rewrite 208 places in old files.

### 2026-12-22: Phase 0

- Compared both codebases and agreed the plan.
- Replaced `AGENTS.md` with `CLAUDE.md`; added this file, `CONTRIBUTING.md` and the decision pages.
- The test suite was red at the start: one test needed the deleted `LICENSES/` folder. It now checks the font credit
  only when that folder exists.
- `npm test` now runs files in parallel and reports every failure, not only the first.
- Baseline: 110 agent test files and 28 Rust tests pass.
