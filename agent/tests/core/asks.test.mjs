// The questions (asks.mjs): the countdown ends in no, a late yes does nothing, and stopping answers no. Run: npm test
import assert from 'node:assert/strict';
import { createAsks } from '../../src/core/asks.mjs';

const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const yesNo = { placeholder: 'Delete it?', choices: ['Allow', "Don't allow"] };
const make = (o = {}) => { const shown = []; return { shown, asks: createAsks({ place: () => (m) => shown.push(m), seconds: 0.08, ...o }) }; };

{ // Answered in time.
  const { asks, shown } = make();
  const p = asks.ask(yesNo);
  assert.deepEqual(shown, [{ kind: 'ask', id: 'a1', ...yesNo, seconds: 0.08 }]);
  asks.answer('a1', 'yes');
  assert.equal(await p, 'yes');
  await wait(120);
  assert.equal(shown.length, 1, 'the timer is gone with it');
}
{ // Not answered: no, and the prompt goes. A yes that comes after that changes nothing.
  const { asks, shown } = make();
  assert.equal(await asks.ask(yesNo), null);
  assert.deepEqual(shown.at(-1), { kind: 'cancel_ask', id: 'a1' });
  asks.answer('a1', 'yes');
  assert.equal(asks.size, 0);
}
{ // Words to type (a key, a name) don't count down, and neither does a yes/no in the setup guide.
  for (const [opts, o] of [[{ placeholder: 'Paste your key' }, {}], [yesNo, { timed: () => false }]]) {
    const { asks, shown } = make(o);
    const p = asks.ask(opts);
    await wait(120);
    assert.equal(asks.size, 1); assert.ok(!('seconds' in shown[0]));
    asks.cancelAll(); assert.equal(await p, null);
  }
}
{ // Stopped: every question is answered no and taken away from where it was shown.
  const a = [], b = []; let to = a;
  const asks = createAsks({ place: () => { const at = to; return (m) => at.push(m); } });
  const all = [asks.ask(yesNo)]; to = b; all.push(asks.ask(yesNo));
  asks.cancelAll();
  assert.deepEqual(await Promise.all(all), [null, null]);
  assert.equal(a.at(-1).kind, 'cancel_ask'); assert.equal(b.at(-1).kind, 'cancel_ask');
}
{ // The turn was stopped before or while asking.
  const { asks, shown } = make({ seconds: 5 }), c = new AbortController();
  const p = asks.ask(yesNo, c.signal); c.abort();
  assert.equal(await p, null); assert.equal(shown.at(-1).kind, 'cancel_ask');
  assert.equal(await asks.ask(yesNo, c.signal), null); assert.equal(shown.length, 2, 'never shown');
}
console.log('asks tests: passed');
