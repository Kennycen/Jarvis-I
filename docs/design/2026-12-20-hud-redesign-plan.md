# JARVIS HUD redesign: implementation plan

> For agentic workers: execute task by task (superpowers:executing-plans). Steps use checkboxes.

**Goal:** Replace the pixel-art look with the light-blue Iron Man HUD look and helmet-style sounds.

**Architecture:** The JARVIS look gets a vector drawing path inside the sidekick kit (`10-dither.js`):
`jarvis.js` draws the orb straight onto the overlay canvas, and the kit skips its LED buffer for it.
Every other surface switches to shared HUD tokens and a cut-corner frame. `sfx.js` keeps its API and
names, with new synthesis behind them.

**Tech stack:** Plain browser JS and Canvas 2D, CSS, Web Audio, Swift (AppKit), Node test scripts.

**Spec:** `docs/design/2026-12-20-hud-redesign-design.md`

## Global constraints

- Tokens: Void `#020810`, Arc `#6fd6ff`, Ice `#e4f8ff`, Readout `#9fe3ff`, Meta `#4fa6cc`, Deep `#0b3550`,
  Amber `#ffb547`, Alert `#ff5a6e`.
- Overlay panel fill: `rgba(2,12,22,.86)`. Window glass: the gradient `rgba(2,14,26,.80)` to
  `rgba(2,10,20,.72)` with `blur(10px) saturate(1.2)`.
- Cut corners: 14 px on panels, 7 px on buttons and chips, top-left and bottom-right.
- Fonts: Saira (titles, DOM text), Martian Mono (bubbles, data), Readex Pro (Arabic). No Doto.
- Orb: the instrument spans the layout radius `R = 1.4 ×` today's; sphere radius `0.536 R`.
- No new libraries, no film audio, no keys in files, `npm test` green after every task, no commits.

## Review focus

- A panel over a bright white window: text must stay readable (overlay fill 0.86).
- `prefers-reduced-motion`: no draw-in, no scan line, no fast spin; the boot is a fade.
- A saved config with `look: 'sarah'` (or any gone look) must load as JARVIS without errors.
- The cursor form while following natively (`kit.sprite()` PNG for the Swift follower) must still render.
- Right-to-left (Arabic) text in bubbles and panels keeps its font and direction.

---

### Task 1: Sounds

**Files:** modify `app/jarvis/sfx.js`, `app/jarvis/agent.js` (typing cadence); test
`app/tauri/sidecar/test/sfx.test.mjs` (new).

**Interfaces:** produces the same `Jarvis.sfx` API (`names`, `play(name, arg)`, `render`, `enabled`,
`bindToggle`) with every existing name kept.

- [ ] Test: parse `sfx.js` and assert every current sound name is still a key of `SOUNDS`; assert `blip` in
  `agent.js` is played on a letter-count cadence (`% 3`), not per vowel.
- [ ] Rewrite the rig: compressor master, helmet comb send (3.1 / 4.7 / 7.3 ms), generated room; building
  blocks `tone`, `hiss`, `servo`; the mapping in the spec's part 5.
- [ ] `npm test` green.

### Task 2: Vector orb

**Files:** rewrite `app/jarvis/jarvis.js`; modify `app/jarvis/10-dither.js`; update
`app/tauri/sidecar/test/looks.test.mjs` (orb part).

**Interfaces:** produces `Jarvis.jarvis.draw(ctx, { x, y, R, form, st, pres, env })` and
`Jarvis.jarvis.extent(R, form) -> number` (how far it reaches from the body point, CSS px). `st` is the
existing `jst` state object (`t, dt, mode, voice, heard, act, actA, look, sleepy, feel, ...`); `pres` is
`{ state, u }` with state `'in' | 'out' | 'shown'`.

- [ ] Test: draw every form (`default`, `small`, `cursor`) and every mode with a recording 2D-context stub;
  it doesn't throw and stays within `extent()` of the body point.
- [ ] Port `orb_hud.py`: sprites, glow, rim, shell + core points, links and scan when thinking, rings, ticks,
  marker dots, brackets. Small: half the points. Cursor: vector reticle. Boot and power-down from `pres`.
  Acts as ring behaviours (hype spin + flare, remind amber pulse, upset amber flicker, wave/motivate flare).
- [ ] In `10-dither.js`: for the JARVIS look, `paint()` returns the px box from `extent()` plus the plugin's
  extent with no LED work, and `draw()` calls `Jarvis.jarvis.draw` and then `plug.over`. No glide snapping,
  no hands, no glyph read-outs, no squash. `appear()`/`vanish()` always use one `boot` variant (sounds
  `materialize` / `dematerialize`). Morph between forms scales the drawing with no sparks. `R` for JARVIS is
  1.4 × today's.
- [ ] Idle redraw at 30 fps through the frame signature; `npm test` green.

### Task 3: One look

**Files:** delete `app/jarvis/people.js`; modify `app/desktop.html` and any page loading `people.js`,
`app/tauri/sidecar/sidekick.mjs` (`LOOKS`, greetings, styles), `gemini.mjs` (`GEMINI_LOOK_VOICES`),
`app/panel/panel.js` (Appearance), `app/onboarding/onboarding.js` (look step), tests `looks.test.mjs` and
any other test naming the old looks.

- [ ] Tests first: `LOOKS` is exactly `[['jarvis', 'JARVIS', <voice>]]`; a saved gone look resolves to JARVIS.
- [ ] Remove the characters and every per-look table entry; Appearance keeps Size and the address group.
- [ ] `npm test` green.

### Task 4: Overlay canvas panels

**Files:** `app/jarvis/glass.js`, `agent.js`, `agent-tools.js`, `agent-cards.js`, `ink.js`, `minis.js`.

**Interfaces:** `glass.js` keeps `R.glass` names (`ACC, HOT, MID, DEEP, EDGE, GLASS, TEXT, DIM, CORAL,
NOTE, MONO, rgba, stepped, ...`) with new values; `stepped()` returns the cut-corner outline (same
signature; a tail becomes a leader line drawn by the caller's existing tail path).

- [ ] Retoken; replace stepped corners with the HUD frame (edge 40%, hot brackets, bottom bar).
- [ ] `ink.js`: headings Doto to wide Saira, frame and axes blue, drawing tones softened with `accent` =
  Arc, photos in full colour (no dither), 3D as blue shading plus scanlines (no dither).
- [ ] `minis.js`: tiny orb ring per pose; thin-line file icons.
- [ ] `npm test` green (update colour or font assertions that pin old values).

### Task 5: Overlay DOM panels and fonts

**Files:** `agent-home.js`, `agent-panel.js`, `ask-bar.js`, `notch.js` (CSS), `app/desktop.html` (fonts),
`app/onboarding/fonts/saira.woff2` + `OFL-Saira.txt`, `LICENSES/THIRD_PARTY_NOTICES.md`.

- [ ] Bundle Saira; drop Doto from every page and the fonts folder once unused.
- [ ] Retoken the CSS, swap the `--notch` pixel polygon for the cut-corner frame, Saira for DOM text.
- [ ] `npm test` green.

### Task 6: Settings, setup guide, phone

**Files:** `app/panel/panel.css`, `panel.js` (inline colours), `app/onboarding/onboarding.css`,
`onboarding.js`, `app/phone/phone.css`, `phone.js`, `app/phone/index.html`.

- [ ] Blue dot grid, window glass, frames, buttons, type. `npm test` green.

### Task 7: Native helpers

**Files:** `app/tauri/src-tauri/hands/main.swift` (`Pal`, `pixelPath`), the listening pill and pen Swift
files.

- [ ] Blue tokens and cut-corner path; `scripts/build.sh dev` compiles them.

### Task 8: Build and look

- [ ] `npm test`, `scripts/check-paths.sh`, `scripts/build.sh dev`.
- [ ] Screenshots of each surface; search the web code for leftover mint values (`78ffe2`, `4fbfa9`,
  `28c4b8`) and `Doto`.
