# Phase 6: macros, and Jarvis for other AI apps

Part of [the merge plan](2026-12-22-freefall-merge.md). Tests first, one local commit at the end.

## 1. Macros

Freefall calls them routines. Jarvis already uses that word for scheduled jobs.

**What is stored** (`agent/src/core/macros.mjs`, `~/Jarvis/Data/macros.json`): the request, and the steps that worked, by
name. Rules adapted from Freefall's `tasks/routines.py`.

| Step in the task | In the macro |
|---|---|
| Opened an app, folder or site | the same, unless the address looks like it holds a key |
| Clicked words, or a control read by number | the words on it |
| Filled a field | the field's name, and *which words of the request* went in. Never the text itself |
| Picked an option | the same, when the user said it. A picker can hold typed words |
| Scrolled, pressed a key, waited | the same. Delete keys and single letters aren't stored |
| Clicked a spot by position; typed something the user hadn't said | not stored: the AI finishes from there |

A task can't become a macro when it did anything else that acts (commands, files, connections, agents), when a step
stopped halfway, or when the request, a label or an address reads like it holds a secret. Limits: 40 macros, 40 steps.

**When it is offered.** The plan said "after a task works, offer". Asking after every task would be a nuisance, so:
- the second time the same steps are done, a small question: "Save this as a macro?" A no is remembered for those steps;
- any time: "save that as a macro", or the last task on the new Macros page (Abilities).

**Replay** (`core/macrorun.mjs`): "run <name>", matched exactly, before any AI call; or Run on the page; or the `macro` tool.
It uses the same `open` and `act_in_app` tools, so the mode, Private mode, questions and hands-off apps apply as always.
- A step that isn't found is tried again for a few seconds (pages load), then the AI takes over with the request and what
  was done.
- A no, a stop, or a mode that refuses ends it. It is never handed over: that would ask the AI to get round the no.
- Dry run and Guide do nothing and say what the macro would do.

## 2. Jarvis for other AI apps (MCP server)

```
Claude Code ──stdio──> jarvis mcp ──socket + token──> the running Jarvis
                       (mcpbridge.mjs)               (connections/outside.mjs)
```

- `jarvis mcp`: the shell sees `mcp` before it starts any window and runs the bundled Node with `mcpbridge.mjs`. The protocol
  (`connections/mcpserver.mjs`) is written by hand: five tools don't need a library.
- The bridge can start before Jarvis does. Each call that finds it closed or switched off says so in plain words.
- The socket is a file in `~/Jarvis/Data` only this user can open (a named pipe on Windows). No network port.
- The token is made when it is switched on and lives in the keychain. The setup text for the other app never holds it.
- **Off by default.** Switch and Copy buttons on Abilities > Connections. The first call of each app asks the user, once per
  start of Jarvis. An app's name is what it calls itself, so the question is about the name, not proof of it.

| Tool | Does |
|---|---|
| `observe` | a picture of the front window or an app (masked, Private mode applies), the mode, whether Jarvis is busy |
| `run_task` | starts an *operator* agent on the task |
| `task_status` | working, waiting for the user, done, failed or stopped, with the result |
| `point` | points at words in the front window |
| `stop` | stops a task that app started |

**Why an operator agent and not the user's own chat:** it has its own process and sees none of the conversation or memory, it
follows mode changes live, its questions go to the user, and it already has limits, a row on screen and Esc twice.

An outside task has fewer rights than one of the user's own: no commands or file tools even when they are switched on, only apps and web pages to open, "Skip Allow
prompts" doesn't count, and there is no tool to change the mode or answer a question.

## Not covered, and said so

- Any program running as the user could start `jarvis mcp` itself. The switch and the question are what protect here.
- Windows and Linux: the code is there, not built or tried.

## Checked by hand

Save and replay a macro, then move a button. Connect Claude Code and confirm it can't change the mode.
