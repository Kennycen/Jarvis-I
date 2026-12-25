// A plan that stops halfway says which steps already ran, once. Run: npm test -- ranalready
import assert from 'node:assert/strict';
import { errorText } from '../../src/core/loopguard.mjs';
import { withRan } from '../../src/core/ranalready.mjs';

const err = (message, o) => Object.assign(new Error(message), o);
const e = withRan(err('Step 2: no visible text "+" in Calculator.', { done: ['clicked "2"'] }));
assert.equal(e.message, 'Step 2: no visible text "+" in Calculator. Steps that already ran: clicked "2". Don\'t repeat them; go on from there.');
assert.equal(withRan(e).message, e.message, 'once');
assert.deepEqual(e.done, ['clicked "2"'], 'the same error, with all it carried');
assert.equal(withRan(err('No end', { done: ['pressed tab', 'clicked "2"'] })).message, 'No end. Steps that already ran: pressed tab, clicked "2". Don\'t repeat them; go on from there.');
assert.equal(withRan(err('x', { done: [] })).message, 'x');
assert.equal(withRan(err('x', { done: ['waited', 'waited'] })).message, 'x', 'a wait is nothing to repeat');
assert.equal(withRan(new Error('x')).message, 'x'); assert.equal(withRan(null), null);
for (const said of ['Sam said no. Done before it: clicked "A".', 'The first step already ran in Mail, so don\'t repeat it: x.'])
  assert.equal(withRan(err(said, { done: ['clicked "A"'] })).message, said, 'already said');
// After a no it says what was done, and never "go on".
assert.equal(withRan(err('Sam said no, so I didn\'t click "Send".', { done: ['clicked "A"'], declined: true })).message, 'Sam said no, so I didn\'t click "Send". Done before it: clicked "A".');
// The log never gets the names of what was clicked or filled in.
for (const m of [withRan(err('Step 2: gone.', { done: ['set Secretword', 'clicked Secretword'] })).message, 'Sam said no. Done before it: set Secretword.'])
  assert.ok(!/secretword/i.test(errorText(m)), errorText(m));
console.log('ran already tests: passed');
