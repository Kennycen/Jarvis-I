// Words the open mic picked up that weren't for Jarvis: the model says so with a mark, which is never shown or spoken.
// Run: npm test -- stray
import assert from 'node:assert/strict';
import { NOT_FOR_ME, StrayFilter, strayNote } from '../../src/core/stray.mjs';

const run = (chunks) => { const f = new StrayFilter(); let out = ''; for (const c of chunks) out += f.push(c); return { out: out + f.flush(), silent: f.silent }; };
assert.deepEqual(run([NOT_FOR_ME]), { out: '', silent: true });
assert.deepEqual(run(['[not', ' for', ' me]', ' They seem to be on the phone.']), { out: '', silent: true }, 'split up, and anything after it');
assert.deepEqual(run(['\n[Not For Me]']), { out: '', silent: true });
assert.deepEqual(run(['[wave] Hello', ' there']), { out: '[wave] Hello there', silent: false });
assert.deepEqual(run(['[not']), { out: '[not', silent: false }, 'cut short: shown, never lost');
assert.deepEqual(run(['Sure. ', '[not for me]']), { out: 'Sure. [not for me]', silent: false }, 'only as the whole reply');
assert.ok(strayNote('Sam').includes(NOT_FOR_ME)); assert.match(strayNote('Sam'), /Sam/);
console.log('stray: ok');
