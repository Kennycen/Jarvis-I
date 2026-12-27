// A tool called with arguments it can't take: the AI hears what is wrong in a line or two, and the log says where, never
// what was in it. Run: npm test -- badargs
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { z } from 'zod';
import { badArgs } from '../../src/core/badargs.mjs';
import { DrawArgs } from '../../src/screen/draw.mjs';

const fails = (schema, v) => { try { schema.parse(v); } catch (e) { return e; } throw new Error('it was fine'); };
{ // One that every mark has: said once, not once for each mark.
  const e = fails(DrawArgs, { beats: [{ say: 'x', marks: Array.from({ length: 12 }, (_, i) => ({ at: { text: `Secret ${i}` } })) }] });
  assert.ok(e.message.length > 5000, 'what it used to hear');
  const b = badArgs('draw', e);
  assert.ok(b.text.length < 700, `short: ${b.text.length}`);
  assert.match(b.text, /^draw can't take that: beats\[0\]\.marks\[0\]\.kind: .+\(and 11 more like it\)/s); assert.match(b.text, /Nothing was done/);
  assert.deepEqual(b.where, ['beats.marks.kind']); assert.ok(!JSON.stringify(b).includes('Secret'));
}
{ const b = badArgs('read_file', fails(z.object({ path: z.string(), n: z.number() }), {}));
  assert.deepEqual(b.where, ['path', 'n']); assert.match(b.text, /path: .+; n: /); }
{ // Anything else that goes wrong is left as it is.
  assert.equal(badArgs('draw', new Error('No button reads that')), null); assert.equal(badArgs('draw', null), null);
}
const read = (f) => fs.readFileSync(new URL(`../../src/${f}`, import.meta.url), 'utf8');
assert.match(read('voice/livebrain.mjs'), /badArgs\(name, err\)/);
assert.match(read('voice/livecall.mjs'), /log\('tool_refused', \{ turn: request, id: e.id, name: e.name, where: e.where \}\)/);
console.log('badargs tests: passed');
