# 1. Keep Rust, Node and Swift

Date: 2026-12-22 · Status: accepted

**Decision.** The shell stays Rust (Tauri), the agent stays Node (`.mjs` with JSDoc types), and the macOS helpers stay
Swift. No move to Python or TypeScript.

**Why.** The app must one day install like any normal program. It already bundles its own Node, so users install one
thing. It has about 38,000 lines of working, tested code, plus Windows and Linux shells. A rewrite would be a
lot of work to arrive where we already are.

**Cost.** Three languages to know. Freefall's Python can't be reused as it is; its logic has to be ported.
