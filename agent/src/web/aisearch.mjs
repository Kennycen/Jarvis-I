// @ts-check
// The web search of the user's own AI, for when the free engines don't answer: Google Search with a Gemini key, OpenAI's web search with
// an OpenAI key. (Claude's is GG Coder's, sideSearchFor in tools.mjs.) It costs about a cent, on the key they gave for their chat.
// A free Gemini key can't do it: Google refuses, and it isn't asked again for an hour. A ChatGPT sign-in has no way to ask for it.
// Docs: ai.google.dev/gemini-api/docs/google-search and OpenAI's web search guide.
import { OPENAI_API } from '../voice/realtime.mjs';

/** @typedef {{ provider?: string, key?: string } | null} Route */
const GEMINI_MODEL = 'gemini-3.5-flash-lite', OPENAI_MODEL = 'gpt-6-luna';
const REST = 3_600_000, LONGEST = 25_000;
const defaultGenai = async (/** @type {string} */ apiKey) => { const { GoogleGenAI } = await import('@google/genai'); return new GoogleGenAI({ apiKey }); };

/** The words and the pages they rest on, out of parts of an answer. @param {any[]} parts @param {number} max */
function read(parts, max) {
  const rows = new Map();
  for (const a of parts.flatMap((p) => (Array.isArray(p?.annotations) ? p.annotations : []))) {
    if (a?.type === 'url_citation' && /^https?:\/\//.test(String(a.url)) && !rows.has(a.url)) rows.set(a.url, { title: String(a.title || a.url).replace(/[\s[\]]+/g, ' ').trim(), url: String(a.url), snippet: '' });
  }
  return { rows: [...rows.values()].slice(0, max), summary: parts.map((p) => String(p?.text ?? '')).join('').trim().slice(0, 2000) };
}

/** @param {{ fetchImpl?: typeof fetch, genai?: (key: string) => Promise<any>, now?: () => number }} [o] */
export function createOwnSearch({ fetchImpl = fetch, genai = defaultGenai, now = Date.now } = {}) {
  /** Keys that may not search, and until when they aren't tried. @type {Map<string, number>} */
  const off = new Map();
  /** null when this AI can't, or found nothing. @param {Route} route @param {import('./search.mjs').Request} req @returns {Promise<import('./search.mjs').Own | null>} */
  return async (route, req) => {
    const { provider, key } = route ?? {};
    if (!key || !['gemini', 'openai'].includes(provider ?? '') || (off.get(key) ?? 0) > now()) return null;
    const signal = AbortSignal.any([req.signal, AbortSignal.timeout(LONGEST)]);
    const only = req.includeDomains, not = req.excludeDomains;
    const input = [`Search the web once for: ${req.query}`, req.timeRange ? `Prefer results from the past ${req.timeRange}.` : '', provider === 'gemini' && only.length ? `Only use these websites: ${only.join(', ')}.` : '', provider === 'gemini' && not.length ? `Don't use these websites: ${not.join(', ')}.` : '',
      'Then state, in at most 150 words, the facts from the results that answer it, each with its source. No preamble.'].filter(Boolean).join('\n');
    try {
      let parts = [];
      if (provider === 'gemini') {
        const a = await (await genai(key)).interactions.create({ model: GEMINI_MODEL, input, tools: [{ type: 'google_search' }], store: false }, { signal });
        parts = (a?.steps ?? []).filter((/** @type {any} */ s) => s?.type === 'model_output').flatMap((/** @type {any} */ s) => s.content ?? []);
      } else {
        const filters = only.length ? { allowed_domains: only } : not.length ? { blocked_domains: not } : null;
        const r = await fetchImpl(`${OPENAI_API}/responses`, { method: 'POST', signal, headers: { authorization: `Bearer ${key}`, 'content-type': 'application/json' },
          body: JSON.stringify({ model: OPENAI_MODEL, input, store: false, reasoning: { effort: 'low' }, tools: [{ type: 'web_search', search_context_size: 'low', ...(filters ? { filters } : {}) }] }) });
        if (!r.ok) throw Object.assign(new Error('refused'), { status: r.status });
        const a = /** @type {any} */ (await r.json());
        parts = (a?.output ?? []).filter((/** @type {any} */ o) => o?.type === 'message').flatMap((/** @type {any} */ o) => o.content ?? []);
      }
      const { rows, summary } = read(parts, req.maxResults);
      return rows.length ? { by: provider === 'gemini' ? 'Google' : 'OpenAI', rows, summary } : null;
    } catch (e) {
      const x = /** @type {any} */ (e), status = Number(x?.status ?? x?.statusCode ?? 0);
      if (status >= 400 && status < 500) off.set(key, now() + REST);
      return null;
    }
  };
}
