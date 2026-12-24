// Running instant commands (instantrun.mjs): through the tools it's given, early for the harmless ones, and never twice.
// Run: npm test -- instantrun
import assert from 'node:assert/strict';
import { createInstant, stepOf } from '../../src/core/instantrun.mjs';

const wait = (ms) => new Promise((r) => setTimeout(r, ms));
function make({ mode = 'background', app = 'Notes', fail = null, slow = 0, mac = true } = {}) {
  const got = [], said = [], times = [];
  const work = (what) => async (x, signal) => {
    got.push([what, x]);
    if (slow) await new Promise((r, j) => { const t = setTimeout(r, slow); signal.addEventListener('abort', () => { clearTimeout(t); j(new Error('Stopped.')); }); });
    if (fail) throw new Error(fail);
  };
  const i = createInstant({ act: work('act'), open: work('open'), mode: () => mode, front: async () => app, say: (t) => said.push(t), timing: (t) => times.push(t), mac, holdMs: 20 });
  return { i, got, said, times };
}

assert.deepEqual(stepOf({ kind: 'scroll', amount: -4 }), { do: 'scroll', direction: 'up', amount: 4 });
assert.deepEqual(stepOf({ kind: 'scroll', pages: -0.5 }), { do: 'scroll', direction: 'up', pages: -0.5 });
assert.deepEqual(stepOf({ kind: 'click' }), { do: 'click_at', pointer: true });
assert.deepEqual(stepOf({ kind: 'click', how: 'double' }), { do: 'click_at', pointer: true, how: 'double' });
assert.deepEqual(stepOf({ kind: 'click', how: 'right' }), { do: 'click_at', pointer: true, how: 'right' });

{ // Done here, said in a few words, logged without the words, and the model hears of it once.
  const t = make();
  assert.equal(await t.i.take('Scroll down.'), true);
  assert.equal(await t.i.take('open Notes'), true);
  assert.deepEqual(t.got, [['act', { do: 'scroll', direction: 'down', amount: 3 }], ['open', 'Notes']]);
  assert.deepEqual(t.said, ['Scrolled down.', 'Opening Notes.']);
  assert.match(t.i.note(), /Scrolled down\. Opening Notes\./); assert.equal(t.i.note(), '');
  assert.equal(await t.i.take('type hunter'), true);
  assert.ok(!JSON.stringify([t.times, t.said, t.i.note()]).includes('hunter'));
}
{ // Not a command, or Guide and Dry run (the model explains there): nothing is touched.
  const t = make();
  assert.equal(await t.i.take('what does this page say?'), false);
  for (const mode of ['guide', 'dry-run']) { const g = make({ mode }); assert.equal(g.i.looks('scroll down'), false); assert.equal(await g.i.take('scroll down'), false); assert.equal(g.got.length, 0); }
  assert.equal(t.got.length, 0);
}
{ // Browser keys need a browser in front.
  const a = make({ app: 'Xcode' }), b = make({ app: 'Safari' });
  assert.equal(await a.i.take('reload'), false); assert.equal(a.got.length, 0);
  assert.equal(await b.i.take('reload'), true); assert.deepEqual(b.got, [['act', { do: 'key', key: 'cmd+r' }]]);
}
{ // It failed: the model gets it. They said no: it doesn't.
  const f = make({ fail: 'There\'s no app called "Notez"' });
  assert.equal(await f.i.take('open Notez'), false); assert.deepEqual(f.said, []); assert.equal(f.i.note(), '');
  const n = make({ fail: 'Test said no (or didn\'t answer), so I stopped.' });
  assert.equal(await n.i.take('press return'), true); assert.deepEqual(n.said, ["Okay, I didn't."]); assert.equal(n.i.note(), '');
}
{ // "Again" repeats the scroll, until the model has had a turn.
  const t = make();
  await t.i.take('scroll up 5'); await t.i.take('again');
  assert.deepEqual(t.got[1], t.got[0]);
  t.i.note();
  assert.equal(await t.i.take('again'), false);
}
{ // While they talk: once the words hold still, and not again when the keys are let go.
  const t = make();
  t.i.begin(); t.i.partial('scroll'); t.i.partial('scroll down');
  assert.equal(t.got.length, 0, 'not while the words still change');
  await wait(40);
  assert.equal(t.got.length, 1);
  assert.equal(await t.i.take('Scroll down.'), true);
  assert.equal(t.got.length, 1); assert.deepEqual(t.said, ['Scrolled down.']);
}
{ // More words followed: the model gets all of them, and is told what was done. "Down five" only adds the rest.
  const t = make();
  t.i.begin(); t.i.partial('scroll down'); await wait(40);
  assert.equal(await t.i.take('scroll down and click Buy'), false);
  assert.match(t.i.note(), /Scrolled down/); assert.equal(t.got.length, 1);
  const s = make();
  s.i.begin(); s.i.partial('scroll down'); await wait(40);
  assert.equal(await s.i.take('scroll down 5'), true);
  assert.deepEqual(s.got.map((g) => g[1].amount), [3, 2]);
}
{ // Nothing that changes something runs early, nor after the mic closed or another take began.
  for (const words of ['press return', 'open Notes', 'type hello', 'click', 'undo', 'press command W']) { const t = make(); t.i.begin(); t.i.partial(words); await wait(30); assert.equal(t.got.length, 0, words); }
  const t = make();
  t.i.partial('scroll down'); t.i.begin(); t.i.partial('scroll down'); t.i.cancel(); await wait(30);
  assert.equal(t.got.length, 0);
}
{ // Esc twice stops it: not reported as done, and not handed to the model either.
  const t = make({ slow: 5000 }), p = t.i.take('scroll down');
  await wait(10);
  assert.equal(t.i.stop(), true); assert.equal(await p, true);
  assert.deepEqual(t.said, []); assert.equal(t.i.note(), ''); assert.equal(t.i.stop(), false);
}
{ // The same command in other words isn't done twice, nor a scroll in other units.
  for (const [early, all] of [['next tab', 'Next tab, please.'], ['next tab', 'Next tab. Jarvis'], ['zoom in', 'zoom in please'], ['page down', 'Page down, please'], ['scroll down a page', 'scroll down a page please'], ['another page', 'another page please'], ['scroll down', 'scroll down a page'], ['scroll down', 'scroll down a bit']]) {
    const t = make({ app: 'Safari' }); t.i.begin(); t.i.partial(early); await wait(35);
    assert.equal(await t.i.take(all), true, all); assert.equal(t.got.length, 1, `${early} → ${all}`);
  }
  const t = make(); await t.i.take('scroll down 8'); t.i.begin(); t.i.partial('a little more'); await wait(35); await t.i.take('a little more');
  assert.deepEqual(t.got.map((g) => g[1].amount), [8, 4], '"a little more" is read once');
}
{ // Stopped between steps: nothing more runs, and it isn't handed to the model.
  let found = null; const got = [];
  const i = createInstant({ act: async (s) => { got.push(s); }, open: async () => {}, mode: () => 'background', front: () => new Promise((res) => { found = res; }), say: () => {} });
  const p = i.take('go back'); await wait(5); assert.equal(i.busy(), true); assert.equal(i.stop(), true); found('Safari');
  assert.equal(await p, true); assert.deepEqual(got, []); assert.equal(i.busy(), false);
  const t = make({ slow: 60 }); t.i.begin(); t.i.partial('scroll down'); await wait(30);
  const q = t.i.take('scroll down 5'); await wait(5); t.i.stop(); assert.equal(await q, true); assert.equal(t.got.length, 1); assert.deepEqual(t.said, []);
}
{ // The model hears of a scroll that was still running, and of one that may be half done.
  const t = make({ slow: 60 }); t.i.begin(); t.i.partial('scroll down'); await wait(30); const p = t.i.take('scroll down and read it to me');
  await t.i.settled(); assert.match(t.i.note(), /Scrolled down/); assert.equal(await p, false);
  const f = make({ fail: 'stopped partway through the text' }); assert.equal(await f.i.take('type hello'), false); assert.match(f.i.note(), /may be partly done: check first/);
}
{ const t = make({ mac: false }); for (const w of ['click', 'double click', 'right click']) assert.equal(await t.i.take(w), false, 'a click at the pointer is for the Mac helper'); }
console.log('instantrun tests: passed');
