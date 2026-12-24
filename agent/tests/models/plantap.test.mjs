// The words of a tool call as the model writes them, off the library's streams. Run: npm test -- plantap
import assert from 'node:assert/strict';
import { StreamResult, providerRegistry } from '@kenkaiiii/gg-ai';
import { tapPlans } from '../../src/models/plantap.mjs';

const events = [{ type: 'text_delta', text: 'Okay.' }, ...['{"a"', ':1}'].map((argsJson) => ({ type: 'toolcall_delta', id: 'c1', name: 'act_in_app', argsJson })), { type: 'done', stopReason: 'tool_use' }];
const response = { message: { role: 'assistant', content: [] }, stopReason: 'tool_use', usage: {} };
const seen = [];
providerRegistry.register('fake', { stream: () => new StreamResult((async function* () { yield* events; return response; })()), embed: 1 });
let pieces = [];
tapPlans(providerRegistry, () => { const mine = []; seen.push(mine); return (...a) => { mine.push(a); pieces.push(a); }; });
const run = async (tools) => { const r = providerRegistry.get('fake').stream({ tools }); const out = []; for await (const e of r) out.push(e); return [out, await r.response]; };
const [out, res] = await run([{ name: 'act_in_app' }]);
assert.deepEqual(out, events, 'the reply itself is untouched'); assert.equal(res, response);
assert.deepEqual(pieces, [['c1', 'act_in_app', '{"a"'], ['c1', 'act_in_app', ':1}']]);
pieces = []; await run([{ name: 'other' }]); assert.deepEqual(pieces, [], 'a request that cannot act is not listened to'); assert.equal(seen.length, 1);
assert.equal(providerRegistry.get('fake').embed, 1, 'its other abilities stay');
await run([{ name: 'act_in_app' }]); assert.equal(seen.length, 2, 'each reply is watched by itself');
// Something wrong in the listener never breaks a reply.
tapPlans(providerRegistry, () => () => { throw new Error('x'); });
assert.deepEqual((await run([{ name: 'act_in_app' }]))[0], events);
console.log('plan tap tests: passed');
