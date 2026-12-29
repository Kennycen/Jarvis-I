// Spoken replies' playback (apps/desktop/ui/overlay/voice-out.js): on Linux, chunks that come just late grow the cushion
// (#80); elsewhere scheduling is unchanged. Run: npm test
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const noop = () => {};
const src = fs.readFileSync(new URL('../../../apps/desktop/ui/overlay/voice-out.js', import.meta.url), 'utf8');
const chunk = Buffer.alloc(4410 * 2).toString('base64'); // 0.1 s at 44.1 kHz
// A player with its own clock; starts: when each chunk was scheduled to play.
function player(linux) {
  const clock = { t: 0 }, starts = [], ctxs = [];
  let stopped = 0;
  class AudioContext {
    constructor() { ctxs.push(this); this.state = 'running'; this.destination = {}; }
    get currentTime() { return clock.t; }
    resume() { this.state = 'running'; return Promise.resolve(); }
    suspend() { this.state = 'suspended'; return Promise.resolve(); }
    createGain() { return { gain: { value: 1, cancelScheduledValues: noop, setValueAtTime: noop, linearRampToValueAtTime: noop }, connect: noop }; }
    createAnalyser() { return { connect: noop, getFloatTimeDomainData: noop }; }
    createBuffer(_c, n, rate) { return { duration: n / rate, getChannelData: () => new Float32Array(n) }; }
    createBufferSource() { return { connect: noop, stop() { stopped++; }, start(at) { starts.push({ at, d: this.buffer.duration }); } }; }
  }
  const window = { Jarvis: {}, ...(linux ? { JARVIS_LINUX: 'x11' } : {}) };
  vm.runInNewContext(src, { window, AudioContext, setTimeout, Float32Array, Math, Set, atob: (s) => Buffer.from(s, 'base64').toString('latin1') });
  const out = window.Jarvis.voiceOut;
  const at = (t, id, more = {}) => { clock.t = t; out.handle({ id, rate: 44100, pcm: chunk, ...more }); return starts.at(-1).at - t; };
  // Silence between chunks, from the nth one on.
  const gaps = (from) => { let g = 0; for (let i = from + 1; i < starts.length; i++) g += Math.max(0, starts[i].at - (starts[i - 1].at + starts[i - 1].d)); return g; };
  return { out, at, gaps, starts, state: () => ctxs[0]?.state, stopped: () => stopped };
}
const bursty = (p, id, t0) => { for (let i = 0; i < 40; i++) p.at(t0 + i * 0.1 + (i % 2 ? 0.25 : 0), id); };

{ // On time, back to back: no gaps, and the cushion stays small.
  const p = player(true);
  for (let i = 0; i < 10; i++) p.at(i * 0.1, 'a');
  assert.ok(p.gaps(0) < 1e-9); assert.equal(p.out.lead(), 0.12);
}
{ // Linux, in bursts (real time on average, every other chunk 0.25 s late): the cushion grows, so most of it joins up.
  const p = player(true);
  bursty(p, 'b', 0);
  assert.ok(p.gaps(0) < 0.8, `bursty stream: ${p.gaps(0).toFixed(2)} s of gaps in 4 s`); // a fixed 0.12 s cushion leaves ~7 s
  assert.ok(p.out.lead() > 0.12 && p.out.lead() <= 1);
  // A new reply's first chunk still starts on the usual cushion; a long pause (a tool running) doesn't grow it.
  const grown = p.out.lead();
  assert.ok(Math.abs(p.at(20, 'c') - 0.12) < 1e-9, 'first chunk on the usual cushion');
  assert.ok(Math.abs(p.at(23, 'c') - 0.12) < 1e-9, 'after a long pause too');
  assert.equal(p.out.lead(), grown);
  // Replies with nothing late ease it back down.
  for (const [i, id] of ['d', 'e', 'f'].entries()) p.at(30 + i * 5, id);
  assert.ok(p.out.lead() < grown);
}
{ // Elsewhere: the same bursts are scheduled exactly as before (a fixed 0.12 s cushion).
  const p = player(false);
  let end = 0;
  for (let i = 0; i < 40; i++) {
    const t = i * 0.1 + (i % 2 ? 0.25 : 0), want = Math.max(end, t + 0.12);
    assert.ok(Math.abs(p.at(t, 'b') + t - want) < 1e-9, `chunk ${i} as before`);
    end = want + 0.1;
  }
  assert.equal(p.out.lead(), 0.12);
}
{ // A Live call's next reply waits for the one still playing: it used to cut it off, so a task with three steps was heard as
  // three broken starts of the same sentence. Any other reply still replaces the old one, and "stop" ends all of it.
  const p = player(false), live = (t, id) => { p.at(t, id, { queue: true }); return p.starts.at(-1).at; };
  for (let i = 0; i < 10; i++) live(0, 'live-1');
  const end = p.starts.at(-1).at + 0.1;
  assert.ok(Math.abs(live(0.2, 'live-2') - end) < 1e-9, 'right after it, not over it');
  assert.equal(p.stopped(), 0);
  p.out.handle({ id: 'live-1', end: true });
  assert.equal(p.out.finished('live-1'), false, 'something is still sounding');
  p.out.handle({ stop: true });
  assert.equal(p.stopped(), 11, 'both go quiet');
  assert.ok(Math.abs(live(0.3, 'live-3') - 0.42) < 1e-9, 'and the next one starts at once');
  p.at(0.35, 'other');
  assert.equal(p.stopped(), 12, 'a reply that does not queue replaces it');
}
{ // Paused (he may be cutting in): nothing is lost. What arrives meanwhile waits, and it all plays on after.
  const p = player(false), rest = () => new Promise((r) => { setTimeout(r, 80); });
  p.at(0, 'a'); p.out.handle({ hold: true }); await rest();
  assert.equal(p.state(), 'suspended');
  assert.ok(p.out.playing(), 'still hers: the bubble stays');
  p.at(0, 'a');
  assert.equal(p.state(), 'suspended', 'a new chunk does not start it again');
  p.out.handle({ hold: false });
  assert.equal(p.state(), 'running'); assert.equal(p.stopped(), 0); assert.equal(p.starts.length, 2);
  // Stopped while paused: gone, and the next reply is heard.
  p.out.handle({ hold: true }); await rest(); p.out.handle({ stop: true });
  assert.equal(p.state(), 'running'); assert.equal(p.stopped(), 2);
  p.at(1, 'b'); await rest();
  assert.equal(p.state(), 'running');
  // Paused and let go at once: it doesn't pause after all.
  p.out.handle({ hold: true }); p.out.handle({ hold: false }); await rest();
  assert.equal(p.state(), 'running');
}

console.log('voiceout tests: passed');
