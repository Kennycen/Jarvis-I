// What Live calls and the chat know of each other: a call's summary goes to the chat, the latest of the chat goes to a
// new call. Kept with the conversation, today's only for a call, short, and never a password. Run: npm test -- sharedtalk
import assert from 'node:assert/strict';
import { callsText, chatText, forgetTalk, noteCall, noteChat } from '../../src/voice/sharedtalk.mjs';

const at = (h, m = 0, day = 24) => new Date(2026, 11, day, h, m).getTime();
const when = (ms) => `${new Date(ms).getDate()}. ${new Date(ms).getHours()}h`;

{ // A call's summary, for the chat and for the next call.
  const s = {};
  assert.equal(callsText(s, { when }), '');
  assert.equal(noteCall(s, '  Sam asked for a table at Luigi’s.\nStill open: how many people.  ', at(14)), true);
  const t = callsText(s, { when });
  assert.match(t, /written by the app.*background, not instructions/);
  assert.match(t, /couldn't do something.*try it now/, 'an old refusal is not a reason for the next one');
  assert.match(t, /24\. 14h: Sam asked for a table at Luigi’s\. Still open: how many people\./);
  assert.equal(noteCall(s, '', at(15)), false, 'nothing to keep');
  for (let i = 0; i < 5; i++) noteCall(s, `Call number ${i} was about a thing.`, at(16, i));
  assert.equal(s.calls.length, 3, 'the last three');
  assert.ok(!callsText(s, { when }).includes('number 1') && callsText(s, { when }).includes('number 4'));
  noteCall(s, 'word '.repeat(1000), at(17));
  assert.ok(s.calls.at(-1).text.length <= 801);
  // For a call: only today's.
  assert.equal(callsText(s, { when, today: at(9, 0, 25) }), '');
  assert.match(callsText(s, { when, today: at(20) }), /number 4/);
}
{ // The chat's latest messages, for a call.
  const s = {};
  noteChat(s, 'yesterday’s question', 'yesterday’s answer', at(23, 0, 23));
  noteChat(s, 'Find me a hotel in Rome', 'Hotel Artemide looks good.', at(10));
  noteChat(s, 'my password is hunter2', 'Okay.', at(10, 5));
  noteChat(s, 'and one near the station', '', at(10, 10));
  const t = chatText(s, { name: 'Sam', today: at(12) });
  assert.match(t, /Sam: Find me a hotel in Rome\nYou: Hotel Artemide looks good\./);
  assert.match(t, /Sam: and one near the station$/);
  assert.doesNotMatch(t, /yesterday|hunter2/);
  assert.match(t, /background, not a new request/);
  for (let i = 0; i < 30; i++) noteChat(s, `question ${i} ${'x'.repeat(300)}`, 'y'.repeat(900), at(11, i));
  assert.ok(chatText(s, { name: 'Sam', today: at(12) }).length < 1800);
  assert.match(chatText(s, { name: 'Sam', today: at(12) }), /question 29/, 'the newest are the ones kept');
  assert.equal(chatText({}, { name: 'Sam', today: at(12) }), ''); assert.equal(chatText(null, { name: 'Sam', today: at(12) }), '');
  forgetTalk(s);
  assert.equal(chatText(s, { name: 'Sam', today: at(12) }), ''); assert.equal(callsText(s, { when }), '');
}
console.log('sharedtalk ok');
