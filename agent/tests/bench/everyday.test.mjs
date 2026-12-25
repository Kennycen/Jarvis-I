// The before-and-after test of everyday requests (bench/everyday.mjs), with a stand-in for the AI: it catches what the
// real sidekick.mjs would send, does nothing on this Mac, scores what the AI does and stops when it says no.
// Run: npm test -- bench/everyday
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { QUESTIONS, caught, round } from '../../bench/everyday.mjs';

const dir = fileURLToPath(new URL('../..', import.meta.url)), q = (id) => QUESTIONS.find((x) => x.id === id);
assert.equal(new Set(QUESTIONS.map((x) => x.id)).size, QUESTIONS.length);
// Scores: "Chrome" isn't Rome, and a card counts by its kind.
assert.equal(q('before').ok({ calls: [], sent: '', text: 'press Cmd+Y in Chrome' }), false);
assert.equal(q('packing').ok({ sent: '', text: '', calls: [{ name: 'draw', args: { beats: [{ say: '', marks: [{ kind: 'list', items: ['Hat'] }] }] } }] }), true);
assert.equal(q('packing').ok({ sent: '', text: '- Hat', calls: [] }), false);

if (process.platform !== 'darwin') { console.log('everyday bench: macOS only'); process.exit(0); }
const [youtube, before] = await Promise.all([caught(dir, q('youtube')), caught(dir, q('before'))]);
assert.equal(youtube.request, null, 'an instant command needs no AI'); assert.match(youtube.sent, /open https:\/\/www\.youtube\.com/);
assert.match(before.request.messages.at(-1).content, /Boutique hotels in Rome/); assert.match(before.request.system, /Show, don't just tell/);
assert.ok(before.request.tools.some((t) => t.name === 'draw'));

let asked = 0;
const stream = (events) => Object.assign(events, { then: (ok, no) => Promise.resolve().then(ok, no) });
const make = (o) => ({ prompt: () => stream((async function* () { asked++; if (asked > 1) throw new Error('Gemini API error (429): quota'); await o.tools.find((t) => t.name === 'open').execute({ target: 'https://www.netflix.com' }); yield { type: 'text_delta', text: 'Here you go.' }; })()) });
const rows = await round({ dir, site: true, atOnce: 1, make, questions: [{ ...q('netflix'), say: 'Could you get Netflix up for me?' }, q('thanks'), q('advice')] });
assert.deepEqual(rows.map((r) => r.ok), [true, null, null]); assert.equal(asked, 2, 'nothing more is sent once it says no');
console.log('everyday bench tests: passed');
