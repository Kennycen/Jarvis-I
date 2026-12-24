// @ts-check
// "Claude is out of credit": the notice that an AI service can't answer because its credit or usage is used up. It is
// kept apart from limits.mjs on purpose: that one picks which model answers, and this one only tells the user, whether
// or not they set up backup models. The time it works again is only ever what the service said, never our own guess.
import { isQuota, limitFrom, resetAt, textOf, untilWords } from './limits.mjs';

/** @typedef {'credit' | 'limit'} OutageKind */
/** @typedef {'answers' | 'live' | 'voice'} OutageUse what the service was used for: replies, a Live call, the spoken voice */
/** @typedef {{ kind: OutageKind, resets: number | null }} Outage resets: when it works again (epoch ms), null when it didn't say */
/** @typedef {Outage & { id: string, use: OutageUse, name: string, at: number }} KeptOutage */

/** A usage limit with no time given: shown this long at most, since nothing says it still holds. */
export const UNKNOWN_FOR = 60 * 60_000;
const MAX_WAIT = 24 * 60 * 60_000; // a longer timer is set again when it fires

// Google words a used-up free limit as "check your plan and billing details": only these mean the money has run out.
const NO_MONEY = /insufficient_quota|credit|payment required|\b402\b/i;
const A_DAY = /per ?day/i;

/**
 * Is this error about credit or usage? null for any other.
 * @param {unknown} err @param {string} [provider] @param {number} [now] @returns {Outage | null}
 */
export function outageFrom(err, provider = '', now = Date.now()) {
  const lim = limitFrom(err, now);
  if (!lim || !isQuota(lim.kind)) return null;
  const text = textOf(err);
  const kind = provider === 'gemini' && !NO_MONEY.test(text) ? 'limit' : /** @type {OutageKind} */ (lim.kind);
  return { kind, resets: kind === 'credit' || A_DAY.test(text) ? null : resetAt(err, text, now) };
}

const WHO = { answers: (/** @type {string} */ n) => n, live: (/** @type {string} */ n) => `${n} Live`, voice: (/** @type {string} */ n) => `The ${n} voice` };
const INSTEAD = { answers: 'pick another model', live: 'talk in Classic', voice: 'pick another voice' };

/** Each service has its own limit: the one that still answers in Classic, in one sentence. @param {string} name */
export const answersInClassic = (name, there = 'in Classic') => `${name} answers ${there} and has its own limit.`;

/**
 * What to tell them: { title: what happened, help: what to do }. where: added after "pick another model" (" on the AI models page").
 * other: for a Live call, the AI that answers in Classic, when it's another service that isn't out itself.
 * @param {{ name: string, use: OutageUse, kind: OutageKind, resets: number | null, other?: string }} o @param {number} [now] @param {string} [where]
 */
export function outageWords({ name, use, kind, resets, other = '' }, now = Date.now(), where = '') {
  const who = WHO[use](name), instead = `${INSTEAD[use]}${use === 'answers' ? where : ''}`;
  const also = use === 'live' && other ? ` ${answersInClassic(other, 'there')}` : '';
  if (kind === 'credit') return { title: `${who} is out of credit.`, help: `Add credit to that account, or ${instead}.${also}` };
  const when = resets ? untilWords(resets, now) : '';
  return {
    title: `${who} has reached its usage limit.`,
    help: when ? `It works again ${/^\d/.test(when) ? 'at ' : ''}${when}. Until then, ${instead}.${also}` : `It didn't say when it works again. Try later, or ${instead}.${also}`,
  };
}

/**
 * The services that are out right now. changed(): the list is different, so show it again.
 * @param {{ now?: () => number, changed?: () => void, later?: (fn: () => void, ms: number) => any, cancel?: (t: any) => void }} [o]
 */
export function createOutages({ now = () => Date.now(), changed = () => {}, later = (fn, ms) => { const t = setTimeout(fn, ms); t.unref?.(); return t; }, cancel = (t) => clearTimeout(t) } = {}) {
  /** @type {Map<string, KeptOutage>} */
  const kept = new Map();
  /** @type {any} */
  let timer = null;
  const ends = (/** @type {KeptOutage} */ o) => o.resets ?? (o.kind === 'limit' ? o.at + UNKNOWN_FOR : Infinity);
  const prune = () => { const t = now(); for (const [k, o] of kept) if (ends(o) <= t) kept.delete(k); };
  function arm() {
    cancel(timer); timer = null;
    const next = Math.min(...[...kept.values()].map(ends));
    if (Number.isFinite(next)) timer = later(() => { prune(); arm(); changed(); }, Math.min(MAX_WAIT, Math.max(0, next - now())));
  }
  const drop = (/** @type {(o: KeptOutage) => boolean} */ which) => {
    const gone = [...kept].filter(([, o]) => which(o));
    if (!gone.length) return;
    for (const [k] of gone) kept.delete(k);
    arm(); changed();
  };
  return {
    /** @param {string} id @param {OutageUse} use @param {string} name @param {Outage} o */
    note(id, use, name, { kind, resets }) { kept.set(`${id}:${use}`, { id, use, name, kind, resets, at: now() }); arm(); changed(); },
    /** It just worked, so it isn't out any more. @param {string} id @param {OutageUse} use */
    works(id, use) { drop((o) => o.id === id && o.use === use); },
    /** The account changed (a new key, signed out). @param {string} id */
    forget(id) { drop((o) => o.id === id); },
    /** @param {string} id @param {OutageUse} use @returns {KeptOutage | null} */
    of(id, use) { prune(); return kept.get(`${id}:${use}`) ?? null; },
    list() { prune(); return [...kept.values()]; },
  };
}
