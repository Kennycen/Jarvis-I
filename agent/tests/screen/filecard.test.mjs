// The card of a file Jarvis made: only make_file draws it, its buttons say which card and what to do, and the agent alone knows
// the file. Run: npm test -- filecard
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { CARDS, DrawArgs, checkDraw, createParts } from '../../src/screen/draw.mjs';

const mark = { kind: 'file', name: 'News.pdf', title: 'News', about: 'PDF, 2 pages, 80 KB', src: 'data:image/jpeg;base64,AA' }, args = { beats: [{ say: '', marks: [mark] }] };
assert.ok(CARDS.includes('file')); assert.deepEqual(checkDraw(args), []);
assert.match(checkDraw(DrawArgs.parse(args)).join(), /make_file/, 'a model that draws one itself has no file for it');
const parts = createParts(), [id] = parts.assign([{ marks: [{ ...mark }] }]);
assert.equal(parts.get(id).file, 'News.pdf'); assert.match(parts.describe(), /file “News”/);

const read = (p) => readFileSync(new URL(`../../../${p}`, import.meta.url), 'utf8'), ink = read('apps/desktop/ui/overlay/ink.js'), side = read('agent/src/sidekick.mjs');
assert.match(ink, /async file\(m\)/); assert.match(ink, /type: 'file_card', part: m\.part, do: id/);
assert.match(ink, /h\.kind === 'save'\) \{ if \(h\.m\.saveFile\)/, 'the download icon on top saves the file, not a picture of its card');
assert.match(side, /m\.type === 'file_card'/);
console.log('file card ok');
