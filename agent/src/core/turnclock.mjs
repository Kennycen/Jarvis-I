// @ts-check
// Where the time of a request went, for the `timing` lines in the log (bench/speed.mjs reads them). Only numbers go in,
// never a word that was said or seen.

/**
 * A request's tools. look: taking pictures of the screen. tools: while any tool ran (two at once count once). ai: the
 * rest, which is waiting for the model.
 * @param {() => number} [now]
 */
export function createToolClock(now = Date.now) {
  const from = now();
  /** @type {Map<string, { name: string, at: number }>} */
  const open = new Map();
  let look = 0, tools = 0, busyFrom = 0;
  const isLook = (/** @type {string} */ name) => name === 'take_screenshot';
  return {
    /** @param {string} id @param {string} name */
    start(id, name) { if (!open.size) busyFrom = now(); open.set(id, { name, at: now() }); },
    /** @param {string} id */
    end(id) {
      const t = open.get(id);
      if (!t) return;
      open.delete(id);
      if (isLook(t.name)) look += now() - t.at;
      if (!open.size) tools += now() - busyFrom;
    },
    /** @returns {{ look?: number, tools?: number, ai: number }} */
    sums() {
      let l = look;
      for (const t of open.values()) if (isLook(t.name)) l += now() - t.at;
      const all = tools + (open.size ? now() - busyFrom : 0);
      return { ...(l ? { look: l } : {}), ...(all ? { tools: all } : {}), ai: now() - from - all };
    },
  };
}

// Their words arrive a moment after they were said; a loud moment longer ago than this wasn't the end of them.
const WORDS_LAG_MS = 3000;

/**
 * One turn of a Live call, from when they stopped talking: to her first sound, first action and first finished action.
 * Nobody says when they stopped, so it is their last loud moment before she began, or else their last words.
 * @param {(line: { kind: 'live', voice?: number, tool?: number, acted?: number }) => void} log @param {() => number} [now]
 */
export function createLiveClock(log, now = Date.now) {
  /** @type {number | null} */ let loudAt = null;
  /** @type {number | null} */ let wordsAt = null;
  /** @type {number | null} */ let from = null;
  /** @type {{ voice?: number, tool?: number, acted?: number } | null} */ let got = null; // null: it isn't their turn being answered
  return {
    loud() { loudAt = now(); },
    words() { if (from == null) wordsAt = now(); },
    turn() { got = {}; from = null; },
    /** @param {'voice' | 'tool' | 'acted'} what */
    mark(what) {
      if (!got) return;
      from ??= loudAt != null && (wordsAt == null || loudAt >= wordsAt - WORDS_LAG_MS) ? loudAt : wordsAt;
      if (from != null) got[what] ??= now() - from;
    },
    done() {
      if (got && Object.keys(got).length) log({ kind: 'live', ...got });
      got = null; from = wordsAt = null; // not loudAt: their words, which start a turn, may come long after they stopped talking
    },
  };
}
