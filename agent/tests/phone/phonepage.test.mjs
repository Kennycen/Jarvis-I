// What the phone page decides without drawing anything: what shows and where the orb is (view.js), where a finger is on
// the Mac's screen (zoom.js), and what a finger means (gestures.js). The page itself: phonelook.test.mjs. Run: npm test
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const ctx = vm.createContext({});
for (const f of ['view', 'zoom', 'gestures']) vm.runInContext(fs.readFileSync(new URL(`../../../apps/phone/js/${f}.js`, import.meta.url), 'utf8'), ctx);
const { view, zoom, gestures } = ctx.Jarvis;
const plain = (o) => JSON.parse(JSON.stringify(o));

// ---------- what shows ----------
const at = (o) => view({ link: 'on', empty: true, ...o });
{
  const v = at({});
  assert.equal(v.place, 'home', 'a new chat has the orb in the middle');
  assert.equal(v.orb, 'rest');
  assert.equal(v.stop, false);
  assert.equal(v.screen, false);
}
assert.equal(at({ focused: true }).place, 'dock', 'the keyboard is up: the orb makes room');
assert.equal(at({ typed: true }).place, 'dock', 'with words in it the bar stays put, or Send moves away from under the finger');
assert.equal(at({ empty: false }).place, 'dock');
assert.equal(at({ empty: false, hands: true }).place, 'talk');
assert.equal(at({ empty: false, hands: true, full: true }).place, 'full', 'full screen has its own place for it');
// Working: a line that says what, a Stop button, and the screen by itself only when he works in an app.
{
  const v = at({ empty: false, busy: true, step: 'Reading 3 emails', inApp: true });
  assert.deepEqual([v.orb, v.line, v.stop, v.screen], ['think', 'Reading 3 emails', true, true]);
  assert.equal(at({ empty: false, busy: true }).screen, false, 'no app: no screen');
  assert.equal(at({ empty: false, busy: true }).line, 'Thinking');
}
assert.equal(at({ empty: false, busy: true, inApp: true, screenPick: 'closed' }).screen, false, 'closed by hand stays closed');
assert.equal(at({ empty: false, screenPick: 'open' }).screen, true, 'opened by hand stays open');
assert.equal(at({ empty: false, recording: true, busy: true }).orb, 'listen', 'listening wins over working');
assert.equal(at({ empty: false, speaking: true }).orb, 'talk');
assert.equal(at({ empty: false, speaking: true }).stop, true, 'a long answer can be stopped too');
// Without a link the orb goes dark and nothing pretends to work.
for (const link of ['off', 'lost', 'connecting', 'starting', 'stopping']) {
  const v = at({ link, empty: false, busy: true, inApp: true, screenPick: 'open' });
  assert.deepEqual([v.orb, v.stop, v.screen], ['off', false, false], link);
}
assert.equal(at({ typed: true }).send, true);
assert.equal(at({ typed: true, link: 'off' }).send, false, 'nothing is sent to a Jarvis that is closed');
for (const link of ['starting', 'stopping']) assert.equal(at({ typed: true, link }).send, false, link);
assert.equal(at({ typed: true, link: 'lost' }).send, true, 'a lost link comes back: it waits');

// ---------- where a finger is on the Mac's screen ----------
const box = { w: 400, h: 400 }, pic = { w: 1600, h: 1000 }; // drawn 400 x 250, 75 down
const flat = zoom.fit(box, pic);
assert.deepEqual(plain(flat), { s: 1, x: 0, y: 0 });
assert.deepEqual(plain(zoom.at(flat, { x: 200, y: 200 }, box, pic)), { x: 0.5, y: 0.5 });
assert.deepEqual(plain(zoom.at(flat, { x: 0, y: 75 }, box, pic)), { x: 0, y: 0 });
assert.equal(zoom.at(flat, { x: 200, y: 40 }, box, pic), null, 'the black bar above the picture is not the Mac');
{
  // What is under the fingers stays under them.
  const p = { x: 300, y: 220 }, before = zoom.at(flat, p, box, pic), z = zoom.pinch(flat, p, 2, box, pic), after = zoom.at(z, p, box, pic);
  assert.equal(z.s, 2);
  assert.ok(Math.abs(before.x - after.x) < 1e-9 && Math.abs(before.y - after.y) < 1e-9);
  assert.equal(zoom.pinch(z, p, 100, box, pic).s, 5, 'five times at most');
  assert.deepEqual(plain(zoom.pinch(z, p, 0.01, box, pic)), { s: 1, x: 0, y: 0 }, 'all the way out is the whole picture');
  // Pushed as far as it goes, the picture's edge stops at the edge of the box.
  const left = zoom.pan(z, 9999, 0, box, pic);
  assert.ok(Math.abs(zoom.at(left, { x: 0, y: 200 }, box, pic).x) < 1e-9);
  const right = zoom.pan(z, -9999, 0, box, pic);
  assert.ok(Math.abs(zoom.at(right, { x: 400, y: 200 }, box, pic).x - 1) < 1e-9);
}

// ---------- what a finger means ----------
function hand() {
  const got = [], timers = new Map();
  let t = 0, id = 0;
  const g = gestures({ on: (kind, d) => got.push([kind, plain(d)]), now: () => t, setTimer: (fn, ms) => { timers.set(++id, { fn, at: t + ms }); return id; }, clearTimer: (i) => timers.delete(i) });
  const wait = (ms) => { t += ms; for (const [i, x] of [...timers]) if (x.at <= t) { timers.delete(i); x.fn(); } };
  return { g, got, wait, kinds: () => got.map((x) => x[0]) };
}
{ const h = hand(); h.g.down(1, 10, 10); h.wait(60); h.g.up(1, 11, 10); assert.deepEqual(h.kinds(), [], 'it may still become a double'); h.wait(300); assert.deepEqual(h.got, [['tap', { x: 10, y: 10 }]]); }
{ const h = hand(); h.g.down(1, 10, 10); h.g.up(1, 10, 10); h.wait(120); h.g.down(1, 14, 12); h.g.up(1, 14, 12); h.wait(400); assert.deepEqual(h.kinds(), ['double']); }
{ const h = hand(); h.g.down(1, 10, 10); h.g.up(1, 10, 10); h.wait(120); h.g.down(1, 200, 12); h.g.up(1, 200, 12); h.wait(400); assert.deepEqual(h.kinds(), ['tap', 'tap'], 'two taps far apart are two taps'); }
{ const h = hand(); h.g.down(1, 10, 10); h.wait(600); h.g.up(1, 10, 10); h.wait(400); assert.deepEqual(h.kinds(), ['hold']); }
{ const h = hand(); h.g.down(1, 10, 10); h.g.move(1, 40, 10); h.g.move(1, 50, 15); h.g.up(1, 50, 15); h.wait(400); assert.deepEqual(h.got.map((x) => x[0]), ['pan', 'pan']); assert.deepEqual(h.got[1][1], { dx: 10, dy: 5 }); }
{ const h = hand(); h.g.down(1, 100, 100); h.g.down(2, 200, 100); h.g.move(1, 100, 130); h.g.move(2, 200, 130); h.g.move(1, 100, 150); h.g.up(1, 100, 150); h.g.up(2, 200, 130); h.wait(700); assert.ok(h.kinds().length && h.kinds().every((k) => k === 'scroll'), `two fingers the same way scroll: ${h.kinds()}`); assert.equal(h.got[0][1].x, 150, 'and where they are'); }
{ const h = hand(); h.g.down(1, 100, 100); h.g.down(2, 200, 100); h.g.move(1, 60, 100); h.g.move(2, 240, 100); h.g.up(1, 60, 100); h.g.up(2, 240, 100); h.wait(700); assert.ok(h.kinds().length && h.kinds().every((k) => k === 'pinch'), `apart is a pinch: ${h.kinds()}`); assert.ok(h.got.reduce((n, x) => n * x[1].by, 1) > 1.5); }
{ const h = hand(); h.g.down(1, 10, 10); h.g.cancel(); h.wait(900); assert.deepEqual(h.kinds(), [], 'a call or a notification took the touch: nothing is clicked'); }
console.log('phonepage ok');
