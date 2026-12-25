// Watching the screen during a Live call (livewatch.mjs): how often it looks, what is sent and what isn't, and that
// nothing seen before Private mode was switched goes out after it. Run: npm test -- livewatch
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createLiveWatch, frameGap, watchHelper, PACE } from '../../src/voice/livewatch.mjs';

{ // The pace: fast while they talk or a tool runs, a moment after one, and slow when nothing happens.
  const quiet = { now: 100_000, voiceAt: -1e9, toolAt: -1e9, actAt: -1e9, running: 0 };
  const gemini = PACE.gemini, openai = PACE.openai;
  assert.equal(frameGap(quiet, gemini), 3000, 'nothing going on');
  assert.equal(frameGap({ ...quiet, voiceAt: 99_500 }, gemini), 1000, 'they are talking');
  assert.equal(frameGap({ ...quiet, voiceAt: 98_900 }, gemini), 3000, 'they stopped a while ago');
  assert.equal(frameGap({ ...quiet, running: 1 }, gemini), 1000, 'a tool is running');
  assert.equal(frameGap({ ...quiet, toolAt: 97_000 }, gemini), 1000, 'a tool just ran');
  assert.equal(frameGap({ ...quiet, actAt: 99_000 }, gemini), 1000, 'Google takes one a second at most');
  assert.equal(frameGap({ ...quiet, voiceAt: 99_500 }, openai), 2000, 'OpenAI bills each picture: half as often');
  assert.equal(frameGap({ ...quiet, actAt: 99_000 }, openai), 400, 'right after acting the next step depends on what changed');
}

// A clock and a helper the test moves by hand.
function setup({ sent = () => true, pace = PACE.gemini } = {}) {
  let t = 0;
  const timers = new Set(), helpers = [], frames = [], seen = [];
  const watch = createLiveWatch({
    open: (on, source) => { const h = { source, looks: [], closed: false, on, look: (fresh) => h.looks.push(fresh), close() { h.closed = true; } }; helpers.push(h); return h; },
    pace: () => pace, now: () => t, onSees: (v) => seen.push(v), onCameraLost: () => seen.push('camera lost'),
    setTimer: (fn, ms) => { const x = { at: t + ms, fn }; timers.add(x); return x; }, clearTimer: (x) => timers.delete(x),
  });
  const pass = (ms) => {
    const end = t + ms;
    for (;;) {
      const next = [...timers].filter((x) => x.at <= end).sort((a, b) => a.at - b.at)[0];
      if (!next) break;
      timers.delete(next); t = Math.max(t, next.at); next.fn();
    }
    t = end;
  };
  return { watch, helpers, frames, seen, pass, push: (d) => { if (!sent()) return false; frames.push(d); return true; } };
}

{ // A look that never gets an answer (Freefall #3011: "Listening" for minutes on an old picture): a new helper takes over.
  const s = setup();
  s.watch.start(s.push); s.pass(0);
  s.pass(15_000); s.watch.talking(); s.pass(4000);
  assert.equal(s.helpers.length, 1, 'a slow one gets its time');
  s.pass(4000);
  assert.equal(s.helpers[0].closed, true); assert.equal(s.helpers.length, 2);
  s.helpers[0].on({ jpg: 'late' }); assert.deepEqual(s.frames, [], 'the old one is not listened to any more');
  s.helpers[1].on({ jpg: 'A' }); assert.deepEqual(s.frames, ['A']);
  s.watch.stop(); s.pass(60_000); assert.equal(s.helpers.length, 2, 'nothing starts after the call');
  const dead = setup(); dead.watch.start(dead.push); dead.pass(200_000);
  assert.equal(dead.helpers.length, 4); assert.deepEqual(dead.seen, [false], 'after three more tries the call is told it sees nothing');
}
{ // It looks at once, sends what it gets, and only asks again once the helper has answered.
  const s = setup();
  s.watch.start(s.push);
  s.pass(0);
  assert.deepEqual(s.helpers[0].looks, [true], 'the first look is always a whole picture');
  s.pass(5000);
  assert.equal(s.helpers[0].looks.length, 1, 'no second question before an answer');
  s.helpers[0].on({ jpg: 'A' });
  assert.deepEqual(s.frames, ['A']);
  s.pass(2900);
  assert.equal(s.helpers[0].looks.length, 1, 'nobody talks and nothing runs: three seconds between pictures');
  s.pass(200);
  assert.deepEqual(s.helpers[0].looks, [true, false]);
  // Nothing changed: nothing is sent, and it looks again in a second.
  s.helpers[0].on({ same: true });
  assert.deepEqual(s.frames, ['A']);
  s.pass(1000);
  assert.equal(s.helpers[0].looks.length, 3);
}
{ // Talking brings the next look forward.
  const s = setup();
  s.watch.start(s.push); s.pass(0); s.helpers[0].on({ jpg: 'A' });
  s.pass(1200);
  assert.equal(s.helpers[0].looks.length, 1);
  s.watch.talking(); s.pass(0);
  assert.equal(s.helpers[0].looks.length, 2);
}
{ // None while Jarvis talks: a call that gets pictures then can switch to another voice (Google's bug). A tool at work still
  // needs to be seen, and the wait ends with the talking.
  const s = setup();
  s.watch.start(s.push); s.pass(0); s.helpers[0].on({ jpg: 'A' });
  s.watch.speaking(true); s.pass(20_000);
  assert.equal(s.helpers[0].looks.length, 1, 'nothing is even asked for');
  s.watch.speaking(false); s.pass(0);
  assert.equal(s.helpers[0].looks.length, 2);
  s.helpers[0].on({ jpg: 'B' });
  s.watch.speaking(true); s.watch.toolStart('act_in_app'); s.pass(1000);
  assert.equal(s.helpers[0].looks.length, 3);
  // The next call starts fresh, however the last one ended.
  s.watch.stop(); s.watch.start(s.push); s.pass(0);
  assert.equal(s.helpers[1].looks.length, 1);
}
{ // So does a tool, and the pace stays up until a few seconds after it.
  const s = setup();
  s.watch.start(s.push); s.pass(0); s.helpers[0].on({ jpg: 'A' }); s.pass(1000);
  s.watch.toolStart('read_file'); s.pass(0);
  assert.equal(s.helpers[0].looks.length, 2);
  s.helpers[0].on({ jpg: 'B' }); s.watch.toolEnd('read_file'); s.pass(1000);
  assert.equal(s.helpers[0].looks.length, 3);
}
{ // A picture that couldn't be sent (the call was reconnecting) is asked for again whole, or the call would never see it.
  let up = false;
  const s = setup({ sent: () => up });
  s.watch.start(s.push); s.pass(0); s.helpers[0].on({ jpg: 'A' });
  assert.deepEqual(s.frames, []);
  up = true; s.pass(1000);
  assert.deepEqual(s.helpers[0].looks, [true, true]);
}
{ // Private mode switched: a new helper starts, and what the old one still sends is dropped.
  const s = setup();
  s.watch.start(s.push); s.pass(0);
  s.watch.restart();
  assert.equal(s.helpers[0].closed, true);
  s.helpers[0].on({ jpg: 'other app' });
  assert.deepEqual(s.frames, [], 'it was taken before the switch');
  s.pass(0); s.helpers[1].on({ jpg: 'B' });
  assert.deepEqual(s.helpers[1].looks, [true]);
  assert.deepEqual(s.frames, ['B']);
}
{ // The camera instead of the screen, until they say stop. What the old helper still sends is dropped both ways.
  const s = setup();
  assert.equal(s.watch.use('camera'), false, 'no call, no camera'); assert.equal(s.helpers.length, 0);
  s.watch.start(s.push); s.pass(0); assert.equal(s.helpers[0].source, 'screen'); assert.equal(s.watch.source, 'screen');
  assert.equal(s.watch.use('camera'), true); s.pass(0);
  assert.equal(s.helpers[0].closed, true); assert.equal(s.helpers[1].source, 'camera'); assert.equal(s.watch.source, 'camera');
  s.helpers[0].on({ jpg: 'screen' }); s.helpers[1].on({ jpg: 'mug' }); assert.deepEqual(s.frames, ['mug']);
  assert.equal(s.watch.use('camera'), true); assert.equal(s.helpers.length, 2, 'on already');
  s.watch.use('screen'); s.pass(0); assert.equal(s.helpers[1].closed, true, 'the camera goes off at once');
  s.helpers[1].on({ jpg: 'late' }); assert.deepEqual(s.frames, ['mug']); assert.equal(s.helpers[2].source, 'screen');
  // Hanging up ends it too, and the next call starts with the screen.
  s.watch.use('camera'); s.pass(0); s.watch.stop(); assert.equal(s.helpers[3].closed, true); assert.equal(s.watch.source, 'screen');
  s.watch.start(s.push); s.pass(0); assert.equal(s.helpers[4].source, 'screen');
}
{ // A camera that stops working (unplugged, taken back in System Settings): back to the screen, and the call hears of it once.
  for (const bad of [{ held: 'failed' }, { unsupported: true }]) {
    const s = setup(); s.watch.start(s.push); s.pass(0); s.watch.use('camera'); s.pass(0); s.seen.length = 0;
    s.helpers[1].on(bad); s.pass(0);
    assert.equal(s.watch.source, 'screen'); assert.equal(s.helpers[1].closed, true); assert.equal(s.helpers[2].source, 'screen');
    assert.equal(s.seen.filter((x) => x === 'camera lost').length, 1); assert.deepEqual(s.helpers[2].looks, [true]);
  }
  const s = setup(); s.watch.start(s.push); s.pass(0); s.watch.use('camera'); s.pass(0); s.seen.length = 0;
  for (let i = 0; i < 4 && s.watch.source === 'camera'; i++) { s.helpers.at(-1).on({ ended: true }); s.pass(2000); }
  assert.equal(s.watch.source, 'screen'); assert.equal(s.seen.filter((x) => x === 'camera lost').length, 1);
}
{ // A mac too old to watch its screen can still use the camera, and goes back to seeing nothing.
  const s = setup(); s.watch.start(s.push); s.pass(0); s.helpers[0].on({ unsupported: true }); assert.equal(s.watch.sees, false);
  s.watch.use('camera'); s.pass(0); s.helpers[1].on({ jpg: 'A' }); assert.equal(s.watch.sees, true); assert.deepEqual(s.frames, ['A']);
}
{ // Hung up: the helper goes and nothing more is sent. restart() with no call does nothing.
  const s = setup();
  s.watch.start(s.push); s.pass(0); s.watch.stop();
  assert.equal(s.helpers[0].closed, true);
  s.helpers[0].on({ jpg: 'late' }); s.pass(60_000);
  assert.deepEqual(s.frames, []);
  s.watch.restart(); s.pass(0);
  assert.equal(s.helpers.length, 1);
}
{ // No picture (a password is being typed, or no permission): nothing is sent, it says so, and it tries again.
  const s = setup();
  s.watch.start(s.push); s.pass(0);
  assert.equal(s.watch.sees, true, 'until it knows better');
  s.helpers[0].on({ held: 'permission' });
  assert.equal(s.watch.sees, false);
  s.pass(1000); s.helpers[0].on({ jpg: 'A' });
  assert.equal(s.watch.sees, true);
  assert.deepEqual(s.seen, [false, true]);
}
{ // The helper stops by itself: started again a few times, then left. One that can't watch on this macOS isn't.
  const s = setup();
  s.watch.start(s.push); s.pass(0);
  for (let i = 0; i < 6; i++) { s.helpers.at(-1).on({ ended: true }); s.pass(10_000); }
  assert.equal(s.helpers.length, 4, 'three more tries');
  assert.equal(s.watch.sees, false);
  const old = setup();
  old.watch.start(old.push); old.pass(0); old.helpers[0].on({ unsupported: true }); old.pass(60_000);
  assert.equal(old.helpers.length, 1); assert.equal(old.helpers[0].closed, true); assert.equal(old.watch.sees, false);
}

{ // The real helper's side: one question a line, one answer a line (cut anywhere), and it goes when it's closed.
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'jarvis-watch-test-')), fake = path.join(dir, 'hands.mjs');
  fs.writeFileSync(fake, `if (process.argv[2] !== 'watch') process.exit(2);
let n = 0; process.stdin.setEncoding('utf8');
process.stdin.on('data', (d) => { for (const l of d.trim().split('\\n')) { const s = JSON.stringify({ jpg: l + ++n }) + '\\n'; process.stdout.write(s.slice(0, 5)); setTimeout(() => process.stdout.write(s.slice(5)), 5); } });
process.stdin.on('end', () => process.exit(0));`);
  const got = [], until = async (fn) => { const t0 = Date.now(); while (!fn()) { if (Date.now() - t0 > 5000) throw new Error('timed out'); await new Promise((r) => { setTimeout(r, 5); }); } };
  const h = watchHelper(fake)((m) => got.push(m));
  h.look(true); await until(() => got.length === 1); h.look(false); await until(() => got.length === 2);
  assert.deepEqual(got, [{ jpg: 'fresh1' }, { jpg: 'look2' }]);
  h.close(); await until(() => got.length === 3);
  assert.deepEqual(got[2], { ended: true });
  fs.rmSync(dir, { recursive: true, force: true });
}
{ // How the app wires it: only through the hands helper on a Mac, and a switch of Private mode starts a new one at once.
  const src = fs.readFileSync(new URL('../../src/sidekick.mjs', import.meta.url), 'utf8');
  assert.match(src, /const liveWatch = MAC && HANDS_OK \? createLiveWatch\(\{ open: watchHelper\(process\.env\.JARVIS_HANDS\)/);
  assert.match(src, /setPrivateApp\(app\); config\.privateApp = privateApp\(\); saveConfig\(\);\n {2}liveWatch\?\.restart\(\);/);
  assert.match(src, /watch: liveWatch,/);
}
console.log('livewatch tests: passed');
