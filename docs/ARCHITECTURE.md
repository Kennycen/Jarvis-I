# Architecture

JARVIS is one desktop app (a Tauri app) plus a Python skills server and an optional phone page.

```mermaid
flowchart LR
  Overlay["Overlay (app/jarvis)<br/>orb, drawing, cards"] <--> Shell["Shell (app/tauri/src-tauri)<br/>Rust windows + macOS helpers"]
  Setup["Setup guide (app/onboarding)"] <--> Shell
  Settings["Settings (app/panel)"] <--> Shell
  Shell <--> Agent["Agent (app/tauri/sidecar)<br/>Node: brain, tools, safety"]
  Agent <--> Gemini["Gemini (free key)"]
  Agent <-->|MCP over stdio| Skills["Skills (skills/)<br/>Python MCP server"]
  Agent <-->|HTTPS + WebSocket, Wi-Fi only| Phone["Phone page"]
```

## Folders, in plain words

| Folder | Plain meaning |
|---|---|
| `app/tauri/src-tauri` | **Shell** |
| `app/tauri/sidecar` | **Agent** |
| `app/jarvis` | **Overlay** |
| `app/onboarding` | **Setup** guide |
| `app/panel` | **Settings** window |
| `app/phone` | **Phone** page |
| `skills/` | Extra skills (Python) |
| `scripts/` | Setup and build |
| `LICENSES/` | Licences and notices |
| `docs/` | This page, design notes, art |

The old names (`tauri`, `src-tauri`, `sidecar`, `jarvis`, `onboarding`, `panel`) were kept on purpose: the Tauri tools expect `src-tauri`, the web pages load each other by these names, and over a hundred tests and comments refer to them. Only `showcase/` became `app/`.

**Shell (`app/tauri/src-tauri`).** The Rust program that owns the windows, the global keys and the menu bar icon. `build.rs` compiles the small Swift helpers in `hands/` (finds real buttons through macOS accessibility and clicks) and `voice/` (microphone and speech). The Windows and Linux folders are Eric's and are not built here.

**Agent (`app/tauri/sidecar`).** A Node program started by the shell. It runs the conversation (`sidekick.mjs`), the Gemini voice and chat (`live.mjs`, `gemini.mjs`), the tools (`tools.mjs`), the safety checks that every risky action must pass (`safety.mjs`), memory, jobs and MCP connections (`mcp.mjs`). Its tests are in `test/` and run with `npm test`.

**Overlay (`app/jarvis`).** Plain browser JavaScript drawn full-screen over the desktop: the orb, the pointing, the drawings and the cards (mind map, flow, timeline, map and so on). It talks only to the shell.

**Setup (`app/onboarding`).** The first-run guide: asks your name, takes the Gemini key in a window, and demos what JARVIS can do.

**Settings (`app/panel`).** The settings window: voices, connections and keys, safety switches, and the phone pairing page.

**Skills (`skills/`).** Mark LV's skills (weather, web search, system settings, documents, flights, calendar and more) as a Python MCP server. The agent starts it and sees its tools like any other. Secrets are passed in from the keychain, never stored here.

**Phone (`app/phone` + `app/tauri/sidecar/phone/`).** `app/phone` is the page the phone opens (plain HTML, CSS and JS, no inline scripts). The agent serves it, only once the user switches it on (Settings → Phone or the setup guide), over HTTPS on the local network (port 8443). It uses the same agent, so the phone shares memory and tools with the desk. The parts, one file each:

| File | Does |
|---|---|
| `phone/control.mjs` | on/off, QR code, linked phones; what the panel and the guide show (`phone.state()`) |
| `phone/server.mjs` | HTTPS + WebSocket server, long-poll fallback, screen frames only while a phone is watching |
| `phone/pairing.mjs` | 8-letter codes (5 minutes, 10 wrong tries), device tokens kept only as SHA-256 hashes |
| `phone/cert.mjs` | the self-signed certificate (openssl), in `~/Jarvis/Data/phone/` |
| `phone/lan.mjs` | picks the Wi-Fi address (skips VPN and virtual adapters) |
| `phone/feed.mjs` | turns the agent's messages into the phone's chat feed |
| `phone/transcribe.mjs` | phone voice notes to text with Gemini |
| `phone/quick.mjs` | the quick buttons (play/pause, volume, mute, lock) |

Every phone action is checked by `checkPhoneAction` in `safety.mjs`; a tap also goes through the hands helper's `HANDS_OFF` list. Masked asks (keys) never reach a phone.

**Mark LV skills hook-up (`app/tauri/sidecar/markskills.mjs`).** `scripts/setup.sh` runs it to add the Python skills server to the agent's MCP list as `mark-skills`. The Gemini key isn't written there: the entry holds the mark `@jarvis-gemini-key`, which `mcp.mjs` swaps for the key from the keychain when it starts the server.

**Persona (`app/tauri/sidecar/persona.mjs`).** The JARVIS look's manner (calm, dry, British) and how it addresses you (Sir, Ma'am or your name, picked in the guide or Settings → Appearance). The voice is Gemini's Charon (`GEMINI_LOOK_VOICES` in `gemini.mjs`) with a British-accent style prompt, not a copy of the film voice.

**Scripts.** `scripts/setup.sh` does the one-time install; `scripts/build.sh` builds the app (`scripts/build.sh dev` for a quick debug build); `scripts/check-paths.sh` fails if an old `showcase/` path creeps back.

## Where to add a skill

- **Python** (weather-style tools that call web APIs or the OS): add a file to `skills/tools/` with a tool description and a `run(parameters)` function; the server picks it up. Add a test in `skills/tests/`.
- **Node** (tools that need the screen, files or the overlay): add it in `app/tauri/sidecar/tools.mjs`, route it through `safety.mjs`, and add a test in `app/tauri/sidecar/test/`.

If a tool does something risky (changes settings, sends messages, deletes), make sure the safety layer asks the user first.

## Where data lives

Keys: the macOS keychain. Everything else (memory, settings, phone certificate and pairings): `~/Jarvis/Data`. Nothing secret belongs in this folder.
