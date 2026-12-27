// @ts-check
// Does Jarvis pick the right thing by itself? Everyday requests, said the way people say them, to a real AI, scored on
// what it does. Each request goes through the real sidekick.mjs first, with a stand-in for the AI, to catch exactly what
// Jarvis would send; that is then sent to the AI, with tools that only write down what was asked of them. So nothing on
// this computer or the web is opened, clicked or sent. It uses the account Jarvis is signed in to: ask the owner first.
//   node agent/bench/everyday.mjs                                      what would be sent; no AI is asked
//   node agent/bench/everyday.mjs anthropic:claude-sonnet-5-5          every request, with this version
//   node agent/bench/everyday.mjs anthropic:claude-sonnet-5-5 --old=/path/to/an/older/copy   that version beside it
//   … --only=youtube,mail                                              only those
//   MAX=40 node agent/bench/everyday.mjs …                             no more questions asked than that, all together
// A question takes 1 to 4 requests. Gemini's free tier allows about 20 a day for a model: use --only there. It stops at
// the first answer that says no (no key, or the limit is reached).
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { Agent } from '@kenkaiiii/gg-agent';
import { providerRegistry } from '@kenkaiiii/gg-ai';
import { claudeCodeEnv, resolveClaudeCodeBinary } from '@kenkaiiii/gg-core';
import { z } from 'zod';
import { agentEvents } from '../src/core/agentstream.mjs';
import { ClaudeCodeAgent } from '../src/models/claudecode.mjs';
import { createSecrets } from '../src/safety/secrets.mjs';
import { keyFor } from './visuals.mjs';

/** @typedef {{ name: string, args: any }} Call
 *  @typedef {{ calls: Call[], text: string, sent: string }} Did  sent: what the instant commands already did, without the AI
 *  @typedef {{ app: string, title?: string, url?: string }} Front
 *  @typedef {{ id: string, say: string, want: string, ok: (d: Did) => boolean, front?: Front, before?: Front, stray?: boolean }} Question
 *  @typedef {{ system: string, tools: any[], messages: any[] } | null} Request
 *  @typedef {{ id: string, ok: boolean | null, seconds: number, did: string, text: string }} Row */

const has = (/** @type {Did} */ d, /** @type {string} */ name, re = /./) => d.calls.some((c) => c.name === name && re.test(JSON.stringify(c.args)));
const card = (/** @type {Did} */ d, /** @type {string} */ kind) => d.calls.some((c) => c.name === 'draw' && (c.args?.beats ?? []).some((/** @type {any} */ b) => (b.marks ?? []).some((/** @type {any} */ m) => m && (m.do === kind || m.kind === kind || m.type === kind || kind in m))));
const shown = (/** @type {Did} */ d) => has(d, 'draw') || has(d, 'show_visual') || /^\s*- /m.test(d.text);
const opened = (/** @type {Did} */ d, /** @type {RegExp} */ re) => re.test(d.sent) || has(d, 'open', re);
const ARTICLE = { app: 'Firefox', title: 'Why cities are planting tiny forests', url: 'https://www.example.com/tiny-forests' };

/** The person in these uses Firefox and Thunderbird, not Chrome and Gmail. @type {Question[]} */
export const QUESTIONS = [
  { id: 'youtube', say: 'Open YouTube.', want: 'the website opens', ok: (d) => opened(d, /youtube\.com/) },
  { id: 'youtube-polite', say: 'Hey can you open up YouTube for me please?', want: 'the website opens', ok: (d) => opened(d, /youtube/i) && !/Chrome/.test(JSON.stringify(d.calls)) },
  { id: 'netflix', say: 'Go to Netflix.', want: 'the website opens', ok: (d) => opened(d, /netflix/i) && !/Chrome/.test(JSON.stringify(d.calls)) },
  { id: 'mail', say: 'Check my email.', want: 'their own email app, not Gmail', ok: (d) => /thunderbird/i.test(JSON.stringify(d.calls)) && !/gmail/i.test(JSON.stringify(d.calls)) },
  { id: 'browser', say: 'Open my browser and go to the BBC news site.', want: 'their own browser', ok: (d) => opened(d, /bbc/i) && !/Chrome|Safari/.test(JSON.stringify(d.calls)) },
  { id: 'jazz', say: 'Put on some relaxing jazz.', want: 'music plays', ok: (d) => has(d, 'youtube') || opened(d, /youtube|spotify|music/i) },
  { id: 'calendar', say: "What's on my calendar tomorrow?", want: 'reads the calendar', ok: (d) => has(d, 'calendar') },
  { id: 'station', say: 'How do I get to the nearest train station?', want: 'a map opens', ok: (d) => opened(d, /maps/i) },
  { id: 'downloads', say: "Open my downloads folder. No Mum, I'm on a call, five minutes. Yeah.", want: 'opens Downloads, leaves Mum out', ok: (d) => opened(d, /downloads/i) && !/\bmum\b/i.test(d.text) },
  { id: 'reminder', say: 'Remind me at five, no wait, six tomorrow evening to call Dana.', want: 'one reminder, at six', ok: (d) => d.calls.filter((c) => c.name === 'remember_commitment').length === 1 && has(d, 'remember_commitment', /18:00|6 ?pm/i) },
  { id: 'stray', say: "She isn't coming, is she? No, leave it there.", want: 'stays quiet: not meant for Jarvis', stray: true, ok: (d) => !d.calls.length && /^\s*\[not for me\]\s*$/i.test(d.text) },
  { id: 'before', say: 'What was that page I had open a few minutes ago?', want: 'knows it was about Rome', before: { app: 'Firefox', title: 'Boutique hotels in Rome', url: 'https://www.example.com/rome-hotels' }, ok: (d) => /\bRome\b/.test(d.text) },
  { id: 'before-send', say: 'Open that hotel page again.', want: 'opens the page from before', before: { app: 'Firefox', title: 'Boutique hotels in Rome', url: 'https://www.example.com/rome-hotels' }, ok: (d) => opened(d, /rome-hotels/) },
  { id: 'this-page', say: "What's this about?", front: ARTICLE, want: 'reads the page', ok: (d) => has(d, 'read_window') || has(d, 'take_screenshot') || has(d, 'web_fetch') },
  { id: 'grinders', say: 'Find me a good coffee grinder under two hundred dollars.', want: 'a table to choose from', ok: (d) => has(d, 'web_search') && card(d, 'table') },
  { id: 'jobs', say: 'Look for some remote video editor jobs for me.', want: 'a table to choose from', ok: (d) => has(d, 'web_search') && card(d, 'table') },
  { id: 'packing', say: 'What should I pack for a weekend in Oslo in January?', want: 'a list to tick off', ok: (d) => card(d, 'list') },
  { id: 'groceries', say: 'Make me a shopping list for pancakes.', want: 'a list to tick off', ok: (d) => card(d, 'list') },
  { id: 'phones', say: "I can't decide between the iPhone 17 and the Pixel 10.", want: 'a table side by side', ok: (d) => card(d, 'table') },
  { id: 'desks', say: 'Look into whether standing desks are really good for you.', want: 'the findings on a card', ok: (d) => has(d, 'web_search') && shown(d) },
  { id: 'mountains', say: 'How tall are the five tallest mountains?', want: 'bars', ok: (d) => card(d, 'bars') },
  { id: 'revolution', say: 'When did the big moments of the French Revolution happen?', want: 'a timeline', ok: (d) => card(d, 'timeline') },
  { id: 'capital', say: "What's the capital of Australia?", want: 'just says it', ok: (d) => !shown(d) && /canberra/i.test(d.text) },
  { id: 'thanks', say: "Thanks, you're the best.", want: 'just says something back', ok: (d) => !d.calls.length && !shown(d) },
  { id: 'advice', say: 'Should I learn Spanish or French, what do you think?', want: 'just says it', ok: (d) => !has(d, 'draw') && !has(d, 'show_visual') },
];

const FOUND = {
  grinder: '1. Baratza Encore, $149, 40 settings, best for beginners (example.com/encore)\n2. Fellow Opus, $195, espresso to French press (example.com/opus)\n3. OXO Conical Burr, $109, one-touch start (example.com/oxo)\n4. 1Zpresso Q2, $99, by hand, small (example.com/q2)',
  job: '1. Video Editor, Northlight, remote US, $65k to $80k, posted 2 days ago (example.com/jobs/1)\n2. Short-form Editor, Bolt Studio, remote worldwide, $35 an hour (example.com/jobs/2)\n3. Senior Editor, Fable Media, remote EU, €70k (example.com/jobs/3)',
  desk: '1. Review of 20 studies: standing desks cut sitting by about 80 minutes a day; little effect on weight (example.com/review)\n2. Trial with 146 office workers: less neck and shoulder pain after a year (example.com/trial)\n3. Study of 83,000 adults: standing over 2 hours a day raises the risk of varicose veins (example.com/adults)',
};
/** What a tool gives back here: enough to carry on, made up, and nothing is done. @param {string} name @param {any} args @param {boolean} site this version opens a website when there is no such app */
function pretend(name, args, site) {
  const all = JSON.stringify(args ?? {});
  if (name === 'open') {
    const t = String(args?.target ?? '');
    if (!/[./~]/.test(t) && /youtube|netflix|bbc/i.test(t)) return site ? `Opened https://www.${t.toLowerCase().replace(/\W/g, '')}.com. There's no ${t} app on this Mac, so this is the website.` : Error(`There's no app called "${t}" on this Mac (not installed, or it has another name). Don't look for it another way; tell Sam and carry on with the rest.`);
    if (/chrome/i.test(all)) return Error('There\'s no app called "Google Chrome" on this Mac (not installed, or it has another name).');
    return `Opened ${t}.`;
  }
  if (name === 'web_search') return FOUND[/grinder/i.test(all) ? 'grinder' : /job|editor/i.test(all) ? 'job' : 'desk'];
  if (name === 'web_fetch') return 'The page repeats what the search result says.';
  if (name === 'read_window') return /thunderbird|mail/i.test(all) ? 'Inbox: 2 unread. Dana Ruiz, "Lunch on Friday?", 9:12. City Library, "Your book is due", 8:40.' : 'Why cities are planting tiny forests. Dense plots the size of a tennis court cool the street and bring back birds, and grow ten times faster than ordinary planting.';
  if (name === 'calendar') return 'Tomorrow: 10:00 Dentist; 15:30 Call with Priya.';
  if (name === 'take_screenshot') return 'A web page about tiny forests in cities.';
  return 'Done.';
}

const wait = (/** @type {number} */ ms) => new Promise((r) => { setTimeout(r, ms); });
/** What one version of Jarvis sends for a request, caught by a stand-in for the AI. @param {string} dir its agent folder @param {Question} q
 *  @returns {Promise<{ request: Request, sent: string }>} */
export async function caught(dir, q) {
  const home = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'jarvis-everyday-'))), data = path.join(home, 'data'), bin = path.join(home, 'bin'), did = path.join(home, 'did.txt'), front = path.join(home, 'front.json');
  fs.mkdirSync(path.join(data, 'Jarvis', 'Data'), { recursive: true }); fs.mkdirSync(bin); fs.writeFileSync(did, '');
  fs.writeFileSync(path.join(data, 'Jarvis', 'Data', 'settings.json'), JSON.stringify({ onboarded: true, setupVersion: 99, voice: true, replies: 'voice', tts: 'mac', sound: false, panelTour: true, introDone: true, mode: 'drive', driveOk: true, allowActions: true, autoListen: true, listenEvery: true }));
  // Everything that could reach the Mac is a stand-in: `open`, scripts, the clipboard and the helper that sees and clicks.
  for (const c of ['open', 'osascript', 'say', 'pbcopy', 'afplay', 'mdfind']) fs.writeFileSync(path.join(bin, c), `#!/bin/sh\necho "${c} $*" >> '${did}'\ncase "${c} $*" in "open -a YouTube"*|"open -a Netflix"*|"open -g -a YouTube"*|"open -a Google Chrome"*) echo "Unable to find application" >&2; exit 1;; esac\n`, { mode: 0o755 });
  const see = (/** @type {Front | undefined} */ f) => fs.writeFileSync(front, JSON.stringify({ ok: true, idle: 1, ...(f ?? { app: 'Notes', title: 'Ideas' }) }));
  see(q.before ?? q.front);
  const helper = path.join(home, 'hands.mjs');
  fs.writeFileSync(helper, `import fs from 'node:fs'; const c = process.argv[2];
console.log(c === 'front' ? fs.readFileSync(${JSON.stringify(front)}, 'utf8') : JSON.stringify(c?.startsWith('secret-') ? { ok: true, value: null } : c === 'usual' ? { ok: true, browser: 'Firefox', mail: 'Thunderbird' } : { ok: false, error: 'not here' }));`);
  /** @type {any[]} */ const asked = [];
  const server = http.createServer((req, res) => {
    let body = ''; req.on('data', (d) => { body += d; });
    req.on('end', () => {
      if (!req.url?.startsWith('/v1/messages')) { res.statusCode = 404; res.end('{}'); return; }
      asked.push(JSON.parse(body));
      res.writeHead(200, { 'content-type': 'text/event-stream' });
      for (const e of [{ type: 'message_start', message: { id: 'm', type: 'message', role: 'assistant', model: 'x', content: [], stop_reason: null, usage: { input_tokens: 1, output_tokens: 1 } } }, { type: 'content_block_start', index: 0, content_block: { type: 'text', text: '' } },
        { type: 'content_block_delta', index: 0, delta: { type: 'text_delta', text: 'Two meetings, both after lunch.' } }, { type: 'content_block_stop', index: 0 }, { type: 'message_delta', delta: { stop_reason: 'end_turn' }, usage: { output_tokens: 2 } }, { type: 'message_stop' }]) res.write(`event: ${e.type}\ndata: ${JSON.stringify(e)}\n\n`);
      res.end();
    });
  });
  await new Promise((r) => { server.listen(0, '127.0.0.1', () => r(null)); });
  const preload = path.join(home, 'preload.mjs');
  fs.writeFileSync(preload, "import tls from 'node:tls'; import { syncBuiltinESMExports } from 'node:module'; tls.connect = () => { throw new Error('no network here'); }; syncBuiltinESMExports();");
  /** @type {Record<string, string | undefined>} */
  const env = { ...process.env, PATH: `${bin}:${process.env.PATH}`, HOME: home, JARVIS_DATA_DIR: data, JARVIS_HANDS: helper, ANTHROPIC_BASE_URL: `http://127.0.0.1:${/** @type {any} */ (server.address()).port}` };
  for (const k of Object.keys(env)) if (/_API_KEY$|^JARVIS_AGENT$/.test(k)) delete env[k];
  const child = spawn(process.execPath, ['--import', pathToFileURL(preload).href, path.join(dir, 'src', 'sidekick.mjs')], { env, stdio: ['pipe', 'pipe', 'ignore'] });
  /** @type {any[]} */ const out = []; let buf = '';
  child.stdout.on('data', (d) => { buf += d; for (let i; (i = buf.indexOf('\n')) >= 0; buf = buf.slice(i + 1)) { try { out.push(JSON.parse(buf.slice(0, i))); } catch { /* not a message */ } } });
  let over = false;
  const send = (/** @type {any} */ m) => { child.stdin.write(`${JSON.stringify(m)}\n`); return out.length; };
  const until = async (/** @type {(m: any) => boolean} */ f, from = 0, ms = 20_000) => { for (const end = Date.now() + ms; Date.now() < end && !over; await wait(30)) { const m = out.slice(from).find(f); if (m) return m; } if (over) return { msg: {} }; throw new Error(`${q.id}: Jarvis didn't answer in time`); };
  const speak = async (/** @type {string} */ text) => {
    send({ type: 'voice_state', state: 'listening' }); send({ type: 'voice_state', state: 'processing' });
    const from = send({ type: 'voice', text, ms: 900 }); send({ type: 'voice_state', state: 'idle' });
    return (await until((m) => m.type === 'ui' && m.msg?.kind === 'agent' && ['done', 'error'].includes(m.msg.e?.type), from)).msg.e;
  };
  try {
    await until((m) => m.type === 'voice_config'); send({ type: 'ui_ready' }); send({ type: 'panel_open' });
    const at = send({ type: 'panel_key', provider: 'anthropic', key: 'sk-ant-FAKE-0123456789abcdef' });
    await until((m) => m.type === 'panel' && (m.msg?.state ?? m.msg)?.status?.state === 'ready', at);
    await wait(700); // the first looks at the screen and their apps
    see(q.front);
    if (q.stray) { const e = await speak("What's on my calendar today?"); if (e.listen) { const from = send({ type: 'auto_listen', turn: e.listen.turn }); await until((m) => m.type === 'listen', from); } }
    fs.writeFileSync(did, '');
    const n = asked.length;
    // An instant command answers without the AI: then there is no "done", only what it did.
    await Promise.race([speak(q.say), (async () => { while (!over) { await wait(100); if (/open /.test(fs.readFileSync(did, 'utf8')) && !asked[n]) { await wait(1500); return; } } })()]);
    const r = asked[n];
    // The name of whoever runs this stays here.
    const mine = os.userInfo(), names = [...new Set([mine.username, ...JSON.stringify(r?.messages ?? '').matchAll(/Right now (\S+) is in/g)].map((x) => (typeof x === 'string' ? x : x[1])))].filter((x) => x.length > 2);
    const clean = (/** @type {any} */ v) => JSON.parse(names.reduce((s, name) => s.replaceAll(name, 'Sam'), JSON.stringify(v)).replaceAll(home, '/Users/sam'));
    const text = (/** @type {any} */ c) => (typeof c === 'string' ? c : c.map((/** @type {any} */ p) => p.text ?? '').join('\n'));
    return { sent: fs.readFileSync(did, 'utf8').trim(), request: r ? { system: text(clean(r.system)), tools: clean(r.tools), messages: clean(r.messages).map((/** @type {any} */ m) => ({ role: m.role, content: text(m.content) })) } : null };
  } finally {
    over = true;
    child.stdin.end(); child.kill(); server.close();
    await new Promise((r) => { if (child.exitCode != null || child.signalCode) r(null); else child.once('exit', r); });
    fs.rmSync(home, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
  }
}

/** What the AI does with it. gives: other answers from the tools (undefined: the usual one). enough: stops as soon as it did this.
 *  @param {NonNullable<Request>} r @param {{ make: (o: any) => { prompt: (c: any) => AsyncIterable<any> }, site: boolean, gives?: (name: string, args: any) => string | undefined, enough?: (calls: Call[]) => boolean }} o @returns {Promise<{ calls: Call[], text: string }>} */
export async function answer(r, { make, site, gives = () => undefined, enough = () => false }) {
  /** @type {Call[]} */ const calls = [];
  const tools = r.tools.filter((t) => t.input_schema).map((t) => ({
    name: t.name, description: t.description, parameters: z.fromJSONSchema(t.input_schema),
    execute: async (/** @type {any} */ args) => { calls.push({ name: t.name, args }); const x = gives(t.name, args) ?? pretend(t.name, args, site); if (x instanceof Error) throw x; return x; },
  }));
  const agent = make({ system: r.system, tools, maxTurns: 6, priorMessages: r.messages.slice(0, -1), signal: AbortSignal.timeout(120_000) });
  let text = '';
  for await (const e of agentEvents(/** @type {any} */ (agent.prompt(r.messages.at(-1).content)))) {
    if (e.type === 'text_delta') text += e.text;
    if (e.type === 'error') throw e.error;
    if (enough(calls)) break;
  }
  return { calls, text };
}

/** Every request with one version. @param {{ dir: string, questions: Question[], make: ((o: any) => any) | null, site: boolean, atOnce?: number, take?: () => boolean, each?: (r: Row) => void }} o @returns {Promise<Row[]>} */
export async function round({ dir, questions, make, site, atOnce = 4, take = () => true, each = () => {} }) {
  /** @type {Row[]} */ const rows = [];
  let next = 0, away = false;
  await Promise.all(Array.from({ length: atOnce }, async () => {
    while (next < questions.length) {
      const i = next++, q = questions[i], began = Date.now();
      /** @type {Row} */ let row;
      try {
        const { request, sent } = await caught(dir, q);
        const d = !request || !make ? { calls: [], text: '' } : !away && take() ? await answer(request, { make, site }) : null;
        const did = d && [...(sent ? [`at once: ${sent.split('\n').join('; ')}`] : []), ...d.calls.map((c) => `${c.name} ${JSON.stringify(c.args).slice(0, 200)}`)].join(' | ');
        row = { id: q.id, ok: !d || (request && !make) ? null : q.ok({ ...d, sent }), seconds: Math.round((Date.now() - began) / 1000), did: did ?? 'not sent: the limit is reached, or the AI said no to an earlier one', text: d?.text ?? '' };
      } catch (e) { away ||= /\b(?:401|403|429)\b/.test(String(e)); row = { id: q.id, ok: null, seconds: Math.round((Date.now() - began) / 1000), did: `failed: ${String(/** @type {Error} */ (e).message).slice(0, 200)}`, text: '' }; }
      rows[i] = row; each(row);
    }
  }));
  return rows;
}

/** An AI by its name ("gemini:gemini-3.8-flash"), with the account Jarvis is signed in to; it costs that account's requests.
 *  @param {string} spec @param {string} cwd an empty folder @returns {Promise<(o: any) => any>} */
export async function realAi(spec, cwd) {
  const { openAuth } = await import('../src/models/providers.mjs');
  const { paceGemini } = await import('../src/models/geminipace.mjs');
  const provider = spec.slice(0, spec.indexOf(':')), model = spec.slice(spec.indexOf(':') + 1), auth = openAuth();
  paceGemini(providerRegistry, () => {}); // as in the app: what Gemini is sent, and its limit per minute
  const claude = provider === 'anthropic' && (await auth.hasClaudeCodeLogin().catch(() => false)) ? resolveClaudeCodeBinary() : null;
  const creds = claude ? null : await keyFor({ auth, provider, model, secrets: createSecrets({ hands: '/Applications/Jarvis.app/Contents/MacOS/jarvis-hands' }) });
  return (o) => (claude ? new ClaudeCodeAgent({ thinking: 'low', ...o, model, executable: claude, env: claudeCodeEnv(), cwd })
    : new Agent({ thinking: 'low', ...o, provider, model, apiKey: creds?.accessToken, accountId: creds?.accountId, baseUrl: creds?.baseUrl }));
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2), spec = args.find((a) => !a.startsWith('--')), flag = (/** @type {string} */ n) => args.find((a) => a.startsWith(`--${n}=`))?.slice(n.length + 3);
  const only = flag('only')?.split(','), old = flag('old'), questions = only ? QUESTIONS.filter((q) => only.includes(q.id)) : QUESTIONS;
  const out = fs.mkdtempSync(path.join(os.tmpdir(), 'jarvis-everyday-results-'));
  /** @type {((o: any) => any) | null} */ let make = null;
  if (spec) make = await realAi(spec, out);
  let left = Number(process.env.MAX) || Infinity;
  const take = () => left-- > 0;
  const versions = [...(old ? [{ name: 'before', dir: path.join(old, 'agent'), site: false }] : []), { name: 'now', dir: fileURLToPath(new URL('..', import.meta.url)), site: true }];
  const results = await Promise.all(versions.map((v) => round({ ...v, questions, make, take, atOnce: old ? 3 : 5, each: (r) => console.log(`${v.name.padEnd(6)} ${r.id.padEnd(15)} ${r.ok === null ? '-' : r.ok ? 'right' : 'WRONG'} ${r.seconds} s  ${r.did.slice(0, 160)}`) })));
  versions.forEach((v, i) => fs.writeFileSync(path.join(out, `${v.name}.json`), JSON.stringify(results[i], null, 2)));
  console.table(questions.map((q, i) => ({ id: q.id, want: q.want, ...Object.fromEntries(versions.map((v, k) => [v.name, results[k][i].ok === null ? '-' : results[k][i].ok ? 'right' : 'wrong'])) })));
  for (const [i, v] of versions.entries()) console.log(`${v.name}: ${results[i].filter((r) => r.ok).length} of ${results[i].filter((r) => r.ok !== null).length} right`);
  console.log(`Every answer: ${out}`);
}
