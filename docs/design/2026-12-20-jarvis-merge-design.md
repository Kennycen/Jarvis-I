# JARVIS — merging EricTechPro/jarvis with Mark LV

Date: 2026-12-20 · Size: project · Status: awaiting approval

## Intent

One personal desktop assistant that feels like JARVIS from Iron Man. It talks to you,
looks at your screen, points at things and draws on them, opens visuals (diagrams,
charts, maps) in their own windows, and can be driven from your phone. It runs on
the free Gemini API key. The user isn't a developer, so nothing in everyday use
should need a terminal, and anything the app needs (like a key) is asked for in a
window.

It's a private hobby project: it runs on the user's Mac and is never published.

## Goals

1. **All of Eric's Jarvis.** Voice (Classic and Gemini Live), on-screen pointing and
   drawing, visual cards (mind map, flow, timeline, table, bars, map, math,
   molecule, 3D model, quiz…), second-brain notes, setup guide, settings panel,
   safety layer, skills, jobs, focus mode, MCP connections. Kept working, not
   rewritten.
2. **Mark LV's skills that Jarvis lacks**, available to the same assistant:
   weather, YouTube summaries, multi-mode web search (news / research / price /
   compare), computer settings (volume, brightness, Wi-Fi, dark mode), system
   monitor (CPU, RAM, temperature), sending messages (WhatsApp/Telegram), flight
   finder, document reading (PDF, Word, PowerPoint, Excel), video playback, and
   the user's own Google Calendar plugin.
3. **Phone remote**, smoother and more reliable than Mark LV's. Details below.
4. **JARVIS personality and voice.** A calm, dry, British-butler manner that calls
   the user "sir", using the closest Gemini voice.
5. **A folder layout a future developer can understand in five minutes**, with a
   plain README and an architecture page.

## Non-goals

- No git commits or pushes. The user handles git.
- Builds for macOS (Apple silicon) only. Windows and Linux code stays but isn't built.
- No porting of Mark LV's PyQt HUD, avatar or orb; Jarvis's own look replaces them.
- Phone control works on the home Wi-Fi only. Away-from-home access (e.g. via
  Tailscale) can come later.
- Mark LV skills Jarvis already covers aren't ported: open app, file control,
  browser control, desktop, computer control, reminders, code helper, dev agent.
  Game updater isn't ported either.

## Anti-goals (failure even if it "works")

- Needing the terminal for daily use, or for adding a key.
- An API key, token or certificate in any file inside the project folder.
- A phone that can control the PC without having been paired first.
- Using a clone of Paul Bettany's voice or audio taken from the films.
- Breaking Jarvis's existing tests (`npm test` in the sidecar must stay green).

## Constraints

- Machine: macOS 27.2, Apple silicon, Node 22, Python 3.12, Xcode command-line
  tools. **Rust is not installed.** It gets installed per-user with rustup, no sudo.
- Licences: Jarvis is AGPL-3.0 and Mark LV is CC BY-NC 4.0. Mixing them is fine
  for private use, but the result must never be published.
- macOS permissions (Accessibility, Screen Recording, Microphone) are tied to the
  app's code signature. Use `build.sh`'s "Jarvis Self-Signed" certificate route so
  rebuilds don't reset the permissions.
- Gemini free tier: watch rate limits. Skills that call Gemini themselves use the
  same key and must fail politely on a 429.

## Approaches considered

| | Approach | Trade-off |
|---|---|---|
| **A (chosen)** | Eric's Jarvis is the base app. Mark LV's Python skills are wrapped as an MCP tool server that Jarvis connects to. The phone remote is rebuilt inside Jarvis's Node sidecar. | One app, one voice, one setup. Reuses ~40k lines that already work. Needs Rust installed once and a build from source. |
| B | Mark LV is the base, with Eric's features rebuilt in Python. | About 40k lines to rewrite, and pointing at real buttons needs native macOS code. Slow to build and weaker. |
| C | Run both apps side by side and link them. | Two voices, two setups, two windows. Confusing for a non-technical user. |

The user picked A.

## Design

### 1. Where it lives

- New folder `~/Desktop/JARVIS`: a fresh clone of EricTechPro/jarvis, keeping its
  git history and its remote renamed to `upstream`, so Eric's updates can be pulled
  in later.
- `~/Desktop/Mark-LIV` stays as it is (the orb work in progress is left alone).
  It's only a source for skills to copy from. Its `.gitignore` gets fixed:
  comments on the same line as a pattern break that pattern, so `config/api_keys.json`,
  `config/certs/`, tokens and client secrets are not ignored right now.
- This design moves to `~/Desktop/JARVIS/docs/design/` once that folder exists.

### 2. Folder layout

```
JARVIS/
├── README.md              plain-language: what it is, install, first run, phone pairing
├── docs/
│   ├── ARCHITECTURE.md    one diagram + one paragraph per part below
│   └── design/            this document and the plan
├── app/                   was showcase/ — the desktop app
│   ├── shell/             was tauri/src-tauri — Rust window shell + macOS Swift helpers
│   ├── agent/             was tauri/sidecar — Node agent (brain, tools, safety, phone server)
│   ├── overlay/           was jarvis/ — on-screen orb, drawing, cards
│   ├── setup/             was onboarding/ — first-run guide
│   ├── settings/          was panel/ — settings window
│   └── phone/             NEW — the phone page (served by agent/phone.mjs)
├── skills/                NEW — Mark LV skills as a Python MCP server
│   ├── server.py
│   ├── tools/             one file per skill, copied from Mark LV actions/ + plugins/
│   ├── requirements.txt
│   └── tests/
├── scripts/
│   ├── setup.sh           one-time: Rust, npm, Python venv, signing cert, build
│   └── build.sh           was showcase/tauri/build.sh
└── LICENSES/              AGPL (Jarvis), CC BY-NC (Mark LV), third-party notices
```

- Remove: `slides/` (talk deck, ~30 MB), `.github/` release, feed and dependabot
  workflows, `get.sh` and `get.ps1` (they install Eric's published build, not this one).
- Every path the rename touches gets updated: `build.sh`, `build.rs`,
  `tauri.conf.json` (`frontendDist`, `externalBin`), the sidecar `bundle.sh`, and the
  test runner. Builder's call: if a rename turns out tangled with Tauri's
  conventions (for example `src-tauri` being expected by the CLI), keep that one name
  and record why in ARCHITECTURE.md.

### 3. Mark LV skills → `skills/` MCP server

- Python 3.12 venv at `skills/.venv`, made by `scripts/setup.sh`. Built on the
  official `mcp` Python SDK (FastMCP), speaking stdio.
- Each tool file keeps Mark LV's `TOOL`/`PLUGIN` dict and `run(parameters, player=None)`.
  `server.py` turns each dict into an MCP tool (Gemini's OBJECT/STRING schema
  becomes JSON Schema). `player` becomes a small stub whose `write_log` writes to
  stderr, which the MCP client keeps as a log.
- Imports from Mark LV's `core/` (the `gemini` model ladder, `undo`, `confirm`) are
  copied into `skills/core/` as needed. `confirm` is replaced by "proceed": Jarvis's
  own safety layer (`checkMcpCall`) already asks the user before a risky MCP call,
  so shutdown, restart and Wi-Fi are listed as risky there.
- Video playback: there's no HUD, so `video_player` opens the video in the
  default browser (YouTube link or a search result). Builder's call: use a Jarvis
  `clip` card instead if it can embed video.
- Keys: the skills read `GEMINI_API_KEY` (plus plugin-specific keys, such as the
  Google Calendar client secret) from their environment. Jarvis's MCP entry
  stores them with its existing `@jarvis-secret` mark in the system keychain,
  never in a file. When a skill needs a key it doesn't have, it returns a message
  telling the user to add it in Settings → Connections, and that page has a field
  for it. Google Calendar's OAuth token file lives under
  `~/Jarvis/Data/skills/`, outside the project.
- Registration: on first launch the agent adds a `mark-skills` entry to
  `~/Jarvis/Data/mcp.json` pointing at the venv's python and `server.py`, if it
  isn't there already.
- Check: confirm Jarvis's Gemini **Live** mode can call MCP tools. If it can't, those
  tools work in Classic only, and Live hands off to Classic for them the way it
  already does for other slow work.

### 4. Phone remote (`app/agent/phone.mjs` + `app/phone/`)

Mark LV's phone dashboard was a separate FastAPI server with its own login and
its own Gemini session. Here, the phone talks to **the same agent** the desktop
uses. Phone commands get the same memory, the same tools and the same accurate
pointing and clicking (Jarvis's Swift accessibility helper finds real buttons
instead of guessing pixels), which is where the "smoother and more accurate" comes
from.

- **Server:** HTTPS plus WebSocket on the LAN, port 8443, started by the agent when
  "Phone remote" is turned on in Settings (off by default). A self-signed
  certificate is made once with `openssl` into `~/Jarvis/Data/phone/` (outside the
  project). HTTPS is required for the phone's microphone.
- **Pairing:** Settings → Phone shows a QR code holding the LAN address and a
  one-time code that expires in 5 minutes. Scanning it pairs the phone, which keeps a
  long-lived device token. Paired phones are listed in Settings and each can be
  removed. A request without a valid token gets nothing.
- **Phone page** (mobile-first, works as a home-screen web app, matches Jarvis's
  look):
  - The orb and status (listening / thinking / speaking), plus a chat of the
    conversation so far, including replies to things said at the desk.
  - **Hold to talk:** records audio, which the agent transcribes with Gemini and
    handles exactly like a typed question. Also a text box.
  - **Live screen view:** a downscaled screenshot about once a second while open,
    paused when the page is hidden. Tapping the view sends a "tap here" click.
    That's off until turned on in Settings, and it goes through the same safety
    rules as the agent's own clicks.
  - **Quick buttons:** play/pause media, volume up/down/mute, lock screen, mute
    JARVIS's mic, stop talking. These map straight to existing tools, without the
    model.
  - **Reply on phone** switch: reads the answer aloud on the phone with its own
    speech voice. Off means JARVIS speaks on the PC.
  - Cards JARVIS draws show on the phone too, as images (Jarvis already renders
    cards to images in `cardimage.mjs`).
  - Reconnects by itself after a Wi-Fi drop, with a visible "reconnecting" state.
- **Into the agent:** phone text goes through the same function the ask bar's typed
  input reaches in `sidekick.mjs`, tagged `via: 'phone'`. Replies and status are
  broadcast to connected phones from the same place the overlay gets them.

### 5. JARVIS personality and voice

- Default name "JARVIS", default look the orb.
- Live voice: audition the prebuilt Gemini Live voices and default to the calmest,
  deepest male one (candidates: Charon, Orus, Iapetus, Algieba). It stays
  changeable in Settings.
- Persona added to the system prompt: composed, dry wit, British phrasing,
  addresses the user as "sir" (changeable in Setup → About you), brief by default.
- Optional: Eric's Fish Audio voice support stays (paid, BYO key). No cloned voice
  is set up or suggested.

### 6. Setup for a non-technical user

- `scripts/setup.sh` runs once (I run it for this machine): it installs Rust if
  missing, runs `npm ci`, makes the Python venv, creates the signing certificate,
  builds `Jarvis.app` and copies it to `/Applications`. After that it's opened like
  any app.
- First launch runs Eric's setup guide (permissions → connect AI with the Gemini
  key → replies → shortcuts → about you), with one added step: "Use from your phone?"
  (shows the QR code, skippable).
- Safety default: "allow actions" stays off until the user turns it on in the
  guide. The guide explains in one line that PC control needs it.

## Verification

- `npm test` in `app/agent` is green, with new tests for phone pairing (expired
  code, bad token, revoked device) and the phone → ask routing.
- `skills/tests`: every tool is listed by the server with a valid schema. Each
  tool's `run` is smoke-tested with network calls stubbed. A missing key returns
  the "add it in Settings" message.
- On the real machine: build, open, do the setup with a Gemini key, ask for a
  mind map, ask "what's the weather", ask it to point at a button, pair the phone,
  ask from the phone, watch the screen view, use a quick button.

## Left to the builder

- Exact renames where Tauri resists them (see §2), Live-vs-MCP routing (§3), whether
  video uses a clip card (§3), and the voice pick by ear (§5).
- Phone page visual details, within Jarvis's existing look.
- How the agent detects the LAN address when there are several network interfaces
  (pick the Wi-Fi one; let Settings show and change it).

## Order of work

0. Fix Mark-LIV's `.gitignore`. Clone Jarvis, install Rust, **build it unchanged
   and run it on this Mac.** This proves the toolchain and macOS 27 before anything
   is changed.
1. Restructure the folders, write the README and ARCHITECTURE, set the persona and
   voice. Rebuild, then `npm test`.
2. `skills/` MCP server and auto-registration.
3. Phone remote.
4. End-to-end check on the real machine and the phone.
