// web_search as the model and the abilities get it: always text, the user's own Gemini key only when the free engines fail, and
// Claude's search failing doesn't end the search. The network is a fake. Run: npm test -- web/wired
import assert from 'node:assert/strict';
import { createTools } from '../../src/core/tools.mjs';

const noop = () => {}, real = globalThis.fetch;
const make = (sideSearch, log = noop) => createTools({ allowActions: () => false, ui: noop, ask: async () => null, openUrl: noop, onCommitments: noop, showList: noop, fmtWhen: String, commitmentsText: () => '', userName: 'Sam', sideSearch, log }).tools.find((t) => t.name === 'web_search');
const ctx = () => ({ toolCallId: 't', signal: new AbortController().signal });
const PAGE = '<html><body><div class="result"><h2><a class="result__a" href="https://a.example/pump">Heat pump cost guide</a></h2><a class="result__snippet">Prices.</a></div></body></html>';
const FEED = '<rss><item><title>Heat pump cost falls</title><link>https://n.example/1</link><description>x</description></item></rss>';
try {
  const asked = [], logged = [];
  let engines = true;
  globalThis.fetch = async (u) => { const h = new URL(String(u?.url ?? u)).hostname; asked.push(h); if (/\/news\/search/.test(String(u))) return new Response(FEED); return engines ? new Response(PAGE, { headers: { 'content-type': 'text/html' } }) : new Response('captcha', { status: 429 }); };
  const out = await make(async () => null, (k, d) => logged.push([k, d])).execute({ query: 'heat pump cost' }, ctx());
  assert.equal(typeof out, 'string'); assert.match(out, /https:\/\/a\.example\/pump/); assert.ok(asked.every((h) => /duckduckgo/.test(h)));
  assert.equal(logged[0][0], 'web_search_by'); assert.ok(!JSON.stringify(logged).includes('pump'), 'the log never says what was looked for');
  // Every engine refuses, and the sign-in can't be read: news still comes back, as text.
  engines = false;
  const rest = await make(async () => { throw new Error('locked'); }).execute({ query: 'heat pump cost today' }, ctx());
  assert.equal(typeof rest, 'string'); assert.match(rest, /https:\/\/n\.example\/1/);
  // Claude's search breaks: the free ways are tried.
  engines = true;
  assert.match(await make(async () => ({ cc: { executable: '/nowhere/claude' } })).execute({ query: 'heat pump cost guide' }, ctx()), /a\.example\/pump/);
} finally { globalThis.fetch = real; }
console.log('web search wired ok');
process.exit(0);
