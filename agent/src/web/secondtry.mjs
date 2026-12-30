// @ts-check
// A second try at a page web_fetch couldn't read: shops and newspapers refuse a program, and some pages are empty until a browser runs
// them. Jina Reader (r.jina.ai, free, no account) opens the page in a browser of its own and gives its text. It learns the address, so one
// that looks private (a token, a share link) is never passed on. Websites that show nothing without signing in aren't either:
// there Jarvis says how to read them in the user's own browser.
import { MAX_FETCH_LENGTH } from '@kenkaiiii/ggcoder/web';
import { checkUrl, SAFE } from '../safety/safety.mjs';
import { parseVideo } from '../skills/builtin/youtube.mjs';

const READER = 'https://r.jina.ai/', LONGEST = 12_000, REST = 60_000, KEEP = 10 * 60_000, PAGES = 12, USUAL = 10_000, BIGGEST = 3_000_000;
const REFUSED = /^Error: HTTP (?:401|402|403|406|429|451|5\d\d)\b/;
const SIGN_IN = /(?:^|\.)(?:reddit\.com|redd\.it|x\.com|twitter\.com|instagram\.com|facebook\.com|threads\.net|threads\.com|tiktok\.com)$/;
const SECRET = /token|secret|passw|pwd|signature|^sig$|(?:^|[_-])(?:key|auth|code|session|sid|email|user|invite)(?:$|[_-])|^(?:apikey|sessionid|access|jwt|otp|state)$/i;
/** An id nobody could guess: what a share link has. @param {string} s */
const looksSecret = (s) => /[0-9a-f]{20,}/i.test(s) || /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-/i.test(s) || (s.match(/[A-Za-z0-9_]{20,}/g) ?? []).some((w) => /\d/.test(w) && /[a-z]/.test(w) && /[A-Z]/.test(w));

/** Whether an address may be passed on to the reader. @param {string} url */
export function mayPass(url) {
  if (checkUrl(url).level !== SAFE) return false;
  const u = new URL(url);
  return !u.pathname.split('/').some(looksSecret) && [...u.searchParams].every(([k, v]) => !SECRET.test(k) && v.length <= 80 && !looksSecret(v));
}
/** Whether what came back is hardly a page: a few words, or a request for a browser. @param {string} t @param {number} [least] */
const empty = (t, least = 200) => !/^\s*[{[]/.test(t) && (t.length < least || (t.length < 700 && /enable javascript|javascript is (?:not available|disabled|required)|just a moment/i.test(t)));
/** The page out of the reader's answer; '' when it couldn't read it either. @param {string} body */
function pageOf(body) {
  const at = body.indexOf('Markdown Content:');
  if (at < 0 || /^Warning: .*(?:returned error|CAPTCHA)/im.test(body.slice(0, at))) return '';
  const text = body.slice(at + 17).replace(/!\[[^\]]*\]\((?:[^()\s]|\([^()]*\))*(?:\s+"[^"]*")?\)/g, '').replace(/\[\s*\]\([^)]*\)/g, '').replace(/[ \t]+$/gm, '').replace(/\n{3,}/g, '\n\n').trim();
  const title = /^Title: (.+)$/m.exec(body.slice(0, at))?.[1].trim();
  return empty(text) ? '' : `${title ? `# ${title}\n\n` : ''}${text}`;
}
/** A part of a page, with words that say how to read on, as web_fetch has them. @param {string} text @param {number} from @param {number} max */
function part(text, from, max) {
  const start = Math.min(Math.max(0, from), text.length), end = Math.min(text.length, start + max);
  if (start && start === text.length) return `[offset ${from} is past the end of the page (${text.length} chars)]`;
  return `${start ? `[chars ${start}–${end} of ${text.length}]\n\n` : ''}${text.slice(start, end)}${end < text.length ? `\n\n[Content truncated: chars ${start}–${end} of ${text.length}. Continue with offset: ${end}]` : ''}`;
}

/** web_fetch with a second try. guard: the refusal for an address, or null (guardFetch).
 *  @template {{ execute: (args: any, ctx: any) => any }} T
 *  @param {T} tool @param {{ guard: (url: string) => Promise<string | null>, fetchImpl?: (url: string, init?: RequestInit) => Promise<Response>, log?: (kind: string, data: Record<string, any>) => void, now?: () => number }} o @returns {T} */
export function withSecondTry(tool, { guard, fetchImpl = fetch, log = () => {}, now = Date.now }) {
  /** Pages the reader gave, so reading on doesn't ask for them again. @type {Map<string, { text: string, until: number }>} */
  const kept = new Map();
  let rest = 0;
  /** @param {string} url @param {AbortSignal | undefined} signal */
  async function second(url, signal) {
    if (rest > now() || !mayPass(url) || await guard(url)) return '';
    try {
      const u = new URL(url); u.hash = '';
      const r = await fetchImpl(READER + u.href, { headers: { accept: 'text/plain' }, signal: AbortSignal.any([AbortSignal.timeout(LONGEST), ...(signal ? [signal] : [])]) });
      if (r.status === 429) rest = now() + REST;
      return r.ok ? pageOf((await r.text()).slice(0, BIGGEST)) : '';
    } catch { return ''; }
  }
  return { ...tool, async execute(/** @type {any} */ args, /** @type {any} */ ctx) {
    const url = typeof args?.url === 'string' ? args.url.trim() : '', max = Math.min(args?.max_length ?? USUAL, MAX_FETCH_LENGTH), from = args?.offset ?? 0;
    const had = kept.get(url);
    if (had && had.until > now()) return part(had.text, from, max);
    const first = await tool.execute(args, ctx);
    let host = '';
    try { host = new URL(url).hostname; } catch { return first; }
    const video = !!parseVideo(url), known = video || SIGN_IN.test(host);
    // These websites' own menus are a little longer than nothing.
    if (typeof first !== 'string' || from > 0 || !(REFUSED.test(first) || (!/^(?:Error|Blocked)\b/.test(first) && empty(first, known ? 600 : 200)))) return first;
    if (video) return 'Error: a YouTube page has no text for a program. For what is said in the video use the youtube tool with action "captions"; for its title, action "info".';
    if (known) return `Error: ${host} shows its pages only in a real browser, often only to someone signed in. If you can work in apps, open the page with open and read it with read_window (target "browser"). Otherwise look for the same thing with web_search, or say you couldn't read it.`;
    const began = now(), text = await second(url, ctx?.signal);
    ctx?.signal?.throwIfAborted();
    log('second_try', { ok: !!text, ms: now() - began, chars: text.length });
    // A page that is simply short stays as it is.
    if (!text || (!REFUSED.test(first) && text.length < first.length * 2)) return first;
    if (kept.size >= PAGES) kept.delete(kept.keys().next().value ?? '');
    kept.set(url, { text, until: now() + KEEP });
    return part(text, from, max);
  } };
}
