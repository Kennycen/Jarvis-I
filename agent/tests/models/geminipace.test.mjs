// Gemini's limit per minute (geminipace.mjs): the free tier runs into it in the middle of a task, and it's over within
// a minute. The library took Google's words for "out of money" and gave up. With the real library and a stand-in
// server that answers as Google does. Run: npm test -- geminipace
import assert from 'node:assert/strict';
import http from 'node:http';
import { providerRegistry } from '@kenkaiiii/gg-ai';
import { Agent } from '@kenkaiiii/gg-agent';
import { limitFrom } from '../../src/core/limits.mjs';
import { TIGHT_TOKENS, createPace, paceGemini, perMinute } from '../../src/models/geminipace.mjs';

const refusal = (id) => JSON.stringify({ error: { code: 429, status: 'RESOURCE_EXHAUSTED',
  message: 'You exceeded your current quota, please check your plan and billing details. \n* Quota exceeded for metric: generativelanguage.googleapis.com/generate_content_free_tier_input_token_count, limit: 250000, model: gemini-3.1-flash-lite\nPlease retry in 403.481237ms.',
  details: [{ '@type': 'type.googleapis.com/google.rpc.QuotaFailure', violations: [{ quotaId: id }] }, { '@type': 'type.googleapis.com/google.rpc.RetryInfo', retryDelay: '1s' }] } }, null, 2);
const MINUTE = 'GenerateContentInputTokensPerModelPerMinute-FreeTier', DAY = 'GenerateRequestsPerDayPerProjectPerModel-FreeTier';

let refuse = [], asked = 0;
const server = http.createServer((req, res) => {
  req.resume(); req.on('end', () => {
    asked++;
    const id = refuse.shift();
    if (id) { res.writeHead(429, { 'content-type': 'application/json' }); return res.end(refusal(id)); }
    res.writeHead(200, { 'content-type': 'text/event-stream' });
    res.end(`data: ${JSON.stringify({ candidates: [{ content: { role: 'model', parts: [{ text: 'Sent it.' }] }, finishReason: 'STOP' }], usageMetadata: { promptTokenCount: 5, candidatesTokenCount: 2 } })}\n\n`);
  });
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const budgets = [], pace = createPace();
paceGemini(providerRegistry, () => pace.hit());
async function ask() {
  const agent = new Agent({ provider: 'gemini', model: 'gemini-3.1-flash-lite', apiKey: 'test', baseUrl: `http://127.0.0.1:${server.address().port}`, system: 'x', tools: [],
    transformContext: (m) => { budgets.push(pace.budget(120_000)); return m; } });
  let text = '', retries = 0, error = null;
  const s = agent.prompt('hi'); const it = s[Symbol.asyncIterator](); s.then(undefined, () => {});
  try { for (let n = await it.next(); !n.done; n = await it.next()) { const e = n.value; if (e.type === 'text_delta') text += e.text; if (e.type === 'retry') retries++; if (e.type === 'error') error = e.error; } } catch (e) { error = e; }
  return { text, retries, error };
}

try {
  refuse = [MINUTE];
  const one = await ask();
  assert.equal(one.error, null, String(one.error)); assert.equal(one.text, 'Sent it.', 'it waits and carries on'); assert.equal(one.retries, 1);
  assert.deepEqual(budgets, [120_000, TIGHT_TOKENS], 'and sends less from then on, already in the same request');

  // Used up for the day: waiting doesn't help, so they're told at once.
  asked = 0; refuse = [DAY, DAY];
  const two = await ask();
  assert.ok(two.error); assert.equal(asked, 1); assert.match(two.error.message, /PerDay/);
  asked = 0; refuse = [MINUTE, DAY];
  assert.ok((await ask()).error, 'both: the day counts'); assert.equal(asked, 2);
} finally { server.close(); server.closeAllConnections?.(); }

assert.equal(perMinute({ statusCode: 429, message: refusal(MINUTE) }), true);
assert.equal(perMinute({ statusCode: 429, message: refusal(MINUTE) + refusal(DAY) }), false);
assert.equal(perMinute({ statusCode: 400, message: refusal(MINUTE) }), false); assert.equal(perMinute(null), false);
{ // Still refused after all tries: a limit for a moment, not "out of credit".
  const e = Object.assign(new Error(refusal(MINUTE)), { statusCode: 429 });
  const reg = { list: () => ['gemini'], get: () => ({ stream: () => ({ async* [Symbol.asyncIterator]() { throw e; } }) }), register: (_n, x) => { reg.get = () => x; } };
  paceGemini(reg, () => {});
  await assert.rejects(async () => { for await (const _ of reg.get('gemini').stream({})); });
  assert.equal(limitFrom(e).kind, 'limit');
}
{ let t = 0; const p = createPace({ now: () => t }); assert.equal(p.budget(12_000), 12_000); p.hit(); assert.equal(p.budget(12_000), 12_000); assert.equal(p.budget(90_000), TIGHT_TOKENS); t = 11 * 60_000; assert.equal(p.budget(90_000), 90_000, 'forgotten after a while'); }
console.log('gemini pace ok');
