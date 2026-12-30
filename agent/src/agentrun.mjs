// One background agent, in its own process (forked by agents.mjs): a crash or a heavy task here never slows the chat.
// It talks to the sidecar over Node's IPC channel and exits when the sidecar goes away.
//
// in:  {t:'start', agent, model, content} {t:'reply', id, value} {t:'steer', text} {t:'allow', on} {t:'mode', mode} {t:'stop'}
// out: {t:'beat'} {t:'tick'} {t:'tool', name} {t:'ui', m} (an operator's {kind:'hands'} overlay message) {t:'turn', usage} {t:'retry', reason, attempt} {t:'going'} {t:'plan', text} {t:'ask', id, question} {t:'ask_cancel', id}
//      {t:'creds', id} {t:'finish', result} {t:'end', ok, error?}
import { Agent } from '@kenkaiiii/gg-agent';
import { registerRuntimeModels } from '@kenkaiiii/gg-core';
import { scaleFor } from './screen/pointing.mjs';
import { pathToFileURL } from 'node:url';
import { z } from 'zod';
import { ClaudeCodeAgent } from './models/claudecode.mjs';
import { CodexAgent } from './models/codex.mjs';
import { providerRegistry } from '@kenkaiiii/gg-ai';
import { agentEvents, retryWatch } from './core/agentstream.mjs';
import { createPace, paceGemini } from './models/geminipace.mjs';
import { createDoubts, gateFinish } from './core/donecheck.mjs';
import { createTools } from './core/tools.mjs';
import { guardTools } from './core/loopguard.mjs';
import { DEFAULT_MODE, cleanMode, isStronger } from './safety/modes.mjs';
import { hideApps, setPrivateApp } from './safety/privateapp.mjs';
import { agentSystem, checkFinish, steersAfterTurn, toolsFor } from './agents/agents.mjs';

// stdout isn't the app's protocol here, but the sidecar only reads stderr from this process.
console.log = console.info = (...a) => console.error(...a);
const send = (m, done) => { try { if (process.connected) process.send(m, done); else done?.(); } catch { done?.(); } };
// Stopped (or the app is gone): the hands helper and commands it started are stopped first, or they would go on alone.
let stopHands = () => false, stopCommands = () => false;
// It lives on for a moment so the helper can let go of the keys. Nothing may start in that time: a helper or command
// started now would outlive this process, with nobody left to stop it.
let leaving = false;
const leave = (code) => { leaving = true; stopCommands(); if (stopHands()) setTimeout(() => process.exit(code), 100); else process.exit(code); };
process.on('disconnect', () => leave(0));
process.on('SIGTERM', () => leave(143));

let seq = 0;
const waiting = new Map(), asking = new Set(); // asking: the ones that are a question for the user
// A question for the sidecar (a yes, credentials); null when the call is cut off.
function request(msg, signal) {
  return new Promise((resolve) => {
    const id = ++seq;
    waiting.set(id, resolve);
    if (msg.t === 'ask') asking.add(id);
    send({ ...msg, id });
    signal?.addEventListener('abort', () => { asking.delete(id); if (waiting.delete(id)) { send({ t: 'ask_cancel', id }); resolve(null); } }, { once: true });
  });
}

let allow = true, mode = DEFAULT_MODE, agent = null, route = 'api', started = false;
const queued = [];
function steer(text) {
  const t = `(Message from the user while you work: ${text})`;
  // The API route takes it mid-run; Claude Code and Codex get it as the next turn.
  if (route === 'api' && agent?.running) agent.steer({ role: 'user', content: t });
  else queued.push(t);
}

process.on('message', (m) => {
  if (m?.t === 'start' && !started) { started = true; run(m).catch((e) => end(false, String(e?.message ?? e).slice(0, 300))); }
  else if (m?.t === 'reply') { const r = waiting.get(m.id); waiting.delete(m.id); asking.delete(m.id); r?.(m.value ?? null); }
  else if (m?.t === 'steer' && typeof m.text === 'string') steer(m.text.slice(0, 4000));
  else if (m?.t === 'allow') allow = !!m.on;
  else if (m?.t === 'mode') { const was = mode; mode = cleanMode(m.mode); if (isStronger(was, mode)) stopHands(); } // a running plan keeps its old mode
  else if (m?.t === 'private' || m?.t === 'hidden') { // what it starts from now on keeps to that; what it had started, and what it asked, ends
    if (m.t === 'private') setPrivateApp(m.app); else hideApps(m.apps);
    if (m.t === 'hidden' && !m.more) return;
    stopHands(); stopCommands();
    for (const [id, r] of [...waiting]) if (asking.delete(id)) { waiting.delete(id); send({ t: 'ask_cancel', id }); r(null); }
  }
  else if (m?.t === 'stop') leave(143);
});

function end(ok, error) {
  clearInterval(beat);
  send({ t: 'end', ok, ...(error ? { error } : {}) }, () => process.exit(0));
}
const beat = setInterval(() => send({ t: 'beat' }), 15_000);
send({ t: 'beat' });

// Old tool results shrink once the run outgrows its budget; the brief and the latest turns stay whole.
const sizeOf = (c) => (typeof c === 'string' ? c.length : Array.isArray(c) ? c.reduce((n, p) => n + (p?.type === 'image' ? 6000 : String(p?.text ?? p?.content ?? '').length + JSON.stringify(p?.args ?? '').length), 0) : 0);
const msgSize = (m) => (m.role === 'tool' ? m.content.reduce((n, r) => n + sizeOf(r.content), 0) : sizeOf(m.content));
export function trimRun(msgs, budgetChars) {
  if (msgs.reduce((n, m) => n + msgSize(m), 0) <= budgetChars) return msgs;
  const keep = msgs.length - 12;
  const short = (c) => { const t = typeof c === 'string' ? c : (Array.isArray(c) ? c.map((p) => p?.text ?? '').join('') : ''); return t.length > 300 ? `${t.slice(0, 300)}\n…(trimmed to save space; read it again if you need it)` : t; };
  return msgs.map((m, i) => (m.role === 'tool' && i > 1 && i < keep ? { ...m, content: m.content.map((r) => ({ ...r, content: short(r.content) })) } : m));
}

async function run({ agent: a, model: md, content }) {
  allow = a.allow !== false;
  mode = cleanMode(a.mode);
  if (a.privateApp) setPrivateApp(a.privateApp);
  route = steersAfterTurn(md.route) ? md.route : 'api';
  let result = null;
  const doubts = createDoubts(), gate = gateFinish(doubts);
  const { tools: all, stopHands: stopIt, stopCommands: stopThem } = createTools({
    // The overlay hears an operator take the cursor (and where each step lands), as it does for the chat's own act_in_app.
    allowActions: () => allow, mode: () => mode, leaving: () => leaving, ui: (m) => { if (m?.kind === 'hands') send({ t: 'ui', m }); }, openUrl: () => {}, onCommitments: () => {}, showList: () => {}, fmtWhen: (ms) => new Date(ms).toLocaleString(),
    commitmentsText: () => '', userName: a.userName || 'The user', workdir: a.dir, own: a.dir, readOnly: () => a.readOnly ?? [], pointScale: () => scaleFor(md.model),
    // Its whole job is one request (nothing here starts a new one), so a yes covers one risky click, never the rest of the run.
    rememberAllow: false, cards: () => false, outside: a.outside === true, doubts,
    ask: (opts, signal) => request({ t: 'ask', question: String(opts?.placeholder ?? '').slice(0, 300), ...(opts?.always ? { always: true } : {}), ...(opts?.risk ? { risk: opts.risk } : {}), ...(opts?.pointer ? { pointer: true } : {}) }, signal).then((yes) => (yes ? 'yes' : null)),
    // web_search's side search runs on the same Anthropic sign-in as this agent. A Gemini or OpenAI key searches when the free
    // engines fail; a ChatGPT sign-in (it has an account id) can't.
    sideSearch: async () => {
      if (route === 'claude-code') return md.provider === 'anthropic' ? { cc: md.cc, cwd: a.dir } : null;
      if (route !== 'api' || !['anthropic', 'gemini', 'openai'].includes(md.provider)) return null;
      const c = await request({ t: 'creds' });
      if (md.provider !== 'anthropic') return c?.apiKey && !c.accountId ? { provider: md.provider, key: c.apiKey } : null;
      return c?.apiKey ? { apiKey: c.apiKey, baseUrl: md.baseUrl } : null;
    },
  });
  stopHands = stopIt; stopCommands = stopThem;
  const tools = [
    ...guardTools(toolsFor(a.type, all)).map((t) => ({ ...t, execute: (/** @type {any[]} */ ...args) => (leaving ? new Promise(() => {}) : t.execute(...args)) })),
    {
      name: 'plan', description: 'Say what you are doing now, in one short line (under 60 characters). It shows on your row in the corner of their screen. Call it at the start of each new stage.',
      parameters: z.object({ now: z.string().min(1).max(120) }),
      execute: async ({ now }) => { send({ t: 'plan', text: String(now).replace(/\s+/g, ' ').trim().slice(0, 60) }); return 'ok'; },
    },
    {
      name: 'finish', description: `Report the result, once, when the work is done (or can't be done). outcome: one plain sentence under 90 characters. report: what you found or did, plain text under 1,200 characters, answer first${a.returns === 'answer' ? ' (required: it is passed on to them)' : ' (optional)'}. place: the folder, file or http(s) web address you worked on, if any. files: what they should open, paths from your folder (files/…), each with a few words on what it is. needs_you: under 70 characters, only if they must do something. Then stop.`,
      parameters: z.object({ outcome: z.string(), report: z.string().optional(), place: z.string().optional(), files: z.array(z.object({ path: z.string(), what: z.string().optional() })).max(20).optional(), needs_you: z.string().optional() }),
      execute: async (args) => {
        const r = checkFinish(args, { dir: a.dir, deliverTo: a.deliverTo, returns: a.returns });
        if (r.error) throw new Error(r.error);
        const early = gate.refuse();
        if (early) throw new Error(early);
        result = gate.mark(r.result);
        send({ t: 'finish', result });
        return 'Saved: that is what they see. You are done; stop now and write nothing more.';
      },
    },
  ];
  if (md.modelInfo) registerRuntimeModels([md.modelInfo]);
  const ctl = new AbortController();
  const pace = createPace();
  paceGemini(providerRegistry, () => pace.hit());
  const common = {
    model: md.model, system: agentSystem(a.type, { dir: a.dir, userName: a.userName, deliverTo: a.deliverTo, returns: a.returns }), tools, maxTurns: a.maxTurns ?? 80,
    thinking: md.thinking ?? undefined, signal: ctl.signal, priorMessages: [], transformContext: (msgs) => trimRun(msgs, pace.budget(md.budget ?? 100_000) * 3.6),
  };
  const Fake = process.env.JARVIS_FAKE_AGENT ? (await import(pathToFileURL(process.env.JARVIS_FAKE_AGENT).href)).default : null;
  if (Fake) agent = new Fake({ ...common, provider: md.provider });
  else if (route === 'claude-code') agent = new ClaudeCodeAgent({ ...common, executable: md.cc.executable, env: md.cc.env, cwd: a.dir });
  // Codex runs headless with our tools served to it over MCP (codex.mjs); md.codex is the CLI to run.
  // Types that make or move files (the Builder, Writer, Tidier) may let Codex write in their folder while actions are
  // allowed (checked again for every turn, so turning actions off mid-run reaches the next one); researchers and
  // operators stay read-only.
  else if (route === 'codex') agent = new CodexAgent({ ...common, codex: md.codex, cwd: a.dir, write: () => allow && (a.type === 'maker' || a.type === 'organizer') });
  else {
    agent = new Agent({
      ...common, provider: md.provider, maxTurnExtensions: 0, baseUrl: md.baseUrl, transportSessionId: a.id ? `jarvis-agent-${a.id}` : undefined,
      resolveCredentials: async () => {
        const c = await request({ t: 'creds' });
        if (!c?.apiKey) throw new Error(c?.error || 'No sign-in for this model.');
        return { apiKey: c.apiKey, ...(c.accountId !== undefined ? { accountId: c.accountId } : {}) };
      },
    });
  }

  // Somebody is waiting for a task on the screen: it says when its AI doesn't answer, and gives up in time. A limit per
  // minute is over within one.
  const watch = retryWatch({ patience: a.type === 'operator' ? { busy: 30_000, limit: 75_000 } : null, onRetry: ({ reason, attempt }) => send({ t: 'retry', reason, attempt }), onOver: () => send({ t: 'going' }) });
  let lastTick = 0, outOfTurns = false;
  const tick = () => { const n = Date.now(); if (n - lastTick > 5000) { lastTick = n; send({ t: 'tick' }); } };
  const once = async (input) => {
    for await (const e of agentEvents(agent.prompt(input))) {
      try { watch.event(e); } catch (err) { ctl.abort(); throw err; }
      if (e.type === 'text_delta' || e.type === 'thinking_delta' || e.type === 'toolcall_delta') tick();
      else if (e.type === 'tool_call_start') send({ t: 'tool', name: e.name });
      else if (e.type === 'tool_call_end') tick();
      else if (e.type === 'server_tool_call') send({ t: 'tool', name: 'web_search' });
      else if (e.type === 'turn_end') { const u = e.usage ?? {}; send({ t: 'turn', usage: { in: (u.inputTokens ?? 0) + (u.cacheRead ?? 0) + (u.cacheWrite ?? 0), out: u.outputTokens ?? 0 } }); }
      else if (e.type === 'max_turns') outOfTurns = true;
      else if (e.type === 'error') throw e.error;
    }
  };
  await once(content);
  // Claude Code and Codex have no mid-run steering: what was said meanwhile is the next turn.
  while (queued.length && !outOfTurns) await once(queued.splice(0).join('\n'));
  if (!result && !outOfTurns) await once('(You stopped without calling finish. Call finish now with what you made. If you couldn\'t make it, finish with an outcome that says so in plain words.)');
  if (result) return end(true);
  end(false, outOfTurns ? `Used all its ${common.maxTurns} turns` : 'Ended without a result');
}
