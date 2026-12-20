# JARVIS Merge Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build EricTechPro/jarvis on this Mac as the base app. Add Mark LV's skills through a Python MCP server and a paired phone remote that talks to the same agent, with a JARVIS persona and a layout future developers can follow.

**Architecture:** The Tauri shell, Node agent ("sidecar") and overlay web files are Eric's, kept as they are apart from the top-level rename `showcase/` → `app/`. Mark LV skills run as a stdio MCP server in `skills/` (Python venv), registered in `~/Jarvis/Data/mcp.json` by `scripts/setup.sh`. The phone remote is a new HTTPS/WebSocket server inside the agent (`app/tauri/sidecar/phone/`). It feeds phone text into the same `enqueue()` path the voice uses and mirrors `ui()` messages back to the phone.

**Tech Stack:** Rust + Tauri 2, Node 22 (ESM, the sidecar's own `node test/run.mjs` runner), Swift helpers (built by `build.rs`), Python 3.12 + `mcp` SDK (FastMCP) + pytest, `@google/genai` (already a sidecar dependency), `qrcode` (npm, new).

**Spec:** `docs/superpowers/specs/2026-12-20-jarvis-merge-design.md` (moves to `~/Desktop/JARVIS/docs/design/` in Task 2)

## Global Constraints

- Project root: `/Users/kennycen/Desktop/JARVIS`. Mark LV source (read-only, except Task 0): `/Users/kennycen/Desktop/Mark-LIV`.
- **No git commits or pushes, ever.** The user's preference. Every task ends with changes left in the working tree.
- No API key, token, certificate or private key in any file inside the project folder. Secrets live in the macOS keychain (Jarvis's `secrets.mjs`) or under `~/Jarvis/Data/`.
- Phone remote is off by default (`config.phoneEnabled = false`). Phone tap-to-click is off by default (`config.phoneTapClicks = false`). Allow-actions keeps Eric's default (off).
- Phone: port `8443`, LAN only, HTTPS. Pairing code expires in 5 minutes (`300000` ms). Device tokens are stored only as SHA-256 hashes.
- Live voice default for the JARVIS look: `Charon` (already `GEMINI_LOOK_VOICES.jarvis` in `gemini.mjs`). Users can change it in Settings.
- Persona: composed, dry wit, British phrasing, brief by default, addresses the user as `config.address` (default `"sir"`).
- Never set up or suggest a cloned Paul Bettany / film voice.
- Build target: macOS Apple silicon only. The sidecar's `npm test` must stay green after every task.
- Skills that hit a missing key return exactly: `"I need a key for {service} first. Add it in Settings → Connections → mark-skills."` A Gemini 429 returns exactly: `"Gemini's free quota is used up for the moment, sir. Try again in a minute."`

## Review Focus

1. **The PC asks "Allow?" while the user is on the phone.** The phone must show the yes/no, and answering there must resolve it. Otherwise phone commands silently stall. Covered by Task 8 `answer_from_phone_resolves_ask`.
2. **The Mac has several network interfaces** (VPN `utun*`, `bridge*`, IPv6). The QR code must carry the Wi-Fi IPv4 address. Covered by Task 7 `pickLanAddress` tests.
3. **The phone page is left open, or the screen goes to sleep.** Screen-view capture must stop when no visible viewer remains, to avoid burning CPU. Covered by Task 8 `capture_stops_without_viewers`.
4. **Gemini free-tier 429** in a skill or in phone transcription. The user gets the fixed quota sentence, not a stack trace. Covered by Task 5 `test_quota_message` and Task 8 `transcribe_quota_message`.
5. **A phone reconnects mid-reply, or two phones are paired.** Both get the reply, and a reconnecting phone gets the recent history (last 50 entries) without duplicates. Covered by Task 8 `history_on_reconnect` and `broadcast_to_all_authed`.

---

### Task 0: Protect Mark-LIV's secrets

**Files:**
- Modify: `/Users/kennycen/Desktop/Mark-LIV/.gitignore` (every line that has a pattern followed by `#`)

- [ ] **Step 1: Check what's currently ignored.** Run in Mark-LIV: `for f in config/api_keys.json config/certs/jarvis.key config/client_secret.json config/token_calendar.json; do git check-ignore -q $f && echo ok $f || echo EXPOSED $f; done`. Expected: 4× `EXPOSED`.
- [ ] **Step 2: Move each trailing comment onto its own line above the pattern.** Git has no inline comments, so `pattern   # text` never matches.
- [ ] **Step 3: Run Step 1 again.** Expected: 4× `ok`. Also `git status --short` no longer lists those files.

### Task 1: Baseline: Eric's Jarvis builds and runs unchanged

**Files:** none modified. Creates `/Users/kennycen/Desktop/JARVIS` (clone).

- [ ] **Step 1: Clone.** `git clone https://github.com/EricTechPro/jarvis.git ~/Desktop/JARVIS && cd ~/Desktop/JARVIS && git remote rename origin upstream`
- [ ] **Step 2: Install Rust per user.** `curl --proto '=https' --tlsv1.2 -sSf https://sh.rustup.rs | sh -s -- -y`, then `cargo install tauri-cli --version "^2" --locked`. Expected: `cargo tauri --version` prints `tauri-cli 2.x`.
- [ ] **Step 3: Create the "Jarvis Self-Signed" code-signing identity** in the login keychain (openssl: a self-signed cert with `extendedKeyUsage=codeSigning`, exported to `.p12`, `security import … -T /usr/bin/codesign`). Do this in the scratchpad and delete the `.p12`/key files afterwards. Expected: `security find-identity -p codesigning | grep "Jarvis Self-Signed"` prints one line.
- [ ] **Step 4: Run the sidecar tests.** `cd showcase/tauri/sidecar && npm ci && npm test`. Expected: all pass. Record the count in this plan: `BASELINE_TESTS = ____`.
- [ ] **Step 5: Build.** `cd .. && ./build.sh`. Expected: `src-tauri/target/release/bundle/macos/Jarvis.app` exists.
- [ ] **Step 6: Smoke test on the machine.** Open the app and go through setup with the Gemini key. Ask "draw me a mind map of the solar system" and confirm a card appears. **Gate:** if the build or launch fails on macOS 27, stop and report to the user with the error before any other task.

### Task 2: Restructure, docs, licences

**Files:**
- Move: `showcase/` → `app/`, `showcase/tauri/build.sh` → `scripts/build.sh`
- Delete: `slides/`, `.github/`, `get.sh`, `get.ps1`
- Create: `scripts/setup.sh`, `README.md` (replace), `docs/ARCHITECTURE.md`, `docs/design/` (move spec and plan in), `LICENSES/AGPL-3.0.txt` (was `LICENSE`), `LICENSES/CC-BY-NC-4.0-MarkLV.txt` (from Mark-LIV `LICENSE`), `LICENSES/THIRD_PARTY_NOTICES.md`
- Modify: `AGENTS.md` (update paths; drop the release/CI/updater sections; add the rule *"this fork is private: never publish it"*), `app/tauri/src-tauri/tauri.conf.json` only if a path breaks

**Decisions:** keep `tauri/`, `src-tauri/`, `sidecar/`, `jarvis/`, `onboarding/`, `panel/` names. They are referenced by Tauri CLI conventions, HTML `<script src>`, Rust window URLs and 108 test files. `docs/ARCHITECTURE.md` maps each to its plain meaning: shell / agent / overlay / setup / settings.

- [ ] **Step 1: Write the check script** `scripts/check-paths.sh`. It fails if `grep -rn "showcase/" app scripts docs AGENTS.md README.md` matches anything other than prose comments (exclude `sidekick.mjs`'s `showcase` *variable*, since it's the setup guide's demo, not a path).
- [ ] **Step 2: Run it.** Expected: FAIL (the folder isn't renamed yet).
- [ ] **Step 3: Do the moves and deletes.** `scripts/build.sh` `cd`s to `app/tauri` and keeps Eric's script body (its `../desktop.html`, `../jarvis` paths stay valid relative to `app/tauri`).
- [ ] **Step 4: Write `scripts/setup.sh`.** It's idempotent, prints one plain line per stage, and stops with a plain-English message on failure. Stages: Rust present (else rustup) → tauri-cli → `npm ci` in sidecar → `python3.12 -m venv skills/.venv` + `pip install -r skills/requirements.txt` (Task 4 creates the file; skip if missing) → signing identity present (else print the Task 1 Step 3 instructions) → `scripts/build.sh` → copy `Jarvis.app` to `/Applications` (replace existing) → `node app/tauri/sidecar/markskills.mjs register "$ROOT"` (skip if the file is missing).
- [ ] **Step 5: Write `README.md`** for a non-technical reader: what JARVIS does (5 bullets), "Install" (`./scripts/setup.sh`, once), "First run" (setup guide, where to get a free Gemini key: https://aistudio.google.com/apikey), "Use from your phone" (Settings → Phone → scan QR), "Privacy" (stays on your Mac; never publish this folder), and credits (Eric Tech / Roamies / Ken Kai, FatihMakes Mark LV).
- [ ] **Step 6: Write `docs/ARCHITECTURE.md`**: a Mermaid diagram (overlay ↔ shell ↔ agent ↔ {Gemini, MCP skills, phone}), then one paragraph per folder, and "where to add a skill" (Python: `skills/tools/`; Node: `sidecar/tools.mjs`).
- [ ] **Step 7: Verify.** `scripts/check-paths.sh` → PASS. `cd app/tauri/sidecar && npm test` → `BASELINE_TESTS` pass. `scripts/build.sh dev` → exits 0.
- [ ] **Step 8:** No commit (user preference).

### Task 3: JARVIS persona and address

**Files:**
- Create: `app/tauri/sidecar/persona.mjs`, `app/tauri/sidecar/test/persona.test.mjs`
- Modify: `app/tauri/sidecar/sidekick.mjs` (the system-prompt template containing ``Speed: ${userName} is waiting``, and `LIVE_GUIDANCE` use in `livebrain.mjs`), `app/onboarding/onboarding.js` + `index.html` ("About you" step: "What should I call you? sir / ma'am / your name"), `app/panel/panel.js` (same field)

**Interfaces:**
- Produces: `personaLine({ look: string, address: string }) -> string` (empty string unless `look === 'jarvis'`); `DEFAULT_ADDRESS = 'sir'`; config key `config.address`.

- [ ] **Step 1: Write the failing tests** in `test/persona.test.mjs`:
  - `personaLine({look:'jarvis', address:'sir'})` includes `"sir"` and `"British"`, and its length is under 400 characters.
  - `personaLine({look:'sarah', address:'sir'}) === ''`
  - `personaLine({look:'jarvis', address:''})` falls back to `'sir'`.
  - The Classic system prompt and the Live system instruction both contain `personaLine(...)` output when the look is `jarvis`. Assert through whatever exported prompt builder exists; if none is exported, export the builder (no behaviour change) and test that.
- [ ] **Step 2: Run** `npm test`. Expected: FAIL on `persona.test.mjs`.
- [ ] **Step 3: Implement** `persona.mjs`, wire it into both prompts, and add the address field to onboarding and the panel (saved via the existing `chat_`/`set_` guide messages pattern into `config.address`).
- [ ] **Step 4: Run** `npm test`. Expected: all pass.
- [ ] **Step 5: Listen.** Build dev, open a Live call, ask "who are you?". It answers in Charon's voice, briefly, calling the user "sir". Try Orus/Iapetus/Algieba in Settings. If one is clearly closer, change `GEMINI_LOOK_VOICES.jarvis` and note it here.
- [ ] **Step 6:** No commit.

### Task 4: Skills MCP server skeleton

**Files:**
- Create: `skills/server.py`, `skills/registry.py`, `skills/requirements.txt` (`mcp>=1.2,<2`, `pytest`, plus Mark LV deps the ported tools need, added in Task 5), `skills/tools/__init__.py`, `skills/tests/test_registry.py`, `skills/tests/fixtures/echo_tool.py`

**Interfaces:**
- Produces:
  - `gemini_schema_to_json(schema: dict) -> dict`: Gemini `OBJECT/STRING/INTEGER/NUMBER/BOOLEAN/ARRAY` (any case) → JSON Schema lowercase types, recursive over `properties`/`items`; `required` kept; missing schema → `{"type":"object","properties":{}}`.
  - `@dataclass SkillTool(name: str, description: str, input_schema: dict, run: Callable[[dict], str], risk: Literal["read","change","danger"])`
  - `load_tools(folder: Path) -> list[SkillTool]`: imports every `*.py` not starting with `_`, reading `TOOL` or `PLUGIN` dict plus a `run(parameters, player=None, ...)` function. A file that fails to import is skipped with one stderr line, never a crash.
  - `RISK: dict[str, str]`: per-tool-name override, default `"change"`.
  - `annotations_for(risk) -> dict`: `read` → `{"readOnlyHint": True}`; `danger` → `{"destructiveHint": True}`; `change` → `{}`. Jarvis's `checkMcpCall` turns these into allow / ask-always / ask.
  - `server.py`: FastMCP server named `mark-skills` registering every `SkillTool` with its annotations. Calls `run` in a worker thread with a 60 s timeout, and returns any exception as a short spoken-style string.
  - `StubPlayer.write_log(text: str) -> None`: writes to stderr.

- [ ] **Step 1: Write failing tests** in `test_registry.py`:
  - schema conversion of `{"type":"OBJECT","properties":{"city":{"type":"STRING"},"days":{"type":"INTEGER"}},"required":["city"]}` → lowercase equivalent.
  - nested `ARRAY` of `OBJECT` converts.
  - `load_tools(fixtures)` finds `echo_tool`, and its `run({"text":"hi"})` returns `"hi"`.
  - a fixture with a syntax error is skipped, and the others still load.
  - `annotations_for("read") == {"readOnlyHint": True}`, `annotations_for("danger") == {"destructiveHint": True}`.
  - an in-process MCP client (`mcp` SDK memory transport) lists `echo_tool`, and calling it returns `"hi"`.
- [ ] **Step 2: Run** `skills/.venv/bin/python -m pytest skills/tests -q`. Expected: FAIL (ImportError).
- [ ] **Step 3: Implement** `registry.py` and `server.py`.
- [ ] **Step 4: Run** the tests again. Expected: PASS.
- [ ] **Step 5:** No commit.

### Task 5: Port Mark LV skills

**Files:**
- Create: `skills/tools/{weather_report,youtube_video,web_search,computer_settings,system_monitor,send_message,flight_finder,file_processor,video_player,google_calendar}.py`, copied from Mark-LIV `actions/` and `plugins/google_calendar.py`. Create `skills/core/{gemini,undo}.py`, copied from Mark-LIV `core/`, trimmed to what these tools import. Create `skills/common.py` and `skills/tests/test_tools.py`.
- Modify: each copied tool's imports (`from core…` → `from skills.core…`); `confirm` calls → proceed (Jarvis asks via `destructiveHint`); `video_player` → open in the default browser via `webbrowser.open`; Google Calendar token/secret paths → `~/Jarvis/Data/skills/google/`.

**Interfaces:**
- Consumes: Task 4 `load_tools`, `RISK`.
- Produces: `common.need_key(service: str) -> str` (returns the fixed missing-key sentence), `common.QUOTA_MSG` (the fixed 429 sentence), `common.gemini_key() -> str | None` (from env `GEMINI_API_KEY`). `RISK` entries: read = weather_report, web_search, system_monitor, flight_finder, file_processor, youtube_video; change = video_player, google_calendar; danger = computer_settings, send_message.

- [ ] **Step 1: Write failing tests** in `test_tools.py`:
  - `test_all_load`: `load_tools(skills/tools)` names == exactly the 10 above.
  - `test_schemas_valid`: every `input_schema` has `type == "object"`.
  - `test_missing_key`: with `GEMINI_API_KEY` unset, `web_search.run({"query":"x"})` == `need_key("Gemini")`.
  - `test_quota_message`: with `skills.core.gemini` patched to raise an error containing `429 RESOURCE_EXHAUSTED`, `web_search.run({"query":"x"})` == `QUOTA_MSG`.
  - `test_weather_stubbed`: `requests.get` patched to return a canned response → result string contains the city name.
  - `test_video_opens_browser`: `webbrowser.open` patched → `video_player.run({"query":"https://youtu.be/abc"})` calls it once with that URL.
  - `test_calendar_paths_outside_project`: the calendar module's token path starts with `~/Jarvis/Data/skills/google` (expanded).
- [ ] **Step 2: Run** pytest. Expected: FAIL.
- [ ] **Step 3: Copy and adapt the tools.** Add their third-party deps to `skills/requirements.txt`: requests, beautifulsoup4, ddgs, yt-dlp, youtube-transcript-api, psutil, pdfplumber, PyPDF2, python-docx, python-pptx, openpyxl, google-genai, google-api-python-client, google-auth-oauthlib, pyperclip, pyautogui. Map 429s to `QUOTA_MSG` in `skills/core/gemini.py`'s ladder (after the last rung).
- [ ] **Step 4: Run** pytest. Expected: PASS.
- [ ] **Step 5:** No commit.

### Task 6: Register skills with Jarvis (with the Gemini key, without files)

**Files:**
- Create: `app/tauri/sidecar/markskills.mjs`, `app/tauri/sidecar/test/markskills.test.mjs`
- Modify: `app/tauri/sidecar/mcp.mjs` (where `SECRET_MARK` env values are resolved before connecting)

**Interfaces:**
- Produces:
  - `markSkillsEntry(root: string) -> { command, args, env }` → `command: <root>/skills/.venv/bin/python`, `args: ['-I', '<root>/skills/server.py']`, `env: { GEMINI_API_KEY: GEMINI_FROM_JARVIS, PYTHONPATH: root }`.
  - `GEMINI_FROM_JARVIS = '@jarvis-gemini-key'`: a new env mark that `mcp.mjs` resolves on every connect to the Gemini key Jarvis already stores (the same lookup `voiceKeyLogin({provider:'gemini'})` saves to). An unset key resolves to absent, not `''`.
  - `register(root, { file = <DIR>/mcp.json }) -> 'added' | 'updated' | 'same'`: merges into `{ mcpServers }` under `mark-skills`, leaving other servers untouched.
  - CLI: `node markskills.mjs register <root>` prints the result.

- [ ] **Step 1: Write failing tests:** register on a missing file → `'added'` and the file holds only `mark-skills`; registering again → `'same'`; with an existing `github` server → both kept; root moved → `'updated'`; the written file never contains a key-looking string (`/AIza[0-9A-Za-z_-]{20,}/`); `mcp.mjs` resolves `GEMINI_FROM_JARVIS` from a fake store, and an empty store leaves the variable unset.
- [ ] **Step 2: Run** `npm test`. Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** `npm test`. Expected: PASS.
- [ ] **Step 5: Verify on the machine:** `./scripts/setup.sh` (re-run), open JARVIS, ask "what's the weather in Toronto?" and "how hot is my CPU?". Each answers from a mark-skills tool (the tool tag shows). Ask "turn the volume down" and confirm JARVIS asks before acting.
- [ ] **Step 6:** No commit.

### Task 7: Phone pairing and LAN address (pure logic)

**Files:**
- Create: `app/tauri/sidecar/phone/pairing.mjs`, `app/tauri/sidecar/phone/lan.mjs`, `app/tauri/sidecar/test/phonepairing.test.mjs`

**Interfaces:**
- Produces:
  - `createPairing(store, { now = Date.now, ttlMs = 300000 }) -> { code: string /* 8 chars, base32 */, expiresAt: number }`. Only one live code at a time; creating a new one voids the old.
  - `redeem(store, code, deviceName, { now }) -> { id: string, token: string } | null`. Single use, null when expired or wrong. The token is 32 random bytes as base64url; the store keeps `{ id, name, tokenHash: sha256hex, pairedAt, lastSeen }`.
  - `verify(store, token) -> device | null` (constant-time compare, updates `lastSeen`); `revoke(store, id) -> boolean`; `listDevices(store) -> device[]` (no hashes).
  - `store` = `{ read(): Promise<obj>, write(obj): Promise<void> }` backed by `~/Jarvis/Data/phone/devices.json`.
  - `pickLanAddress(interfaces = os.networkInterfaces()) -> string | null`: IPv4 only, not internal. Prefers `en0`, then other `en*`, then any private range (10/8, 172.16/12, 192.168/16). Never `utun*`, `bridge*`, `awdl*`, `llw*`.
- [ ] **Step 1: Write failing tests:** redeem a fresh code → token; the same code again → null; after 300001 ms → null; a new code voids the old; verify a good token → device; a wrong token → null; revoke → verify null; the store never contains the raw token; `pickLanAddress` with `{utun3:[10.8.0.2], en0:[192.168.1.20], bridge100:[192.168.64.1]}` → `192.168.1.20`; IPv6-only → null.
- [ ] **Step 2: Run** `npm test`. Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** `npm test`. Expected: PASS.
- [ ] **Step 5:** No commit.

### Task 8: Phone server wired into the agent

**Files:**
- Create: `app/tauri/sidecar/phone/server.mjs`, `app/tauri/sidecar/phone/cert.mjs`, `app/tauri/sidecar/test/phoneserver.test.mjs`
- Modify: `app/tauri/sidecar/sidekick.mjs` (start/stop on `config.phoneEnabled`; mirror in `ui()`; route phone messages), `app/tauri/sidecar/bundle.sh` (copy `../../phone` → `dist/phone`)

**Interfaces:**
- Consumes: Task 7 functions.
- Produces:
  - `ensureCert(dir) -> { key, cert }`: `openssl req -x509 -newkey rsa:2048 -nodes -days 825 -subj /CN=JARVIS` into `dir` (`~/Jarvis/Data/phone/`), created once.
  - `startPhone({ port = 8443, host = '0.0.0.0', staticDir, store, tls, hooks }) -> { broadcast(msg), viewers(): number, close() }`, where `hooks = { ask(text, via), audio(buf, mime) -> Promise<string>, answer(id, yes), quick(name), tap(x, y), capture() -> Promise<Buffer> }`.
  - HTTP: `GET /` serves `staticDir`; `POST /pair {code, name}` → `{token}` or 401; everything else needs `Authorization: Bearer <token>` or `?t=` on the WebSocket upgrade.
  - WS `/ws` messages in: `{type:'ask',text}`, `{type:'audio',data:base64,mime}`, `{type:'answer',id,yes}`, `{type:'quick',name}` with name ∈ `play_pause|vol_up|vol_down|mute|lock|mic_off|mic_on|stop_talking`, `{type:'tap',x,y}` (0–1 fractions; dropped unless `config.phoneTapClicks`), `{type:'view',on}`. Messages out: mirrored `ui()` msgs whose `kind` ∈ `agent|say|live|ask|speech_text|card`, `{kind:'frame', jpeg: base64}` ~1/s to sockets with view on, `{kind:'history', items}` on connect.
  - History ring of the last 50 outgoing `agent`/`say` entries, deduplicated by message id.
  - `transcribe(buf, mime, key) -> Promise<string>`: one-shot `@google/genai` call using the model `gemini.mjs` uses for one-shot work. A 429 rejects with `QUOTA` and the phone gets the fixed quota sentence.
- Wiring in `sidekick.mjs`: `ask` → `enqueue(text, { interrupt: true, image: takeSnap(), byVoice: false, via: 'phone' })`; `answer` → the same resolver `pending`/`showAsk` uses; `quick` → `osascript` for media/volume/mute, `pmset displaysleepnow` for lock, existing mic and `speech.stop()`/`interruptQuietly('phone')` for the rest; `tap` → the hands helper's click at screen coords (same path `act_in_app click_at` uses, through `safety.mjs`); `capture` → the same capture `take_screenshot` uses, downscaled to 960 px wide JPEG.
- [ ] **Step 1: Write failing tests** with a real server on an ephemeral port, fake hooks and a fake store:
  - `ws_rejects_without_token`: the upgrade is refused.
  - `pair_then_ask`: `/pair` with a fresh code → token; WS `ask` → `hooks.ask('hello','phone')` called once.
  - `broadcast_to_all_authed`: two sockets both receive one `broadcast({kind:'agent',…})`, and an unauthed one receives nothing.
  - `history_on_reconnect`: after 60 broadcasts, a new socket's first message is `history` with 50 items and no duplicate ids.
  - `answer_from_phone_resolves_ask`: WS `answer {id:'a1',yes:true}` → `hooks.answer('a1', true)`.
  - `tap_dropped_when_off`: with taps disabled, `hooks.tap` is not called.
  - `capture_stops_without_viewers`: `view on`, then close the socket → `hooks.capture` call count stops increasing within 1.5 s.
  - `transcribe_quota_message`: a fake genai that throws a 429 → the phone receives `{kind:'say', text: QUOTA_MSG}`.
- [ ] **Step 2: Run** `npm test`. Expected: FAIL.
- [ ] **Step 3: Implement** `cert.mjs`, `server.mjs` (Node `https` + the `ws` package already in the dependency tree, else add `ws`), and the wiring.
- [ ] **Step 4: Run** `npm test`. Expected: PASS.
- [ ] **Step 5:** No commit.

### Task 9: Phone page

Use the `frontend-design` skill. The look matches Jarvis's overlay: dark, cyan orb, Martian Mono / Doto fonts from `app/onboarding/fonts/`.

**Files:**
- Create: `app/phone/index.html`, `app/phone/phone.css`, `app/phone/phone.js`, `app/phone/manifest.webmanifest`, `app/phone/icon-192.png` (from Eric's `docs/art` orb)

**Behaviour (from the spec):** pair screen (reads `?code=` from the QR URL, asks for a device name, stores the token in `localStorage`); orb + status; chat with history; hold-to-talk (MediaRecorder → `audio`), text box; screen view toggle (sends `view on/off`, and `off` on `visibilitychange` hidden); tap on the view sends `tap` only when the server says taps are on; quick-button row; "Reply on phone" switch (`speechSynthesis` on `agent` final text); yes/no sheet for `ask`; cards as images; a reconnect banner with backoff of 1, 2, 4… up to 15 s.

- [ ] **Step 1: Build the page.**
- [ ] **Step 2: Verify in desktop Chrome** at a 390×844 viewport against the running dev agent: pair, ask, see the reply, toggle the view, answer an ask. No console errors.
- [ ] **Step 3:** No commit.

### Task 10: Settings → Phone, setup-guide step, QR

**Files:**
- Modify: `app/panel/` (new "Phone" page: on/off switch, QR code + address, paired devices with Remove, "Let phone taps click" switch), `app/onboarding/` (step "Use from your phone?" after "About you": shows the QR, Skip button), `app/tauri/sidecar/sidekick.mjs` (`panel_phone_*` and `ob_phone_*` messages), `app/tauri/sidecar/package.json` (+ `qrcode`)
- Test: `app/tauri/sidecar/test/phonepanel.test.mjs`

**Interfaces:**
- Produces: `phonePairUrl(address: string, port: number, code: string) -> string` = `https://<address>:<port>/?code=<code>`; `qrSvg(url) -> Promise<string>` via `qrcode.toString(url, {type:'svg'})`.
- [ ] **Step 1: Write failing tests:** `phonePairUrl('192.168.1.20', 8443, 'ABCD2345')` → `https://192.168.1.20:8443/?code=ABCD2345`; `qrSvg` output starts with `<svg`; `panel_phone_toggle {on:true}` sets `config.phoneEnabled` and starts the server (fake `startPhone`); `panel_phone_remove {id}` revokes.
- [ ] **Step 2: Run** `npm test`. Expected: FAIL.
- [ ] **Step 3: Implement.** The page text explains the one-time "not secure" warning in plain words ("Your phone will warn about the certificate the first time. That's expected: tap Advanced → Proceed").
- [ ] **Step 4: Run** `npm test`. Expected: PASS.
- [ ] **Step 5:** No commit.

### Task 11: End-to-end on the real Mac and phone

- [ ] **Step 1:** `./scripts/setup.sh`. Expected: it finishes with "JARVIS is installed. Open it from Applications."
- [ ] **Step 2:** Desktop checklist: setup guide with the Gemini key; "who are you" (persona, voice); a mind map card; "point at the Wi-Fi icon"; weather; CPU temperature; "summarise this PDF <path>"; volume change asks first.
- [ ] **Step 3:** Phone checklist (iPhone Safari + home-screen app): pair by QR; hold-to-talk "open YouTube"; the reply appears and the PC speaks; screen view updates; tap-to-click is refused while off, then works once on; quick buttons; an "Allow?" from the PC answered on the phone; turn Wi-Fi off and on, and the banner reconnects with history intact.
- [ ] **Step 4:** `npm test` and `pytest` both green. `git status` in `~/Desktop/JARVIS` shows no file containing `AIza`, `BEGIN PRIVATE KEY` or `token` JSON (`git grep -nE "AIza[0-9A-Za-z_-]{20}|BEGIN (RSA )?PRIVATE KEY"` on the work tree returns nothing).
- [ ] **Step 5:** Report the results to the user. No commit.
