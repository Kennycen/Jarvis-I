# Phase 2: centre command centre

Goal: clicking the icon opens a small panel in the middle of the screen where you ask, and change the model, output and
microphone. The settings pages stay as they are, behind a gear.

## Behaviour

- **Opens** centred on the screen whose icon was clicked, else the screen with the pointer. The header drags it.
  Click-again, click-away, Esc and the close button close it. It always opens on the command view.
- **Ask:** Enter closes the panel first, so Jarvis sees the screen behind it, then sends the text through the normal queue.
- **Mic button:** starts and stops listening (Classic) or the call (Live). What it hears shows in the ask field.
- **Model:** Gemini first ("recommended, free tier"), then the connected ones, then "Add another AI…".
- **Output:** Text only, or one of the voices whose service has a key. In Live, the call's voices.
- **Microphone:** Automatic, a named one, or Off.
- **Live voice:** on or off. It says it needs Gemini, and opens the key field when there's no key.
- **Now:** what it's doing, for how long, and Stop. Otherwise the last thing it did, and New chat.
- With no AI connected, the panel says so and offers the free Gemini key.

## Tasks, tests first

1. `agent/src/models/pickorder.mjs`: Gemini first for the menus and the automatic first pick. Never touches a saved pick.
2. `agent/src/voice/output.mjs`: reads the panel's one Output choice. `sidekick.mjs` applies it and says one line, not three.
3. `src-tauri/src/panel_place.rs`: where the panel goes (centred, small screen, second screen, around its own middle).
4. `main.rs`, `voice.rs`: `panel_view`, `panel_ask`, and listening events sent to the open panel.
5. `ui/panel/command.js` and `command.css`; `panel.js` gets two views. Tests: `tests/ui/command-panel.test.mjs`.
6. Setup guide: the Gemini card comes first.
7. Look at it in a browser at several sizes, then in the real app.
