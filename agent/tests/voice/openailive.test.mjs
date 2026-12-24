// A Live call with OpenAI (voice/openailive.mjs) through the real live.mjs and livebrain.mjs, over a fake socket.
// Run: npm test -- openailive
import assert from 'node:assert/strict';
import { z } from 'zod';
import { createLiveBrain } from '../../src/voice/livebrain.mjs';
import { liveErrorText } from '../../src/voice/livecall.mjs';
import { openaiConnect, upsampler } from '../../src/voice/openailive.mjs';
import { liveProviderOf } from '../../src/voice/voicemode.mjs';
import { fakeRealtime, tick } from './fakerealtime.mjs';

const second = Buffer.alloc(48000).toString('base64'); // one second of her voice
async function call({ fake = fakeRealtime(), account = async () => ({ ok: true, credit: null }), heardMs = 40 } = {}) {
  const events = [], ran = [];
  let clock = 1000, finish = null;
  const tools = [
    { name: 'look', description: 'Looks', parameters: z.object({ at: z.string() }), execute: async (a) => { ran.push(a); return { content: [{ type: 'text', text: 'a cat' }, { type: 'image', data: 'QUJD', mediaType: 'image/png' }] }; } },
    { name: 'wait', description: 'Waits', parameters: z.object({}), execute: async (_a, { signal }) => { ran.push('wait'); await new Promise((r) => { finish = r; signal.addEventListener('abort', r); }); return 'waited'; } },
  ];
  const brain = createLiveBrain({ emit: (e) => events.push(e), key: 'sk-x', model: 'gpt-realtime-2.1', voice: 'cedar', tools, slow: new Set(), system: () => 'You are Jarvis.',
    connect: openaiConnect('sk-x', { WebSocketImpl: fake.WS, account, now: () => clock, heardMs, log: () => {} }) });
  await brain.start();
  const ws = fake.ws, types = () => events.map((e) => (e.type === 'state' ? e.state : e.type));
  return { brain, ws, events, ran, types, pass: (ms) => { clock += ms; }, finish: () => finish?.(), of: (t) => ws.sent.filter((m) => m.type === t),
    said: (id, text) => { ws.say({ type: 'input_audio_buffer.committed', item_id: id }); if (text) ws.say({ type: 'conversation.item.input_audio_transcription.completed', item_id: id, transcript: text }); },
    reply: (id, text) => { ws.say({ type: 'response.created', response: { id } }); ws.say({ type: 'response.output_audio_transcript.delta', response_id: id, delta: text }); ws.say({ type: 'response.output_audio.delta', response_id: id, item_id: `i${id}`, delta: second }); },
    done: (id, output = [], status = 'completed') => ws.say({ type: 'response.done', response: { id, status, output } }) };
}

// Opening: the prompt, the voice and the tools, in OpenAI's shape.
{
  const c = await call(), s = c.of('session.update')[0].session;
  assert.match(s.instructions, /^You are Jarvis\./); assert.equal(s.audio.output.voice, 'cedar'); assert.equal(s.audio.input.format.rate, 24000);
  assert.deepEqual(s.tools.map((t) => [t.type, t.name, t.parameters.type]), [['function', 'look', 'object'], ['function', 'wait', 'object']]);
  assert.ok(s.tools.every((t) => !('$schema' in t.parameters) && !('behavior' in t)));
  assert.deepEqual(c.types(), ['connecting', 'listening']);
  // The microphone's 16 kHz goes in as 24 kHz.
  c.brain.pushAudio(Buffer.alloc(640)); assert.ok(Math.abs(Buffer.from(c.of('input_audio_buffer.append')[0].audio, 'base64').length - 960) <= 2);

  // A turn: what they said, what she says, and the end. The turn starts before the words are known.
  c.said('u1'); assert.equal(c.types().at(-1), 'turn');
  c.reply('r1', 'Good evening.'); c.done('r1');
  assert.ok(!c.events.some((e) => e.type === 'audioEnd'), 'the end waits for their words');
  c.ws.say({ type: 'conversation.item.input_audio_transcription.completed', item_id: 'u1', transcript: 'Hello' });
  const caps = c.events.filter((e) => e.type === 'caption' && e.done).map((e) => [e.who, e.text]);
  assert.deepEqual(caps, [['user', 'Hello'], ['jarvis', 'Good evening.']]);
  assert.equal(c.events.filter((e) => e.type === 'turn').length, 1); assert.equal(c.types().at(-1), 'listening');
  assert.equal(c.events.find((e) => e.type === 'audio').rate, 24000);
}
// Words that never come don't hold the turn open.
{
  const c = await call({ heardMs: 10 }); c.said('u1'); c.reply('r1', 'Hi.'); c.done('r1'); await tick(30);
  assert.ok(c.events.some((e) => e.type === 'audioEnd'));
}
// Cutting in: she stops, OpenAI hears how much was played, and what's left of that reply is dropped.
{
  const c = await call(); c.said('u1', 'Tell me a story'); c.reply('r1', 'Once upon');
  c.pass(400); c.ws.say({ type: 'input_audio_buffer.speech_started' });
  assert.ok(c.types().includes('interrupted')); assert.deepEqual(c.of('conversation.item.truncate').map((m) => [m.item_id, m.audio_end_ms]), [['ir1', 400]]);
  const n = c.events.length;
  c.ws.say({ type: 'response.output_audio.delta', response_id: 'r1', item_id: 'ir1', delta: second }); c.done('r1', [{ type: 'function_call', call_id: 'x', name: 'look', arguments: '{"at":"x"}' }], 'cancelled');
  assert.equal(c.events.length, n, 'nothing more of it'); assert.deepEqual(c.ran, []);
  c.said('u2', 'Stop'); assert.equal(c.events.filter((e) => e.type === 'turn').length, 2, 'their next words are a new request');
  // Still playing after it was all made: that's cut too. Quiet: nothing to cut.
  c.reply('r2', 'Of course.'); c.done('r2'); c.pass(100); c.ws.say({ type: 'input_audio_buffer.speech_started' });
  assert.equal(c.of('conversation.item.truncate').at(-1).audio_end_ms, 100);
  c.pass(5000); c.ws.say({ type: 'input_audio_buffer.speech_started' }); assert.equal(c.of('conversation.item.truncate').length, 2);
}
// Tools: run once, answered together, their pictures go along, and then she's asked to go on.
{
  const c = await call(); c.said('u1', 'What is this?'); c.ws.say({ type: 'response.created', response: { id: 'r1' } });
  c.done('r1', [{ type: 'function_call', call_id: 'c1', name: 'look', arguments: '{"at":"screen"}' }, { type: 'function_call', call_id: 'c2', name: 'look', arguments: '{broken' }]);
  await tick();
  assert.deepEqual(c.ran, [{ at: 'screen' }]);
  const items = c.of('conversation.item.create').map((m) => m.item);
  assert.match(items.find((i) => i.call_id === 'c2').output, /weren't valid JSON\. Nothing was done/);
  assert.deepEqual(JSON.parse(items.find((i) => i.call_id === 'c1').output), { output: 'a cat' });
  assert.equal(items.find((i) => i.content)?.content[0].image_url, 'data:image/png;base64,QUJD');
  assert.equal(c.of('response.create').length, 1);
}
// Watching the screen: only the two newest pictures stay in the call (each is billed with every answer). What a tool
// took a picture of stays.
{
  const c = await call();
  c.brain.pushImage('VE9PTA==', 'image/png');
  for (const d of ['QQ==', 'Qg==', 'Qw==']) assert.equal(c.brain.pushFrame(d), true);
  const made = c.of('conversation.item.create').map((m) => m.item), frames = made.filter((i) => i.id);
  assert.deepEqual(frames.map((i) => i.content[0].image_url), ['data:image/jpeg;base64,QQ==', 'data:image/jpeg;base64,Qg==', 'data:image/jpeg;base64,Qw==']);
  assert.equal(new Set(frames.map((i) => i.id)).size, 3);
  assert.deepEqual(c.of('conversation.item.delete').map((m) => m.item_id), [frames[0].id]);
  assert.equal(made.length, 4);
  assert.equal(c.of('response.create').length, 0, 'a picture is no reason to talk');
}
// Talking over a tool drops it, and it isn't answered twice.
{
  const c = await call(); c.said('u1', 'Wait'); c.ws.say({ type: 'response.created', response: { id: 'r1' } }); c.done('r1', [{ type: 'function_call', call_id: 'c1', name: 'wait', arguments: '{}' }]);
  await tick(); c.said('u2', 'Never mind'); c.finish(); await tick();
  assert.equal(c.of('conversation.item.create').filter((m) => m.item.call_id === 'c1').length, 1); assert.match(c.of('conversation.item.create')[0].item.output, /Stopped/);
  assert.equal(c.of('response.create').length, 0, 'OpenAI answers their new words by itself'); assert.equal(c.events.filter((e) => e.type === 'turn').length, 2);
}
// Nobody talks over them: a tool that ends while they speak waits for OpenAI's own answer to their words.
{
  const c = await call(); c.said('u1', 'Wait'); c.ws.say({ type: 'response.created', response: { id: 'r1' } }); c.done('r1', [{ type: 'function_call', call_id: 'c1', name: 'wait', arguments: '{}' }]);
  await tick(); c.ws.say({ type: 'input_audio_buffer.speech_started' }); c.finish(); await tick();
  assert.equal(c.of('conversation.item.create').length, 1, 'the result goes in'); assert.equal(c.of('response.create').length, 0);
  c.said('u2', 'And then?'); c.reply('r2', 'Done.'); c.done('r2'); assert.equal(c.of('response.create').length, 0, 'answered once, by itself');
}
// Cut in before a reply had a name: it's cancelled. Refused because one was being made: asked again after that one.
{
  const c = await call(); c.brain.news('News.'); c.ws.say({ type: 'input_audio_buffer.speech_started' }); c.ws.say({ type: 'response.created', response: { id: 'r1' } });
  assert.deepEqual(c.of('response.cancel').map((m) => m.response_id), ['r1']);
  const d = await call(); d.brain.news('News.'); d.ws.say({ type: 'error', error: { code: 'conversation_already_has_active_response', message: 'x' } });
  d.reply('r1', 'Hello.'); d.done('r1'); assert.equal(d.of('response.create').length, 2);
}
// News is said at a quiet moment; asked for while a reply is being made, it waits for that one to end.
{
  const c = await call(); c.brain.news('The agent is done.');
  assert.equal(c.of('response.create').length, 1); assert.equal(c.of('conversation.item.create')[0].item.content[0].text, 'The agent is done.');
}
// Failures: a bad key, no internet, no credit in the middle, a drop, and one refused message that changes nothing.
{
  const why = async (o) => (await call(o)).events.find((e) => e.type === 'error')?.reason;
  assert.equal(await why({ fake: fakeRealtime({ refuse: true }), account: async () => ({ ok: false, reason: 'key' }) }), 'key');
  assert.equal(await why({ fake: fakeRealtime({ refuse: true }), account: async () => ({ ok: false, reason: 'network' }) }), 'network');
  const a = await call(); a.ws.say({ type: 'error', error: { code: 'item_truncate_invalid', message: 'x' } }); assert.ok(!a.events.some((e) => e.type === 'error'));
  a.ws.say({ type: 'error', error: { code: 'insufficient_quota', message: 'x' } }); assert.equal(a.events.find((e) => e.type === 'error').reason, 'quota');
  const b = await call(); b.ws.drop(); await tick(); assert.ok(!b.events.some((e) => e.type === 'error'), 'a first drop opens again by itself');
  const c = await call(); c.brain.stop(); assert.ok(c.ws.closed); assert.equal(c.types().at(-1), 'closed');
}
// 16 to 24 kHz: a straight line stays a straight line, across pieces of any length.
{
  const up = upsampler(), ramp = Buffer.alloc(600); for (let i = 0; i < 300; i++) ramp.writeInt16LE((i + 1) * 30, i * 2);
  const out = Buffer.concat([ramp.subarray(0, 14), ramp.subarray(14, 200), ramp.subarray(200)].map(up)), v = Array.from({ length: out.length / 2 }, (_, i) => out.readInt16LE(i * 2));
  assert.ok(Math.abs(v.length - 450) <= 1); assert.ok(v.every((x, i) => Math.abs(x - (30 + i * 20)) <= 1), 'even steps, no jumps between pieces');
  assert.equal(up(Buffer.alloc(0)).length, 0);
}
// Who the call is with: their pick; else Gemini, or OpenAI when it has the only key.
assert.equal(liveProviderOf({}, { gemini: true, openai: true }), 'gemini'); assert.equal(liveProviderOf({}, { openai: true }), 'openai'); assert.equal(liveProviderOf({}, {}), 'gemini');
assert.equal(liveProviderOf({ liveProvider: 'gemini' }, { openai: true }), 'gemini', 'a pick is never changed');
assert.match(liveErrorText('key', 'OpenAI'), /OpenAI key/); assert.match(liveErrorText('quota', 'OpenAI'), /out of credit/); assert.match(liveErrorText('key'), /Gemini key/);
console.log('openailive tests: passed');
