// @ts-check
// From "show me live cameras around the world" to cameras in the window. The built-in list and the ones found before come
// first; when none of them plays, what the operators of cameras have live now, a web search, and then the nearest instead. The window tries them one after the other, says
// which play, and puts the next one in the place of a dead one. The window is the shell's (src-tauri/src/cams.rs), its page is ui/cams.
import { readFileSync } from 'node:fs';
import { writeJson } from '../memory/store.mjs';
import { videoUrl } from '../skills/builtin/youtube.mjs';
import { OPERATORS } from './channels.mjs';
import { feedCams, idsIn, linkId, looksLive, matching, mayHave, mixed, nameOf, nearby, theirs } from './find.mjs';
import { CAMS } from './list.mjs';

/** @typedef {import('./list.mjs').Cam} Cam
 *  @typedef {{ place?: string, country?: string, kind?: string, many?: number, links?: string[] }} Ask
 *  @typedef {'closed' | 'replaced' | 'stopped' | 'window' | 'none' | 'net' | 'link'} Why
 *  @typedef {{ ok: true, up: Cam[], instead?: 'city' | 'country' } | { ok: false, why: Why, near?: string[], kept?: boolean }} Result
 *    instead: not of that place, but of its city or country. near: the countries there are cameras of. kept: what was up before still is
 *  @typedef {{ what?: string, id?: string, cam?: string, ok?: boolean, why?: string, up?: string[], url?: string, error?: string }} PageNews */

export const MOST = 4; // YouTube's players may not be smaller than 200 by 200, and four fit
const SPARE = 14, BAD_MS = 3 * 864e5, KEEP = 60, NONE_MS = 864e5;
const PATIENCE = 18_000, SEARCH = 13_000; // how long to look for the place itself when there is another camera near it
class Ended extends Error { constructor(/** @type {Why} */ why) { super(why); this.why = why; } }

/** @param {{ send: (m: object) => void, player: () => Promise<string>, search: (query: string, signal?: AbortSignal) => Promise<string>, title: (id: string) => Promise<string | null>, feed: (channel: string) => Promise<string>,
 *    open: (url: string) => void, file: string, cams?: Cam[], operators?: import('./channels.mjs').Operator[], now?: () => number, random?: () => number, log?: (kind: string, data: object) => void, waitMs?: number }} o
 *  title: a video's title, null when it can't be shown outside YouTube. feed: what a channel has live. open: a link, in their browser. file: where cameras that worked are kept. */
export function createCamsDesk({ send, player, search, title, feed, open, file, cams = CAMS, operators = OPERATORS, now = Date.now, random = Math.random, log = () => {}, waitMs = 40_000 }) {
  const tell = (/** @type {object} */ m) => send({ type: 'cams', ...m });
  /** none: places a search found nothing of, and when. @type {{ good: Cam[], bad: Record<string, number>, none: Record<string, number> }} */
  let kept = { good: [], bad: {}, none: {} };
  try { const k = JSON.parse(readFileSync(file, 'utf8')); kept = { good: Array.isArray(k.good) ? k.good.filter((/** @type {any} */ c) => linkId(`https://youtu.be/${c?.id}`)) : [], bad: k.bad && typeof k.bad === 'object' ? k.bad : {}, none: k.none && typeof k.none === 'object' ? k.none : {} }; } catch { /* the first time */ }
  const save = () => { writeJson(file, kept).catch(() => {}); };
  /** @type {{ stop: AbortController, id: string, heard: ((up: string[]) => void) | null, net: boolean } | null} */ let now1 = null;
  /** @type {Cam[]} */ let up = [];
  /** @type {Map<string, Cam>} the cameras the window was given */ let given = new Map();
  /** @type {Ask} */ let last = {};
  const seen = new Set();
  let windowOpen = false, count = 0, shownId = '';
  const end = (/** @type {Why} */ why) => { now1?.stop.abort(new Ended(why)); now1 = null; };
  const isBad = (/** @type {{ id: string }} */ c) => now() - (kept.bad[c.id] ?? 0) < BAD_MS;
  const forPage = (/** @type {Cam} */ c) => ({ id: c.id, name: c.name, place: [c.place, c.country].filter(Boolean).join(', '), tz: c.tz ?? '' });
  /** What was found, as cameras. Only those that may be shown here and sound right. @param {string[]} ids @param {Ask} ask @param {boolean} [any] they gave the links themselves @returns {Promise<Cam[]>} */
  async function named(ids, ask, any = false) {
    const all = await Promise.all(ids.slice(0, 12).map(async (id) => ({ id, title: await title(id).catch(() => null) })));
    return all.flatMap(({ id, title: t }) => (t && (any || looksLive(t, ask)) ? [{ id, name: nameOf(t), place: ask.place ?? '', country: ask.country ?? '', kind: /** @type {const} */ (''), found: true }] : []));
  }

  /** The new address of dead ones, from their channels. @param {Cam[]} dead @param {Set<string>} tried */
  async function renewed(dead, tried) {
    const owners = [...new Map(dead.filter((c) => c.channel).map((c) => [c.channel, c])).values()].slice(0, 4);
    return (await Promise.all(owners.map(async (c) => named(feedCams(await feed(String(c.channel)).catch(() => '')).map((x) => x.id).filter((id) => !tried.has(id)).slice(0, 4), { place: c.place || c.country, country: c.country })))).flat();
  }
  /** What the operators have live there now. @param {Ask} ask @param {Set<string>} tried */
  async function operated(ask, tried) {
    const all = await Promise.all(operators.map(async (op) => (mayHave(op, ask) ? feedCams(await feed(op.channel).catch(() => '')).filter((x) => theirs(x.title, op, ask)) : [])));
    return named([...new Set(all.flat().map((x) => x.id))].filter((id) => !tried.has(id) && !isBad({ id })).slice(0, 6), ask, true);
  }
  const placeOf = (/** @type {Ask} */ ask) => [ask.place, ask.country].filter(Boolean).join(', ').toLowerCase();
  /** answered: the search worked; one that didn't says nothing about the place. @param {Ask} ask @param {Set<string>} tried @param {AbortSignal} signal @returns {Promise<{ found: Cam[], answered: boolean }>} */
  async function searched(ask, tried, signal) {
    if (now() - (kept.none[placeOf(ask)] ?? 0) < NONE_MS) return { found: [], answered: false };
    const text = await search(`${[ask.place, ask.country].filter(Boolean).join(', ')} live cam 24/7`, signal).catch(() => '');
    const { videos, channels } = idsIn(text), fromFeeds = (await Promise.all(channels.slice(0, 3).map(async (c) => feedCams(await feed(c).catch(() => '')).slice(0, 3)))).flat().map((x) => x.id);
    const found = await named([...new Set([...videos, ...fromFeeds])].filter((id) => !tried.has(id) && !isBad({ id })), ask);
    return { found, answered: videos.length + channels.length > 0 || /no (?:search )?results/i.test(text) };
  }

  /** @param {Ask} ask @param {{ signal?: AbortSignal, other?: boolean }} [o] other: not the ones they have seen @returns {Promise<Result>} */
  async function run(ask, { signal, other = false } = {}) {
    end('replaced');
    const mine = now1 = { stop: new AbortController(), id: `c${++count}`, heard: /** @type {((up: string[]) => void) | null} */ (null), net: false }, before = up, started = now();
    const named1 = !!(ask.place || ask.country), want = Math.max(1, Math.min(MOST, Math.round(ask.many ?? (ask.links?.length || (named1 ? 1 : MOST)))));
    const stop = () => { if (now1 === mine) { now1 = null; back(); } mine.stop.abort(new Ended('stopped')); };
    // Nothing new to show: what was there comes back; without it the window goes.
    const back = () => {
      if (before.length && windowOpen) { show(before, before.length); up = before; return true; }
      up = [];
      if (windowOpen) tell({ do: 'close' });
      windowOpen = false;
      return false;
    };
    let address = '';
    const show = (/** @type {Cam[]} */ list, /** @type {number} */ n) => { given = new Map(list.map((c) => [c.id, c])); shownId = `${mine.id}${n}`; tell({ do: 'show', id: shownId, want: n, player: address, cams: list.map(forPage) }); };
    /** Waits until the window has as many as it wants, or none left to try. */
    const settled = (/** @type {number} */ ms) => new Promise((/** @type {(up: string[] | null) => void} */ yes, no) => {
      const late = setTimeout(() => { mine.heard = null; yes(null); }, ms);
      mine.stop.signal.addEventListener('abort', () => { clearTimeout(late); no(mine.stop.signal.reason); }, { once: true });
      mine.heard = (ids) => { clearTimeout(late); mine.heard = null; yes(ids); };
    });
    /** What is awaited here ends at once when they stop or ask for something else. @template T @param {Promise<T>} p @returns {Promise<T>} */
    const or = (p) => Promise.race([p, new Promise((/** @type {(v: never) => void} */ _, no) => { if (mine.stop.signal.aborted) no(mine.stop.signal.reason); mine.stop.signal.addEventListener('abort', () => no(mine.stop.signal.reason), { once: true }); })]);
    if (signal?.aborted) { now1 = null; return { ok: false, why: 'stopped' }; }
    signal?.addEventListener('abort', stop, { once: true });
    try {
      const links = ask.links?.map(linkId).filter((v) => v !== null) ?? [];
      if (ask.links?.length && !links.length) throw new Ended('link');
      tell({ do: 'open', finding: [ask.place, ask.country].filter(Boolean).join(', ').slice(0, 80) }); windowOpen = true;
      last = ask;
      address = await or(player());
      const known = [...kept.good, ...cams.filter((c) => !kept.good.some((g) => g.id === c.id))], isUp = new Set(before.map((c) => c.id)), tried = new Set(), near = named1 && !links.length ? nearby(known, ask) : { city: [], country: [] };
      const alive = (/** @type {Cam[]} */ l) => [...l.filter((c) => !isBad(c)), ...l.filter(isBad)], fresh = (/** @type {Cam[]} */ l) => l.filter((c) => !seen.has(c.id));
      /** Those they have seen, the longest ago first, without what is up. @param {Cam[]} l */
      const old = (l) => [...seen].flatMap((id) => l.filter((c) => c.id === id && !isUp.has(id)));
      const soon = near.city.length || near.country.length ? started + PATIENCE : Infinity;
      let on = /** @type {string[]} */ ([]), shown = false;
      up = [];
      /** Lets the window try these. @param {Cam[]} l @param {number} [ms] */
      const attempt = async (l, ms = waitMs) => {
        const list = l.filter((c) => !tried.has(c.id)).slice(0, SPARE);
        if (!list.length) return;
        for (const c of list) tried.add(c.id);
        const wait = settled(Math.min(ms, waitMs));
        if (shown) { for (const c of list) given.set(c.id, c); tell({ do: 'more', id: shownId, cams: list.map(forPage) }); } else show(list, want);
        const got = await wait;
        shown = got !== null; on = got ?? []; // after no answer the window starts afresh
      };
      const left = () => Math.max(1000, soon - now());
      const enough = () => mine.net || (named1 ? on.length > 0 : on.length >= want); // one of a place is enough: only a wall is filled up
      const renew = async () => attempt(await or(renewed([...tried].flatMap((id) => (on.includes(id) ? [] : given.get(id) ?? [])), tried)), left());
      if (links.length) await attempt(await or(named([...new Set(links)], {}, true)));
      else if (!named1) { const fit = matching(known, ask); await attempt(alive([...mixed(fresh(fit), random, now()), ...mixed(fit.filter((c) => seen.has(c.id)), random, now())])); if (!enough()) await renew(); }
      else {
        const same = matching(known, ask), further = () => alive([...mixed(fresh(near.country), random, now()), ...old(near.country), ...(other ? [] : near.country)]);
        const operate = async () => attempt(await or(operated(ask, tried)), left());
        const look = async () => {
          const { found, answered } = await or(searched(ask, tried, soon < Infinity ? AbortSignal.any([mine.stop.signal, AbortSignal.timeout(SEARCH)]) : mine.stop.signal));
          await attempt(found, left());
          // Not again today: it takes 10 seconds and would find the same. Unless time ran out while one was still being tried.
          if (answered && !on.length && !mine.net && (shown || !found.length)) { kept.none = { ...Object.fromEntries(Object.entries(kept.none).filter(([, at]) => now() - at < NONE_MS)), [placeOf(ask)]: now() }; save(); }
        };
        const steps = other
          ? [() => attempt(alive(fresh(same))), operate, () => attempt(alive(mixed(fresh(near.city), random, now()))), () => attempt(alive(old([...same, ...near.city]))), look, () => attempt(further())]
          : [() => attempt(alive(same)), renew, operate, look, () => attempt(alive([...mixed(fresh(near.city), random, now()), ...near.city])), () => attempt(further())];
        if (other) for (const c of before) tried.add(c.id);
        for (const step of steps) { if (enough()) break; await step(); }
      }
      if (!on.length) throw new Ended(mine.net ? 'net' : 'none');
      tell({ do: 'idle' });
      up = on.flatMap((id) => given.get(id) ?? []);
      for (const c of up) { seen.delete(c.id); seen.add(c.id); }
      if (seen.size >= cams.length) for (const id of [...seen].slice(0, seen.size - MOST)) seen.delete(id); // been all around: start again
      log('cams', { ok: true, up: up.length, found: up.filter((c) => c.found).length, ms: now() - started });
      if (now1 === mine) now1 = null;
      const instead = near.city.some((c) => c.id === up[0].id) ? /** @type {const} */ ('city') : near.country.some((c) => c.id === up[0].id) ? /** @type {const} */ ('country') : undefined;
      return { ok: true, up, ...(instead ? { instead } : {}) };
    } catch (e) {
      const why = e instanceof Ended ? e.why : 'window';
      log('cams', { ok: false, why, ms: now() - started });
      if (now1 !== mine) return { ok: false, why };
      now1 = null;
      const stays = why !== 'window' && back();
      if (why === 'window') { up = []; windowOpen = false; tell({ do: 'close' }); }
      return { ok: false, why, ...(why === 'none' ? { near: named1 ? [...new Set(cams.map((c) => c.country).filter(Boolean))].sort() : [] } : {}), ...(stays ? { kept: true } : {}) };
    } finally { signal?.removeEventListener('abort', stop); }
  }

  /** What a camera did, remembered for the next time. @param {PageNews} m */
  function learned(m) {
    const c = given.get(String(m.cam));
    if (!c) return;
    if (m.ok) {
      const known = kept.good.some((g) => g.id === c.id), was = kept.bad[c.id];
      delete kept.bad[c.id];
      if (c.found && !known && (c.place || c.country)) kept.good = [...kept.good, c].slice(-KEEP); else if (!was) return;
    } else if (m.why === 'slow') return; // only given up because the others were up
    else if (m.why === 'net') { if (now1) now1.net = true; return; }
    else {
      kept.bad[c.id] = now();
      // Off for a while is no reason to forget it; a stream that has ended is.
      if (m.why === 'recording' || m.why === 'blocked') kept.good = kept.good.filter((g) => g.id !== c.id);
      for (const [id, at] of Object.entries(kept.bad)) if (now() - at > BAD_MS) delete kept.bad[id];
    }
    save();
  }

  return {
    run,
    /** Others of the same: another part of the world, or another camera of that place. @param {{ signal?: AbortSignal }} [o] */
    another: (o = {}) => run({ ...last, links: undefined }, { ...o, other: true }),
    /** What the shell passes on from the window. @param {PageNews} m */
    onPage(m) {
      if (m.what === 'cam' && m.id === shownId) learned(m);
      else if (m.what === 'settled' && m.id === shownId) {
        const ids = (m.up ?? []).map(String).filter((id) => given.has(id));
        if (now1?.heard) now1.heard(ids); else if (!now1) up = ids.flatMap((id) => given.get(id) ?? []); // one went off later, and the next took its place
      } else if (m.what === 'closed' || m.what === 'window') { windowOpen = false; up = []; end(m.what === 'closed' ? 'closed' : 'window'); }
      else if (m.what === 'others') this.another().catch(() => {});
      else if (m.what === 'link') { const id = linkId(m.url); if (id) open(videoUrl({ id, t: '' })); }
    },
    /** Closes the window. Whether it was there. */
    close() {
      const was = windowOpen;
      end('stopped'); up = [];
      if (was) tell({ do: 'close' });
      windowOpen = false;
      return was;
    },
    /** The cameras on the screen. */
    get up() { return up; },
  };
}
