// The search of the user's own AI (a Gemini or OpenAI key), for when the free engines don't answer. The services are fakes.
// Run: npm test -- aisearch
import assert from 'node:assert/strict';
import { createOwnSearch } from '../../src/web/aisearch.mjs';

const req = { query: 'heat pump cost', maxResults: 5, includeDomains: [], excludeDomains: [], signal: new AbortController().signal };
const GEMINI = { steps: [{ type: 'google_search_call' }, { type: 'model_output', content: [{ type: 'text', text: 'About 8,000 euros.', annotations: [{ type: 'url_citation', url: 'https://a.example/1', title: 'a.example' }, { type: 'url_citation', url: 'https://a.example/1', title: 'a.example' }, { type: 'url_citation', url: 'javascript:x', title: 'bad' }] }] }] };
const OPENAI = { output: [{ type: 'web_search_call' }, { type: 'message', content: [{ type: 'output_text', text: 'It costs 8,000.', annotations: [{ type: 'url_citation', url: 'https://b.example/2', title: 'B' }] }] }] };

// Gemini: Google Search, nothing kept there.
{
  const sent = [], own = createOwnSearch({ genai: async (key) => ({ interactions: { create: async (b) => { sent.push([key, b]); return GEMINI; } } }) });
  assert.deepEqual(await own({ provider: 'gemini', key: 'k' }, req), { by: 'Google', rows: [{ title: 'a.example', url: 'https://a.example/1', snippet: '' }], summary: 'About 8,000 euros.' });
  assert.equal(sent[0][0], 'k'); assert.deepEqual(sent[0][1].tools, [{ type: 'google_search' }]); assert.equal(sent[0][1].store, false); assert.match(sent[0][1].input, /heat pump cost/);
}
// OpenAI: its web search, with the websites asked for.
{
  const sent = [], own = createOwnSearch({ fetchImpl: async (u, o) => { sent.push([String(u), o]); return new Response(JSON.stringify(OPENAI)); } });
  const r = await own({ provider: 'openai', key: 'sk' }, { ...req, includeDomains: ['b.example'], timeRange: 'month' });
  assert.deepEqual(r.rows, [{ title: 'B', url: 'https://b.example/2', snippet: '' }]); assert.equal(r.by, 'OpenAI');
  const b = JSON.parse(sent[0][1].body); assert.equal(sent[0][0], 'https://api.openai.com/v1/responses'); assert.equal(b.tools[0].type, 'web_search'); assert.deepEqual(b.tools[0].filters, { allowed_domains: ['b.example'] }); assert.equal(b.store, false); assert.match(b.input, /month/);
  assert.equal(sent[0][1].headers.authorization, 'Bearer sk');
}
// A free Gemini key can't search: it is asked once, then not again for an hour. A new key is tried at once.
{
  let n = 0, at = 0; const own = createOwnSearch({ now: () => at, genai: async () => ({ interactions: { create: async () => { n++; throw Object.assign(new Error('RESOURCE_EXHAUSTED'), { status: 429 }); } } }) });
  assert.equal(await own({ provider: 'gemini', key: 'free' }, req), null); assert.equal(await own({ provider: 'gemini', key: 'free' }, req), null); assert.equal(n, 1);
  await own({ provider: 'gemini', key: 'other' }, req); assert.equal(n, 2); at = 61 * 60_000; await own({ provider: 'gemini', key: 'free' }, req); assert.equal(n, 3);
}
// The service being down for a moment doesn't switch it off.
{ let n = 0; const own = createOwnSearch({ fetchImpl: async () => { n++; return new Response('x', { status: 503 }); } }); for (let i = 0; i < 2; i++) assert.equal(await own({ provider: 'openai', key: 'k' }, req), null); assert.equal(n, 2); }
// Nothing found, another AI, or no key: null, and nothing is sent.
{ const own = createOwnSearch({ fetchImpl: async () => new Response('{"output":[]}') }); assert.equal(await own({ provider: 'openai', key: 'k' }, req), null); }
for (const route of [null, {}, { provider: 'xai', key: 'k' }, { provider: 'openai', key: '' }]) assert.equal(await createOwnSearch({ fetchImpl: async () => { throw new Error('sent'); } })(route, req), null);
console.log('own search ok');
