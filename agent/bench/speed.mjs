// @ts-check
// How fast Jarvis was, from its own log on this computer: the median and the slow end (90th percentile), in milliseconds.
//   node agent/bench/speed.mjs            the last 7 days
//   node agent/bench/speed.mjs 1          today
//   node agent/bench/speed.mjs --instant  times instant commands through a helper that does nothing (no log needed)
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

/** @param {number[]} list @param {number} p */
export const at = (list, p) => { const s = [...list].sort((a, b) => a - b); return s.length ? Math.round(s[Math.min(s.length - 1, Math.ceil(p * s.length) - 1)]) : null; };

/** The `timing` lines of a log. @param {string} text @returns {any[]} */
export const timings = (text) => text.split('\n').flatMap((l) => { const m = /^\S+ timing (\{.*\})$/.exec(l); try { return m ? [JSON.parse(m[1])] : []; } catch { return []; } });

const ROWS = /** @type {[string, string, string][]} */ ([
  ['instant', 'heard', 'keys let go → words in'], ['instant', 'sinceWords', 'words in → done'], ['instant', 'act', 'the action itself'],
  ['model', 'heard', 'keys let go → words in'], ['model', 'start', 'words in → sent to the model'], ['model', 'text', 'sent → first words'], ['model', 'tool', 'sent → first action starts'],
  ['model', 'acted', 'sent → first action done'], ['model', 'write', 'spent writing act_in_app calls'], ['model', 'look', 'taking pictures of the screen'], ['model', 'tools', 'all tools together'], ['model', 'ai', 'waiting for the AI'], ['model', 'done', 'sent → all done'],
  ['live', 'voice', 'you stop talking → first sound'], ['live', 'tool', 'you stop talking → first action starts'], ['live', 'acted', 'you stop talking → first action done'],
]);
/** @param {any[]} all */
export function table(all) {
  return ROWS.flatMap(([kind, key, label]) => {
    const v = all.filter((t) => t.kind === kind && !t.failed && Number.isFinite(t[key])).map((t) => t[key]);
    return v.length ? [{ what: `${kind}: ${label}`, count: v.length, median: at(v, 0.5), slow: at(v, 0.9) }] : [];
  });
}

async function instantBench() {
  const { createInstant } = await import('../src/core/instantrun.mjs');
  const { createTools } = await import('../src/core/tools.mjs');
  const noop = async () => {};
  const made = createTools({ allowActions: () => false, mode: () => 'background', ui: () => {}, ask: async () => null, openUrl: noop, onCommitments: noop, showList: noop, fmtWhen: String, commitmentsText: () => '', userName: 'Bench' });
  /** @type {number[]} */
  const ms = [];
  const instant = createInstant({ act: (s, signal) => made.quickAct(s, signal), open: noop, mode: () => 'background', front: async () => '', say: () => {} });
  for (let i = 0; i < 40; i++) { const t = performance.now(); if (!(await instant.take(i % 2 ? 'scroll down' : 'next tab'))) throw new Error('An instant command went to the model.'); ms.push(performance.now() - t); }
  console.table([{ what: 'instant: words in → done (fake helper)', count: ms.length, median: at(ms, 0.5), slow: at(ms, 0.9) }]);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  if (process.argv.includes('--instant')) {
    // A helper that starts and answers but touches nothing: this times everything around the action.
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'jarvis-bench-')), fake = path.join(dir, 'hands.sh');
    fs.writeFileSync(fake, '#!/bin/sh\necho \'{"ok":true,"window":{"id":1,"app":"Bench","title":""},"done":["did it"]}\'\n', { mode: 0o755 });
    process.env.JARVIS_HANDS = fake;
    try { await instantBench(); } finally { fs.rmSync(dir, { recursive: true, force: true }); }
  } else {
    const dir = path.join(process.env.JARVIS_DATA_DIR || path.join(os.homedir(), 'Jarvis', 'Data'), 'logs');
    const files = (fs.existsSync(dir) ? fs.readdirSync(dir) : []).filter((f) => /^\d{4}-\d\d-\d\d\.log$/.test(f)).sort().slice(-(Number(process.argv[2]) || 7));
    const rows = table(files.flatMap((f) => timings(fs.readFileSync(path.join(dir, f), 'utf8'))));
    if (rows.length) console.table(rows); else console.log('No timings yet. Use Jarvis for a bit, then run this again.');
  }
}
