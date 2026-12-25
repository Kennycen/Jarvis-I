// The script that asks an AI for real visuals (bench/visuals.mjs): its limit on requests, and one whole round with a
// stand-in for the AI. Run: npm test -- bench/visuals
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { QUESTIONS, limited, round } from '../../bench/visuals.mjs';
import { EXAMPLES } from '../../src/visuals/examples.mjs';
import { CHROME } from '../visuals/chrome.mjs';

assert.equal(QUESTIONS.length, 10);
assert.equal(new Set(QUESTIONS.map((q) => q.id)).size, 10);

// The limit counts every request, also those that failed.
let asked = 0;
const ask = limited(async () => { if (++asked === 1) throw new Error('busy'); return 'x'; }, 2);
await assert.rejects(ask({}), /busy/);
assert.equal(await ask({}), 'x');
await assert.rejects(ask({}), /limit of 2 requests/);
assert.equal(asked, 2);

if (!CHROME) { console.log('visuals bench tests: skipped, no Chrome'); process.exit(0); }
// One that is right at once, one that needs the second try, one that never works.
const out = fs.mkdtempSync(path.join(os.tmpdir(), 'jarvis-bench-test-')), good = EXAMPLES[0].answer;
const said = { good: [good], second: ['no program here', good], never: ['nothing', 'nothing'] };
const rows = await round({ questions: Object.keys(said).map((id) => ({ id, what: id, goal: '' })), out, atOnce: 3,
  ask: async ({ text }) => said[/Show: (\w+)/.exec(text)[1]].shift() });
assert.deepEqual(rows.map((r) => [r.id, r.result, r.requests]), [['good', 'first try', 1], ['second', 'second try', 2], ['never', 'fallback', 2]]);
assert.ok(rows[2].problems.length > 0, 'what was wrong is kept');
assert.ok(fs.statSync(path.join(out, 'good.png')).size > 5000 && fs.existsSync(path.join(out, 'good.js')), 'a picture and the program');
assert.ok(!fs.existsSync(path.join(out, 'never.png')));
fs.rmSync(out, { recursive: true, force: true });
console.log('visuals bench tests: passed');
