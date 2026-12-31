// @ts-check
// The live screen as video: taking the helper's output apart, starting it again, and the pace that keeps the delay short. Run: npm test
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import { aboutFrame, createPhoneFilm, unpack } from '../../src/phone/film.mjs';
import { createTouches } from '../../src/phone/touches.mjs';
import { createViewers } from '../../src/phone/viewers.mjs';

const sleep = (/** @type {number} */ ms) => new Promise((r) => { setTimeout(r, ms); });
const pack = (/** @type {number} */ kind, /** @type {Buffer} */ body) => { const h = Buffer.alloc(5); h.writeUInt32BE(body.length + 1); h[4] = kind; return Buffer.concat([h, body]); };
const picture = (/** @type {number} */ n, key = false, at = 1000) => { const b = Buffer.alloc(16); b[0] = key ? 2 : 1; b.writeUInt32BE(n, 1); b.writeDoubleBE(at, 5); return b; };
const CONFIG = { codec: 'avc1.640032', desc: 'AA==', w: 640, h: 400, at: [0, 25, 1440, 900] };

{ // However the bytes come in, each message comes out whole.
  const all = Buffer.concat([pack(0, Buffer.from('{"a":1}')), pack(2, Buffer.alloc(3000, 7)), pack(1, Buffer.from('x'))]);
  for (const step of [1, 3, 7, 2000, all.length]) {
    /** @type {[number, number][]} */ const got = [];
    const feed = unpack((kind, body) => got.push([kind, body.length]));
    for (let i = 0; i < all.length; i += step) feed(all.subarray(i, i + step));
    assert.deepEqual(got, [[0, 8], [2, 3001], [1, 2]], `in pieces of ${step}`);
  }
  assert.deepEqual(aboutFrame(picture(70_000, true, 12.5)), { key: true, n: 70_000, at: 12.5 });
}

/** A stand-in for the helper. */
function helper() {
  const h = { on: /** @type {(s: any) => void} */ (() => {}), opened: 0, closed: 0, got: /** @type {number[]} */ ([]), keys: 0 };
  const open = (/** @type {(s: any) => void} */ on) => { h.opened++; h.on = on; return { key: () => { h.keys++; }, got: (/** @type {number} */ n) => { h.got.push(n); }, close: () => { h.closed++; } }; };
  return { h, open };
}
{ // It stops (another screen, say): started again. It keeps stopping, or can't: the old way.
  const { h, open } = helper(), film = createPhoneFilm({ open, againMs: 1 }), said = /** @type {string[]} */ ([]);
  const to = { config: () => said.push('config'), frame: () => said.push('frame'), held: (/** @type {string} */ t) => said.push(t), gone: () => said.push('gone') };
  film.start(to); h.on({ config: CONFIG }); assert.deepEqual(film.bounds(), [0, 25, 1440, 900]);
  h.on({ frame: picture(1, true) }); h.on({ held: { why: 'unknown', text: 'A password.' } });
  h.on({ ended: true }); assert.equal(film.bounds(), null); await sleep(10); assert.equal(h.opened, 2);
  assert.deepEqual(said, ['config', 'frame', 'A password.']);
  for (let i = 0; i < 3; i++) { h.on({ ended: true }); await sleep(10); }
  assert.equal(said.at(-1), 'gone'); assert.equal(h.opened, 4);
  for (const s of [{ unsupported: true }, { held: { why: 'permission', text: '' } }, { held: { why: 'access', text: 'Accessibility.' } }]) { said.length = 0; film.start(to); h.on(s); assert.deepEqual(said, ['gone'], JSON.stringify(s)); }
}
{ // Private mode was switched: nothing more from the helper that didn't know.
  const { h, open } = helper(), film = createPhoneFilm({ open }); let frames = 0;
  const on = film.start({ config() {}, frame() { frames++; }, held() {}, gone() {} }), old = h.on;
  film.restart(); assert.equal(h.opened, 2); assert.equal(h.closed, 1);
  old({ frame: picture(1, true) }); assert.equal(frames, 0); h.on({ frame: picture(1, true) }); assert.equal(frames, 1);
  on.stop(); film.restart(); assert.equal(h.opened, 2, 'nobody looks: not started');
}

/** Phones that watch, and the helper behind them. */
function room() {
  const { h, open } = helper(), clock = { t: 1000 }, gone = /** @type {any[]} */ ([]), logs = /** @type {any[]} */ ([]);
  const film = createPhoneFilm({ open }), v = createViewers({ start: film.start, onGone: (l) => gone.push(...l), log: (o) => logs.push(o), now: () => clock.t });
  const phone = () => { const p = { frames: /** @type {number[]} */ ([]), msgs: /** @type {any[]} */ ([]), sendBytes: (/** @type {Buffer} */ b) => { p.frames.push(aboutFrame(b).n); return true; }, send: (/** @type {any} */ m) => { p.msgs.push(m); } }; return p; };
  return { h, v, clock, gone, logs, phone, frame: (/** @type {number} */ n, key = false) => h.on({ frame: picture(n, key, clock.t) }) };
}
{ // The slowest phone that keeps up sets the pace.
  const r = room(), a = r.phone(), b = r.phone();
  r.v.add(a); r.h.on({ config: CONFIG }); assert.equal(a.msgs[0].kind, 'video'); assert.equal(a.msgs[0].codec, CONFIG.codec);
  r.frame(1, true); r.frame(2); assert.deepEqual(r.h.got, [], 'nothing shown yet');
  r.clock.t += 80; r.v.seen(a, 1); assert.deepEqual(r.h.got, [1]);
  // One that comes later gets what the video is like, and a whole picture first.
  r.v.add(b); assert.equal(b.msgs[0].kind, 'video'); assert.equal(r.h.keys, 1);
  r.frame(3); assert.deepEqual([a.frames, b.frames], [[1, 2, 3], []]); r.frame(4, true); assert.deepEqual(b.frames, [4]);
  r.v.seen(a, 4); assert.equal(r.h.got.at(-1), 3, 'b has not shown 4'); r.v.seen(b, 4); assert.equal(r.h.got.at(-1), 4);
  r.v.seen(b, 99); r.v.seen(b, 1.5); r.v.seen(b, 'x'); assert.equal(r.h.got.at(-1), 4, 'a number that was never sent means nothing');
  r.v.drop(a); r.v.drop(b); assert.equal(r.h.closed, 1, 'nobody looks: it stops');
  assert.equal(r.logs.length, 1); assert.equal(r.logs[0].frames, 4); assert.ok(r.logs[0].ms >= 0 && r.logs[0].ms <= 80);
}
{ // One that hangs doesn't hold up the other, and comes back with a whole picture.
  const r = room(), a = r.phone(), b = r.phone();
  r.v.add(a); r.v.add(b); r.h.on({ config: CONFIG }); r.frame(1, true); r.v.seen(a, 1); assert.deepEqual(r.h.got, []);
  r.clock.t += 3000; r.v.seen(a, 1); await sleep(600); assert.deepEqual(r.h.got, [1], 'on without b');
  r.frame(2); assert.deepEqual([a.frames, b.frames], [[1, 2], [1]]);
  const keys = r.h.keys; r.v.seen(b, 1); assert.equal(r.h.keys, keys + 1); r.frame(3); assert.deepEqual(b.frames, [1]); r.frame(4, true); assert.deepEqual(b.frames, [1, 4]);
  r.v.close();
}
{ // No picture for now is said once; when there is no video any more the phones are handed back.
  const r = room(), a = r.phone(); r.v.add(a); r.h.on({ config: CONFIG });
  for (let i = 0; i < 3; i++) r.h.on({ held: { why: 'unknown', text: 'A password.' } });
  assert.equal(a.msgs.filter((m) => m.kind === 'notice').length, 1);
  r.frame(1, true); r.h.on({ held: { why: 'unknown', text: 'A password.' } }); assert.equal(a.msgs.filter((m) => m.kind === 'notice').length, 2, 'said again after a picture');
  r.h.on({ unsupported: true }); assert.deepEqual(r.gone, [a]); assert.equal(r.v.has(a), false);
}

{ // A finger on one of Jarvis's cards: the overlay's page says so; no answer is a no.
  const sent = /** @type {any[]} */ ([]), t = createTouches({ send: (m) => sent.push(m), waitMs: 20 });
  const one = t.at({ x: 5, y: 6 }), two = t.at({ x: 7, y: 8, how: 'double' });
  t.said(sent[1].id, true); t.said(sent[0].id, false); t.said(77, true);
  assert.deepEqual([await one, await two, await t.at({ x: 1, y: 1 })], [false, true, false]);
  assert.deepEqual(sent[1], { id: 2, x: 7, y: 8, how: 'double' });
}
{ // The overlay's side (overlay/touch.js): what is there gets the click; beside the cards it goes on to the app.
  class Ev { constructor(/** @type {string} */ type, /** @type {any} */ o) { Object.assign(this, o); this.type = type; } }
  const got = /** @type {any[]} */ ([]), el = { isConnected: true, dispatchEvent: (/** @type {any} */ e) => { got.push([e.type, e.clientX, e.clientY, e.deltaY]); return false; } };
  const window = { Jarvis: /** @type {any} */ ({ origin: { x: 1440, y: 0 }, hitTest: (/** @type {number} */ x) => x < 200 }) };
  vm.runInNewContext(fs.readFileSync(new URL('../../../apps/desktop/ui/overlay/touch.js', import.meta.url), 'utf8'), { window, document: { elementFromPoint: () => el }, innerWidth: 1000, innerHeight: 800, PointerEvent: Ev, MouseEvent: Ev, WheelEvent: Ev });
  const { touch } = window.Jarvis;
  assert.equal(touch({ x: 100, y: 50 }), null, 'another screen answers for itself');
  assert.equal(touch({ x: 1800, y: 50 }), false); assert.deepEqual(got, []);
  assert.equal(touch({ x: 1540, y: 50 }), true); assert.deepEqual(got.map((g) => g.slice(0, 3)), [['pointerdown', 100, 50], ['pointerup', 100, 50], ['click', 100, 50]]);
  got.length = 0; assert.equal(touch({ x: 1540, y: 50, dx: 0, dy: -30 }), true); assert.deepEqual(got, [['wheel', 100, 50, 30]], 'fingers up: further down the card');
  got.length = 0; assert.equal(touch({ x: 1540, y: 50, how: 'right' }), true); assert.deepEqual(got, []);
}
console.log('phone film ok');
