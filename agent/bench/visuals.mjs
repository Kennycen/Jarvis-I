// @ts-check
// Asks a real AI for ten visuals the way Jarvis does (src/visuals/desk.mjs: a request, the check, one repair) and keeps
// each program and a picture of it, to look at one by one. It uses the account Jarvis is signed in to, so ask the owner first.
//   node agent/bench/visuals.mjs                                  a try-out with the worked examples; no AI is asked
//   node agent/bench/visuals.mjs gemini:gemini-3.8-flash          all ten, 20 requests at most
//   node agent/bench/visuals.mjs gemini:gemini-3.8-flash gears    only that one (more names: more of them)
//   MAX=10 node agent/bench/visuals.mjs …                         no more requests than that, all together
// Gemini without a sign-in uses the key saved for Jarvis's voice, from the keychain.
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { GEMINI_API_KEY_BASE_URL, claudeCodeEnv, getAuthStorageKeys, resolveClaudeCodeBinary } from '@kenkaiiii/gg-core';
import { exactShot } from '../src/core/brain.mjs';
import { createSecrets } from '../src/safety/secrets.mjs';
import { createVisualDesk } from '../src/visuals/desk.mjs';
import { EXAMPLES } from '../src/visuals/examples.mjs';
import { CHROME, pageFor, runInChrome } from '../tests/visuals/chrome.mjs';

/** @typedef {{ id: string, what: string, goal: string }} Question
 *  @typedef {(o: { system: string, text: string, signal: AbortSignal, onRetry?: () => void }) => Promise<string>} Ask
 *  @typedef {{ id: string, result: string, requests: number, seconds: number, steps: number, title: string, problems: string[], error: string }} Row */

/** The ten of the design (docs/superpowers/specs/2026-12-24-visuals-on-the-spot-design.md). @type {Question[]} */
export const QUESTIONS = [
  { id: 'bubble-sort', what: 'How bubble sort works, with 5 numbers', goal: 'Why the largest number ends up last after each round' },
  { id: 'binary-search', what: 'How binary search finds a number in a sorted list', goal: 'That every look throws away half of what is left' },
  { id: 'compound-interest', what: 'How compound interest grows savings over the years', goal: 'What the rate and the years do to the total' },
  { id: 'jet-engine', what: 'How a jet engine works', goal: 'What happens to the air at each stage and where the push comes from' },
  { id: 'photosynthesis', what: 'How photosynthesis works in a leaf', goal: 'What goes in, what comes out and where the sugar is made' },
  { id: 'water-cycle', what: 'The water cycle', goal: 'How water goes round between the sea, the air and the land' },
  { id: 'supply-demand', what: 'Supply and demand', goal: 'How the price moves when demand changes' },
  { id: 'internet', what: 'How the internet finds a website when I type its name', goal: 'Who is asked, in which order, before the page comes' },
  { id: 'gears', what: 'How gears change speed and force', goal: 'What a small gear turning a big one does to both' },
  { id: 'family-tree', what: 'A family tree of three generations: grandparents Ann and Bo, their children Cleo and Dan, and Cleo\'s children Eva and Finn', goal: 'Who is whose child, and who are cousins or siblings' },
];

/** The same ask, which refuses after so many requests (the library's own retries count: onRetry, before each), and after the AI turned one away (no key, or one it won't take). @param {Ask} ask @param {number} max @returns {Ask} */
export function limited(ask, max) {
  let n = 0, away = false;
  return async (o) => {
    if (away) throw new Error('not sent: the AI turned away an earlier request');
    const count = () => { if (n >= max) throw new Error(`the limit of ${max} requests is reached`); n++; };
    count();
    try { return await ask({ ...o, onRetry: count }); } catch (e) { away ||= /\b40[13]\b/.test(String(e)); throw e; }
  };
}

/** The key for an AI, or a plain error before anything is sent. @param {{ auth: { resolveCredentials: Function }, provider: string, model: string, secrets: { get: (name: string) => Promise<string | null> } }} o
 *  @returns {Promise<{ accessToken: string, accountId?: string, baseUrl?: string }>} */
export async function keyFor({ auth, provider, model, secrets }) {
  try { return await auth.resolveCredentials(provider, { storageKeys: getAuthStorageKeys(/** @type {any} */ (provider), model) }); } catch (e) {
    const key = provider === 'gemini' ? await secrets.get('gemini-tts') : null;
    if (key) return { accessToken: key, baseUrl: GEMINI_API_KEY_BASE_URL };
    throw new Error(`${provider} isn't connected in Jarvis: ${/** @type {Error} */ (e).message}`);
  }
}

/** A picture of four moments of a visual, the first to the last. @param {string} program @param {string} lang @param {number} steps @param {string} file */
function picture(program, lang, steps, file) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'jarvis-bench-')), at = [...new Set([0, 1, 2, 3].map((i) => Math.round((i * Math.max(0, steps - 1)) / 3)))];
  at.forEach((n, i) => fs.writeFileSync(path.join(dir, `${i}.html`), pageFor(program, { lang, reduced: true, probe: `async () => { JarvisKit.go?.(${n}); }` })));
  fs.writeFileSync(path.join(dir, 'all.html'), `<body style="margin:0;background:#26303a;display:grid;grid-template-columns:760px 760px;gap:8px">${at.map((_, i) => `<iframe src="${i}.html" width="760" height="480" style="border:0"></iframe>`).join('')}`);
  spawnSync(String(CHROME), ['--headless=new', '--disable-gpu', '--use-mock-keychain', '--no-first-run', `--screenshot=${file}`, `--window-size=1528,${at.length > 2 ? 968 : 480}`, '--virtual-time-budget=5000', '--allow-file-access-from-files', `--user-data-dir=${dir}/profile`, `file://${dir}/all.html`], { stdio: 'ignore', timeout: 30_000 });
  fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
}

/** One question, from the request to the picture. @param {Question} q @param {Ask} ask @param {string} out @returns {Promise<Row>} */
async function one(q, ask, out) {
  let requests = 0, steps = 0, error = '';
  /** @type {string[]} */ const problems = [];
  const began = Date.now();
  const desk = createVisualDesk({
    ask: async (o) => {
      const n = ++requests, text = await ask(o);
      fs.writeFileSync(path.join(out, `${q.id}.answer${n}.txt`), text);
      return text;
    },
    // The shell's part: the program is loaded into a page, and what is wrong with it comes back.
    send: (/** @type {any} */ m) => {
      if (m.do !== 'load') return;
      runInChrome([{ program: m.program, lang: m.lang, probe: 'async () => ({ problems: await JarvisKit.checked, steps: JarvisKit.count })' }])
        .then((r) => { steps = r?.[0].steps ?? 0; desk.onPage({ what: 'checked', id: m.id, problems: r?.[0].problems ?? ['no Chrome'] }); }, () => desk.onPage({ what: 'stuck' }));
    },
    log: (kind, /** @type {any} */ data) => { if (kind === 'visual_problems') problems.push(...data.problems); if (kind === 'visual_error') error = data.error; },
    checkMs: 30_000, // Chrome has to start first
  });
  const r = await desk.run({ what: q.what, goal: q.goal }), seconds = Math.round((Date.now() - began) / 1000);
  if (r.ok && desk.up) {
    fs.writeFileSync(path.join(out, `${q.id}.js`), desk.up.program);
    picture(desk.up.program, desk.up.lang, steps, path.join(out, `${q.id}.png`));
  }
  return { id: q.id, result: r.ok ? ['first try', 'second try'][requests - 1] : 'fallback', requests, seconds, steps, title: r.ok ? r.title : '', problems, error };
}

/** @param {{ questions: Question[], ask: Ask, out: string, atOnce?: number, each?: (r: Row) => void }} o @returns {Promise<Row[]>} */
export async function round({ questions, ask, out, atOnce = 3, each = () => {} }) {
  /** @type {Row[]} */ const rows = [];
  let next = 0;
  await Promise.all(Array.from({ length: atOnce }, async () => { while (next < questions.length) { const i = next++; rows[i] = await one(questions[i], ask, out); each(rows[i]); } }));
  return rows;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const [spec, ...only] = process.argv.slice(2);
  if (!CHROME) { console.error('This needs Google Chrome.'); process.exit(1); }
  const out = fs.mkdtempSync(path.join(os.tmpdir(), 'jarvis-visuals-'));
  /** @type {Ask} */ let ask;
  let questions = QUESTIONS;
  if (!spec) {
    questions = EXAMPLES.map((e, i) => ({ id: `example-${i + 1}`, what: e.ask, goal: '' }));
    ask = async ({ text }) => EXAMPLES.find((e) => text.includes(e.ask))?.answer ?? '';
  } else {
    const { openAuth } = await import('../src/models/providers.mjs');
    const provider = spec.slice(0, spec.indexOf(':')), model = spec.slice(spec.indexOf(':') + 1), auth = openAuth();
    // Claude with their Claude sign-in goes through Claude Code, as in the app (claudeCodeRoute in sidekick.mjs).
    const claude = provider === 'anthropic' && (await auth.hasClaudeCodeLogin().catch(() => false)) ? resolveClaudeCodeBinary() : null;
    const cc = claude ? { executable: claude, env: claudeCodeEnv() } : null;
    const creds = cc ? { accessToken: '' } : await keyFor({ auth, provider, model, secrets: createSecrets({ hands: '/Applications/Jarvis.app/Contents/MacOS/jarvis-hands' }) });
    if (only.length) questions = QUESTIONS.filter((q) => only.includes(q.id));
    ask = (o) => exactShot({ ...o, provider, model, cc, cwd: out, chatThinking: 'low', credsFor: async () => creds });
  }
  const rows = await round({ questions, out, ask: limited(ask, Math.min(questions.length * 2, Number(process.env.MAX) || Infinity)), each: (r) => console.log(`${r.id}: ${r.result}, ${r.seconds} s${r.error ? `, ${r.error}` : ''}`) });
  fs.writeFileSync(path.join(out, 'results.json'), JSON.stringify(rows, null, 2));
  console.table(rows.map(({ id, result, requests, seconds, steps, title }) => ({ id, result, requests, seconds, steps, title })));
  console.log(`Pictures and programs: ${out}`);
}
