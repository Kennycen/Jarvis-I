# 4. Rewrite the Python skills in Node

Date: 2026-12-22 · Status: done in phase 7

**Decision.** Replace `skills/` (weather, web search, YouTube, system settings, system monitor, messages, flights,
documents, video, Google Calendar) with new modules in the agent.

**Why.** They came from Mark LV under a non-commercial licence, which can't be combined with this AGPL app in a public
download. They also need Python on every user's computer.

**How.** Write from a list of behaviours and the public docs of each service. **Don't open, copy or translate the old
Python files while writing the new ones.**

**Cost.** About 4,000 lines of features to build again, and some may start out simpler than before.

**How it went.** Web search was dropped, because the agent already had one. The calendar uses the Mac's own calendars instead
of Google's web service, which needs a file from a developer console. The old tools' names, descriptions and arguments were
read once to make the list of behaviours; the new texts and arguments are our own.
