// @ts-check
// What a phone sees of the screen: `jarvis-hands watch` is kept open while somebody looks and only gives a picture when
// something changed. Where it can't (older macOS, Windows), or while it holds a picture back, `slow` takes one the way a
// screenshot is taken, which also knows the words for why there is none. Pictures are never written down here.

const PX = 1280, BIG_PX = 2048; // the longest side: above the chat, and filling the phone
const IDLE_MS = 5000, ANSWER_MS = 6000, SLOW_WAIT_MS = 1000;

/** @typedef {{ jpeg?: Buffer, same?: boolean, wait?: number }} Look wait: how long until the next one makes sense
 *  @typedef {{ jpg?: string, at?: number[], same?: boolean, held?: string, unsupported?: boolean, ended?: boolean }} Answer
 *  @typedef {{ look: (fresh: boolean, px?: number) => void, close: () => void }} Helper */

/** open: starts the helper (livewatch.mjs, watchHelper), or null where there is none. slow: one picture and its place.
 *  @param {{ open: ((on: (a: Answer) => void) => Helper) | null, slow: () => Promise<{ jpeg: Buffer, bounds: number[] | null }>, idleMs?: number, answerMs?: number }} o */
export function createPhoneEye({ open, slow, idleMs = IDLE_MS, answerMs = ANSWER_MS }) {
  /** @type {Helper | null} */
  let helper = null;
  /** @type {((a: Answer) => void) | null} */
  let answer = null;
  /** @type {number[] | null} */
  let place = null;
  /** @type {ReturnType<typeof setTimeout> | undefined} */
  let idle;
  let can = !!open, whole = true, turn = 0;
  const box = (/** @type {unknown} */ b) => (Array.isArray(b) && b.length === 4 && b.every(Number.isFinite) ? b : null);

  function shut() { clearTimeout(idle); const h = helper; helper = null; whole = true; h?.close(); const a = answer; answer = null; a?.({ ended: true }); }
  /** @param {boolean} fresh @param {number} px @returns {Promise<Answer>} */
  function ask(fresh, px) {
    if (!helper) {
      /** @type {Helper} */
      const mine = /** @type {NonNullable<typeof open>} */ (open)((a) => { if (mine === helper) { const f = answer; answer = null; f?.(a); } });
      helper = mine; whole = true;
    }
    const h = helper;
    return new Promise((resolve) => {
      const late = setTimeout(() => { if (answer === got) shut(); }, answerMs);
      const got = (/** @type {Answer} */ a) => { clearTimeout(late); resolve(a); };
      answer = got; h.look(fresh || whole, px);
    });
  }
  /** @returns {Promise<Look>} */
  async function old() { const at = turn, r = await slow(); if (at !== turn) return { same: true }; place = box(r.bounds) ?? place; return { jpeg: r.jpeg, wait: SLOW_WAIT_MS }; }

  return {
    /** The screen now. fresh: even when nothing changed. One look at a time. @param {{ fresh?: boolean, big?: boolean }} o @returns {Promise<Look>} */
    async look({ fresh = false, big = false }) {
      if (!can) return old();
      clearTimeout(idle);
      const at = turn, a = await ask(fresh, big ? BIG_PX : PX);
      if (at !== turn) return { same: true }; // what may be seen was changed meanwhile
      if (helper) { idle = setTimeout(shut, idleMs); idle.unref?.(); }
      if (a.jpg) { whole = false; place = box(a.at) ?? place; return { jpeg: Buffer.from(a.jpg, 'base64') }; }
      if (a.same) return { same: true };
      if (a.unsupported) can = false;
      if (a.ended || a.unsupported) shut();
      whole = true;
      return old();
    },
    /** Where the screen in the latest picture is, in screen points. */
    bounds: () => place,
    /** What may be seen has changed: from here on only a helper that knows it. */
    restart() { turn++; shut(); },
    close: shut,
  };
}
