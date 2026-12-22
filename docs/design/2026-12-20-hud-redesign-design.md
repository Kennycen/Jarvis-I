# JARVIS HUD redesign

Date: 2026-12-20 · Size: project · Status: awaiting approval

## Intent

JARVIS should look and sound like the AI in Tony Stark's helmet, not like a pixel-art toy. Today every
surface is built from chunky dither pixels in mint green (the orb, bubbles, cards, panels, setup guide,
settings, phone), there are five character looks with faces, and the sounds are chiptune blips. The owner
wants the Iron Man HUD: smooth vector light in light blue, see-through holographic panels, and helmet-style
sounds. The orb should be Mark-LIV's particle orb (`~/Desktop/Mark-LIV/core/orb_hud.py`, the style Mark-LIV
is set to). The dotted background stays: the owner likes it.

A browser preview was approved (orb, reply panel, agents panel, sounds). For panel glass the owner picked
"dark smoked glass, blue text" over "clearer glass, white text".

## Goals

1. **The orb:** Mark-LIV's particle orb in light blue, drawn smoothly: a shell and core of soft glowing
   points, outer glow and rim light, dashed ring, sliding arcs, rotating tick ring, two marker dots, corner
   brackets. States: idle, listening (draws in), thinking (faster, faint links between points, scan line),
   speaking (pulses with the real voice level, front turns white-hot).
2. **No faces or pixel icons.** Remove the character looks (GlayOS, Ultren, Sarah, Adrian, Rita X), the
   HUD glyph read-outs (heart, bolt, alarm, anger, flame), the pop-out hands and the pixel speech icon.
   JARVIS is the only look.
3. **No pixels anywhere visible.** Every surface moves to the HUD style: the overlay (orb, cursor-size
   reticle, reply bubbles, thinking and task tags, step list, cards, agents panel and its minis, ask field,
   notch capsule, research card), the Settings window, the setup guide, the phone page, and the small native
   panel in `hands/main.swift`.
4. **HUD panels** as approved (style below).
5. **New sounds,** synthesized live, modelled on the Mark II helmet scene in *Iron Man* (2008): crisp clean
   confirmation chirps, a servo whirr with a metallic ring, quiet data chatter under typed text.

## Non-goals

- No change to what JARVIS does: tools, voice (text-to-speech), safety, where things appear on screen,
  following the cursor, sizes (Default, Small, Cursor) all stay. Spacing around the orb grows with it
  (see part 1), nothing else moves.
- No WebGL or new JavaScript libraries.
- Windows and Linux aren't built or checked here; the shared web code changes for them too, as it does.
- No commit: the owner handles git.

## Anti-goals (failure even if it works)

- Any visible pixel squares or stepped pixel corners left in the UI.
- Text that can't be read when a panel floats over a bright window.
- Audio taken from the films (also an anti-goal of the merge design).
- An orb that costs clearly more battery than today's, or a generic glowing ball without its instrument rings.
- `npm test` in `app/tauri/sidecar` going red.

## Approaches

| | Approach | Trade-off |
|---|---|---|
| **A (chosen)** | Port Mark-LIV's orb to the overlay's existing 2D canvas: pre-rendered glow sprites drawn with additive blending, rings as vector strokes. | No new library; fits the overlay's trick of only drawing the patch of screen in use. Particle count is capped to keep cost down. |
| B | WebGL / Three.js points | Smoothest, most particles, but a new library and a second GPU context in an always-on overlay that fights the small-patch canvas. |
| C | Keep the dither engine at a finer grid | Cheapest, but still squares, and no rings or glow. Doesn't meet "not pixelated". |

## Visual system

**Colour** (tokens shared by every surface):

| Name | Hex | Use |
|---|---|---|
| Void | `#020810` | window backgrounds (Settings, guide, phone) |
| Arc | `#6fd6ff` | lines, frames, orb, titles, buttons |
| Ice | `#e4f8ff` | white-hot: orb highlights, the brightest text |
| Readout | `#9fe3ff` | body text on panels |
| Meta | `#4fa6cc` | secondary text, times, counts |
| Deep | `#0b3550` | pressed and hover fills |
| Amber | `#ffb547` | waiting for a yes, warnings, reminders (the only non-blue accent) |
| Alert | `#ff5a6e` | errors, Stop confirm |

**Panel glass (approved, option B):** fill `linear-gradient(180deg, rgba(2,14,26,.80), rgba(2,10,20,.72))`,
`backdrop-filter: blur(10px) saturate(1.2)`, faint horizontal scanlines (1 px every 3 px at 3.5% opacity).
The overlay can't blur what's behind it: its panels (bubbles, cards, agents panel, ask field) use the same
fill at about 0.86 opacity instead.

**Panel frame:** two cut corners (top-left and bottom-right, 14 px on panels, 7 px on buttons and chips), a
1 px Arc edge at 40% opacity, bright 1.5 px corner brackets with a soft glow on the two cut corners and the
top-right, and a short Arc bar plus tick along the bottom-left. Titles: Saira, wide, tracked caps (the HUD's
own vernacular). No rounded corners and no drop-shadow cards.

**Buttons:** cut-corner outline in Arc; the main action is filled Arc at 85% with dark text.

**Type:** **Saira** (variable width and weight, OFL) for titles and body text, wide for titles and normal
width for text. **Martian Mono** stays for small data (times, counts, code, file names). **Doto** (the
dotted pixel font) is removed. Readex Pro stays for Arabic. Saira is bundled as a woff2 in
`app/onboarding/fonts/` with its OFL licence, and `LICENSES/THIRD_PARTY_NOTICES.md` is updated.

**Background:** the existing 8 px dot grid, recoloured to blue (`rgba(110,200,255,.10)` dots on Void), with a
soft blue radial glow where the old teal one was.

**Motion:** a panel opens by drawing its frame in (about 0.4 s), then the glass fills, then the words
arrive. Closing is a quick fade. Reduced-motion turns off the draw-in, the orb's scan line and the fast spin.

## The parts

### 1. Orb (`app/jarvis/jarvis.js` rewritten, `10-dither.js` routing)

- `jarvis.js` keeps its role (the JARVIS look's drawing) but draws vectors straight onto the overlay's
  canvas instead of writing LED cells. `10-dither.js` routes the JARVIS look past its dither buffer; the
  movement, presence, bubbles and hit areas it already owns stay.
- **Default:** about 1,100 shell and 260 core points (the preview's counts). **Small:** about half the
  points, the same rings. **Cursor:** a vector HUD reticle (ring arcs with gaps, diagonal bracket ticks, a
  lit centre, a tick at the hotspot), as today's design but smooth. The macOS helper that draws the
  cursor form natively while it follows gets its still picture from the overlay as today, so it picks up
  the new look without changes in Swift.
- **Size (owner's pick):** the whole instrument (corner brackets included) takes about 1.4 times today's
  body footprint, with the glowing sphere about 3/4 of today's globe. Bubbles, the task tag, hit areas,
  edge margins and the cursor-following offset move out by the same factor, so nothing overlaps the rings.
- **Appearing and disappearing (owner's pick):** one HUD boot-up (the rings draw in, the points gather
  from outside into the sphere) and one power-down (the points collapse, the rings retract), replacing the
  three rotating entrances and exits (pixel dissolve, TV power-on, drop-in with dust). No squash and
  stretch: dragging and flinging glide the orb, and a bonk sends a ripple round the rings. Switching to and
  from the cursor size morphs the rings down to the reticle and back, with no sparks.
- State comes from the existing sidekick state: talk, listen, think, idle, the real voice level, sleepy
  (dims and slows), feelings (a sad voice shrinks and dims the glow; angry or shouting adds a tremor).
- The old acts become orb behaviours, with no glyphs or hands: hype = a quick spin and a ring flare;
  remind = an amber ring pulse; upset = a brief amber flicker; wave and motivate = a ring flare.
- Budget: drawing stays inside the canvas patch the overlay already sizes to what's drawn. Glow sprites are
  rendered once per colour. Target: no visible stutter, and idle CPU close to today's.

### 2. Removing the other looks

- `people.js` is deleted and dropped from every page. The sidecar's `LOOKS` list keeps only JARVIS, and
  everything keyed by look follows (voices in `gemini.mjs`, greetings, talking styles, `about.mjs`'s text).
  A saved look that's gone becomes JARVIS, the rule already used for the old blob.
- Settings → Appearance loses the Look tiles and keeps Size and how JARVIS addresses you. The setup guide's
  look choice goes the same way.
- `test/looks.test.mjs` and any other test pinning the old looks are updated to the single look.

### 3. Overlay panels and cards

- `glass.js` (the shared card look) gets the new tokens and replaces the stepped pixel outline with the
  HUD frame. A bubble's tail becomes a HUD leader line: a thin Arc line with an elbow, from the panel edge
  to a small dot by the orb.
- Bubbles, thinking and task tags, the step list (`agent.js`, `agent-tools.js`, `agent-cards.js`), the cards
  (`ink.js`, headings move from Doto to wide Saira), the agents panel (`agent-home.js`), research card
  (`agent-panel.js`), ask field (`ask-bar.js`) and notch capsule (`notch.js`) all take the new tokens, frame,
  glass and type.
- **Bubble text stays Martian Mono** (builder's call, owner may override): it's a smooth font, and the
  bubbles' wrapping, letter-by-letter streaming, scrolling and caret (`caret.test.mjs`) are built on its
  equal-width letters. Saira is for panel titles and text in the DOM panels, card headings, Settings, the
  guide and the phone. Card body text (labels, table cells, timeline words) stays Martian Mono.
- **Colours inside drawings (owner's pick):** the drawing tones the model can use (`accent, teal, amber,
  coral, lilac, sky, lime, red, white` in `tools.mjs` and `draw.mjs`) stay distinct so series and yes/no
  marks can be told apart, softened to sit with the blue; `accent` becomes Arc. The card frames, titles and
  axes are HUD blue. The model's colour instructions don't change.
- **Photos and 3D in cards (owner's pick):** photos are shown in full colour inside the HUD frame instead
  of being dithered to teal dots. 3D models render as a smooth blue hologram (blue shading plus scanlines),
  not dithered.
- **Minis** (`minis.js`, the small figures in agent rows): a tiny orb (a ring with a lit core and a turning
  arc), with the same poses expressed as ring states: hatch, fly, work, wait (amber), done, fail (alert),
  stop. The "made" shelf's file icons become thin-line blue icons.

### 4. Settings, setup guide, phone

- `panel.css`, `onboarding.css`, `phone.css`: new tokens, blue dot grid, cut-corner frames instead of the
  `.px` pixel polygon, Saira and Martian Mono, buttons as above. The Settings header and the guide show
  the new orb (they already draw the live sidekick, so they inherit it).
- `hands/main.swift`: the `Pal` palette moves to the blue tokens and `pixelPath` becomes the cut-corner
  path, so the small permissions helper panel matches. The other two native mint pieces, the listening
  pill (`wave.swift`) and the screen pen (`ink.swift`), move to the blue tokens too.
- The overlay can't blur the desktop, so every overlay panel (canvas or DOM) uses the 0.86 smoked fill; the
  blurred glass is for the Settings window, guide and phone, which have their own backgrounds.

### 5. Sounds (`app/jarvis/sfx.js`)

- Same API and same sound names, so callers don't change, except text typing (below). Same Sound Effects
  switch.
- A new audio graph: one master with a gentle compressor, a "helmet" send of three short comb delays
  (about 3, 5 and 7 ms) through a high-pass for the metallic ring, and a small generated room.
- New building blocks: clean sine chirps with a quick downward glide, a servo (a buzzy tone through a
  narrow filter whose pitch rises then settles, Christopher Boyes' rise-and-fall trick), filtered noise
  sweeps.
- Mapping: `blip` (typing) becomes a data chirp; `agent.js` plays it about every third letter instead of
  on each vowel. `key` and `tick` become soft data ticks. `pip` and `ping` become clean pings.
  `toolstart` and `expand` become a short engage (servo plus two-tone chirp). `done` becomes a rising
  two-note confirm. `error` becomes a low double tone. `remind` and `upset` become the amber "needs you"
  double. `listen` and `heard` become a rising chirp. `materialize` and `crt_on` become the boot (low
  hum, servo, rising four-chirp). `dematerialize` and `crt_off` become a power-down sweep. Body sounds
  (`grab`, `whoosh`, `bonk`, `hop`, `stomp`, `land`, `jump`, `drop`) become soft servo whirrs and
  thumps. Cartoon sounds with no HUD meaning (`yawn`, `snore`, `hmm`, `gulp`, `crunch`, `boop`) become quiet
  HUD equivalents or are silenced. The loudness of each stays close to today's.
- Names not listed (`shutter`, `scan`, `page`, `scribble`, `focus`, `pop`, `poof`, `wave`, `hype`,
  `motivate`, `wake`) get the nearest HUD equivalent, builder's call.
- The preview page's sound code is the starting point.

## Verification

- `npm test` in `app/tauri/sidecar` is green, with the looks and any colour or font assertions updated.
- `scripts/check-paths.sh` passes.
- `scripts/build.sh dev`, then on the Mac: the orb in each state and size, a reply bubble over a bright
  window and over the desktop, a card, the agents panel with a waiting agent, the ask field, the notch,
  Settings, the setup guide and the phone page. Each is screenshotted and checked for leftover pixel
  squares, mint colours or the Doto font.
- Each sound is played once, and loudness is compared against the old set (`R.sfx.render`).
- Activity Monitor: overlay CPU at idle and while talking, compared with before.

## Left to the builder

- Exact particle counts and frame rate after measuring.
- The cut-corner frame's exact geometry on very small chips and tags.
- Whether the old "classic" blob path in `10-dither.js` can be deleted (it's only drawn on a page without
  `jarvis.js`).
- Whether to add a line to Settings' "What's new".
