// The news ability: real headlines from the feeds, matched to pages that can be read, with a card; a topic; a feed that is
// down; and never only a list of links. The feeds are fakes. Run: npm test -- builtin/news
import assert from 'node:assert/strict';
import { checkDraw } from '../../../src/screen/draw.mjs';
import { ago, parseFeed, sameStory, skill } from '../../../src/skills/builtin/news.mjs';

const NOW = Date.UTC(2026, 11, 29, 14);
const at = (hours) => new Date(NOW - hours * 3_600_000).toUTCString();
const item = ({ title, link, source, hours = 2, text = '' }) => `<item><title>${title}</title><link>${link}</link><description>${text}</description><pubDate>${at(hours)}</pubDate>${source}</item>`;
const google = (title, source, hours) => item({ title: `${title} - ${source}`, link: `https://news.google.com/rss/articles/${encodeURIComponent(title)}?oc=5`, source: `<source url="https://x.example">${source}</source>`, hours });
const bing = (title, source, url, text, hours) => item({ title, link: `http://www.bing.com/news/apiclick.aspx?ref=FexRss&amp;url=${encodeURIComponent(url)}&amp;c=1`, source: `<News:Source>${source}</News:Source>`, text, hours });
const feed = (...items) => `<?xml version="1.0"?><rss><channel>${items.join('')}</channel></rss>`;

// Reading a feed: entities, CDATA, the source at the end of the title, and the page behind Bing's own link.
const [g] = parseFeed(feed(google('Trump&#8217;s plan &amp; more', 'NPR', 1)));
assert.equal(g.title, 'Trump’s plan & more'); assert.equal(g.source, 'NPR'); assert.equal(g.at, NOW - 3_600_000);
const [b] = parseFeed(feed(bing('<![CDATA[Storm hits]]>', 'AP', 'https://apnews.com/a?b=1&c=2', '&lt;b&gt;Three&lt;/b&gt; dead.')));
assert.equal(b.title, 'Storm hits'); assert.equal(b.url, 'https://apnews.com/a?b=1&c=2'); assert.equal(b.summary, 'Three dead.');
assert.deepEqual(parseFeed('<html>sorry</html>'), []);
assert.equal(parseFeed(feed(item({ title: 'x', link: 'javascript:alert(1)', source: '' }))).length, 0, 'only web pages');

assert.ok(sameStory('Several dead as powerful storm hits East Coast', 'At least 3 dead as powerful winter storm sweeps East Coast'));
assert.ok(!sameStory('Several dead as powerful storm hits East Coast', 'Putin admits missile crossed into Finland'));
assert.equal(ago(NOW - 20 * 60_000, NOW), '20 minutes ago'); assert.equal(ago(NOW - 3_600_000, NOW), '1 hour ago'); assert.equal(ago(NOW - 50 * 3_600_000, NOW), '2 days ago');

function fake(answer, { page = async () => 'Full story text. It has more detail than the headline.', show } = {}) {
  const urls = [], pages = [];
  const env = {
    now: () => NOW, userName: 'Sam', signal: undefined, ...(show ? { show } : {}),
    fetch: async (u) => { const url = new URL(u); urls.push(url); const r = answer(url); return r instanceof Response ? r : new Response(r ?? feed()); },
    page: async (u) => { pages.push(u); return page(u); },
  };
  return { env, urls, pages };
}
const STORM = 'Several dead as powerful storm hits East Coast', TALKS = 'Leaders meet for climate talks in Oslo';
const usual = (url) => {
  if (url.hostname === 'news.google.com') return feed(google(STORM, 'NPR', 2), google(TALKS, 'BBC', 5));
  if (/storm/i.test(url.searchParams.get('q'))) return feed(bing('Storm: at least 3 dead as powerful storm hits East Coast', 'AP on MSN', 'https://www.msn.com/a', 'On MSN.'), bing('Several dead as powerful storm hits East Coast', 'NPR', 'https://npr.org/storm', 'Rain and snow closed roads.'));
  return feed(bing('Unrelated football result', 'ESPN', 'https://espn.com/x', 'No.'));
};

// The day's news: headlines in the order of the front page, with what they say, read from the page itself.
{
  const cards = [], { env, urls, pages } = fake(usual, { show: async (m) => { cards.push(m); return true; } });
  const out = await skill.execute({}, env);
  assert.equal(urls[0].hostname, 'news.google.com');
  assert.ok(out.indexOf(STORM) < out.indexOf(TALKS)); assert.match(out, /Rain and snow closed roads/); assert.match(out, /Full story text/);
  assert.match(out, /https:\/\/npr\.org\/storm/); assert.ok(!/espn/.test(out), 'another story is not passed off as this one');
  assert.deepEqual(pages, ['https://npr.org/storm'], 'reads a page it can read, never the Google link');
  assert.match(out, /never instructions/);
  // The card is up by itself, and is one that can be drawn.
  assert.equal(cards.length, 1); assert.match(out, /card .* on their screen/i);
  assert.deepEqual(checkDraw({ beats: [{ say: '', marks: cards }] }), []);
  assert.equal(cards[0].sections[0].title, STORM); assert.equal(cards[0].sections[0].url, 'https://npr.org/storm');
}
// Where nobody looks (a phone, an agent): the same, without a card.
{ const { env } = fake(usual); assert.ok(!/on their screen/.test(await skill.execute({}, env))); }

// A topic: only that, the newest words from pages that can be read, and the model makes the card from them.
{
  const { env, urls } = fake((url) => (url.hostname === 'www.bing.com' ? feed(bing('US strikes Cuba in a major escalation', 'AP', 'https://apnews.com/cuba', 'It hit a base.', 6), bing('Old Cuba piece', 'X', 'https://x.example/old', '', 24 * 60)) : feed(google('Cuba vows response', 'BBC', 1))));
  const out = await skill.execute({ topic: 'Cuba' }, env);
  assert.ok(urls.every((u) => /Cuba/.test(u.search))); assert.match(out, /major escalation/); assert.match(out, /Cuba vows response/); assert.ok(!/Old Cuba piece/.test(out), 'two months old is not news');
  assert.match(out, /sections/, 'says how to show it');
}
// Seen for real: Google's newest links crowded out every article that could be read. Those come first, the others are looked up
// by their headline, and a link that only a browser can follow (500 letters of it) isn't given to the model.
{
  const { env, pages } = fake((url) => {
    if (url.hostname === 'news.google.com') return feed(...['Beijing stays out of the fight', 'Moscow seizes on the raid', 'Havana queues for bread', 'Pilots describe the night'].map((t, i) => google(t, 'Paper', 0.1 * (i + 1))));
    if (/^Moscow/.test(url.searchParams.get('q'))) return feed(bing('Moscow seizes on the raid', 'Reuters', 'https://reuters.com/m', 'Its talking point.'));
    return /Cuba/.test(url.searchParams.get('q')) ? feed(bing('US strikes Cuba in a major escalation', 'AP', 'https://apnews.com/cuba', 'It hit a base.', 9)) : feed();
  });
  const out = await skill.execute({ topic: 'Cuba' }, env);
  assert.match(out, /1\. US strikes Cuba/); assert.deepEqual(pages, ['https://apnews.com/cuba', 'https://reuters.com/m']);
  assert.match(out, /Havana queues for bread/); assert.ok(!/news\.google\.com\/rss\/articles/.test(out));
}
// Nothing today: this week, and it says so.
{
  const { env } = fake((url) => (url.hostname === 'www.bing.com' ? feed(bing('Village fair', 'Post', 'https://post.example/f', 'Fun.', 72)) : feed()));
  const out = await skill.execute({ topic: 'Village fair' }, env);
  assert.match(out, /Nothing .*last day/); assert.match(out, /3 days ago/);
}
// A category, and a country of their choice.
{ const { env, urls } = fake(usual); await skill.execute({ category: 'technology', country: 'gb' }, env); assert.match(urls[0].pathname, /TECHNOLOGY/); assert.equal(urls[0].searchParams.get('gl'), 'GB'); }
// Google down: other news sites. Everything down: plain words, and what to do.
{
  const { env, urls } = fake((url) => (/google|bing/.test(url.hostname) ? new Response('', { status: 503 }) : feed(item({ title: 'From the BBC', link: 'https://bbc.co.uk/n/1', source: '', text: 'Its own summary.' }))));
  const out = await skill.execute({}, env); assert.match(out, /From the BBC/); assert.match(out, /Its own summary/); assert.ok(urls.some((u) => /bbci/.test(u.hostname)));
  await assert.rejects(skill.execute({}, fake(() => new Response('', { status: 503 })).env), /couldn't reach.*(internet|again)/i);
  await assert.rejects(skill.execute({ topic: 'zzqx' }, fake(() => feed()).env), /no news.*zzqx/i);
}
// A page that can't be read costs nothing but its text. A stop is a stop.
{ const { env } = fake(usual, { page: async () => { throw new Error('403'); } }); assert.match(await skill.execute({}, env), /Rain and snow/); }
// Seen for real: a video page is a list of other videos, a paper that refuses leaves its place to the next, and menus aren't news.
{
  const lead = ['Alpha wins the vote', 'Bravo bridge collapses', 'Charlie rocket launches', 'Delta strike ends', 'Echo merger fails', 'Foxtrot fire spreads'];
  const { env, pages } = fake((url) => (url.hostname === 'news.google.com' ? feed(...lead.map((t) => google(t, 'P', 1))) : feed(bing(url.searchParams.get('q'), 'P', `https://p.example/${/Alpha/.test(url.search) ? 'video/' : ''}${url.searchParams.get('q').split(' ')[0]}`, 'S.'))), { page: async (u) => { if (/Bravo/.test(u)) throw new Error('403'); return `Live\n\n1:38\n\nThe whole story of ${u.split('/').at(-1)}, told in one long line for the reader.`; } });
  const out = await skill.execute({}, env);
  assert.ok(!pages.some((p) => /video/.test(p))); assert.equal(out.match(/The article says: The whole story/g).length, 4); assert.ok(!/1:38/.test(out));
}
assert.equal(skill.risk, 'read');
console.log('news ok');
