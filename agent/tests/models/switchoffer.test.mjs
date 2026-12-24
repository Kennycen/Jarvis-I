// After connecting a second AI: whether to ask which one answers from now on, and the words. Nothing switches by itself.
// Run: npm test -- switchoffer
import assert from 'node:assert/strict';
import { switchOffer } from '../../src/models/switchoffer.mjs';

const now = { provider: 'gemini', name: 'Gemini' }, added = { provider: 'anthropic', name: 'Claude', model: 'claude-x' };

{ // Another AI still answers: ask, and say who answers today.
  const o = switchOffer({ now, added });
  assert.deepEqual(o, { provider: 'anthropic', model: 'claude-x', text: 'Claude is connected, but Gemini still answers you. Use Claude from now on?', yes: 'Use Claude', no: 'Keep Gemini' });
  assert.match(switchOffer({ now, added, calls: true }).text, /Gemini still answers what you type\. Use Claude for that from now on\?/, 'with Live calls, only typed chats are asked about');
}
{ // Nothing to ask.
  assert.equal(switchOffer({ now: { provider: 'anthropic', name: 'Claude' }, added }), null, 'it already answers');
  assert.equal(switchOffer({ now: null, added }), null, 'no other AI');
  assert.equal(switchOffer({ now, added: { ...added, model: undefined } }), null, 'no model of it can run');
  assert.equal(switchOffer({ now, added, already: true }), null, 'it was connected before: only its key or sign-in is new');
  assert.equal(switchOffer({ now, added, forCalls: true }), null, 'a key added for calls is not about who answers');
}
console.log('switchoffer tests: passed');
