// Spoken replies through OpenAI (voice/openaivoice.mjs) over a fake socket. Run: npm test -- openaivoice
import assert from 'node:assert/strict';
import { OpenaiVoice, readOut, sayable } from '../../src/voice/openaivoice.mjs';
import { openaiAccount, openaiReason } from '../../src/voice/realtime.mjs';
import { fakeRealtime, tick } from './fakerealtime.mjs';

const start = (opts = {}, fake = fakeRealtime()) => {
  const got = { pcm: [], ended: 0, errors: [] };
  const v = new OpenaiVoice({ key: 'sk-x', voice: 'marin', accent: 'British', WebSocketImpl: fake.WS, account: async () => ({ ok: true, credit: null }), onAudio: (b) => got.pcm.push(Buffer.from(b)), onEnd: () => got.ended++, onError: (e) => got.errors.push(e), ...opts });
  return { v, got, fake };
};
const reads = (ws) => ws.sent.filter((m) => m.type === 'response.create');

// Sentences are read one at a time, in order, in the voice picked, and it ends after the last.
{
  const { v, got, fake } = start();
  v.open(); v.say('[warm] Hello there.'); v.say('Second one.'); v.end();
  await tick();
  assert.match(fake.ws.url, /model=gpt-realtime-2\.1-mini$/);
  assert.equal(fake.ws.opts.headers.Authorization, 'Bearer sk-x');
  const s = fake.ws.sent[0].session;
  assert.equal(s.audio.output.voice, 'marin'); assert.equal(s.audio.input.turn_detection, null); assert.equal(s.tools, undefined);
  assert.equal(reads(fake.ws).length, 1, 'one at a time');
  assert.match(reads(fake.ws)[0].response.instructions, /Tone: warm\.\nRead out exactly this:\nHello there\.$/);
  assert.equal(reads(fake.ws)[0].response.conversation, 'none', 'nothing said is remembered as a conversation');
  // An odd byte at the end of one piece is carried into the next, so samples stay whole.
  fake.ws.say({ type: 'response.output_audio.delta', delta: Buffer.from([1, 2, 3]).toString('base64') });
  fake.ws.say({ type: 'response.output_audio.delta', delta: Buffer.from([4]).toString('base64') });
  fake.ws.say({ type: 'response.done', response: { status: 'completed' } });
  assert.deepEqual([...Buffer.concat(got.pcm)], [1, 2, 3, 4]); assert.ok(got.pcm.every((b) => b.length % 2 === 0));
  assert.equal(got.ended, 0); assert.equal(reads(fake.ws).length, 2);
  fake.ws.say({ type: 'response.output_audio.delta', delta: 'AAAA' }); fake.ws.say({ type: 'response.done', response: { status: 'completed' } });
  assert.equal(got.ended, 1); assert.ok(fake.ws.closed); assert.deepEqual(got.errors, []);
}
// Stopped: silent from then on.
{
  const { v, got, fake } = start();
  v.say('Hello.'); await tick(); v.abort();
  fake.ws.closed = false; fake.ws.say({ type: 'response.output_audio.delta', delta: 'AAAA' });
  assert.deepEqual([got.pcm.length, got.ended, got.errors.length], [0, 0, 0]);
}
// Failures: a refused key, no credit, a reply without sound, nothing at all, and a drop after some was heard.
{
  const a = start({ account: async () => ({ ok: false, reason: 'key' }) }, fakeRealtime({ refuse: true }));
  a.v.say('Hi.'); await tick(20);
  assert.equal(a.got.errors[0].status, 401); assert.equal(a.got.errors[0].heard, false);
  const b = start(); b.v.say('Hi.'); await tick();
  b.fake.ws.say({ type: 'response.done', response: { status: 'failed', status_details: { error: { code: 'insufficient_quota', message: 'You exceeded…' } } } });
  assert.equal(b.got.errors[0].status, 429); assert.match(b.got.errors[0].message, /out of credit or over its limit/);
  const c = start(); c.v.say('Hi.'); await tick(); c.fake.ws.say({ type: 'response.done', response: { status: 'completed' } });
  assert.match(c.got.errors[0].message, /no audio/);
  const d = start({ audioTimeout: 20 }); d.v.say('Hi.'); await tick(60); assert.match(d.got.errors[0].message, /stopped sending/);
  const e = start(); e.v.say('Hi.'); await tick(); e.fake.ws.say({ type: 'response.output_audio.delta', delta: 'AAAA' }); e.fake.ws.drop(); await tick();
  assert.equal(e.got.errors.length, 1); assert.equal(e.got.errors[0].heard, true);
}
// Nothing worth saying asks for nothing; an empty reply just ends. No timeout while it waits for the next sentence.
{
  const a = start(); a.v.open(); a.v.say('…'); a.v.end(); assert.equal(a.got.ended, 1); assert.equal(a.got.errors.length, 0);
  const b = start({ audioTimeout: 25 }); b.v.open(); await tick(60); assert.equal(b.got.errors.length, 0, 'connected and waiting is fine'); b.v.abort();
}
assert.deepEqual(sayable('[laughing] Ha, [excited] nice'), { text: 'Ha, nice', style: 'excited' });
assert.match(readOut('x', null, '').response.instructions, /Never answer it/);
assert.equal(openaiReason({ code: 'invalid_api_key' }), 'key'); assert.equal(openaiReason({ code: 'rate_limit_exceeded' }), 'quota'); assert.equal(openaiReason({ message: 'bad thing' }), null);
const status = (s) => openaiAccount('k', { fetchImpl: async () => ({ status: s, ok: s < 400 }) });
assert.deepEqual(await status(200), { ok: true, credit: null }); assert.deepEqual(await status(401), { ok: false, reason: 'key' });
assert.equal((await status(403)).ok, true, 'a limited key may still speak'); assert.deepEqual(await status(500), { ok: false, reason: 'network' });
assert.deepEqual(await openaiAccount('k', { fetchImpl: async () => { throw new Error('offline'); } }), { ok: false, reason: 'network' });
console.log('openaivoice tests: passed');
