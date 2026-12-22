# 2. Port Freefall's features instead of running its engine

Date: 2026-12-22 · Status: accepted

**Decision.** Take ideas and code from Freefall feature by feature. Don't ship its Python brain or its SwiftUI app.

**Why.** Its brain would be a second engine beside ours, with its own models, memory and settings, and a second runtime
to install. Most of what we want (modes, instant commands, password masking, risk words) is small, separate logic.

**Rules.** Freefall is MIT: each ported file names the original file and keeps the MIT notice in its header. Port its
test cases too.

**Not taken.** The separate decision model, the Dexter pointer lane, the Python command line.
