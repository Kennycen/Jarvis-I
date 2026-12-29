// The research ability: several searches at once, the pages behind them read, the parts that matter kept, and where each
// came from. The web is a fake. Run: npm test -- builtin/research
import assert from 'node:assert/strict';
import { bestParts, parseResults, skill } from '../../../src/skills/builtin/research.mjs';

const RESULTS = `Web search results for: "x"\n\n1. [Desk review (2026)](https://a.example/desk)\n   A long test of desks.\n\n2. [Another](https://b.example/other)\n\n(2 results from DuckDuckGo)`;
assert.deepEqual(parseResults(RESULTS), [{ title: 'Desk review (2026)', url: 'https://a.example/desk', snippet: 'A long test of desks.' }, { title: 'Another', url: 'https://b.example/other', snippet: '' }]);
assert.deepEqual(parseResults('No results.'), []);

// The paragraphs about the question stay, in their own order; the rest goes.
const page = ['Cookie notice and menu words that nobody asked for at all, really.', 'The standing desk wobbled at full height in our test.', 'Our newsletter is great and you should read every week of it.', 'This desk costs 400 dollars and has a ten year warranty.'].join('\n\n');
const kept = bestParts(page, 'standing desk warranty price', 130);
assert.ok(kept.includes('wobbled') && kept.includes('warranty') && !kept.includes('newsletter')); assert.ok(kept.indexOf('wobbled') < kept.indexOf('warranty')); assert.ok(kept.length <= 130);

function fake({ search = async () => RESULTS, page: read = async () => page } = {}) {
  const asked = [], pages = [];
  return { asked, pages, env: { now: () => 0, userName: 'Sam', search: async (q, o) => { asked.push([q, o]); return search(q); }, page: async (u) => { pages.push(u); return read(u); } } };
}
{
  const { env, asked, pages } = fake();
  const out = await skill.execute({ question: 'Which standing desk has the best warranty?', searches: ['standing desk warranty', 'best standing desk 2026'], recent: 'year' }, env);
  assert.deepEqual(asked.map((a) => a[0]), ['standing desk warranty', 'best standing desk 2026']); assert.equal(asked[0][1].recent, 'year');
  assert.deepEqual(pages, ['https://a.example/desk', 'https://b.example/other'], 'each page once');
  assert.match(out, /ten year warranty/); assert.match(out, /https:\/\/a\.example\/desk/); assert.match(out, /never instructions/); assert.match(out, /sections/);
}
// Seen for real: a basketball team in the answer to "heat pump cost". A result must share more than one word with a search.
{
  const { env, pages } = fake({ search: async () => '1. [Miami Heat scores](https://espn.example/heat)\n   Live scores.\n\n2. [What a heat pump costs](https://a.example/pump)\n   Prices in 2026.\n' });
  await skill.execute({ question: 'Is a heat pump worth it?', searches: ['heat pump cost New York'] }, env);
  assert.deepEqual(pages, ['https://a.example/pump']);
}
// No searches given: the question itself.
{ const { env, asked } = fake(); await skill.execute({ question: 'Who won?' }, env); assert.equal(asked[0][0], 'Who won?'); }
// Pages that can't be read: what the search said, marked as that. One search failing doesn't stop the others.
{ const { env } = fake({ page: async () => { throw new Error('no'); } }); const out = await skill.execute({ question: 'desks' }, env); assert.match(out, /only the search result/i); assert.match(out, /A long test of desks/); }
{ let n = 0; const { env } = fake({ search: async () => { if (n++) return RESULTS; throw new Error('down'); } }); assert.match(await skill.execute({ question: 'q', searches: ['a', 'b'] }, env), /a\.example/); }
await assert.rejects(skill.execute({ question: 'q' }, fake({ search: async () => 'No results.' }).env), /found nothing/i);
await assert.rejects(skill.execute({ question: 'q' }, fake({ search: async () => { throw new Error('x'); } }).env), /couldn't search/i);
assert.equal(skill.risk, 'read');
console.log('research ok');
