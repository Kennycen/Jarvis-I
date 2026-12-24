// A call with Google's voice that listens while it talks (voice/geminiduplex.mjs), through the real live.mjs and
// livebrain.mjs over a fake socket. Run: npm test -- geminiduplex
import assert from 'node:assert/strict';
import { z } from 'zod';
import { createLiveBrain } from '../../src/voice/livebrain.mjs';
import { duplexConnect, withFallback } from '../../src/voice/geminiduplex.mjs';
import { fakeRealtime, tick } from './fakerealtime.mjs';

const KEY = 'AIza-test', wav = (ms) => Buffer.alloc(24 * 2 * ms).toString('base64');
const until = async (fn, what = '') => { const t0 = Date.now(); while (!fn()) { if (Date.now() - t0 > 3000) throw new Error(`timed out ${what}`); await tick(2); } };
/** Google's side: it answers interaction.create and .connect. refuse(m, ws): answers something else itself. */
function google({ refuse = () => false } = {}) {
  const fake = fakeRealtime({ auto: false });
  class WS extends fake.WS {
    send(s) {
      super.send(s);
      const m = JSON.parse(s);
      if (refuse(m, this)) return;
      if (m.event_type === 'interaction.create') setImmediate(() => this.say({ event_type: 'interaction.created', interaction_id: 'int-1' }));
      if (m.event_type === 'interaction.connect') setImmediate(() => this.say({ events: [{ event_type: 'interaction.connected', interaction_id: m.id }] }));
    }
  }
  return { WS, made: fake.made, get ws() { return fake.made.at(-1); } };
}
async function call({ g = google(), tools = [], voice = 'Charon', onStop, toJpeg = async () => 'SlBH', silenceMs = 5, start = true, ...more } = {}) {
  const events = [], stops = [];
  let clock = 1000;
  const brain = createLiveBrain({ emit: (e) => events.push(e), key: KEY, model: 'gemini-live-duplex-1', voice, tools, slow: new Set(), system: () => 'You are Jarvis.',
    connect: duplexConnect(KEY, { WebSocketImpl: g.WS, now: () => clock, toJpeg, silenceMs, onStop: onStop ?? (() => stops.push(1)), log: () => {} }), ...more });
  if (start) await brain.start();
  return { g, brain, events, stops, pass: (ms) => { clock += ms; }, of: (t, ws = g.ws) => ws.sent.filter((m) => m.event_type === t), kinds: () => events.map((e) => (e.type === 'state' ? e.state : e.type)),
    said: (id, text) => { g.ws.say({ event_type: 'output.transcript.start', transcript_id: id, source: 'user' }); g.ws.say({ event_type: 'output.transcript.delta', transcript_id: id, text }); },
    end: (id) => g.ws.say({ event_type: 'output.transcript.stop', transcript_id: id }) };
}
const waitTool = () => { const ran = []; let go; return { ran, go: () => go?.(), tool: { name: 'wait', description: 'Waits', parameters: z.object({ n: z.number() }), execute: async ({ n }, { signal }) => { ran.push(n); await new Promise((r) => { go = r; signal.addEventListener('abort', r); }); return `waited ${n}`; } } }; };

{ // It opens with the prompt, the tools and the voice, keeps nothing at Google, and says it's up.
  const c = await call({ tools: [waitTool().tool] });
  assert.equal(c.g.ws.url, 'wss://generativelanguage.googleapis.com/v1beta/interactions/live');
  assert.equal(c.g.ws.opts.headers['x-goog-api-key'], KEY); assert.ok(!c.g.ws.url.includes(KEY), 'the key is never in an address');
  const [m] = c.of('interaction.create');
  assert.equal(m.model, 'gemini-live-duplex-1'); assert.equal(m.store, false); assert.match(m.system_instruction, /^You are Jarvis\./);
  assert.deepEqual(m.generation_config, { audio_config: { input_stream: 'audio/pcm;rate=16000' }, thinking_level: 'low', speech_config: [{ voice: 'Charon' }] });
  assert.equal(m.tools[0].type, 'function'); assert.equal(m.tools[0].name, 'wait'); assert.deepEqual(m.tools[0].parameters.required, ['n']); assert.equal(m.tools[0].parameters.$schema, undefined);
  assert.equal(c.brain.state, 'listening');
  // The microphone goes in; when it says nothing, silence does, or the call would stall and end.
  c.brain.pushAudio('AQACAA==');
  assert.equal(c.of('input.audio.append')[0].data, 'AQACAA==');
  c.pass(500); await until(() => c.of('input.audio.append').length > 1);
  assert.match(c.of('input.audio.append').at(-1).data, /^A+=*$/);
  c.brain.stop();
  assert.equal(c.of('interaction.complete').length, 1); assert.ok(c.g.ws.closed);
  const n = c.g.ws.sent.length; c.pass(500); await tick(30); assert.equal(c.g.ws.sent.length, n, 'nothing after hanging up');
}
{ // What they say, what she says and her voice; her turn ends when her words do.
  const c = await call(); c.said('u1', 'What time '); c.g.ws.say({ event_type: 'output.transcript.delta', transcript_id: 'u1', text: 'is it?' });
  c.g.ws.say({ event_type: 'output.transcript.delta', transcript_id: 'u1', text: 'is itch', transcription_type: 'interim' });
  c.end('u1');
  c.g.ws.say({ event_type: 'output.transcript.start', transcript_id: 'm1', source: 'model' });
  c.g.ws.say({ event_type: 'output.transcript.delta', transcript_id: 'm1', text: 'Noon.' }); c.g.ws.say({ event_type: 'output.audio.append', data: wav(100) });
  c.end('m1');
  const caps = c.events.filter((e) => e.type === 'caption' && e.done).map((e) => [e.who, e.text]);
  assert.deepEqual(caps, [['user', 'What time is it?'], ['jarvis', 'Noon.']]);
  assert.equal(c.events.find((e) => e.type === 'audio').rate, 24000);
  assert.equal(c.kinds().filter((k) => k === 'turn').length, 1); assert.equal(c.kinds().filter((k) => k === 'interrupted').length, 0);
  c.brain.stop();
}
{ // Talking over her stops her voice and the tools at work. Google sends no word of it: their words starting are the sign.
  const w = waitTool(), c = await call({ tools: [w.tool] });
  c.said('u1', 'Go'); c.end('u1');
  c.g.ws.say({ event_type: 'output.audio.append', data: wav(5000) }); c.g.ws.say({ event_type: 'function_call', call_id: 'a', name: 'wait', arguments: '{"n":1}' });
  await until(() => w.ran.length === 1);
  c.said('u2', 'No wait');
  assert.equal(c.kinds().filter((k) => k === 'interrupted').length, 1); assert.equal(c.kinds().filter((k) => k === 'turn').length, 2);
  const [r] = c.of('function_result');
  assert.deepEqual([r.call_id, r.name, r.is_error], ['a', 'wait', true]); assert.match(r.result.error, /spoke before it was done/);
  await tick(10); assert.equal(c.of('function_result').length, 1, 'answered once');
  c.brain.stop();
}
{ // A tool runs once, however often Google sends the call (it does after a reconnect); the answer is repeated.
  const w = waitTool(), c = await call({ tools: [w.tool] }), ask = () => c.g.ws.say({ event_type: 'function_call', call_id: 'a', name: 'wait', arguments: { n: 7 } });
  ask(); await until(() => w.ran.length === 1); ask(); await tick(); assert.equal(c.of('function_result').length, 0);
  w.go(); await until(() => c.of('function_result').length === 1);
  assert.deepEqual(c.of('function_result')[0].result, { output: 'waited 7' }); assert.equal(c.of('function_result')[0].is_error, undefined);
  ask(); await tick();
  assert.deepEqual(w.ran, [7]); assert.equal(c.of('function_result').length, 2); assert.deepEqual(c.of('function_result')[1].result, { output: 'waited 7' });
  // Arguments that aren't JSON: told so, nothing is run.
  c.g.ws.say({ event_type: 'function_call', call_id: 'b', name: 'wait', arguments: '{broken' }); await tick();
  assert.match(c.of('function_result')[2].result.error, /Nothing was done/); assert.deepEqual(w.ran, [7]);
  c.brain.stop();
}
{ // "Stop", and nothing else: everything stops, and she does nothing more until they speak again.
  const w = waitTool(), c = await call({ tools: [w.tool] });
  c.said('u1', 'Stop'); assert.equal(c.stops.length, 0, 'not before the sentence is over: it could be "stop the timer"'); c.end('u1');
  assert.equal(c.stops.length, 1); assert.ok(c.kinds().includes('interrupted'));
  const voices = c.kinds().filter((k) => k === 'audio').length;
  c.g.ws.say({ event_type: 'output.audio.append', data: wav(100) }); c.g.ws.say({ event_type: 'function_call', call_id: 'a', name: 'wait', arguments: { n: 1 } }); await tick();
  assert.equal(c.kinds().filter((k) => k === 'audio').length, voices); assert.deepEqual(w.ran, []); assert.match(c.of('function_result')[0].result.error, /said stop/);
  c.said('u2', 'Okay, go on'); c.end('u2'); c.g.ws.say({ event_type: 'function_call', call_id: 'b', name: 'wait', arguments: { n: 2 } });
  await until(() => w.ran.length === 1);
  c.said('u3', 'Stop the timer'); c.end('u3'); assert.equal(c.stops.length, 1);
  c.brain.stop();
}
{ // Pictures: a watched one as it is, a tool's PNG made into a JPEG (it takes nothing else), before the tool's answer.
  const png = { name: 'photo', description: 'x', parameters: z.object({}), execute: async () => ({ content: [{ type: 'text', text: 'a cat' }, { type: 'image', data: 'UE5H', mediaType: 'image/png' }] }) };
  const seen = [], c = await call({ tools: [png], toJpeg: async (d, m) => { seen.push([d, m]); await tick(10); return 'SlBH'; } });
  assert.equal(c.brain.pushFrame('QQ=='), true);
  assert.deepEqual(c.of('input.video.append')[0], { event_type: 'input.video.append', mime_type: 'image/jpeg', stream_id: 'screen', data: 'QQ==' });
  c.g.ws.say({ event_type: 'function_call', call_id: 'a', name: 'photo', arguments: {} }); await until(() => c.of('function_result').length === 1);
  assert.deepEqual(seen, [['UE5H', 'image/png']]);
  assert.deepEqual(c.g.ws.sent.map((m) => m.event_type).filter((t) => /video|result/.test(t)), ['input.video.append', 'input.video.append', 'function_result']);
  c.brain.stop();
}
{ // It takes no text, so an agent's news isn't its to pass on.
  const c = await call({ notes: () => false }); assert.equal(c.brain.news('done'), false); c.brain.stop();
}
{ // Google moves the call to another machine: it goes on there. What was to be sent meanwhile isn't lost; mic and screen are live, so theirs is.
  const w = waitTool(), c = await call({ tools: [w.tool] }), first = c.g.ws;
  first.say({ event_type: 'function_call', call_id: 'a', name: 'wait', arguments: { n: 1 } }); await until(() => w.ran.length === 1);
  first.say({ event_type: 'interaction.requires_reconnection' }); first.drop();
  assert.equal(c.brain.pushFrame('QQ=='), false); w.go();
  await until(() => c.g.made.length === 2); await until(() => c.of('function_result').length === 1);
  assert.deepEqual(c.of('interaction.connect')[0], { event_type: 'interaction.connect', id: 'int-1' }); assert.equal(c.of('interaction.create').length, 0);
  assert.equal(c.of('function_result', first).length, 0); assert.ok(!c.kinds().includes('error')); assert.equal(c.brain.pushFrame('QQ=='), true);
  c.brain.stop();
}
{ // It can't get back: the call is over, and says so.
  let up = true;
  const c = await call({ g: google({ refuse: (m, ws) => { if (up || m.event_type !== 'interaction.connect') return false; setImmediate(() => ws.drop('gone')); return true; } }) });
  up = false; c.g.ws.drop('drained'); await until(() => c.kinds().includes('error'));
  assert.equal(c.events.find((e) => e.type === 'error').reason, 'dropped'); assert.equal(c.g.made.length, 4, 'three tries');
}
{ // A voice it doesn't have: once more with its own. Anything else it refuses at the start is an error with Google's words, never the key.
  const g = google({ refuse: (m, ws) => { if (!m.generation_config?.speech_config) return false; setImmediate(() => ws.say({ event_type: 'error', error: { code: 'invalid_argument', message: 'Unsupported voice: Charon' } })); return true; } });
  const c = await call({ g }); assert.equal(c.brain.state, 'listening'); assert.equal(c.of('interaction.create')[0].generation_config.speech_config, undefined); c.brain.stop();
  const bad = await call({ g: google({ refuse: (m, ws) => { setImmediate(() => ws.say({ event_type: 'error', error: { code: 'unauthenticated', message: `API key not valid: ${KEY}` } })); return true; } }) });
  const e = bad.events.find((x) => x.type === 'error'); assert.equal(e.reason, 'key'); assert.ok(!e.message.includes(KEY));
}
{ // When it isn't to be had (the day's free calls are used up), an ordinary Gemini call opens instead, and stays that way. A bad key doesn't get that.
  const made = [], ordinary = async (p) => { made.push(p.model); return { sendRealtimeInput() {}, close() {} }; }, told = [];
  const f = withFallback(async () => { throw new Error('resource_exhausted: quota'); }, ordinary, { model: 'gemini-3.8-live', onFallback: () => told.push(1) });
  assert.equal(f.duplex(), true); await f.connect({ model: 'gemini-live-duplex-1' }); await f.connect({ model: 'gemini-live-duplex-1' });
  assert.deepEqual(made, ['gemini-3.8-live', 'gemini-3.8-live']); assert.equal(told.length, 1); assert.equal(f.duplex(), false);
  const k = withFallback(async () => { throw new Error('API key not valid'); }, ordinary, { model: 'x' });
  await assert.rejects(k.connect({}), /key/); assert.equal(made.length, 2);
}
console.log('geminiduplex tests: passed');
