// The accuracy script's counting (bench/accuracy.mjs). Run: npm test -- accuracy
import assert from 'node:assert/strict';
import { count } from '../../bench/accuracy.mjs';

const line = (kind, o) => `2026-12-25T10:00:00.000Z ${kind} ${JSON.stringify(o)}`;
const act = (ok, reason) => line('tool_outcome', { name: 'act_in_app', ok, ...(reason ? { reason } : {}) });
const log = [line('request', { turn: 1 }), act(true), act(false, 'no_visible_text'), act(true),
  line('request', { turn: 2 }), act(false, 'declined'), line('tool_error', { result: 'Error: No such tool available: open' }),
  line('request', { turn: 3 }), act(false, 'not_typed'), 'x tool_outcome {broken', line('tool_outcome', { name: 'open', ok: false, reason: 'error' })].join('\n');
assert.deepEqual(count(log), { tried: 5, failed: 2, onPurpose: 1, reasons: { no_visible_text: 1, not_typed: 1 }, requests: 3, again: 1, noTool: 1 });
assert.deepEqual(count(''), { tried: 0, failed: 0, onPurpose: 0, reasons: {}, requests: 0, again: 0, noTool: 0 });
// Two failures and two more tries in one request are one request that needed another try.
assert.equal(count([line('request', {}), act(false, 'error'), act(false, 'error'), act(true)].join('\n')).again, 1);
// The practice test's own clicks don't count: they aren't what anyone asked for.
assert.equal(count(line('tool_outcome', { id: 'practice:1', name: 'act_in_app', ok: false, reason: 'error' })).tried, 0);
console.log('accuracy tests: passed');
