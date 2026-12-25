// Reading the first step of a plan while the model is still writing it. Run: npm test -- earlystep
import assert from 'node:assert/strict';
import { createPlanReader, mayStartEarly, sameStep, watchReply } from '../../src/core/earlystep.mjs';

/** Feeds a plan a few letters at a time; what came out, and how much had been written by then. */
const read = (json, size = 3) => {
  const r = createPlanReader();
  for (let i = 0; i < json.length; i += size) { const got = r.push(json.slice(i, i + size)); if (got) return { ...got, at: Math.min(json.length, i + size) }; }
  return null;
};
const plan = (o) => JSON.stringify(o);

{ // The first step is known once the second has begun.
  const json = plan({ target: 'Mail', steps: [{ do: 'click_text', text: 'New "big" {message}' }, { do: 'fill', field: 'To', text: 'Sam' }] });
  for (const size of [1, 3, 10]) assert.deepEqual({ ...read(json, size), at: 0 }, { target: 'Mail', step: { do: 'click_text', text: 'New "big" {message}' }, at: 0 }, `${size} at a time`);
  assert.ok(read(json, 1).at < json.length - 20, 'well before the end');
  assert.equal(read(json, 1000), null, 'written in one go: nothing to gain');
}
{ // Only once.
  const r = createPlanReader(), json = plan({ target: 'Mail', steps: [{ do: 'click_text', text: 'A' }, { do: 'click_text', text: 'B' }] });
  assert.ok(r.push(json.slice(0, -2))); assert.equal(r.push(json.slice(-2)), null);
}
for (const [why, o] of [
  ['a single step: the whole plan is there by then', { target: 'Mail', steps: [{ do: 'click_text', text: 'A' }] }],
  ['a wait for words after it', { target: 'Mail', steps: [{ do: 'click_text', text: 'A' }, { do: 'wait_for', text: 'B' }] }],
  ['a wait after it ends early only in one run', { target: 'Mail', steps: [{ do: 'click_text', text: 'A' }, { do: 'wait', seconds: 2 }] }],
  ['a look after it', { target: 'Mail', steps: [{ do: 'click_text', text: 'A' }, { do: 'take_screenshot' }] }],
  ['no app named yet', { steps: [{ do: 'click_text', text: 'A' }, { do: 'click_text', text: 'B' }], target: 'Mail' }],
  ['not a plan', { target: 'Mail', other: [{ do: 'click_text', text: 'A' }, { do: 'click_text', text: 'B' }] }],
]) assert.equal(read(plan(o)), null, why);
assert.equal(read('{"target":"Mail","steps":[{"do":"click_text",}, {"do":"fill"'), null, 'broken writing');
assert.equal(read('nonsense'), null);

// What may start early: a click on words and filling a named field. Anything else waits for the whole plan.
const may = (step, target = 'Mail') => mayStartEarly({ target, step });
assert.ok(may({ do: 'click_text', text: 'Compose' }) && may({ do: 'fill', field: 'Subject', text: 'Hi' }) && may({ do: 'click_text', text: 'Details', near: 'Sam' }));
for (const step of [{ do: 'key', key: 'return' }, { do: 'type', text: 'hi' }, { do: 'click', id: 4 }, { do: 'click_at', x: 1, y: 2 }, { do: 'fill', id: 3, text: 'x' }, { do: 'fill', field: '3', text: 'x' }, { do: 'fill', field: '', text: 'x' },
  { do: 'choose', field: 'Size', option: 'L' }, { do: 'scroll' }, { do: 'click_text', text: ' ' }, { do: 'click_text' }, { do: 'click_text', text: 'Notes', how: 'double' }, { do: 'click_text', text: 'Notes', how: 'right' }]) assert.ok(!may(step), JSON.stringify(step));
// A click that could delete, send, pay, quit… is asked about, so it's never started early; nor are secrets.
for (const text of ['Reply', 'Send', 'Delete account', 'Buy now', 'Bhej do', 'Log out']) assert.ok(!may({ do: 'click_text', text }), text);
for (const field of ['Password', 'CVV', 'Card number']) assert.ok(!may({ do: 'fill', field, text: '1' }), field);
assert.ok(!may({ do: 'fill', field: 'Message', text: 'one\ntwo' }), 'a line break can send');
// The address bar: act_in_app opens the address itself.
assert.ok(!may({ do: 'click_text', text: 'Address and search bar' }, 'Safari'));

assert.ok(sameStep({ do: 'fill', field: 'To', text: 'Sam' }, { text: 'Sam', do: 'fill', field: 'To' }));
assert.ok(!sameStep({ do: 'click_text', text: 'A' }, { do: 'click_text', text: 'B' }) && !sameStep({ do: 'click_text', text: 'A' }, undefined));
// Only the first tool call of a reply: anything before it in that reply hasn't run yet.
{
  const json = plan({ target: 'Mail', steps: [{ do: 'click_text', text: 'A' }, { do: 'click_text', text: 'B' }] });
  const feed = (...calls) => { const got = [], piece = watchReply((g) => got.push(g)); for (const [id, name] of calls) for (const c of json) piece(id, name, c); return got; };
  assert.deepEqual(feed(['1', 'act_in_app']), [{ target: 'Mail', step: { do: 'click_text', text: 'A' } }]);
  assert.deepEqual(feed(['1', 'open'], ['2', 'act_in_app']), []);
  assert.equal(feed(['1', 'act_in_app'], ['2', 'act_in_app']).length, 1);
}
console.log('early step tests: passed');
