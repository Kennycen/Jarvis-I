# Visuals made on the spot

24 December 2026. Asked for by the owner. Waiting for the owner's approval; nothing is built.

"Owner" marks what the owner said or picked. "Call" marks what was filled in here, for the owner to correct.

## Why

- **Owner:** Jarvis should feel like Tony Stark's. When asked to explain something, it should make a visual for that
  question, as Claude and ChatGPT do, not choose from cards built into the app.
- **Owner's example:** "explain bubble sort" gave a diagram with tangled, disorganised lines that was hard to follow. A visual
  must be understandable, simple and detailed at the same time.
- **What a test showed:** a bubble sort drawn as today's `flow` card is nine boxes with curved, wobbly arrows looping back beside
  each other. It shows the rules and never a number being sorted. So there are two faults: untidy lines, and the wrong kind of picture.

## Goals

1. Any "explain" or "show me" question can get a visual made for it, with moving steps or controls where they help.
2. It is clear every time, also with a free AI: tidy layout, few words, one idea at a time.
3. It looks like Jarvis (the blue HUD).
4. It can be changed by asking: "use ten numbers", "slower", "explain that step more".
5. Today's quick cards stay for quick answers, and `flow` gets tidy lines.

**Not now:** a gallery of old visuals, saving one as a picture, working gadgets that stay (timers), detailed 3D objects, Jarvis
reading each step aloud, visuals on the phone. **Next, with its own design:** changing the subtitles by voice.

**It has failed if** visuals look good but don't explain, if waiting for one feels like Jarvis is stuck, or if a visual can
reach files, apps, the internet or Jarvis's own controls.

## Approaches

| | What | Trade-off |
|---|---|---|
| A | Better built-in cards and one new step card | Fast, but still a fixed list |
| B | The AI makes the whole page itself | Anything is possible; slower, and the look and quality vary |
| **C (owner's pick)** | The AI makes each visual from a Jarvis kit of tested parts, and quick cards stay | New each time and still tidy; the most work |

## What the user sees

```
┌─ BUBBLE SORT ───────────────────────────── ⛶  ✕ ┐
│                                                  │
│  Pass 1, step 2 of 4          5 > 2, so swap     │
│                                                  │
│     [ 1 ]   [ 5 ] ⇄ [ 2 ]   [ 8 ]   [ 9 ]        │
│                                                  │
│  Big numbers move right, one swap at a time.     │
│                                                  │
│  ◀ Back    ▶ Play    Next ▶      Speed ──●──     │
└──────────────────────────────────────────────────┘
```

1. They ask, by voice or typing. Jarvis says one line, and the window opens at once with "Drawing bubble sort…".
2. The visual appears in it. They play it, step through it, move sliders, drag or resize the window, or fill the screen.
3. They can ask about it or ask for a change. The same window updates.
4. It stays until they close it. **Call:** one at a time, so a new one replaces it.
5. If it can't be made, Jarvis says so in plain words and draws a quick card instead.

## How it works

1. **The AI that talks** gets one small tool, `show_visual`: what to show, what they should understand from it, any facts or
   numbers to use, or a change to the one that is up. The tool stays short because a Live call already carries 34 tools.
2. **The Main AI builds it** in a separate request with its own instructions: the kit's parts, the rules for a clear visual and
   two or three worked examples. **Call:** the Main AI, not the small one used for summaries. It goes by role, so any single account
   works. In Classic the answer waits for it; a Live call goes on talking and is told when it's up.
3. **The builder sees only the brief**, never the screen, the chat, files or memory. So a visual holds nothing private
   beyond what the talking AI put in the brief.
4. **It is checked before it's shown**: size limit, no errors when it runs, nothing overlapping, cut off or outside the window, at
   every step. If something is wrong, the AI gets the list and one more try. After that, the quick card.
5. **The talking AI gets a short summary** of what is on it, to answer "what does the red one mean?".

### The kit

The AI writes a short program against these parts. Placing, colours, fonts, motion and keyboard use belong to the kit.

- **Steps:** a list of moments, each with a line of text, with Back, Play, Next and speed. The kit moves things between them.
- **Things to show:** rows and grids of values that can be compared, swapped and marked; boxes joined by straight arrows with
  square corners; line and bar charts; formulas; timelines; labels; simple shapes that move.
- **Things to use:** slider, switch, choice, button.
- Plain drawing (SVG) for what no part covers.

### Rules for a clear visual

- Show the thing itself, not a description of it: numbers being sorted, not a flowchart about sorting.
- A small, real example (five numbers, not twenty). One idea per step, one short line of text per step.
- Colour only for meaning, always with a word or shape as well. Lines never cross text and avoid crossing each other.
- Detail comes from more steps or a control, never from more on screen at once.

### The sealed box

- Each visual opens in **a small window of its own**, not in the overlay. The overlay also holds Stop and the questions Jarvis
  asks, and a visual stuck in a loop must not freeze those.
- Inside it, the AI's program runs in a sandboxed frame with scripts only: no page of its own origin, no network
  (a content policy that refuses everything), no links, pop-ups, forms, downloads, storage, camera or microphone.
- The app refuses any move to another page from that window, frames included, and refuses the app's commands from it except its own few
  (ready, error, close, size). Messages from the frame are treated as untrusted and checked.
- The window tells the app it is alive every second. After three missed beats the app closes it, and Jarvis says so.
- Esc and "stop" close it. "No model-written code ever runs" at the top of `draw.mjs` stays true for the overlay; a decision
  page (0005) records this one exception and its limits.

**Prove first, before the rest is built:** in the installed app, a test page that tries to reach the internet, the app's commands,
another page and a nested frame, and one that loops for ever. All must fail harmlessly, with the overlay still working. If a
separate window doesn't protect the overlay from the loop, stop and bring it back to the owner.

### Other rules it keeps

- Works in every mode, since it touches no app or file. Not offered to background agents, other AI apps or requests from the phone.
- `whogets.mjs` names the company that builds visuals, when it isn't the one already listed for the chat.
- Keyboard use, visible focus, screen-reader labels, reduced motion (steps change without moving) and right-to-left text.
- Text in the visual is in the user's language.

## Tidy lines on today's cards

`flow` gets straight lines with square corners, no hand-drawn wobble, loops going back up along the outside, and words clear of every
line. `draw` is told to leave "how does this work, step by step" to `show_visual`. Other cards stay as they are.

## How we know it works

- Tests with stand-ins: the tool, the checks, the second try, the fallback, the sealed box, the closing of a stuck window.
- Tests of the kit in a browser: nothing overlaps or is cut off, at small and large sizes and with reduced motion.
- A set of real questions, looked at one by one: bubble sort, binary search, compound interest, how a jet engine works, photosynthesis,
  the water cycle, supply and demand, how the internet finds a website, gears, a family tree.
- **With real AIs, only after asking the owner**, since it uses their account: the free Gemini model first, as the weakest likely
  builder. Each visual costs one extra request, two when it needs the second try.
- The owner asks for bubble sort and understands it without help.

## Left to the builder

The kit's exact names, window size and place, limits on size and time, wording, and how the worked examples are picked.
