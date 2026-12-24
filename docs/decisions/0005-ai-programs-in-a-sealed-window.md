# 5. An AI's program may run, in a sealed window

Date: 2026-12-24 · Status: in use

**Decision.** A visual made on the spot is a small program written by an AI. It may run in one place only: a sandboxed
frame inside a window of its own (`src-tauri/src/visual.rs`, `ui/visual/`). Everywhere else the old rule stands: no
model-written code ever runs, and `draw` takes structures, not code.

**Why.** The owner wants a new visual for each question, as Claude and ChatGPT make them. A fixed list of cards can't do that.

**The seal, from the inside out.**

1. The frame is `sandbox="allow-scripts"` and nothing else, with a policy that refuses every address.
2. The window's own page is the only one it can show, frames included.
3. The page may use two of the shell's commands (`visual_say`, `drag_window`). Messages from the frame are read as plain data.
4. Browser features that go round the policy are off in this window (`OFF` in `visual.rs`), and its traffic goes to a proxy
   that isn't there. The proxy needs macOS 14.
5. The page says it's alive once a second. After 3 seconds of silence its process is ended and the window destroyed.
6. The AI that writes the program sees only the brief, so there is nothing private in the window to steal.

**Why a window and not a card.** The overlay holds Stop and Jarvis' questions. A program that never ends freezes its whole
page, so it must not be that page.

**How we know.** `cargo run --example visual_proof` tries 13 ways out, with controls that show the same tries work outside the
seal. The first run found three holes the policy doesn't cover: WebRTC, `preconnect` and `dns-prefetch`. All are closed
on macOS 27. Run it again after a Tauri update, a new macOS, or any change to `visual.rs`, `frame.js` or `visual.js`.

**Cost.** Private WebKit switches, which Apple may rename: the proof then fails. On macOS 13 a program could still have
a website's name looked up, which sends nothing but that name. Windows and Linux have only points 1 to 3 and 5, not tested.
