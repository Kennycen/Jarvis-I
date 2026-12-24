// The notice that an AI service is out of credit or has reached its usage limit: how it is recognised, worded, kept and
// cleared. It must never change which model answers. Run: npm test
import assert from 'node:assert/strict';
import { limitFrom, resetAt, untilWords } from '../../src/core/limits.mjs';
import { explain } from '../../src/core/errors.mjs';
import { UNKNOWN_FOR, createOutages, outageFrom, outageWords } from '../../src/core/outage.mjs';

const now = new Date(2026, 11, 23, 15, 0).getTime(), MIN = 60_000, HOUR = 60 * MIN, DAY = 24 * HOUR;
const at = (h, m = 0, days = 0) => new Date(2026, 11, 23 + days, h, m).getTime();

{ // The words Claude Code really uses for its limits, which used to come out as an unknown error.
  for (const s of ["You've hit your session limit · resets 4pm", "You've hit your weekly limit · resets 4pm", "You're out of extra usage · resets 4pm", 'Your org is out of usage']) {
    assert.equal(limitFrom(new Error(s), now)?.kind, 'limit', s);
    assert.equal(explain('reply', new Error(s)).code, 'E24', s);
  }
  for (const s of ['Credit balance is too low', "You're out of usage credits. Switch to another model", 'Your prepayment credits are depleted.']) {
    assert.equal(limitFrom(new Error(s), now)?.kind, 'credit', s);
    assert.equal(explain('reply', new Error(s)).code, 'E23', s);
  }
}

{ // When it resets: only what the service said, never our own guess.
  assert.deepEqual(outageFrom(new Error("You've hit your session limit · resets 4pm"), 'anthropic', now), { kind: 'limit', resets: at(16) });
  assert.deepEqual(outageFrom(new Error('429 Too Many Requests'), 'openai', now), { kind: 'limit', resets: null });
  const later = Object.assign(new Error("You've hit your weekly limit"), { resetsAt: at(9, 0, 4) });
  assert.deepEqual(outageFrom(later, 'anthropic', now), { kind: 'limit', resets: at(9, 0, 4) }, 'the time Claude Code reports, days ahead too');
  assert.equal(resetAt(new Error('x'), 'Please retry in 34.07s.', now), now + 34_070);
}

{ // Google says "check your plan and billing details" when a free limit is used up: that isn't being out of credit.
  const g = 'You exceeded your current quota, please check your plan and billing details. Please retry in 40s.';
  assert.deepEqual(outageFrom(new Error(g), 'gemini', now), { kind: 'limit', resets: now + 40_000 });
  assert.equal(outageFrom(new Error('Your prepayment credits are depleted. See billing'), 'gemini', now).kind, 'credit');
  assert.equal(outageFrom(new Error(`${g} insufficient_quota`), 'openai', now).kind, 'credit');
  // A day's allowance comes with a retry of a few seconds, which isn't when it is back.
  assert.equal(outageFrom(new Error(`${g} quotaId: GenerateRequestsPerDayPerProjectPerModel-FreeTier`), 'gemini', now).resets, null);
}

for (const s of ['Overloaded', 'Request failed with 401', 'fetch failed', 'boom', '']) assert.equal(outageFrom(new Error(s), 'openai', now), null, `not about credit or usage: ${s}`);

{ // Said in plain words: which service, what happened, what to do.
  const w = (o) => outageWords({ name: 'Claude', use: 'answers', resets: null, ...o }, now);
  assert.deepEqual(w({ kind: 'credit' }), { title: 'Claude is out of credit.', help: 'Add credit to that account, or pick another model.' });
  assert.deepEqual(w({ kind: 'limit', resets: at(16, 10) }), { title: 'Claude has reached its usage limit.', help: 'It works again at 4:10 pm. Until then, pick another model.' });
  assert.equal(w({ kind: 'limit', resets: at(9, 0, 1) }).help, 'It works again tomorrow 9:00 am. Until then, pick another model.');
  assert.equal(w({ kind: 'limit', resets: at(9, 0, 4) }).help, 'It works again Sunday 9:00 am. Until then, pick another model.');
  assert.equal(w({ kind: 'limit' }).help, "It didn't say when it works again. Try later, or pick another model.");
  assert.equal(outageWords({ name: 'Gemini', use: 'live', kind: 'limit', resets: null }, now).title, 'Gemini Live has reached its usage limit.');
  assert.match(outageWords({ name: 'Gemini', use: 'live', kind: 'limit', resets: null }, now).help, /talk in Classic/);
  // Each service has its own limit, so the one that can still help is named.
  assert.equal(outageWords({ name: 'Gemini', use: 'live', kind: 'limit', resets: null, other: 'Claude' }, now).help, "It didn't say when it works again. Try later, or talk in Classic. Claude answers there and has its own limit.");
  assert.match(outageWords({ name: 'OpenAI', use: 'live', kind: 'credit', resets: null, other: 'Claude' }, now).help, /or talk in Classic\. Claude answers there and has its own limit\.$/);
  assert.doesNotMatch(outageWords({ name: 'Gemini', use: 'live', kind: 'limit', resets: null }, now).help, /own limit/);
  assert.equal(outageWords({ name: 'Fish Audio', use: 'voice', kind: 'credit', resets: null }, now).title, 'The Fish Audio voice is out of credit.');
  assert.match(outageWords({ name: 'Fish Audio', use: 'voice', kind: 'credit', resets: null }, now).help, /pick another voice/);
}
assert.equal(untilWords(at(9, 0, 9), now), 'Jan 1, 9:00 am', 'a week or more ahead: the date');

{ // Kept until it works again, its time has come, or the account changes. One for each service and what it's used for.
  let t = now, told = 0; const timers = [];
  const o = createOutages({ now: () => t, changed: () => told++, later: (fn, ms) => { timers.push([fn, ms]); return timers.length; }, cancel: () => {} });
  o.note('anthropic', 'answers', 'Claude', { kind: 'limit', resets: now + HOUR });
  o.note('gemini', 'live', 'Gemini', { kind: 'credit', resets: null });
  assert.equal(told, 2);
  assert.deepEqual(o.list().map((x) => [x.id, x.use, x.kind]), [['anthropic', 'answers', 'limit'], ['gemini', 'live', 'credit']]);
  assert.equal(o.of('anthropic', 'answers').name, 'Claude'); assert.equal(o.of('gemini', 'answers'), null, 'Live being out says nothing about its replies');
  assert.equal(timers[0][1], HOUR, 'the panel is told when the time has come');
  t += HOUR; assert.equal(o.of('anthropic', 'answers'), null, 'its time has come');
  t += 30 * DAY; assert.equal(o.list().length, 1, 'out of credit stays until it works');
  o.works('gemini', 'answers'); assert.equal(o.list().length, 1);
  o.works('gemini', 'live'); assert.equal(o.list().length, 0); assert.equal(told, 3);
  o.works('gemini', 'live'); assert.equal(told, 3, 'nothing to clear: nothing to say');
  o.note('openai', 'answers', 'OpenAI', { kind: 'limit', resets: null });
  t += UNKNOWN_FOR; assert.equal(o.list().length, 0, 'a limit without a time is not claimed for ever');
  o.note('openai', 'answers', 'OpenAI', { kind: 'credit', resets: null }); o.note('openai', 'voice', 'OpenAI', { kind: 'credit', resets: null });
  o.forget('openai'); assert.equal(o.list().length, 0, 'a new key or sign-in starts clean');
}
console.log('outage tests: passed');
