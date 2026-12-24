// Cutting in on her in a Live call (livecall.mjs): loud speech on the mic while she talks stops her playback at once,
// without waiting for Gemini's `interrupted`, and the rest of that reply's audio is dropped. Quiet or short noise
// doesn't stop her, and her next reply plays normally. Synthetic 16 kHz PCM frames, the real Live brain, a fake
// Live transport plays Gemini's side. Run: npm test
import assert from 'node:assert/strict';
import { createLiveBrain } from '../../src/voice/livebrain.mjs';
import { createLiveCall } from '../../src/voice/livecall.mjs';

const fakeTransport = () => {
  const calls = [];
  const connect = async (params) => {
    const s = {
      sent: [], closed: false,
      sendRealtimeInput: (m) => s.sent.push({ realtime: m }),
      sendClientContent: (m) => s.sent.push({ content: m }),
      sendToolResponse: (m) => s.sent.push({ tool: m }),
      close() { s.closed = true; },
      server: (msg) => params.callbacks.onmessage(msg),
    };
    calls.push(s);
    return s;
  };
  return { connect, calls };
};
const until = async (fn, ms = 2000) => {
  const t0 = Date.now();
  while (!fn()) { if (Date.now() - t0 > ms) throw new Error('timed out'); await new Promise((r) => setTimeout(r, 5)); }
};

// One helper mic frame: 21 ms of 16 kHz s16le mono, a sine at `level` of full scale, as base64 (what live_pcm carries).
const frame = (level, ms = 21) => {
  const n = Math.round(16 * ms), b = Buffer.alloc(n * 2);
  for (let i = 0; i < n; i++) b.writeInt16LE(Math.round(Math.sin(i / 3) * level * 32767), i * 2);
  return b.toString('base64');
};
const frames = (level, count) => Array.from({ length: count }, () => frame(level));
const her = (data) => ({ serverContent: { modelTurn: { parts: [{ inlineData: { mimeType: 'audio/pcm;rate=24000', data } }] } } });

const setup = async () => {
  const t = fakeTransport();
  const uis = [], logs = [];
  const call = createLiveCall({
    makeBrain: async (emit) => createLiveBrain({ emit, connect: t.connect, key: 'k', tools: [], system: () => 'You are Jarvis.' }),
    ui: (m) => uis.push(m), send: () => {}, ask: async () => null, toClassic: () => {}, log: (k, d) => logs.push([k, d]),
  });
  await call.toggle();
  await until(() => t.calls.length === 1);
  const speech = () => uis.filter((m) => m.kind === 'speech');
  return { s: t.calls[0], call, uis, speech, logs };
};

{ // Loud speech for ~150 ms while she talks stops her at once, and the rest of that reply is dropped.
  const { s, call, speech } = await setup();
  s.server(her('AAAA'));
  for (const f of frames(0.3, 8)) call.pcm(f); // 8 × 21 ms = 168 ms
  assert.deepEqual(speech().at(-1), { kind: 'speech', stop: true }, 'she stops before Gemini says interrupted');
  const n = speech().length;
  s.server(her('BBBB')); // still the cut reply: dropped
  assert.equal(speech().length, n);
  s.server({ serverContent: { interrupted: true } }); // Gemini's backstop still works
  s.server(her('CCCC')); // her next reply plays normally
  assert.equal(speech().at(-1).pcm, 'CCCC');
  call.hangUp();
}

{ // Quiet sound, or a short loud click, doesn't stop her.
  const { s, call, speech } = await setup();
  s.server(her('AAAA'));
  for (const f of frames(0.005, 30)) call.pcm(f); // quiet room / echo residue
  for (const f of frames(0.3, 3)) call.pcm(f); // a 63 ms knock
  for (const f of frames(0.005, 3)) call.pcm(f);
  for (const f of frames(0.3, 3)) call.pcm(f); // another, not joined to the first
  assert.ok(!speech().some((m) => m.stop), 'no stop');
  s.server(her('BBBB'));
  assert.equal(speech().at(-1).pcm, 'BBBB');
  call.hangUp();
}

{ // Talking while she is silent (no reply playing) doesn't send a stop: there's nothing to cut.
  const { call, speech } = await setup();
  for (const f of frames(0.3, 20)) call.pcm(f);
  assert.equal(speech().length, 0);
  call.hangUp();
}

{ // The log says how loud the mic was in the quiet and while she talked, how often she was cut off, and how often Gemini
  // agreed they had spoken. Numbers only.
  const { s, call, logs } = await setup();
  for (const f of frames(0.01, 40)) call.pcm(f);
  s.server(her('AAAA'));
  for (const f of frames(0.3, 8)) call.pcm(f); // cut off, and Gemini agrees
  s.server({ serverContent: { interrupted: true } });
  s.server(her('BBBB'));
  for (const f of frames(0.3, 8)) call.pcm(f); // cut off, and it was only noise
  s.server({ serverContent: { turnComplete: true } });
  call.hangUp();
  const end = logs.find(([k]) => k === 'live_end')[1];
  assert.equal(end.cuts, 2); assert.equal(end.cutsReal, 1);
  assert.ok(end.micQuiet > 0.004 && end.micQuiet < 0.012, `quiet: ${end.micQuiet}`);
  assert.ok(end.micWhileTalking > 0.15 && end.micWhileTalking < 0.25, `while she talked: ${end.micWhileTalking}`);
}

{ // Her replies queue. She makes them faster than they play, so when he talks after she is done making one, what is still
  // playing stops then; words of his that only arrive late don't stop her.
  const second = Buffer.alloc(48000).toString('base64');
  const { s, call, speech, logs } = await setup();
  for (const f of frames(0.3, 8)) call.pcm(f);
  s.server(her(second)); s.server({ serverContent: { turnComplete: true } });
  assert.equal(speech().find((m) => m.pcm).queue, true);
  s.server({ serverContent: { inputTranscription: { text: 'open Outlook' } } });
  assert.ok(!speech().some((m) => m.stop), 'said before she began');
  s.server(her(second)); s.server({ serverContent: { turnComplete: true } });
  await new Promise((r) => { setTimeout(r, 5); });
  for (const f of frames(0.3, 4)) call.pcm(f);
  s.server({ serverContent: { inputTranscription: { text: 'no, wait' } } });
  assert.ok(speech().at(-1).stop, 'he talks: she stops');
  s.server(her('CCCC')); s.server({ serverContent: { interrupted: true } });
  call.hangUp();
  const end = logs.find(([k]) => k === 'live_end')[1];
  assert.equal(end.replies, 3); assert.equal(end.stopped, 1); assert.equal(end.repeats, 0);
}

console.log('live cut-in tests passed');
process.exit(0);
