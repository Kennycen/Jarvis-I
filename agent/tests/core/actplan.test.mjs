// An act_in_app plan that stops halfway: the helper says what it needs, the user is asked, and only the rest is sent.
// With a scripted helper. Run: npm test -- actplan
import assert from 'node:assert/strict';
import { SAME_CLICKS, cutRepeats, dryRunText, riskQuestion, runPlan } from '../../src/core/actplan.mjs';

const stop = (o) => Object.assign(new Error(o.error ?? 'stopped'), o);
// answers: what the helper does with each plan it gets (an error to throw, or a result).
function helper(...answers) {
  const got = [];
  return { got, send: async (plan) => { got.push(structuredClone(plan)); const a = answers.shift(); if (a instanceof Error) throw a; return a; } };
}
const win = { id: 1, app: 'Mail' };
const steps = [{ do: 'fill', field: 'To', text: 'a' }, { do: 'click_at', x: 1, y: 2 }, { do: 'key', key: 'return' }];
const no = async () => { throw new Error('asked for nothing'); };

{ // Nothing in the way: one plan, with the mode in it.
  const h = helper({ window: win, done: ['a', 'b', 'c'] });
  const r = await runPlan({ steps, app: 'Mail' }, { send: h.send, mode: () => 'background', askDrive: no, askRisk: no });
  assert.deepEqual(r.done, ['a', 'b', 'c']);
  assert.deepEqual(h.got, [{ steps, app: 'Mail', mode: 'background' }]);
}
{ // Needs the pointer: asked once, then the rest goes with it borrowed, for as long as this plan runs.
  const h = helper(stop({ needs: 'drive', at: 1, done: ['filled'] }), stop({ needs: 'yes', kind: 'send', label: 'Message', at: 1, done: ['clicked'] }), { window: win, done: ['pressed'] });
  let drives = 0; const risks = [];
  const r = await runPlan({ steps, window: 4 }, { send: h.send, mode: () => 'background', askDrive: async () => { drives++; return true; }, askRisk: async (q) => { risks.push(q); return true; } });
  assert.deepEqual(r.done, ['filled', 'clicked', 'pressed'], 'what was done, in all');
  assert.equal(drives, 1);
  assert.deepEqual(risks.map((q) => [q.kind, q.label, q.step.key]), [['send', 'Message', 'return']]);
  assert.deepEqual(h.got[1], { steps: steps.slice(1), window: 4, mode: 'background', borrow: true });
  assert.deepEqual(h.got[2], { steps: [{ do: 'key', key: 'return', said: [{ kind: 'send', label: 'Message' }] }], window: 4, mode: 'background', borrow: true });
}
{ // The first step ran while the plan was still being written (earlystep.mjs): only the rest goes, counted from the start.
  const o = { mode: () => 'background', askDrive: async () => true, askRisk: no, start: { from: 1, done: ['clicked'] } };
  const h = helper({ window: win, done: ['a', 'b'] });
  assert.deepEqual((await runPlan({ steps: steps.slice(1), window: 1 }, { ...o, send: h.send })).done, ['clicked', 'a', 'b']);
  const h2 = helper(stop({ error: 'Step 1: no field called "To"', done: [] }));
  await assert.rejects(runPlan({ steps: steps.slice(1) }, { ...o, send: h2.send }), (e) => /^Step 2: /.test(e.message) && e.done.join() === 'clicked' && !e.partial);
}
{ // A click where they point, which needed a yes first: it goes where they pointed, not where they pressed Allow.
  const h = helper(stop({ needs: 'drive', at: 0, done: [], spot: [40, 50] }), { window: win, done: ['right-clicked'] });
  await runPlan({ steps: [{ do: 'click_at', pointer: true, how: 'right' }], quick: true }, { send: h.send, mode: () => 'background', askDrive: async () => true, askRisk: no });
  assert.deepEqual(h.got[1].steps, [{ do: 'click_at', how: 'right', x: 40, y: 50, global: true }]);
}
{ // A no: nothing more is sent, and the error says what was done and what wasn't.
  const h = helper(stop({ needs: 'drive', at: 1, done: ['filled'] }));
  await assert.rejects(runPlan({ steps }, { send: h.send, mode: () => 'background', askDrive: async () => false, askRisk: no, userName: 'Ken' }),
    (e) => /Ken said no/.test(e.message) && /Done before it: filled/.test(e.message) && e.partial === true);
  assert.equal(h.got.length, 1);
  const h2 = helper(stop({ needs: 'yes', kind: 'delete', label: 'Delete', at: 0, done: [] }));
  await assert.rejects(runPlan({ steps }, { send: h2.send, mode: () => 'drive', askDrive: no, askRisk: async () => false }), (e) => /said no/.test(e.message) && !e.partial);
}
{ // A confirmed control is named, so the helper can tell when the page changed while they made up their mind.
  const h = helper(stop({ needs: 'yes', kind: 'delete', label: 'Delete draft', at: 0, done: [] }), { window: win, done: ['clicked'] });
  await runPlan({ steps: [{ do: 'click', id: 7 }] }, { send: h.send, mode: () => 'background', askDrive: no, askRisk: async () => true });
  assert.deepEqual(h.got[1].steps, [{ do: 'click', id: 7, said: [{ kind: 'delete', label: 'Delete draft' }] }]);
}
{ // Another error after carrying on: the step number is the one in the whole plan.
  const h = helper(stop({ needs: 'drive', at: 2, done: ['a', 'b'] }), new Error('Step 1: no visible text "x" in Mail.'));
  await assert.rejects(runPlan({ steps }, { send: h.send, mode: () => 'background', askDrive: async () => true, askRisk: no }), (e) => /^Step 3: no visible/.test(e.message) && e.partial === true && e.done.length === 2);
}
{ // The mode changed while it waited for an answer: the rest goes in the new one, and the helper refuses it there.
  let mode = 'background';
  const h = helper(stop({ needs: 'drive', at: 1, done: ['a'] }), new Error('Guide mode is on'));
  await assert.rejects(runPlan({ steps }, { send: h.send, mode: () => mode, askDrive: async () => { mode = 'guide'; return true; }, askRisk: no }), /Guide mode/);
  assert.equal(h.got[1].mode, 'guide');
}
{ // One step can need two yeses (the button that opens a list, and what is picked in it): both are asked, both go along.
  const h = helper(stop({ needs: 'yes', kind: 'send', label: 'Send options', at: 0, done: [] }), stop({ needs: 'yes', kind: 'delete', label: 'Delete everything', at: 0, done: [] }), { window: win, done: ['chose'] });
  const asked = [];
  await runPlan({ steps: [{ do: 'choose', field: 'Send options', option: 'Delete' }] }, { send: h.send, mode: () => 'background', askDrive: no, askRisk: async (q) => { asked.push(q.label); return true; } });
  assert.deepEqual(asked, ['Send options', 'Delete everything']);
  assert.deepEqual(h.got[2].steps[0].said, [{ kind: 'send', label: 'Send options' }, { kind: 'delete', label: 'Delete everything' }]);
}
{ // The mode became Dry run while it waited: what the helper only looked at is never reported as done.
  const h = helper(stop({ needs: 'drive', at: 1, done: ['typed text'] }), { dry: true, window: win, plan: [] });
  await assert.rejects(runPlan({ steps }, { send: h.send, mode: () => 'dry-run', askDrive: async () => true, askRisk: no }), (e) => /Dry run now/.test(e.message) && e.partial === true && e.done.length === 1);
}
{ // A helper that keeps asking about the same step is not asked for ever.
  const again = () => stop({ needs: 'yes', kind: 'send', label: '', at: 0, done: [] });
  const h = helper(again(), again(), again(), again());
  await assert.rejects(runPlan({ steps }, { send: h.send, mode: () => 'background', askDrive: no, askRisk: async () => true }), /stopped/);
  assert.equal(h.got.length, 2);
}
{ // Stopped by the user while the question was up: not a "no" from them, just over.
  const ctl = new AbortController();
  const h = helper(stop({ needs: 'drive', at: 0, done: [] }));
  await assert.rejects(runPlan({ steps }, { send: h.send, mode: () => 'background', signal: ctl.signal, askDrive: async () => { ctl.abort(); return false; }, askRisk: no }), /Stopped/);
}
// A small model can write one line over and over (Freefall #3019: 60 clicks on one spot in one reply).
const send = { do: 'click_text', text: 'Send' }, asksSend = (at, where = { app: 'Mail' }, done = []) => stop({ needs: 'yes', kind: 'send', label: 'Send', where, at, done });
const sending = (h, o = {}) => ({ send: h.send, mode: () => 'background', askDrive: no, ...o });
{ // Send written twice in a row is pressed once, however wide the yes was; nothing after it runs, and nobody is asked again.
  const h = helper(asksSend(0), asksSend(1, { app: 'Mail' }, ['clicked "Send"']));
  let asked = 0;
  await assert.rejects(runPlan({ steps: [send, { do: 'click_text', text: ' send ' }, { do: 'key', key: 'return' }] }, sending(h, { askRisk: async () => { asked++; return true; } })),
    (e) => /^"Send" was clicked once, not twice\./.test(e.message) && e.partial === true && !e.declined && e.done.join() === 'clicked "Send"');
  assert.equal(asked, 1); assert.equal(h.got.length, 2, 'the copy never went back to the helper with a yes');
}
{ // Delete, then Delete in the dialog that asks "are you sure": the same word, another button. Both are asked as before.
  const del = { do: 'click_text', text: 'Delete' }, at = (n, near) => stop({ needs: 'yes', kind: 'delete', label: 'Delete', where: { app: 'Notes', ...(near ? { near } : {}) }, at: n, done: [] });
  const h = helper(at(0), at(1, 'Delete this note?'), { window: win, done: ['a', 'b'] });
  let asked = 0;
  await runPlan({ steps: [del, del] }, sending(h, { askRisk: async () => { asked++; return true; } }));
  assert.equal(asked, 2);
}
{ // The same button for another item (near), or again after another step, isn't a copy.
  for (const steps of [[{ ...send, near: 'Ana' }, { ...send, near: 'Ben' }], [send, { do: 'wait', seconds: 1 }, send]]) {
    const h = helper(asksSend(0), asksSend(steps.length - 1), { window: win, done: ['a'] });
    await runPlan({ steps }, sending(h, { askRisk: async () => true }));
    assert.equal(h.got.length, 3);
  }
}
{ // Clicks that risk nothing may repeat (a plus button), but not without end.
  const plus = { do: 'click_at', x: 57, y: 222 }, few = [...Array(SAME_CLICKS).fill(plus), { do: 'key', key: 'return' }];
  assert.deepEqual(cutRepeats(few), { steps: few, note: '' });
  const r = cutRepeats([send, ...Array(39).fill(plus)]);
  assert.equal(r.steps.length, 1 + SAME_CLICKS); assert.match(r.note, /did not run/);
  const open = { do: 'click_text', text: 'Open' };
  assert.equal(cutRepeats([...Array(SAME_CLICKS).fill(open), { ...open, how: 'double' }]).note, '', 'a double click is another click');
  const other = [...Array(9).fill({ do: 'key', key: 'down' }), ...Array(9).fill({ do: 'scroll' }), ...Array(9).fill(0).map((_, i) => ({ do: 'click', id: i }))];
  assert.equal(cutRepeats(other).steps.length, 27, 'keys, scrolls and other places are left alone');
}
// The questions say what would happen, where.
assert.match(riskQuestion({ kind: 'delete', label: 'Delete post', app: 'Safari', step: { do: 'click_text' } }), /^Click "Delete post" in Safari\?/);
assert.match(riskQuestion({ kind: 'send', label: 'Message #general', app: 'Slack', step: { do: 'key', key: 'return' } }), /^Send this message in Slack\?/);
assert.match(riskQuestion({ kind: 'delete', label: 'the selected item', app: 'Finder', step: { do: 'key', key: 'cmd+delete' } }), /^Delete the selected item in Finder\?/);
assert.match(riskQuestion({ kind: 'pay', label: 'Pay now', app: 'Safari', step: { do: 'key', key: 'return' } }), /^Press "Pay now" in Safari\?/);
assert.equal(riskQuestion({ kind: 'share my contacts', label: 'Share my contacts', app: 'Safari', step: { do: 'click_text' } }), 'Click "Share my contacts" in Safari? It would hand over personal data.');
assert.match(riskQuestion({ kind: 'password', label: 'Password', app: 'Safari', step: { do: 'fill', text: 'hunter2' } }), /^Type a password in Safari\?/);
assert.ok(!riskQuestion({ kind: 'password', label: '', app: 'front', step: { do: 'fill', text: 'hunter2' } }).includes('hunter2'));
assert.match(riskQuestion({ kind: 'send', label: 'Reply', app: '', step: { do: 'type' } }), /^Send this message\?/);
for (const step of [{ do: 'key', key: 'cmd+q' }, { do: 'key', key: 'alt+f4' }]) assert.match(riskQuestion({ kind: 'quit', label: 'Message', app: 'Notes', step }), /^Quit Notes\? Anything you haven't saved there could be lost\.$/);
assert.match(riskQuestion({ kind: 'quit', label: '', app: 'front', step: { do: 'key', key: 'cmd+q' } }), /^Quit the app in front\?/);
assert.match(riskQuestion({ kind: 'close', label: '', app: 'Safari', step: { do: 'key', key: 'cmd+w' } }), /^Close the window or tab in Safari\? Anything/);
const card = riskQuestion({ kind: 'card', label: 'CVV', app: 'Safari', step: { do: 'fill', field: 'CVV', text: '123' } });
assert.match(card, /^Type card, bank or security code details in Safari\? It goes in "CVV"\.$/); assert.ok(!card.includes('123'));
{ // A no to a card number says what wasn't typed.
  const h = helper(stop({ needs: 'yes', kind: 'card', label: 'CVV', at: 0, done: [] }));
  await assert.rejects(runPlan({ steps }, { send: h.send, mode: () => 'background', askDrive: no, askRisk: async () => false }), (e) => /didn't type in "CVV"/.test(e.message) && e.declined === true);
}

// A dry run in words: every step, what it would ask first, and what it couldn't place yet.
const text = dryRunText({ window: { app: 'Mail' }, plan: [
  { i: 0, do: 'fill', label: 'To', bounds: [1, 2, 3, 4] }, { i: 1, do: 'click_text', label: 'Send', bounds: [1, 2, 3, 4], asks: true }, { i: 2, do: 'click_text', label: 'Done', later: true }, { i: 3, do: 'click', label: 'Nope', missing: true }, { i: 4, do: 'key', label: 'return' }, { i: 5, do: 'wait', label: '' }, { i: 6, do: 'wait_for', label: '' }] });
assert.match(text, /Nothing was clicked or typed/);
assert.match(text, /1\. fill "To"/); assert.match(text, /2\. click "Send" \(would ask first\)/); assert.match(text, /3\. click "Done" \(shows up after an earlier step\)/); assert.match(text, /4\. click "Nope" \(not found/); assert.match(text, /5\. press return/);
assert.ok(!/[67]\./.test(text), 'waits are left out');
{ // Double and right clicks: what a dry run and the question for a file that may be a program say.
  const said = dryRunText({ window: { app: 'Finder' }, plan: [{ i: 0, do: 'click_text', label: 'Setup', how: 'double', bounds: [1, 2, 3, 4] }, { i: 1, do: 'click_text', label: 'Setup', how: 'right', bounds: [1, 2, 3, 4] }, { i: 2, do: 'click_at', label: '', how: 'right', bounds: [1, 2, 3, 4] }] });
  assert.match(said, /1\. double-click "Setup"/); assert.match(said, /2\. right-click "Setup"/); assert.match(said, /3\. right-click the marked spot/);
  assert.equal(riskQuestion({ kind: 'run', label: 'Setup', app: 'Finder', step: { do: 'click_text', text: 'Setup', how: 'double' } }), 'Open "Setup" in Finder? I can\'t tell whether it\'s a program.');
  assert.equal(riskQuestion({ kind: 'run', label: 'Setup', app: 'Finder', step: { do: 'click_text', text: 'Setup', how: 'right' } }), 'Open the menu of "Setup" in Finder? I can\'t tell whether it\'s a program, and its menu can start it.');
}
{ // Dragging.
  const q = (more) => riskQuestion({ kind: 'delete', label: 'Trash', app: 'Mail', step: { do: 'drag', text: 'Invoice' }, ...more });
  assert.equal(q(), 'Drop "Invoice" on "Trash" in Mail? That deletes it.');
  assert.equal(q({ step: { do: 'drag', x: 1, y: 2 } }), 'Drop it on "Trash" in Mail? That deletes it.');
  assert.equal(q({ kind: 'send', label: 'Send to all' }), 'Drop "Invoice" on "Send to all" in Mail? It could delete, pay, send or sign out.');
  assert.match(dryRunText({ window: { app: 'Mail' }, plan: [{ i: 0, do: 'drag', label: 'Invoice', bounds: [1, 2, 3, 4], to: { label: 'Done', bounds: [5, 6, 7, 8] } }] }), /1\. drag "Invoice" to "Done"/);
  const card = (to) => ({ do: 'drag', text: 'Card', to: { text: to } });
  assert.equal(cutRepeats([...Array(SAME_CLICKS).fill(card('A')), card('B')]).note, '', 'another place to drop is another drag');
  assert.match(cutRepeats(Array(9).fill(card('A'))).note, /9 times/);
}
console.log('act plan tests: passed');
