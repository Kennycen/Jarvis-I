// The script that asks an AI for real visuals (bench/visuals.mjs): its limit on requests, and one whole round with a
// stand-in for the AI. Run: npm test -- bench/visuals
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { QUESTIONS, keyFor, limited, round } from '../../bench/visuals.mjs';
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

// The AI library tries again by itself when a service is busy: those are requests too.
let tried = 0;
const busy = limited(async ({ onRetry }) => { for (;;) { tried++; onRetry(); } }, 3);
await assert.rejects(busy({}), /limit of 3 requests/);
assert.equal(tried, 3);

// Turned away once: the rest isn't sent.
let sent = 0;
const refused = limited(async () => { sent++; throw new Error('Gemini API error (403): Permission denied'); }, 20);
await assert.rejects(refused({}), /403/); await assert.rejects(refused({}), /turned away/);
assert.equal(sent, 1);

// Without a key nothing is sent. Gemini may use the key saved for the voice, as the app does the other way round.
const nobody = { resolveCredentials: async () => { throw new Error('Not logged in'); } }, saved = (key) => ({ get: async () => key });
await assert.rejects(keyFor({ auth: nobody, provider: 'gemini', model: 'gemini-3.8-flash', secrets: saved(null) }), /gemini isn't connected/);
await assert.rejects(keyFor({ auth: nobody, provider: 'openai', model: 'x', secrets: saved('k') }), /openai isn't connected/);
const voice = await keyFor({ auth: nobody, provider: 'gemini', model: 'gemini-3.8-flash', secrets: saved('k') });
assert.equal(voice.accessToken, 'k'); assert.match(String(voice.baseUrl), /^https:\/\/generativelanguage\.googleapis\.com/);
assert.deepEqual(await keyFor({ auth: { resolveCredentials: async () => ({ accessToken: 'own' }) }, provider: 'gemini', model: 'gemini-3.8-flash', secrets: saved('k') }), { accessToken: 'own' });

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
