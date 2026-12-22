# 3. Enforce modes in the agent and in the hands helper

Date: 2026-12-22 · Status: accepted, built in phase 3

**Decision.** The mode (Dry-run, Background, Drive, Guide) is checked in `safety/modes.mjs` before a tool runs, and again in
the hands helper (`modes.swift`), which is told the mode with every plan and refuses on its own.

**Why.** The helper is the only part that can click and type. If a bug or a tricked model gets past the agent, the
helper still says no. The list of hands-off apps already works this way.

**Cost.** A rule lives in two places and in two languages, so both need tests. The risky words are written once, in
`agent/src/safety/riskwords.mjs`; `node scripts/risk-words.mjs` writes the Swift and Rust copies, and a test fails when
they differ.
