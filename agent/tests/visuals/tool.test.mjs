// show_visual, as the talking AI has it: what it says for each way a visual can end. Run: npm test -- visuals/tool
import assert from 'node:assert/strict';
import { z } from 'zod';
import { visualTool } from '../../src/visuals/tool.mjs';

const ran = [];
function tool({ result = { ok: true, title: 'Bubble sort', summary: 'Amber: they swap.' }, up = null, here = true, ready = null, call = null } = {}) {
  ran.length = 0;
  return visualTool({ desk: { up, run: async (brief, o) => { ran.push([brief, o]); return result; }, close: () => { ran.push('close'); return !!up; } }, here: () => here, ready: () => ready, call: () => call });
}
const go = (o, args, ctx = {}) => tool(o).execute(args, ctx), up = { title: 'Gears', summary: 'S', program: 'P' };

const good = await go({}, { what: 'bubble sort', goal: 'G', facts: 'F' }, { signal: 'SIGNAL' });
assert.match(good, /Bubble sort/); assert.match(good, /Amber: they swap\./, 'so it can answer questions about it');
assert.deepEqual(ran, [[{ what: 'bubble sort', goal: 'G', facts: 'F' }, { signal: 'SIGNAL' }]]);
for (const why of ['no-reply', 'problems', 'window']) { const t = await go({ result: { ok: false, why } }, { what: 'x' }); assert.match(t, /draw/, why); assert.match(t, /one line/, why); }
for (const why of ['closed', 'replaced', 'stopped']) { const t = await go({ result: { ok: false, why } }, { what: 'x' }); assert.match(t, /nothing more/i, why); assert.doesNotMatch(t, /\bdraw\b/, why); }

assert.match(await go({ up }, { op: 'change', change: 'slower' }), /Bubble sort/); assert.deepEqual(ran[0][0], { change: 'slower' });
assert.match(await go({}, { op: 'change', change: 'slower' }), /no visual/i); assert.equal(ran.length, 0);
assert.match(await go({ up, result: { ok: false, why: 'problems' } }, { op: 'change', change: 'x' }), /still up/i, 'the old one stays');
{ // The one they had froze meanwhile: it isn't up, and nobody says it is.
  const desk = { up, run: async () => { desk.up = null; return { ok: false, why: 'problems' }; }, close: () => false };
  const t = await visualTool({ desk, here: () => true, ready: () => null }).execute({ op: 'change', change: 'x' }); assert.doesNotMatch(t, /still up/i); assert.match(t, /draw/);
}
assert.match(await go({ up }, { op: 'close' }), /closed/i); assert.match(await go({}, { op: 'close' }), /no visual/i);
assert.match(await go({ here: false }, { what: 'x' }), /phone.*words/i); assert.equal(ran.length, 0);
assert.match(await go({ ready: 'the panel, AI models page' }, { what: 'x' }), /the panel, AI models page/); assert.equal(ran.length, 0);
assert.match(await go({}, { op: 'show' }), /what/i); assert.equal(ran.length, 0);

{ // In a call it answers at once and the call hears about it later: talking over a tool that is running would stop it.
  const news = [], call = (t) => news.push(t), tick = () => new Promise((r) => { setTimeout(r, 2); });
  let t = await go({ call }, { what: 'x' }, { signal: 'SIGNAL' }); assert.match(t, /being drawn.*you'll be told/i); assert.deepEqual(ran[0][1], {}, 'the call moving on is no Stop');
  await tick(); assert.equal(news.length, 1); assert.match(news[0], /Bubble sort[\s\S]*Amber/);
  t = await go({ call, result: { ok: false, why: 'problems' } }, { what: 'x' }); await tick(); assert.match(news[1], /draw/);
  await go({ call, result: { ok: false, why: 'closed' } }, { what: 'x' }); await tick(); assert.equal(news.length, 2, 'nothing to say about one they closed');
  assert.match(await go({ call, up }, { op: 'close' }), /closed/i);
}
const t = tool();
assert.equal(t.name, 'show_visual');
assert.match(t.description, /3D[^.]*\(draw\)/, 'an Iron Man hologram to turn round went here, and nothing came of it for 100 s');
const size = t.description.length + JSON.stringify(z.toJSONSchema(t.parameters)).length; assert.ok(size < 1200, `${size} letters: a call already carries 34 tools`);
assert.ok(t.parameters.safeParse({ what: 'x' }).success, 'op can be left out');
console.log('visual tool tests: passed');
