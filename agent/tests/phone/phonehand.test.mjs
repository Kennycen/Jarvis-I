// @ts-check
// Working the Mac by hand from the phone: what a finger or a key becomes for the hands helper, one at a time. Run: npm test
import assert from 'node:assert/strict';
import { createPhoneHand } from '../../src/phone/hand.mjs';

/** @param {{ mode?: string, taps?: boolean, act?: (plan: any) => Promise<any>, yes?: boolean, bounds?: number[] | null }} [o] */
function make({ mode = 'background', taps = true, act = async () => ({ ok: true }), yes = true, bounds = [100, 50, 1000, 500] } = {}) {
  const got = /** @type {{ plans: any[], notes: string[], asked: number, now: { mode: string, bounds: number[] | null } }} */ ({ plans: [], notes: [], asked: 0, now: { mode, bounds } });
  const hand = createPhoneHand({
    act: async (plan) => { got.plans.push(plan); return act(plan); }, bounds: () => got.now.bounds, allowed: () => ({ taps, mode: /** @type {any} */ (got.now.mode) }),
    note: (t) => { got.notes.push(t); }, askPointer: async () => { got.asked++; return yes; },
  });
  return { ...got, got, hand };
}
const needsDrive = () => Object.assign(new Error('needs the pointer'), { needs: 'drive' });

// ---------- what each becomes ----------
{
  const { hand, plans } = make();
  await hand.do({ kind: 'tap', x: 0.5, y: 0.5 });
  await hand.do({ kind: 'tap', x: 0, y: 1, how: 'right' });
  await hand.do({ kind: 'scroll', x: 0.5, y: 0.5, dx: 0.01, dy: -0.2 });
  await hand.do({ kind: 'type', text: 'hello' });
  await hand.do({ kind: 'key', key: 'copy' });
  assert.deepEqual(plans, [
    { mode: 'background', hand: true, at: [600, 300], steps: [{ do: 'click_at', x: 600, y: 300, global: true, confirmed: true }] },
    { mode: 'background', hand: true, at: [100, 550], steps: [{ do: 'click_at', x: 100, y: 550, global: true, how: 'right', confirmed: true }] },
    { mode: 'background', hand: true, at: [600, 300], steps: [{ do: 'scroll', x: 600, y: 300, px: [10, -100] }] },
    { mode: 'background', hand: true, steps: [{ do: 'type', text: 'hello', confirmed: true }] },
    { mode: 'background', hand: true, steps: [{ do: 'key', key: 'cmd+c', confirmed: true }] },
  ]);
}
// ---------- one of Jarvis's own cards is there: it takes the finger, and the app behind it gets nothing ----------
{
  const plans = [], touched = /** @type {any[]} */ ([]);
  const hand = createPhoneHand({ act: async (p) => { plans.push(p); }, bounds: () => [100, 50, 1000, 500], allowed: () => ({ taps: true, mode: 'background' }), note: () => {}, askPointer: async () => true,
    touch: async (a) => { touched.push(a); return a.x < 500; } });
  await hand.do({ kind: 'tap', x: 0.1, y: 0.5 }); assert.equal(plans.length, 0); assert.deepEqual(touched, [{ x: 200, y: 300 }]);
  await hand.do({ kind: 'scroll', x: 0.1, y: 0.5, dx: 0, dy: -0.1 }); assert.equal(plans.length, 0); assert.deepEqual(touched[1], { x: 200, y: 300, dx: 0, dy: -50 });
  await hand.do({ kind: 'tap', x: 0.9, y: 0.5 }); assert.equal(plans.length, 1, 'beside it: the app');
  await hand.do({ kind: 'key', key: 'return' }); assert.equal(touched.length, 3, 'a key has no spot');
}
// ---------- refused before the helper hears of it ----------
{
  const off = make({ taps: false }), guide = make({ mode: 'guide' }), blind = make({ bounds: null });
  await off.hand.do({ kind: 'type', text: 'x' }); await guide.hand.do({ kind: 'tap', x: 0.5, y: 0.5 }); await blind.hand.do({ kind: 'tap', x: 0.5, y: 0.5 });
  assert.equal(off.plans.length + guide.plans.length + blind.plans.length, 0);
  assert.match(off.notes[0], /Let phone taps click/); assert.match(guide.notes[0], /Background or Drive/); assert.match(blind.notes[0], /screen/);
}
// ---------- one at a time, in order; scrolling joined up; the mode of that moment ----------
{
  /** @type {(() => void)[]} */
  const go = [];
  const m = make({ act: () => new Promise((r) => { go.push(() => r({ ok: true })); }) });
  const tick = () => new Promise((r) => { setTimeout(r, 0); });
  const all = [m.hand.do({ kind: 'tap', x: 0.1, y: 0.1 })];
  for (let i = 0; i < 5; i++) all.push(m.hand.do({ kind: 'scroll', x: 0.5, y: 0.5, dx: 0, dy: 0.1 }));
  all.push(m.hand.do({ kind: 'key', key: 'return' }));
  await tick(); assert.equal(m.plans.length, 1, 'one at a time');
  m.got.now.mode = 'drive'; go[0](); await tick(); await tick();
  assert.deepEqual(m.plans[1].steps[0].px, [0, 250], 'five small ones are one'); assert.equal(m.plans[1].mode, 'drive');
  go[1](); await tick(); await tick(); go[2]();
  await Promise.all(all);
  assert.deepEqual(m.plans.map((p) => p.steps[0].do), ['click_at', 'scroll', 'key']);
}
// Stopped, or switched to a mode that doesn't click, while one waits: it isn't done.
{
  /** @type {() => void} */
  let go = () => {};
  const m = make({ act: () => new Promise((r) => { go = () => r({ ok: true }); }) });
  const a = m.hand.do({ kind: 'tap', x: 0.1, y: 0.1 }), b = m.hand.do({ kind: 'type', text: 'late' });
  await new Promise((r) => { setTimeout(r, 0); });
  m.hand.stop(); go(); await Promise.all([a, b]);
  assert.equal(m.plans.length, 1);
}
// ---------- the real pointer in Background: asked once, then remembered until nobody looks any more ----------
{
  const m = make({ act: async (plan) => { if (!plan.borrow) throw needsDrive(); return { ok: true }; } });
  await m.hand.do({ kind: 'tap', x: 0.5, y: 0.5 }); await m.hand.do({ kind: 'tap', x: 0.6, y: 0.5 });
  assert.equal(m.got.asked, 1); assert.deepEqual(m.plans.map((p) => !!p.borrow), [false, true, true]);
  m.hand.left(); await m.hand.do({ kind: 'tap', x: 0.5, y: 0.5 }); assert.equal(m.got.asked, 2, 'asked again next time');
  const no = make({ yes: false, act: async () => { throw needsDrive(); } });
  await no.hand.do({ kind: 'tap', x: 0.5, y: 0.5 });
  assert.equal(no.plans.length, 1); assert.deepEqual(no.notes, []);
}
// ---------- when it fails: fixed words, as the helper's own can quote what is in the field ----------
for (const [action, error, want] of /** @type {const} */ ([
  [{ kind: 'type', text: 'my SECRET' }, "Step 1: the cursor isn't in a text field, so typing would go nowhere. Use {do:'fill'…}", /Tap the text field/],
  [{ kind: 'type', text: 'my SECRET' }, 'Step 1: typed, but the field shows "my SECRET"', /Check on the screen/],
  [{ kind: 'tap', x: 0.5, y: 0.5 }, 'Blocked for safety: that spot is on Terminal, and I never click in it.', /never click or type in that app/],
  [{ kind: 'tap', x: 0.5, y: 0.5 }, "Step 1: Private mode is on, and that spot isn't on its app, so I left it alone.", /Private mode/],
  [{ kind: 'tap', x: 0.5, y: 0.5 }, "Step 1: the user kept using the mouse or keyboard, so I stopped.", /Someone is using the Mac/],
  [{ kind: 'tap', x: 0.5, y: 0.5 }, 'Step 1: something odd', /didn't go through/],
])) {
  const m = make({ act: async () => { throw new Error(error); } });
  await m.hand.do(action);
  assert.equal(m.notes.length, 1); assert.match(m.notes[0], want); assert.ok(!/SECRET|Step 1|do:/.test(m.notes[0]), m.notes[0]);
}
console.log('phone hand ok');
