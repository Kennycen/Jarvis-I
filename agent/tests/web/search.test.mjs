// Web search without a paid service: the free engines side by side, a dead one left alone, Bing's junk thrown out, then the
// user's own AI, then news and Wikipedia. Engines and services are fakes. Run: npm test -- web/search
import assert from 'node:assert/strict';
import { parseResults } from '../../src/skills/builtin/research.mjs';
import { atMost, createSearch, fits } from '../../src/web/search.mjs';

const found = (...rows) => `Web search results for: "x"\n\n${rows.map(([t, u, s], i) => `${i + 1}. [${t}](${u})\n   ${s}\n`).join('\n')}\n(${rows.length} results from X)`;
const NONE = 'No search results found for: "x". All search engines were unavailable or returned no results.';
const PUMP = found(['What a heat pump costs', 'https://a.example/pump', 'Prices in 2026.']);
const HEAT = found(['Heat (1995 film)', 'https://film.example/heat', 'A crime film.'], ['Miami Heat scores', 'https://nba.example/heat', 'Live.']);
const hang = (signal) => new Promise((_, no) => { signal.addEventListener('abort', () => no(signal.reason), { once: true }); });

/** engines: host → what it answers (text, or a function of the signal). */
function make(engines, { own = async () => null, feed = '', wiki = '{}', at = { now: 0 } } = {}) {
  const asked = [], fetched = [];
  const search = createSearch({
    engineTool: (policy) => ({ execute: async (args, ctx) => { const host = policy().allow[0]; asked.push([host, args]); const a = engines[host] ?? NONE; return typeof a === 'function' ? a(ctx.signal) : a; } }),
    fetchImpl: async (u) => { fetched.push(String(u)); return new Response(/wikipedia/.test(String(u)) ? wiki : feed); },
    own, now: () => at.now, stagger: 15, deadline: 60,
  });
  return { search, asked, fetched, at };
}
const DDG = 'html.duckduckgo.com', BRAVE = 'search.brave.com', BING = 'www.bing.com';
const args = { query: 'heat pump cost Netherlands' };
const signal = new AbortController().signal;

// What a result is about: two words shared with the search, or the one there is.
assert.ok(fits('heat pump cost', 'What a heat pump costs')); assert.ok(!fits('heat pump cost', 'Miami Heat scores'));
assert.ok(fits('who is the CEO of ASML', 'ASML names a new CEO')); assert.ok(!fits('who is the CEO of ASML', 'adstage documentation'));
// Seen for real: the year in "heat pump cost Netherlands 2026" and in "Dec 23, 2026" made a page about basketball fit.
assert.ok(!fits('heat pump cost Netherlands 2026', 'Miami Heat scores and the 2026-27 season')); assert.ok(fits('2026', 'What happens in 2026'));
assert.ok(fits('ASML', 'ASML Holding')); assert.ok(fits('Notion reviews', 'Notion review: is it any good?'));
assert.ok(fits('暖房 費用', 'anything'), "a language without spaces between words isn't judged");

// The first engine that answers wins, and the others aren't asked.
{ const m = make({ [DDG]: PUMP }); const out = await m.search.quick(args, { signal }); assert.equal(parseResults(out)[0].url, 'https://a.example/pump'); assert.match(out, /DuckDuckGo/); assert.deepEqual(m.asked.map((a) => a[0]), [DDG]); }
// One that hangs doesn't hold up the rest, and is left alone for a while once it ran out of time.
{
  const m = make({ [DDG]: hang, [BRAVE]: hang, [BING]: NONE });
  assert.equal(await m.search.quick(args, { signal }), '');
  assert.deepEqual(m.asked.map((a) => a[0]), [DDG, BRAVE, BING]);
  m.asked.length = 0; await m.search.quick(args, { signal }); assert.deepEqual(m.asked.map((a) => a[0]), [BING], 'the two dead ones rest');
  m.at.now += 11 * 60_000; m.asked.length = 0; await m.search.quick(args, { signal }); assert.equal(m.asked.length, 3, 'and get another chance');
}
{ const m = make({ [DDG]: hang, [BRAVE]: PUMP }); const t = Date.now(); assert.match(await m.search.quick(args, { signal }), /Brave/); assert.ok(Date.now() - t < 55, 'no waiting for the dead one'); }
// Each engine is asked under a number of its own: GG Coder's tool answers two equal searches with one request.
{ const m = make({}); await m.search.quick({ ...args, max_results: 20 }, { signal }); const n = m.asked.map((a) => a[1].max_results); assert.equal(new Set(n).size, 3); assert.ok(Math.max(...n) <= 20); }
// Seen for real: Bing answers a program with results about one word. Those are no results.
{ const m = make({ [BING]: HEAT }); assert.equal(await m.search.quick(args, { signal }), ''); }
{ const m = make({ [BING]: found(['Heat (1995 film)', 'https://film.example/heat', 'x'], ['Heat pump prices', 'https://b.example/p', 'x']) }); assert.deepEqual(parseResults(await m.search.quick(args, { signal })).map((r) => r.url), ['https://b.example/p']); }

// No engine: the user's own AI, with its short summary.
{
  const got = [], m = make({ [BING]: HEAT }, { own: async (req) => { got.push(req); return { by: 'Google', rows: [{ title: 'Pump guide', url: 'https://c.example/g', snippet: '' }], summary: 'About 8,000 euros.' }; } });
  const out = await m.search.full({ ...args, include_domains: ['c.example'] }, { signal });
  assert.equal(parseResults(out)[0].url, 'https://c.example/g'); assert.match(out, /About 8,000 euros/); assert.match(out, /from Google/);
  assert.equal(got[0].query, args.query); assert.deepEqual(got[0].includeDomains, ['c.example']); assert.equal(m.fetched.length, 0);
}
// That fails too: news and Wikipedia, said to be only that.
const FEED = '<rss><item><title>Heat pump cost falls</title><link>https://n.example/1</link><description>In the Netherlands.</description><pubDate>Tue, 29 Dec 2026 10:00:00 GMT</pubDate></item><item><title>Celebrity gossip</title><link>https://n.example/2</link><description>x</description></item></rss>';
const WIKI = JSON.stringify({ query: { search: [{ title: 'Heat pump', snippet: 'A <span>heat pump</span> &amp; its cost' }, { title: 'Glass', snippet: 'form' }] } });
{
  const m = make({}, { own: async () => { throw new Error('no'); }, feed: FEED, wiki: WIKI });
  const out = await m.search.full(args, { signal });
  assert.deepEqual(parseResults(out).map((r) => r.url), ['https://n.example/1', 'https://en.wikipedia.org/wiki/Heat_pump']);
  assert.match(out, /didn't answer/); assert.match(out, /A heat pump & its cost/);
}
// Only from certain websites: news and Wikipedia are no help, so they aren't asked.
{ const m = make({}, { feed: FEED, wiki: WIKI }); const out = await m.search.full({ ...args, include_domains: ['youtube.com'] }, { signal }); assert.deepEqual(parseResults(out), []); assert.match(out, /No search results/); assert.equal(m.fetched.length, 0); }
// Stopped by the user: it stops.
{ const c = new AbortController(), m = make({ [DDG]: hang, [BRAVE]: hang, [BING]: hang }); setTimeout(() => c.abort(), 5); await assert.rejects(m.search.full(args, { signal: c.signal })); assert.equal(m.fetched.length, 0); }

// Three at a time, however many are asked for.
{
  let open = 0, most = 0; const slow = atMost(3, async (n) => { open++; most = Math.max(most, open); await new Promise((r) => { setTimeout(r, 5); }); open--; if (n === 2) throw new Error('x'); return n; });
  const all = await Promise.allSettled([0, 1, 2, 3, 4, 5, 6].map((n) => slow(n)));
  assert.equal(most, 3); assert.deepEqual(all.map((a) => a.status === 'fulfilled'), [true, true, false, true, true, true, true]);
}
console.log('web search ok');
