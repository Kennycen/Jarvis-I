// @ts-check
// Web search that needs no account. The free engines often refuse a program, or don't answer at all, so:
// 1. they are asked one after the other without waiting for a dead one, and a dead one is left alone for a while;
// 2. Bing's answers are checked: it often gives a program pages about one word of the search (Miami Heat for "heat pump cost");
// 3. when none has anything, the user's own AI searches (aisearch.mjs), and last come news and Wikipedia, which always answer.
// The engines themselves are GG Coder's (@kenkaiiii/ggcoder/web): its tool is run for one engine at a time.
import { createWebSearchTool } from '@kenkaiiii/ggcoder/web';
import { parseFeed } from '../skills/builtin/news.mjs';
import { parseResults } from '../skills/builtin/research.mjs';

/** @typedef {{ title: string, url: string, snippet: string }} Row
 *  @typedef {{ query: string, max_results?: number, include_domains?: string[], exclude_domains?: string[], time_range?: 'day' | 'week' | 'month' | 'year' }} Args
 *  @typedef {{ query: string, maxResults: number, includeDomains: string[], excludeDomains: string[], timeRange?: string, signal: AbortSignal }} Request
 *  @typedef {{ by: string, rows: Row[], summary: string }} Own */

const ENGINES = [
  { name: 'DuckDuckGo', hosts: ['html.duckduckgo.com', 'lite.duckduckgo.com'] },
  { name: 'Brave', hosts: ['search.brave.com'] },
  { name: 'Bing', hosts: ['www.bing.com'], strict: true },
];
const STAGGER = 1200, DEADLINE = 4000, REST = 10 * 60_000, MOST = 20 - ENGINES.length;
const SMALL = new Set('the and for with from that this are was were who what when where why how which does did has have can you your its not best vs versus about'.split(' '));

const wordsOf = (/** @type {string} */ s) => [...new Set((s.toLowerCase().normalize('NFKC').match(/[\p{L}\p{N}]+/gu) ?? []).filter((w) => (w.length > 2 || /\d/.test(w)) && !SMALL.has(w)))];
/** Whether a text is about a search: two of its words are there, or the only one. @param {string} query @param {string} text */
export function fits(query, text) {
  if (/[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Thai}]/u.test(query)) return true; // no spaces between words there
  // A year is on every page of that year, so it says nothing.
  const all = wordsOf(query), some = all.filter((w) => !/^(?:19|20)\d\d$/.test(w)), want = some.length ? some : all, has = text.toLowerCase().normalize('NFKC');
  // "reviews" also finds "review": the end of a longer word doesn't count.
  return want.filter((w) => has.includes(w.length > 5 ? w.slice(0, -2) : w)).length >= Math.min(2, want.length);
}
const about = (/** @type {string} */ query, /** @type {Row[]} */ rows) => rows.filter((r) => fits(query, `${r.title} ${r.snippet}`));
/** @param {string} query @param {Row[]} rows @param {string} from @param {string} [summary] */
const written = (query, rows, from, summary = '') => [`Web search results for: "${query}"\n`, ...rows.map((r, i) => `${i + 1}. [${r.title}](${r.url})\n${r.snippet ? `   ${r.snippet}\n` : ''}`), ...(summary ? [`Summary of the results:\n${summary}\n`] : []), `(${rows.length} results from ${from})`].join('\n');

/** fn, with at most n running at once; the others wait their turn. @template {any[]} A @template R @param {number} n @param {(...args: A) => Promise<R>} fn @returns {(...args: A) => Promise<R>} */
export function atMost(n, fn) {
  let open = 0;
  /** @type {(() => void)[]} */
  const waiting = [];
  return async (...args) => {
    if (open >= n) await new Promise((r) => { waiting.push(() => r(null)); }); else open++;
    try { return await fn(...args); } finally { const next = waiting.shift(); if (next) next(); else open--; }
  };
}

/** own: the search of the user's own AI, null when it can't. log: which one answered, never what was asked.
 *  @param {{ own?: (req: Request) => Promise<Own | null>, fetchImpl?: (url: string, init?: RequestInit) => Promise<Response>, engineTool?: (policy: any) => any,
 *    log?: (kind: string, data: Record<string, any>) => void, now?: () => number, stagger?: number, deadline?: number }} [o] */
export function createSearch({ own = async () => null, fetchImpl = fetch, engineTool = (policy) => createWebSearchTool(policy), log = () => {}, now = Date.now, stagger = STAGGER, deadline = DEADLINE } = {}) {
  const list = ENGINES.map((e, i) => ({ ...e, i, tool: engineTool(() => ({ mode: 'allowlist', allow: e.hosts })) }));
  /** @type {Map<string, number>} */
  const resting = new Map();

  /** What the engines find, from the first that has something; null when none does. @param {Args} args @param {AbortSignal} signal @returns {Promise<{ rows: Row[], from: string } | null>} */
  function engines(args, signal) {
    const ready = list.filter((e) => (resting.get(e.name) ?? 0) <= now()), max = Math.min(args.max_results ?? 5, MOST), over = new AbortController();
    /** @param {typeof list[number]} e */
    const ask = async (e) => {
      const late = new AbortController(), clock = setTimeout(() => late.abort(), deadline);
      try {
        // A number of results of its own for each: GG Coder gives two equal searches one answer, whoever they were for.
        const rows = parseResults(String(await e.tool.execute({ ...args, max_results: max + e.i }, { signal: AbortSignal.any([signal, over.signal, late.signal]), toolCallId: `search-${e.name}` })));
        return (e.strict ? about(args.query, rows) : rows).slice(0, max);
      } catch { if (late.signal.aborted && !over.signal.aborted && !signal.aborted) resting.set(e.name, now() + REST); return []; } finally { clearTimeout(clock); }
    };
    return new Promise((resolve) => {
      let next = 0, open = 0, done = false;
      /** @type {ReturnType<typeof setTimeout> | undefined} */
      let timer;
      const finish = (/** @type {{ rows: Row[], from: string } | null} */ v) => { if (done) return; done = true; clearTimeout(timer); over.abort(); resolve(v); };
      const start = () => {
        clearTimeout(timer);
        if (done) return;
        if (signal.aborted) { finish(null); return; }
        const e = ready[next++];
        if (!e) { if (!open) finish(null); return; }
        open++;
        timer = setTimeout(start, stagger);
        ask(e).then((rows) => { open--; if (rows.length) finish({ rows, from: e.name }); else start(); });
      };
      start();
    });
  }

  /** @param {string} url @param {AbortSignal} signal */
  const get = (url, signal) => fetchImpl(url, { headers: { 'user-agent': 'Mozilla/5.0' }, signal: AbortSignal.any([signal, AbortSignal.timeout(8000)]) }).then((r) => (r.ok ? r.text() : ''), () => '');
  /** News and Wikipedia, for when nothing else answers. @param {Args} args @param {AbortSignal} signal @returns {Promise<Row[]>} */
  async function articles({ query, max_results: max = 5, exclude_domains: not = [], time_range: time }, signal) {
    const [feed, wiki] = await Promise.all([
      get(`https://www.bing.com/news/search?${new URLSearchParams({ q: query, format: 'rss' })}`, signal),
      time ? '' : get(`https://en.wikipedia.org/w/api.php?${new URLSearchParams({ action: 'query', list: 'search', format: 'json', srlimit: '5', srsearch: query })}`, signal),
    ]);
    const days = { day: 1, week: 7, month: 31, year: 366 }[time ?? 'year'] * 86_400_000;
    const news = parseFeed(feed).filter((s) => !time || (s.at && now() - s.at < days)).map((s) => ({ title: s.title, url: s.url, snippet: s.summary }));
    /** @type {any} */
    let found = {};
    try { found = JSON.parse(wiki || '{}'); } catch {}
    const plain = (/** @type {unknown} */ s) => String(s ?? '').replace(/<[^>]*>/g, '').replace(/&quot;/g, '"').replace(/&#0?39;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim();
    const pages = (Array.isArray(found?.query?.search) ? found.query.search : []).map((/** @type {any} */ p) => ({ title: plain(p?.title), url: `https://en.wikipedia.org/wiki/${encodeURIComponent(String(p?.title).replace(/ /g, '_'))}`, snippet: plain(p?.snippet) }));
    const known = about(query, pages).slice(0, 3), left = Math.max(1, max - known.length);
    return [...about(query, news).slice(0, left), ...known].filter((r) => !not.some((d) => new URL(r.url).hostname.endsWith(d.replace(/^\*?\./, '')))).slice(0, max);
  }

  const said = (/** @type {string} */ by, /** @type {number} */ from, /** @type {number} */ n) => log('web_search_by', { by, ms: now() - from, results: n });
  return {
    /** The free engines only: their results, or '' when none has any. @param {Args} args @param {{ signal: AbortSignal }} ctx */
    async quick(args, { signal }) {
      const from = now(), r = await engines(args, signal);
      signal.throwIfAborted();
      said(r?.from ?? 'none', from, r?.rows.length ?? 0);
      return r ? written(args.query, r.rows, r.from) : '';
    },
    /** Every way there is, and words that say so when nothing was found. @param {Args} args @param {{ signal: AbortSignal }} ctx */
    async full(args, { signal }) {
      const from = now(), r = await engines(args, signal);
      signal.throwIfAborted();
      if (r) { said(r.from, from, r.rows.length); return written(args.query, r.rows, r.from); }
      const mine = await own({ query: args.query, maxResults: args.max_results ?? 5, includeDomains: args.include_domains ?? [], excludeDomains: args.exclude_domains ?? [], ...(args.time_range ? { timeRange: args.time_range } : {}), signal }).catch(() => null);
      signal.throwIfAborted();
      if (mine?.rows.length) { said(mine.by, from, mine.rows.length); return written(args.query, mine.rows, mine.by, mine.summary); }
      const rows = args.include_domains?.length ? [] : await articles(args, signal);
      signal.throwIfAborted();
      said(rows.length ? 'articles' : 'none', from, rows.length);
      if (!rows.length) return `No search results found for: "${args.query}". The free search engines didn't answer or had nothing. Try other words once; if that fails too, say that searching doesn't work right now.`;
      return written(args.query, rows, "news and Wikipedia only: the search engines didn't answer, so better pages may be missing. Say so if it matters");
    },
  };
}
