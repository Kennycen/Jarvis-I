// The AI is busy or doesn't answer (agentstream.mjs retryWatch): the library tries again by itself, up to ten times and
// without a word. Each try is told, and a task on the screen gives up in time. Run: npm test -- retrywatch
import assert from 'node:assert/strict';
import { retryWatch } from '../../src/core/agentstream.mjs';
import { limitFrom } from '../../src/core/limits.mjs';

const retry = (reason, delayMs, attempt = 1) => ({ type: 'retry', reason, delayMs, attempt });
{
  let t = 0; const told = [], w = retryWatch({ now: () => t, patience: { busy: 30_000, limit: 70_000 }, onRetry: (r) => told.push([r.reason, r.attempt]), onOver: () => told.push('over') });
  w.event({ type: 'text_delta' });
  t = 1000; w.event(retry('provider_error', 2000)); t = 3000; w.event(retry('provider_error', 4000, 2));
  t = 8000; w.event({ type: 'text_delta' }); w.event({ type: 'text_delta' });
  assert.deepEqual(told, [['provider_error', 1], ['provider_error', 2], 'over'], 'each try, and once when it goes on');
  // Counted from the last sign of life, with the wait that would come.
  t = 100_000; w.event({ type: 'tool_call_end' });
  t = 115_000; w.event(retry('overloaded', 8000));
  t = 124_000; assert.throws(() => w.event(retry('overloaded', 16_000)), (e) => limitFrom(e).kind === 'busy');
}
{ // A limit per minute is over within a minute, so that is worth waiting for.
  let t = 0; const w = retryWatch({ now: () => t, patience: { busy: 30_000, limit: 70_000 } });
  w.event(retry('rate_limit', 30_000)); t = 45_000; assert.throws(() => w.event(retry('rate_limit', 30_000)), (e) => limitFrom(e).kind === 'limit');
}
{ // Without patience set (the chat): only told.
  let t = 0; const w = retryWatch({ now: () => t }); t = 1e7; w.event(retry('stream_stall', 1000));
}
console.log('retry watch ok');
