// @ts-check
// The live screen for a phone: one helper kept open while somebody looks, and the old way where it can't. Run: npm test
import assert from 'node:assert/strict';
import { createPhoneEye } from '../../src/phone/eye.mjs';

const sleep = (/** @type {number} */ ms) => new Promise((r) => { setTimeout(r, ms); });
/** @param {(asked: string, n: number) => any} say what the helper answers; undefined: nothing */
function make(say, o = {}) {
  /** @type {{ asked: string[], opened: number, closed: number, slow: number }} */
  const got = { asked: [], opened: 0, closed: 0, slow: 0 };
  const eye = createPhoneEye({
    open: (on) => { got.opened++; return { look: (fresh, px) => { const l = `${fresh ? 'fresh' : 'look'} ${px}`; got.asked.push(l); const a = say(l, got.asked.length); if (a) setTimeout(() => on(a), 1); }, close: () => { got.closed++; } }; },
    slow: async () => { got.slow++; return { jpeg: Buffer.from('slow'), bounds: [0, 0, 10, 10] }; },
    idleMs: 40, answerMs: 60, ...o,
  });
  return { eye, got };
}
const jpg = (/** @type {string} */ s) => ({ jpg: Buffer.from(s).toString('base64'), at: [0, 25, 1440, 900] });

{ // One helper for all of them; nothing changed costs nothing; sharper on request.
  const { eye, got } = make((_l, n) => (n === 2 ? { same: true } : jpg(`p${n}`)));
  assert.equal((await eye.look({ fresh: true })).jpeg?.toString(), 'p1');
  assert.deepEqual(eye.bounds(), [0, 25, 1440, 900]);
  assert.deepEqual(await eye.look({}), { same: true });
  await eye.look({ fresh: true, big: true });
  assert.deepEqual(got.asked, ['fresh 1280', 'look 1280', 'fresh 2048']);
  assert.equal(got.opened, 1);
  await sleep(90); assert.equal(got.closed, 1, 'closed when nobody looks any more');
  await eye.look({ fresh: true }); assert.equal(got.opened, 2, 'and opened again');
  eye.close();
}
{ // No picture right now: the old way knows how to say why, and may still work.
  const { eye, got } = make(() => ({ held: 'vault' }));
  assert.equal((await eye.look({})).jpeg?.toString(), 'slow'); assert.equal(got.slow, 1); assert.equal(got.opened, 1);
  eye.close();
}
{ // It says why.
  const why = Object.assign(new Error('No picture was taken: a password.'), { held: 'unknown' });
  const { eye } = make(() => ({ held: 'unknown' }), { slow: async () => { throw why; } });
  await assert.rejects(eye.look({}), (e) => e === why); eye.close();
}
{ // An older macOS, or no such helper: the old way from then on, less often.
  const { eye, got } = make(() => ({ unsupported: true }));
  const r = await eye.look({}); assert.equal(r.jpeg?.toString(), 'slow'); assert.ok((r.wait ?? 0) >= 1000);
  await eye.look({}); assert.equal(got.opened, 1); assert.equal(got.slow, 2);
  const none = createPhoneEye({ open: null, slow: async () => ({ jpeg: Buffer.from('x'), bounds: null }) });
  assert.equal((await none.look({})).jpeg?.toString(), 'x'); assert.equal(none.bounds(), null);
}
{ // It died, or hangs: the next look starts another.
  const { eye, got } = make((_l, n) => (n === 1 ? { ended: true } : n === 2 ? undefined : jpg('ok')));
  assert.equal((await eye.look({})).jpeg?.toString(), 'slow');
  assert.equal((await eye.look({})).jpeg?.toString(), 'slow');
  assert.equal((await eye.look({})).jpeg?.toString(), 'ok'); assert.equal(got.opened, 3);
  assert.equal(got.asked[2], 'fresh 1280', 'a new helper is asked for the whole picture');
  eye.close();
}
{ // Private mode was switched while a picture was on its way: that one isn't shown, and a new helper is started.
  const { eye, got } = make((_l, n) => jpg(`p${n}`));
  const old = eye.look({ fresh: true }); eye.restart();
  assert.deepEqual(await old, { same: true });
  assert.equal((await eye.look({})).jpeg?.toString(), 'p2'); assert.equal(got.opened, 2); assert.equal(got.asked[1], 'fresh 1280');
  eye.close();
}
console.log('phone eye ok');
