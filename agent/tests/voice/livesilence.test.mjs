// Gemini hears them and then says and does nothing (an open fault at Google: a turn that ends empty, or never ends). The
// call notices, asks once more by itself, and then says so and offers a way on, instead of loading for ever.
// The owner's call of 24 December 2026: 8 turns heard, 2 answered, no action. Run: npm test -- livesilence
import assert from 'node:assert/strict';
import { createLive } from '../../src/voice/live.mjs';
import { createLiveBrain } from '../../src/voice/livebrain.mjs';
import { createLiveCall, liveErrorText } from '../../src/voice/livecall.mjs';

const wait = (ms) => new Promise((r) => { setTimeout(r, ms); });
const until = async (fn, what) => { for (let i = 0; i < 300; i++) { if (fn()) return; await wait(5); } assert.fail(`timed out: ${what}`); };
const transport = () => {
  const calls = [];
  return { calls, connect: async (params) => { const s = { sent: [], sendRealtimeInput: (m) => { s.sent.push(m); }, sendToolResponse: (m) => { s.sent.push({ tool: m }); }, close() {}, server: (m) => params.callbacks.onmessage(m), drop: (code, reason) => params.callbacks.onclose({ code, reason }) }; calls.push(s); return s; } };
};
const heard = (text) => ({ serverContent: { inputTranscription: { text } } });
const voice = { serverContent: { modelTurn: { parts: [{ inlineData: { mimeType: 'audio/pcm;rate=24000', data: 'AAAA' } }] } } };
const thought = { serverContent: { modelTurn: { parts: [{ text: 'Planning the steps', thought: true }] } } };
const over = (more = {}) => ({ serverContent: { turnComplete: true, ...more } });
const SILENCE = { empty: 20, none: 60, tool: 60, late: 40, stall: 60 };
const OLD = 'gemini-2.5-flash-native-audio-preview-12-2025', NEW = 'gemini-3.8-live';

// The connection: when it reports silence, and when it doesn't.
const open = async (model = OLD) => {
  const t = transport(), out = [];
  const live = createLive({ connect: t.connect, key: 'k', model, emit: (e) => out.push(e), silence: SILENCE });
  await live.start();
  return { live, s: t.calls[0], t, silent: () => out.filter((e) => e.type === 'silent') };
};
{ // An empty end of their turn. Gemini's reason is passed on, and one that can't be followed by anything counts at once.
  const a = await open(); a.s.server(heard('Open Gmail please')); a.s.server(over());
  assert.equal(a.silent().length, 0, 'the answer may still come'); await until(() => a.silent().length, 'empty'); assert.equal(a.silent()[0].why, 'empty'); a.live.stop();
  const b = await open(); b.s.server(heard('Open Gmail please')); b.s.server(over({ turnCompleteReason: 'MALFORMED_FUNCTION_CALL' }));
  assert.deepEqual(b.silent(), [{ type: 'silent', why: 'empty', reason: 'MALFORMED_FUNCTION_CALL' }]); b.live.stop();
}
{ // A turn that never ends: it thinks, and that is all.
  const { live, s, silent } = await open(); s.server(heard('Open Gmail please')); s.server(thought); assert.equal(live.state, 'thinking');
  await until(() => silent().length, 'none'); assert.equal(silent()[0].why, 'none'); await wait(100); assert.equal(silent().length, 1, 'said once'); live.stop();
}
{ // An answer, by voice or by doing something, isn't silence; nor is a word or two of noise, nor a call hung up.
  const a = await open(); a.s.server(heard('What time is it?')); a.s.server(voice); a.s.server(heard(' then?')); a.s.server(over()); await wait(100); assert.equal(a.silent().length, 0, 'late words of an answered turn');
  a.s.server(heard('Uh')); a.s.server(over()); await wait(100); assert.equal(a.silent().length, 0); a.live.stop();
  const b = await open(); b.s.server(heard('Open Gmail please')); b.live.stop(); await wait(100); assert.equal(b.silent().length, 0);
  // A tool that takes long is being waited for; silence after its answer is silence. One that ends the turn is fine.
  const c = await open(); c.s.server(heard('Open Gmail please')); c.s.server({ toolCall: { functionCalls: [{ id: '1', name: 'open', args: {} }] } }); await wait(100); assert.equal(c.silent().length, 0);
  c.live.respond([{ id: '1', name: 'open', response: {} }]); c.s.server(over()); await wait(100); assert.equal(c.silent().length, 0);
  c.s.server(heard('And write a mail')); c.s.server({ toolCall: { functionCalls: [{ id: '2', name: 'open', args: {} }] } }); c.live.respond([{ id: '2', name: 'open', response: {} }]);
  await until(() => c.silent().length, 'tool'); assert.equal(c.silent()[0].why, 'tool'); c.live.stop();
  // They go on talking: the clock starts again with every word.
  const d = await open(); for (let i = 0; i < 6; i++) { d.s.server(heard('and another thing ')); await wait(25); } assert.equal(d.silent().length, 0); d.live.stop();
}
{ // No false alarms. Words of an answered turn that come in after its end (both services do that):
  const a = await open(); a.s.server(heard('What time')); a.s.server(voice); a.s.server(over()); a.s.server(heard(' is it now?')); await wait(100); assert.equal(a.silent().length, 0, 'Gemini'); a.live.stop();
  const b = await open(); b.s.server({ turnStart: true }); b.s.server(voice); b.s.server(over()); await wait(80); b.s.server(heard('What time is it now?')); await wait(100); assert.equal(b.silent().length, 0, 'OpenAI');
  b.s.server({ turnStart: true }); b.s.server(heard('And in London?')); await until(() => b.silent().length, 'the next one counts'); b.live.stop();
  // An action that ends after she said so and finished talking. "Unspecified" is no reason.
  const c = await open(); c.s.server(heard('Open Gmail please')); c.s.server({ toolCall: { functionCalls: [{ id: '1', name: 'open', args: {} }] } }); c.s.server(voice); c.s.server(over());
  c.live.respond([{ id: '1', name: 'open', response: {} }]); await wait(100); assert.equal(c.silent().length, 0, 'an action she already told about');
  c.s.server(heard('And write a mail')); c.s.server({ toolCall: { functionCalls: [{ id: '2', name: 'open', args: {} }] } }); c.live.respond([{ id: '2', name: 'open', response: {} }]);
  c.s.server(over({ turnCompleteReason: 'TURN_COMPLETE_REASON_UNSPECIFIED' })); await wait(100); assert.equal(c.silent().length, 0, 'unspecified'); c.live.stop();
  // One silence is told once, also when the turn ends after it.
  const d = await open(); d.s.server(heard('Open Gmail please')); await until(() => d.silent().length, 'none'); d.s.server(over()); await wait(100); assert.equal(d.silent().length, 1); d.live.stop();
}
{ // Her voice breaks off and the turn never ends (the owner's call of 17:07 UTC: one piece of voice, then 30 s of nothing).
  const a = await open(); a.s.server(heard('Open Gmail please')); a.s.server(voice); await until(() => a.silent().length, 'stall'); assert.equal(a.silent()[0].why, 'stall'); a.live.stop();
  const b = await open(); b.s.server(heard('Tell me a story')); for (let i = 0; i < 5; i++) { b.s.server(voice); await wait(25); } b.s.server(over()); await wait(100); assert.equal(b.silent().length, 0, 'a long answer'); b.live.stop();
}
{ // Google says it waits for more, and they are done talking: that doesn't last for ever either.
  for (const more of [{ waitingForInput: true }, { turnCompleteReason: 'NEED_MORE_INPUT' }]) { const { s, live, silent } = await open(); s.server(heard('Open Gmail please')); s.server(over(more)); await wait(30); assert.equal(silent().length, 0); await until(() => silent().length, 'more'); assert.equal(silent()[0].why, 'more'); live.stop(); }
}
{ // The newest model may stay quiet when it thinks nobody talks to it: noted, no more. Stuck half way, or a reason, still counts.
  const a = await open(NEW); a.s.server(heard('and the weather tomorrow')); a.s.server(over()); await until(() => a.silent().length, 'noted'); assert.equal(a.silent()[0].quiet, true); a.live.stop();
  const b = await open(NEW); b.s.server(heard('Open Gmail please')); b.s.server(thought); await until(() => b.silent().length, 'stuck'); assert.equal(b.silent()[0].quiet, undefined); b.live.stop();
  const c = await open(NEW); c.s.server(heard('Open Gmail please')); c.s.server(over({ turnCompleteReason: 'MALFORMED_FUNCTION_CALL' })); assert.equal(c.silent()[0].quiet, undefined);
  // What came back, for the log: kinds and counts, never words.
  assert.equal(c.live.trace(), 'words end:MALFORMED_FUNCTION_CALL'); c.live.stop();
}

// The call: once more by itself, then the card.
const setup = async ({ answer = null, notes = true, otherVoice = null, weak = false, model = OLD } = {}) => {
  const t = transport(), asks = [], logs = [], did = [];
  const call = createLiveCall({ makeBrain: async (emit) => createLiveBrain({ emit, connect: t.connect, key: 'k', model, tools: [], system: () => '', notes, silence: SILENCE }),
    ui: () => {}, send: () => {}, ask: async (o) => { asks.push(o); return answer; }, toClassic: () => did.push('classic'), log: (k, d) => logs.push([k, d]), other: () => 'Claude',
    otherVoice: () => otherVoice && { name: otherVoice, weak, use: () => did.push('voice') } });
  await call.toggle(); await until(() => t.calls.length === 1, 'open');
  return { call, t, s: t.calls[0], asks, did, notes: () => t.calls[0].sent.filter((m) => m.text), silent: () => logs.filter(([k]) => k === 'live_silent').map(([, d]) => d), end: () => logs.find(([k]) => k === 'live_end')?.[1] };
};
{ // Asked again, and it answers: nobody has to know.
  const x = await setup(); x.s.server(heard('Open Gmail please')); x.s.server(over({ turnCompleteReason: 'RESPONSE_REJECTED' }));
  await until(() => x.notes().length === 1, 'asked again'); assert.match(x.notes()[0].text, /heard nothing.*last words.*Don't do anything twice/s);
  assert.deepEqual(x.silent(), [{ why: 'empty', reason: 'RESPONSE_REJECTED', again: true }], 'kept for the log, without words');
  x.s.server(voice); x.s.server(over()); x.s.server(heard('And now Safari')); x.s.server(over()); await until(() => x.notes().length === 2, 'a later silence starts over'); assert.equal(x.asks.length, 0); assert.equal(x.call.open, true); x.call.hangUp('tap'); assert.equal(x.end().silent, 2);
}
{ // Silent again: it hangs up and says what is wrong, with the other voice model as the way on. It is only ever offered.
  const x = await setup({ otherVoice: 'the newest voice', answer: 'yes' }); x.s.server(heard('Open Gmail please')); x.s.server(over()); await until(() => x.notes().length === 1, 'asked again'); x.s.server(over());
  await until(() => x.asks.length === 1, 'the card'); assert.equal(x.call.open === false || x.did.length > 0, true);
  assert.match(x.asks[0].placeholder, /heard you.*didn't answer.*Google's side/s); assert.match(x.asks[0].placeholder, /Classic/); assert.deepEqual(x.asks[0].choices, ['Use the newest voice', 'Not now']);
  await until(() => x.did.length, 'picked'); assert.deepEqual(x.did, ['voice']); await until(() => x.t.calls.length === 2, 'and the call opens again'); x.call.hangUp('tap');
}
{ // "Not now" changes nothing. Without another voice to offer it's Classic, as for every other problem.
  const a = await setup({ otherVoice: 'the newest voice' }); a.s.server(heard('Open Gmail please')); a.s.server(over()); await until(() => a.notes().length, 'again'); await until(() => a.asks.length === 1, 'card'); await wait(20); assert.deepEqual(a.did, []); assert.equal(a.t.calls.length, 1);
  const b = await setup({ answer: 'yes' }); b.s.server(heard('Open Gmail please')); b.s.server(over()); await until(() => b.asks.length === 1, 'card'); assert.deepEqual(b.asks[0].choices, ['Switch to Classic', 'Not now']); assert.equal(b.asks[0].placeholder, liveErrorText('silent', 'Gemini', 'Claude')); await until(() => b.did.length, 'classic'); assert.deepEqual(b.did, ['classic']);
}
{ // A call that takes no text can't be asked again: the second silence shows the card.
  const x = await setup({ notes: false }); x.s.server(heard('Open Gmail please')); x.s.server(over()); await until(() => x.silent().length === 1, 'noticed'); assert.equal(x.asks.length, 0); assert.equal(x.silent()[0].again, false);
  x.s.server(heard('Hello, are you there?')); x.s.server(over()); await until(() => x.asks.length === 1, 'card');
}
{ // A model known to go silent on tasks isn't asked again: the card comes at once. A call that breaks off offers the same.
  const x = await setup({ otherVoice: 'the newest voice', weak: true, answer: 'yes' }); x.s.server(heard('Open Gmail please')); x.s.server(over()); await until(() => x.asks.length === 1, 'card at once'); assert.equal(x.notes().length, 0);
  assert.match(x.asks[0].placeholder, /goes silent when you ask it to do something/); await until(() => x.t.calls.length === 2, 'a new call'); x.call.hangUp('tap');
  const y = await setup({ otherVoice: 'the newest voice', weak: true }); y.s.server(heard('Open Gmail please')); y.s.drop(1011, 'Internal error occurred.'); await until(() => y.t.calls.length === 2, 'tried again'); y.t.calls[1].server(heard('Open Gmail please')); y.t.calls[1].drop(1011, 'Internal error occurred.');
  await until(() => y.asks.length === 1, 'card'); assert.match(y.asks[0].placeholder, /broke off/); assert.deepEqual(y.asks[0].choices, ['Use the newest voice', 'Not now']);
}
{ // The newest model staying quiet on purpose, again and again: no asking, no card, the call goes on. The log has it.
  const x = await setup({ model: NEW }); for (let i = 0; i < 3; i++) { x.s.server(heard('and the weather tomorrow')); x.s.server(over()); await wait(40); }
  assert.equal(x.notes().length, 0); assert.equal(x.asks.length, 0); assert.equal(x.call.open, true); assert.equal(x.silent().length, 3); x.call.hangUp('tap'); assert.match(x.end().trace, /^words end/);
}
{ // 28 December 2026: a story was cut off and begun again. Gemini makes a reply faster than it plays, and may end the turn only
  // when it has been heard. While there is sound left to play it isn't a stall; once she is done making it, neither.
  const long = (ms) => ({ serverContent: { modelTurn: { parts: [{ inlineData: { mimeType: 'audio/pcm;rate=24000', data: Buffer.alloc(48 * ms).toString('base64') } }] } } });
  const nap = (ms) => new Promise((r) => { setTimeout(r, ms); });
  const a = await open(); a.s.server(heard('Tell me a story')); a.s.server(long(100)); a.s.server(long(100));
  await nap(160); assert.equal(a.silent().length, 0, '200 ms of voice, and 60 ms of patience after it');
  await until(() => a.silent().length, 'a real stall is still noticed'); a.live.stop();
  const b = await open(); b.s.server(heard('Tell me a story')); b.s.server(long(10)); b.s.server({ serverContent: { generationComplete: true } });
  await nap(150); assert.equal(b.silent().length, 0, 'made to the end');
  b.s.server({ serverContent: { turnComplete: true } }); await nap(60); assert.equal(b.silent().length, 0);
  assert.match(b.live.trace(), /voice made end/, 'and the log shows it'); b.live.stop();
}

console.log('live silence tests: passed');
