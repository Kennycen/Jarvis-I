// @ts-check
// How often what Jarvis does in an app goes wrong, from its own log on this computer. Numbers and reasons only: never
// what was on the screen, typed or said.
//   node agent/bench/accuracy.mjs                                      the last 7 days
//   node agent/bench/accuracy.mjs 1                                    today
//   node agent/bench/accuracy.mjs --from=2026-12-20 --to=2026-12-25    those days
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

/** Not a failure: a rule, the user or a stop held it back. */
const ON_PURPOSE = new Set(['blocked', 'declined', 'aborted', 'needs_yes', 'actions_off']);

/** @typedef {{ tried: number, failed: number, onPurpose: number, reasons: Record<string, number>, requests: number, again: number, noTool: number }} Count
 *  again: requests in which an action failed and another was tried after it. */

/** @param {string} text a log @returns {Count} */
export function count(text) {
  /** @type {Count} */
  const n = { tried: 0, failed: 0, onPurpose: 0, reasons: {}, requests: 0, again: 0, noTool: 0 };
  let went = 'ok'; // this request: 'ok', 'failed' (nothing tried since), or 'again' (counted)
  for (const l of text.split('\n')) {
    const m = /^\S+ (request|tool_outcome|tool_error) (\{.*\})$/.exec(l);
    if (!m) continue;
    let o;
    try { o = JSON.parse(m[2]); } catch { continue; }
    if (m[1] === 'request') { n.requests++; went = 'ok'; continue; }
    if (m[1] === 'tool_error') { if (/No such tool available/.test(String(o.result))) n.noTool++; continue; }
    if (o.name !== 'act_in_app' || String(o.id).startsWith('practice:')) continue; // the practice test isn't real use
    n.tried++;
    if (went === 'failed') { n.again++; went = 'again'; }
    if (o.ok) continue;
    if (ON_PURPOSE.has(o.reason)) { n.onPurpose++; continue; }
    n.failed++;
    const why = String(o.reason ?? 'error');
    n.reasons[why] = (n.reasons[why] ?? 0) + 1;
    if (went === 'ok') went = 'failed';
  }
  return n;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2), flag = (/** @type {string} */ k) => args.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3);
  const from = flag('from'), to = flag('to'), days = Number(args.find((a) => /^\d+$/.test(a))) || 7;
  const dir = path.join(process.env.JARVIS_DATA_DIR || path.join(os.homedir(), 'Jarvis', 'Data'), 'logs');
  const all = (fs.existsSync(dir) ? fs.readdirSync(dir) : []).filter((f) => /^\d{4}-\d\d-\d\d\.log$/.test(f)).sort();
  const files = from || to ? all.filter((f) => (!from || f.slice(0, 10) >= from) && (!to || f.slice(0, 10) <= to)) : all.slice(-days);
  const n = count(files.map((f) => fs.readFileSync(path.join(dir, f), 'utf8')).join('\n'));
  if (!n.tried) console.log('Nothing done in apps yet on those days.');
  else {
    const of = n.tried - n.onPurpose;
    console.log(`${files[0].slice(0, 10)} to ${files[files.length - 1].slice(0, 10)}, ${n.requests} requests`);
    console.table({ 'actions in apps': n.tried, 'held back on purpose': n.onPurpose, failed: `${n.failed} of ${of} (${of ? Math.round(100 * n.failed / of) : 0}%)`, 'requests that needed another try': n.again, 'tool not found': n.noTool });
    console.table(n.reasons);
  }
}
