// The short tour of the panel ("Show me around"): what it says with and without an AI, where its card goes, that it can be
// stepped through and left with the keyboard, and that it opens by itself only once. Run: npm test
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import { parseHTML } from 'linkedom';

const read = (p) => fs.readFileSync(new URL(`../../../${p}`, import.meta.url), 'utf8');
const html = read('apps/desktop/ui/panel/index.html'), panel = read('apps/desktop/ui/panel/panel.js');
const window = {};
vm.runInNewContext(read('apps/desktop/ui/panel/tour.js'), { window });
const T = window.JarvisTour;
const state = { model: { name: 'Claude' }, voice: { on: true, keys: '⌃⌥' }, geminiKey: true };

// What it says: six things, short, and true for this person.
{
  const all = T.stops(state);
  assert.deepEqual(Array.from(all, (s) => s.id), ['ask', 'talk', 'who', 'mode', 'pages', 'stop']);
  for (const s of all) { assert.ok(s.title.length <= 40, s.title); assert.ok(s.text.length <= 230, `${s.id}: ${s.text.length}`); }
  assert.match(all[0].text, /hold ⌃⌥/);
  assert.match(T.stops({ ...state, model: null })[0].text, /free/, 'no AI yet: how to get one comes first');
  assert.match(T.stops({ ...state, model: null })[0].text, /after this tour/i, "the button it names can't be pressed while the tour is open");
  assert.match(all[2].text, /main AI[^]*Live call AI[^]*voice/i); assert.equal(all[3].at, '.cmd-three .cmd-row:first-child', 'only the setting it talks about is lit');
  assert.doesNotMatch(T.stops({ ...state, voice: null })[0].text, /hold/, 'no microphone here: nothing about holding keys');
  assert.match(all[3].text, /Guide[^]*Background[^]*Drive/); assert.match(all[5].text, /Esc twice/); assert.match(all[5].text, /Show me around/);
}

// Where the card goes: beside the lit part, never over it when there is room, and never outside the window.
{
  const card = { w: 320, h: 160 }, view = { w: 760, h: 700 };
  const at = (r) => ({ left: r[0], top: r[1], right: r[0] + r[2], bottom: r[1] + r[3] });
  const inside = (p, v) => p.x >= 0 && p.y >= 0 && p.x + card.w <= v.w && p.y + card.h <= v.h;
  const over = (p, t) => p.x < t.right && p.x + card.w > t.left && p.y < t.bottom && p.y + card.h > t.top;
  for (const r of [[205, 100, 534, 54], [205, 230, 534, 115], [205, 652, 534, 48], [0, 85, 184, 615], [560, 480, 170, 90]]) {
    const t = at(r), p = T.place(t, card, view);
    assert.ok(inside(p, view), `inside: ${r}`); assert.ok(!over(p, t), `not over: ${r}`);
  }
  const small = { w: 480, h: 500 }, big = at([60, 60, 410, 430]);
  assert.ok(inside(T.place(big, card, small), small), 'no room beside it: still inside the window');
}

// Stepping through it, in the panel's own page.
{
  const { document: doc, window: w } = parseHTML(html);
  const root = doc.getElementById('tour'), $ = (id) => doc.getElementById(id);
  let modal = 0, ended = 0;
  root.showModal = () => { modal++; root.open = true; }; root.close = () => { root.open = false; };
  const shown = [];
  const tour = T.create({ root, find: (q) => { shown.push(q); return { scrollIntoView() {}, getBoundingClientRect: () => ({ left: 200, top: 100, right: 700, bottom: 150, width: 500, height: 50 }) }; }, view: () => ({ w: 760, h: 700 }), done: () => ended++ });
  const press = (key) => { const e = new w.Event('keydown', { bubbles: true, cancelable: true }); e.key = key; let up = 0; doc.addEventListener('keydown', () => up++, { once: true }); root.dispatchEvent(e); return { e, up }; };
  tour.start(state);
  assert.equal(modal, 1); assert.equal(tour.open, true); assert.match($('tour-n').textContent, /1 of 6/); assert.equal($('tour-back').hidden, true);
  tour.start(state); assert.equal(modal, 1, 'already open: not opened twice');
  $('tour-next').dispatchEvent(new w.Event('click')); assert.match($('tour-n').textContent, /2 of 6/); assert.equal($('tour-back').hidden, false);
  $('tour-back').dispatchEvent(new w.Event('click')); assert.match($('tour-n').textContent, /1 of 6/);
  for (let i = 0; i < 5; i++) press('ArrowRight');
  assert.match($('tour-n').textContent, /6 of 6/); assert.equal($('tour-next').textContent, 'Done'); assert.equal($('tour-skip').hidden, true, 'nothing left to skip');
  press('ArrowRight'); assert.equal(tour.open, true, 'an arrow never ends it');
  $('tour-next').dispatchEvent(new w.Event('click')); assert.equal(tour.open, false); assert.equal(ended, 1);
  tour.start(state); const { e, up } = press('Escape');
  assert.equal(tour.open, false); assert.equal(e.defaultPrevented, true); assert.equal(up, 0, 'Esc leaves the tour, and the window stays open');
  // A part that isn't on this computer is left out, not pointed at.
  const some = T.create({ root, find: (q) => (q === '#cmd-talk' ? null : { scrollIntoView() {}, getBoundingClientRect: () => ({ left: 0, top: 0, right: 9, bottom: 9, width: 9, height: 9 }) }), view: () => ({ w: 760, h: 700 }), done() {} });
  some.start(state); assert.match($('tour-n').textContent, /1 of 5/); some.stop();
}

// Everything it points at is really there.
const command = read('apps/desktop/ui/panel/command.js');
for (const s of T.stops(state)) for (const name of s.at.match(/[#.][\w-]+/g)) {
  const n = name.slice(1);
  assert.ok(html.includes(`"${n}"`) || html.includes(`class="${n}`) || command.includes(`'${n}'`) || command.includes(` ${n}'`) || (n.startsWith('cmd-') && command.includes(`picker('${n.slice(4)}'`)), `${name} exists`);
}

// It opens by itself once, never over work or another message, and the button brings it back.
assert.match(html, /<button[^>]*id="show-around"[^]*?Show me around/);
assert.ok(html.indexOf('src="tour.js"') > 0 && html.indexOf('src="tour.js"') < html.indexOf('src="panel.js"'), 'before panel.js');
assert.match(panel, /act\('tour_seen'\)/); assert.match(panel, /link\('Show me around'/);
{
  const may = T.mayOpen, ok = { tour: true, busy: false };
  assert.equal(may(ok, 'home'), true);
  assert.equal(may({ ...ok, tour: false }, 'home'), false, 'seen before');
  assert.equal(may(ok, 'model'), false, 'opened for a reason');
  for (const x of [{ busy: true }, { listening: 'mic' }, { planWelcome: true }, { intro: true }]) assert.equal(may({ ...ok, ...x }, 'home'), false, JSON.stringify(x));
  assert.equal(may(null, 'home'), false);
}
assert.match(panel, /animationName === 'crt-on'[^\n]*tour\.move\(\)/, 'measured again once the window has finished opening');
const agent = read('agent/src/sidekick.mjs');
assert.match(agent, /panelTour: false/); assert.match(agent, /tour: !config\.panelTour/);
assert.match(agent, /id === 'tour_seen'\) \{ config\.panelTour = true; saveConfig\(\)/);
console.log('tour tests: passed');
