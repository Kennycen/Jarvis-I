// When Jarvis may doubt that its last step worked (core/donecheck.mjs): what starts a doubt, what ends it, and what is
// said. Run: npm test -- donecheck
import assert from 'node:assert/strict';
import { DOUBT_LINE, DOUBT_ROW, STILL_NOTE, TWICE_NOTE, createDoubts, gateFinish } from '../../src/core/donecheck.mjs';

const click = (text) => [{ do: 'click_text', text }], type = (text) => [{ do: 'type', text }];
const logged = [], d = createDoubts({ log: (...a) => logged.push(a) });
assert.equal(d.acted({ steps: click('Next'), changed: true }), ''); assert.equal(d.open(), null);
assert.equal(d.acted({ steps: click('Next'), changed: false }), STILL_NOTE); assert.equal(d.open(), 'still');
assert.deepEqual(logged, [['doubt', { why: 'still' }]], 'only the reason, never words from the screen');
d.looked(); assert.equal(d.open(), null, 'the AI looked, so it knows');
d.acted({ steps: click('Next'), changed: false }); d.acted({ steps: click('Next'), changed: true });
assert.equal(d.open(), null, 'a later step worked');
for (const l of ['Copy link', 'Save', 'Play', 'Pause', 'Mute', 'Refresh']) assert.equal(d.acted({ steps: click(l), changed: false }), '', `"${l}" often shows nothing`);
assert.equal(d.acted({ steps: [{ do: 'click', id: 4, label: 'Save as draft' }, { do: 'wait', seconds: 1 }], changed: false }), '', 'the label counts too, and a wait after it does not');
assert.equal(d.acted({ steps: click('Playlists'), changed: false }), STILL_NOTE, 'whole words only');
assert.equal(d.acted({ steps: click('Next') }), '', 'not known is no doubt');
d.acted({ steps: type('Best, Sam') }); assert.equal(d.acted({ steps: type('Best, Sam') }), TWICE_NOTE); assert.equal(d.open(), 'twice');
d.start(); assert.equal(d.open(), null); assert.equal(d.acted({ steps: type('Best, Sam') }), '', 'a new request starts over');
d.looked(); assert.equal(d.acted({ steps: type('Best, Sam') }), '', 'it looked, and saw that the first one was not there');
d.start(); d.acted({ steps: type('Best, Sam') }); d.acted({ steps: click('Next') }); assert.equal(d.acted({ steps: type('Best, Sam') }), '', 'only the plan right before counts');
d.acted({ steps: type('ok') }); assert.equal(d.acted({ steps: type('ok') }), '', 'two letters are often typed again on purpose');
const fill = [{ do: 'fill', field: 'To', text: 'Best, Sam' }];
d.acted({ steps: fill }); assert.equal(d.acted({ steps: fill }), '', 'filling replaces what was there');
assert.equal(createDoubts().acted({ steps: [], changed: false }), '');
{ // A worker can't call it finished with a doubt open: refused once, then its row says so.
  const doubts = createDoubts(), gate = gateFinish(doubts);
  assert.equal(gate.refuse(), '');
  doubts.acted({ steps: click('Next'), changed: false });
  assert.match(gate.refuse(), /^Not finished yet: .*take_screenshot/); assert.equal(gate.refuse(), '', 'refused once, never stuck');
  assert.equal(gate.mark({ needs_you: null }).needs_you, DOUBT_ROW); assert.equal(gate.mark({ needs_you: 'Sign in' }).needs_you, 'Sign in');
  doubts.looked(); assert.equal(gate.mark({ needs_you: null }).needs_you, null);
  assert.ok(DOUBT_ROW.length <= 70); assert.equal(DOUBT_LINE, "I couldn't check that the last step worked.");
}
console.log('done check tests: passed');
