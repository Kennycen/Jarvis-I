// The order AI services are listed and tried in. Run: npm test
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { firstService, modelList, providerOrder } from '../../src/models/pickorder.mjs';

const order = providerOrder(['anthropic', 'xai', 'gemini', 'openai', 'xai']);
assert.deepEqual(order, ['gemini', 'anthropic', 'openai', 'xai', 'local'], 'Gemini, the two sign-ins, the rest, then this computer; no repeats');
assert.deepEqual(providerOrder([]), ['gemini', 'anthropic', 'openai', 'local']);

// When the model in use can't run any more, its own service comes first: nobody is moved to another company's AI while
// theirs still works. Gemini first is only for someone with nothing chosen, or whose service is gone.
const can = (...ids) => (p) => ids.includes(p);
assert.equal(firstService('anthropic', order, can('gemini', 'anthropic')), 'anthropic', 'a retired Claude model: another Claude model');
assert.equal(firstService('openai', order, can('gemini', 'anthropic', 'openai')), 'openai');
assert.equal(firstService('anthropic', order, can('xai', 'gemini')), 'gemini', 'signed out of it: Gemini first');
assert.equal(firstService(undefined, order, can('gemini', 'anthropic')), 'gemini');
assert.equal(firstService('anthropic', order, can()), undefined);

// The automatic first pick follows it, and only runs when the model in use can't.
const side = fs.readFileSync(new URL('../../src/sidekick.mjs', import.meta.url), 'utf8');
const ensure = side.slice(side.indexOf('function ensureModel()'), side.indexOf('function ensureModel()') + 900);
assert.match(ensure, /if \(config\.provider && getModel\(config\.model\) && canRun\(config\.provider, config\.model\)\) return true;/, 'a model that works is never replaced');
assert.match(ensure, /firstService\(config\.provider, MENU_PROVIDERS, \(x\) => runnable\(x\)\.length > 0\)/);
// The smallest Gemini stood first in the list, was picked, and did tasks it is too weak for: the usual one first, and small ones say so.
assert.deepEqual(modelList([{ id: 'g-1-flash-lite', name: 'G 1 Flash Lite' }, { id: 'g-4', name: 'G 4' }, { id: 'g-3-flash', name: 'G 3 Flash' }], 'g-3-flash').map(({ id, name }) => [id, name]),
  [['g-3-flash', 'G 3 Flash'], ['g-4', 'G 4'], ['g-1-flash-lite', 'G 1 Flash Lite (small: talk only)']]);
assert.deepEqual(modelList([{ id: 'a', name: 'A' }], undefined), [{ id: 'a', name: 'A' }]);
assert.match(side, /models: on \? modelList\(runnable\(p\), FAST\[p\]\)\.map\(/);
console.log('pick order tests: passed');
