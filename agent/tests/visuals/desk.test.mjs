// From a question to a picture in its window: the desk with a pretend AI and a pretend window (visuals/desk.mjs).
// Run: npm test -- visuals/desk
import assert from 'node:assert/strict';
import { createVisualDesk } from '../../src/visuals/desk.mjs';

const tick = (ms = 2) => new Promise((r) => setTimeout(r, ms));
const answer = (title, program = 'k.text(1)', lang = '') => `TITLE: ${title}\n${lang ? `LANG: ${lang}\n` : ''}SUMMARY: About ${title}.\n\`\`\`js\n${program}\n\`\`\``;
/** ai: what the AI answers, in turn: text, an Error, or a function. page: what the window says to each load, in turn. */
function setup({ ai = [], page = [], checkMs = 200 } = {}) {
  const sent = [], asked = [], froze = [];
  const desk = createVisualDesk({
    ask: async (o) => { asked.push(o); const a = ai[asked.length - 1] ?? answer(`Nr ${asked.length}`); const v = typeof a === 'function' ? await a(o) : a; if (v instanceof Error) throw v; return v; },
    send: (m) => { sent.push(m); if (m.do === 'load') { const p = page[sent.filter((s) => s.do === 'load').length - 1] ?? []; if (p !== 'silent') setImmediate(() => desk.onPage(Array.isArray(p) ? { what: 'checked', id: m.id, problems: p } : p)); } },
    froze: () => froze.push(1), log: () => {}, checkMs,
  });
  return { desk, sent, asked, froze, did: () => sent.map((m) => m.do) };
}
const never = ({ signal }) => new Promise((_, no) => { signal.addEventListener('abort', () => no(signal.reason)); });

{ // opens at once, before the AI answers
  const { desk, sent, did } = setup({ ai: [never] }), run = desk.run({ what: 'bubble sort' });
  assert.deepEqual(did(), ['open']); assert.equal(sent[0].type, 'visual'); assert.match(sent[0].drawing, /bubble sort/);
  desk.close(); assert.deepEqual(await run, { ok: false, why: 'stopped' });
}
{ // shows only after a clean check
  const { desk, sent, asked, did } = setup({ ai: [answer('Blasensortierung', 'k.text(1)', 'de')] });
  assert.deepEqual(await desk.run({ what: 'bubble sort', goal: 'G', facts: 'F' }), { ok: true, title: 'Blasensortierung', summary: 'About Blasensortierung.' });
  assert.deepEqual(did(), ['open', 'load', 'show']); assert.equal(sent[1].id, sent[2].id); assert.equal(sent[1].program, 'k.text(1)'); assert.equal(sent[1].lang, 'de');
  assert.match(asked[0].system, /k\.cells/); assert.match(asked[0].text, /bubble sort[\s\S]*G[\s\S]*F/); assert.equal(desk.up.title, 'Blasensortierung');
}
{ // problems go back to the AI once
  const { desk, asked, did } = setup({ page: [['Step 1: “a” is cut off.'], []] });
  assert.equal((await desk.run({ what: 'x' })).title, 'Nr 2');
  assert.equal(asked.length, 2); assert.match(asked[1].text, /“a” is cut off/); assert.match(asked[1].text, /k\.text\(1\)/, 'with the program it was about'); assert.deepEqual(did(), ['open', 'load', 'load', 'show']);
}
{ // then it gives up, and a first one that fails closes the window
  const { desk, asked, did } = setup({ page: [['Bad.'], ['Still bad.']] });
  assert.deepEqual(await desk.run({ what: 'x' }), { ok: false, why: 'problems' }); assert.equal(asked.length, 2); assert.deepEqual(did(), ['open', 'load', 'load', 'close']); assert.equal(desk.up, null);
}
{ // a typing mistake never reaches the window, and the AI sees its own program again
  const { desk, asked, did } = setup({ ai: [answer('A', 'k.text("')] });
  assert.equal((await desk.run({ what: 'x' })).ok, true); assert.match(asked[1].text, /line 1/); assert.ok(asked[1].text.includes('k.text("')); assert.deepEqual(did(), ['open', 'load', 'show']);
}
{ // an endless loop gets the second try, in a new window
  const { desk, asked, did } = setup({ page: [{ what: 'stuck' }, []] });
  assert.equal((await desk.run({ what: 'x' })).ok, true); assert.match(asked[1].text, /never finished/); assert.deepEqual(did(), ['open', 'load', 'open', 'load', 'show']);
}
{ // a page that says nothing at all
  const { desk, asked } = setup({ page: ['silent', []], checkMs: 20 });
  assert.equal((await desk.run({ what: 'x' })).ok, true); assert.match(asked[1].text, /never finished/);
}
{ // no answer: one request, no second
  const { desk, asked, did } = setup({ ai: [new Error('503')] });
  assert.deepEqual(await desk.run({ what: 'x' }), { ok: false, why: 'no-reply' }); assert.equal(asked.length, 1); assert.deepEqual(did(), ['open', 'close']);
}
{ // a change that fails leaves the old one up
  const { desk, asked, sent, did } = setup({ page: [[], ['Bad.'], ['Bad.']] });
  await desk.run({ what: 'gears' }); const before = desk.up;
  assert.deepEqual(await desk.run({ change: 'slower' }), { ok: false, why: 'problems' });
  assert.match(asked[1].text, /gears[\s\S]*k\.text\(1\)[\s\S]*slower/); assert.equal(desk.up, before); assert.deepEqual(did().slice(3), ['open', 'load', 'load', 'idle']); assert.match(sent[3].drawing, /slower/);
}
{ // even when the new one took the window down with it
  const { desk, sent, did } = setup({ page: [[], { what: 'stuck' }, { what: 'stuck' }, []] });
  await desk.run({ what: 'gears' }); const { program } = desk.up;
  assert.equal((await desk.run({ change: 'slower' })).ok, false);
  await tick(20); assert.equal(sent.at(-2).program, program); assert.deepEqual(did().slice(-3), ['open', 'load', 'show']); assert.equal(desk.up.title, 'Nr 1');
}
// The new one took the window down, and then nothing came of it: the window that opened again gets the old one back.
for (const [name, ai, page] of [['problems', [], [[], { what: 'stuck' }, ['Bad.'], []]], ['no reply', [answer('Nr 1'), answer('Nr 2'), new Error('503')], [[], { what: 'stuck' }, []]]]) {
  const { desk, sent, did } = setup({ ai, page });
  await desk.run({ what: 'gears' }); const { program } = desk.up;
  assert.equal((await desk.run({ change: 'slower' })).ok, false, name);
  await tick(20); assert.deepEqual(did().slice(-2), ['load', 'show'], `${name}: no empty window`); assert.equal(sent.at(-2).program, program, name); assert.equal(sent.at(-2).title, 'Nr 1', name);
}
{ // the old one freezes while the AI works on the change: the new one gets a window, and no second request is spent
  let done; const { desk, asked, did } = setup({ ai: [answer('Nr 1'), () => new Promise((r) => { done = r; })] });
  await desk.run({ what: 'gears' }); const run = desk.run({ change: 'slower' });
  await tick(); desk.onPage({ what: 'stuck' }); done(answer('Nr 2'));
  assert.equal((await run).ok, true); assert.equal(asked.length, 2); assert.deepEqual(did().slice(-3), ['open', 'load', 'show']);
}
{ // and when the change fails too, the one that froze doesn't come back
  let done; const { desk } = setup({ ai: [answer('Nr 1'), () => new Promise((_, no) => { done = no; })] });
  await desk.run({ what: 'gears' }); const run = desk.run({ change: 'slower' });
  await tick(); desk.onPage({ what: 'stuck' }); done(new Error('503'));
  assert.equal((await run).ok, false); assert.equal(desk.up, null);
}
{ // closed while drawing: the request stops
  let stopped = null;
  const { desk, did } = setup({ ai: [(o) => { stopped = o.signal; return never(o); }] }), run = desk.run({ what: 'x' });
  await tick(); desk.onPage({ what: 'closed' });
  assert.deepEqual(await run, { ok: false, why: 'closed' }); assert.equal(stopped.aborted, true); await tick(); assert.deepEqual(did(), ['open'], 'nothing sent after');
}
{ // the person's Stop
  const stop = new AbortController(), { desk, did } = setup({ ai: [never] }), run = desk.run({ what: 'x' }, { signal: stop.signal });
  await tick(); stop.abort(); assert.deepEqual(await run, { ok: false, why: 'stopped' }); assert.deepEqual(did(), ['open', 'close']);
}
{ // a second question replaces the first, and its late answer is never loaded
  let late; const { desk, sent } = setup({ ai: [() => new Promise((r) => { late = r; }), answer('Second')] }), one = desk.run({ what: 'one' });
  await tick(); const two = desk.run({ what: 'two' });
  assert.deepEqual(await one, { ok: false, why: 'replaced' }); assert.equal((await two).title, 'Second');
  late(answer('First')); await tick(); assert.deepEqual(sent.filter((m) => m.do === 'load').length, 1); assert.ok(!sent.some((m) => m.do === 'close'));
}
{ // an answer for an old id is ignored
  const { desk, sent } = setup({ page: ['silent'] }), run = desk.run({ what: 'x' });
  await tick(); desk.onPage({ what: 'checked', id: 'old', problems: [] }); await tick(); assert.ok(!sent.some((m) => m.do === 'show'));
  desk.onPage({ what: 'checked', id: sent[1].id, problems: [] }); assert.equal((await run).ok, true);
}
{ // no window at all
  const { desk } = setup({ ai: [never] }), run = desk.run({ what: 'x' }); await tick(); desk.onPage({ what: 'window', error: 'no screen' }); assert.deepEqual(await run, { ok: false, why: 'window' });
}
{ // frozen after it was shown, closed by hand, closed by Jarvis
  const { desk, froze } = setup(); await desk.run({ what: 'x' }); desk.onPage({ what: 'stuck' }); assert.equal(froze.length, 1); assert.equal(desk.up, null);
  await desk.run({ what: 'x' }); desk.onPage({ what: 'closed' }); assert.equal(desk.up, null); assert.equal(froze.length, 1); assert.equal(desk.close(), false, 'nothing to close');
  await desk.run({ what: 'x' }); assert.equal(desk.close(), true); assert.equal(desk.up, null);
}
console.log('visual desk tests: passed');
