// "See it work first" on the setup guide's first page (core/firstlook.mjs): the same reading as a real command, and
// nothing that does anything. Run: npm test -- firstlook
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { FIRST_LOOKS, firstLook } from '../../src/core/firstlook.mjs';

for (const mac of [true, false]) for (const text of FIRST_LOOKS) {
  const r = firstLook(text, { mac });
  assert.ok(r, text); assert.equal(r.text, text); assert.ok(r.would && Number.isFinite(r.ms) && r.ms >= 0);
}
assert.equal(firstLook('scroll down').would, 'scroll the page down'); assert.equal(firstLook('open Notes').would, 'open Notes'); assert.equal(firstLook('open Notepad', { mac: false }).would, 'open Notepad'); assert.match(firstLook('next tab').would, /next tab/);
let t = 0; assert.equal(firstLook('scroll down', { now: () => (t += 3) }).ms, 3);
// Only the ones offered: whatever else comes from the page is not read.
for (const x of ['type hello', 'open https://example.com', '', null, 7]) assert.equal(firstLook(x), null);
const src = fs.readFileSync(new URL('../../src/core/firstlook.mjs', import.meta.url), 'utf8');
assert.deepEqual([...src.matchAll(/^import .* from '(.+)'/gm)].map((m) => m[1]), ['./instant.mjs'], 'it can reach nothing that acts, looks or sends');
console.log('firstlook tests: passed');
