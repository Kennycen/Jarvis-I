// @ts-check
// Runs instant commands (instant.mjs reads them) and starts the harmless ones while the talk keys are still held.
// Everything goes through the tools it's given, so the mode, the questions and the hands-off apps apply as they do for
// the model. When a command can't be done this way, the request goes to the model instead, with a note of what was done.
import { isHarmless, matchInstant, saidOf } from './instant.mjs';

/** @typedef {import('./instant.mjs').Instant} Instant */
export const HOLD_STILL_MS = 350; // words that haven't changed for this long are what they meant, so far
const SETTLE_MS = 1500;
const FRONT_MS = 300; // the longest wait to learn which app is in front

/** @param {unknown} s */
const same = (s) => String(s ?? '').toLowerCase().replace(/[\s.,!?]+/g, ' ').trim();

/** The hands helper's step for a command. @param {Exclude<Instant, { kind: 'open' }>} i */
export function stepOf(i) {
  if (i.kind === 'key') return { do: 'key', key: i.key };
  if (i.kind === 'type') return { do: 'type', text: i.text };
  if (i.kind === 'click') return { do: 'click_at', pointer: true, ...(i.how ? { how: i.how } : {}) };
  const down = (i.pages ?? i.amount ?? 1) > 0;
  return { do: 'scroll', direction: down ? 'down' : 'up', ...(i.pages ? { pages: i.pages } : { amount: Math.abs(i.amount ?? 1) }) };
}

/**
 * act(step, signal), open(target, signal): do it, or throw. mode(): the mode now. front(): the app in front.
 * say(text): the short line on screen. timing(data): for the log; never the words.
 * @param {{ act: (step: object, signal: AbortSignal) => Promise<unknown>, open: (target: string, signal: AbortSignal) => Promise<unknown>,
 *   mode: () => string, front: () => Promise<string>, say: (text: string) => void, timing?: (d: object) => void, now?: () => number, mac?: boolean, holdMs?: number }} deps
 */
export function createInstant({ act, open, mode, front, say, timing = () => {}, now = Date.now, mac = process.platform === 'darwin', holdMs = HOLD_STILL_MS }) {
  /** @type {{ at: number, scroll: any } | null} */
  let last = null;
  /** @type {string[]} */
  let done = []; // since the model last heard from us
  /** @type {AbortController | null} */
  let running = null;
  /** @type {Promise<unknown> | null} */
  let work = null; // the latest command, until it's over
  let halts = 0, taking = 0; // how often it was all stopped; requests being dealt with now
  /** @type {{ words: string, timer: any, did: { what: Instant, last: { at: number, scroll: any } | null, work: Promise<boolean> } | null } | null} */
  let take = null; // what's being said now

  const acts = () => mode() === 'background' || mode() === 'drive';
  /** @param {unknown} text @param {string} [app] @param {{ at: number, scroll: any } | null} [since] */
  const read = (text, app = '', since = last) => matchInstant(text, { last: since, now: now(), mac, app });
  /** A command, or one that would be if a browser is in front. @param {unknown} text */
  const looks = (text) => acts() && !!(read(text) ?? read(text, 'Safari')) && !(!mac && read(text)?.kind === 'click');
  /** @param {unknown} text */
  async function match(text) {
    const plain = read(text);
    if (plain || !read(text, 'Safari')) return plain;
    /** @type {any} */
    let t;
    const app = await Promise.race([front().catch(() => ''), new Promise((r) => { t = setTimeout(() => r(''), FRONT_MS); })]);
    clearTimeout(t);
    return read(text, String(app));
  }

  /** True: it's dealt with (done, stopped, or they said no). False: nothing was done. @param {Instant} what */
  function run(what) {
    const w = work = attempt(what).finally(() => { if (work === w) work = null; });
    return w;
  }
  /** @param {Instant} what @returns {Promise<boolean>} */
  async function attempt(what) {
    const ctl = running = new AbortController(), t0 = now();
    try {
      if (what.kind === 'open') await open(what.target, ctl.signal);
      else await act(stepOf(what), ctl.signal);
      if (what.kind === 'scroll') last = { at: now(), scroll: what };
      done.push(saidOf(what));
      timing({ kind: 'instant', what: what.kind, act: now() - t0 });
      return true;
    } catch (err) {
      const why = String(/** @type {any} */ (err)?.message ?? err);
      if (ctl.signal.aborted) return true;
      if (/said no/.test(why)) { say("Okay, I didn't."); return true; }
      timing({ kind: 'instant', what: what.kind, act: now() - t0, failed: true });
      // Drive mode can stop partway: the model must look before doing it again.
      if (what.kind === 'type' || what.kind === 'scroll') done.push(`Tried to ${what.kind === 'type' ? 'type the words' : 'scroll'}, but it stopped and may be partly done: check first.`);
      return false;
    } finally { if (running === ctl) running = null; }
  }

  function endTake() { if (take) clearTimeout(take.timer); const t = take; take = null; return t; }

  return {
    looks,
    /** The mic opened. */
    begin() { endTake(); take = { words: '', timer: null, did: null }; },
    /** Words so far, keys still held: a command that only moves the view runs once they hold still. @param {string} text */
    partial(text) {
      const t = take;
      if (!t || t.did || same(text) === t.words) return;
      t.words = same(text);
      clearTimeout(t.timer);
      if (!acts() || !isHarmless(read(text))) return;
      t.timer = setTimeout(() => {
        const what = read(text);
        if (take !== t || t.did || !what || !acts()) return;
        const since = last;
        t.did = { what, last: since, work: run(what) };
      }, holdMs);
    },
    /** The mic closed with nothing to ask. */
    cancel() { endTake(); },
    /** A request. True: done here, or stopped. False: it's for the model. @param {string} text */
    async take(text) {
      const from = halts, stopped = () => halts !== from;
      taking++;
      try {
        const early = endTake()?.did, began = early ? await early.work : false;
        if (stopped()) return true;
        if (began && early) {
          // The same command in other words ("next tab, please") was done already. "Again" is read as it was then.
          const all = read(text, '', early.last), a = early.what;
          if (JSON.stringify(all) === JSON.stringify(a)) { say(saidOf(a)); return true; }
          if (all?.kind === 'scroll' && a.kind === 'scroll' && ((all.pages ?? all.amount ?? 1) > 0) === ((a.pages ?? a.amount ?? 1) > 0)) {
            // "Scroll down… five": the three notches already done count. In other units, what was done is enough.
            const left = all.amount && a.amount ? Math.abs(all.amount) - Math.abs(a.amount) : 0;
            const ok = left <= 0 || await run({ kind: 'scroll', amount: Math.sign(all.amount ?? 1) * left });
            if (stopped()) return true;
            last = { at: now(), scroll: all };
            if (ok) { say(saidOf(all)); return true; }
            return false;
          }
        }
        if (!acts()) return false;
        const what = await match(text);
        if (stopped()) return true;
        if (!what || (what.kind === 'click' && !mac)) return false;
        const n = done.length;
        if (!(await run(what))) return stopped();
        if (done.length > n) say(saidOf(what)); // not when it was stopped, or they said no
        return true;
      } finally { taking--; }
    },
    /** Something is being done, or about to be. */
    busy: () => !!running || taking > 0,
    /** Waits for a command that's still running, so note() has it. */
    async settled() {
      if (!work) return;
      /** @type {any} */
      let t;
      await Promise.race([work, new Promise((r) => { t = setTimeout(r, SETTLE_MS); })]);
      clearTimeout(t);
    },
    /** For the model's next message: what happened without it. "Again" then no longer means the last scroll. */
    note() {
      const n = done;
      done = []; last = null;
      return n.length ? `(Already done for them since your last reply, so don't do it again: ${n.slice(-8).join(' ')})` : '';
    },
    /** Esc twice, Stop, or a stricter mode. Nothing more of a request in progress runs. True: there was one. */
    stop() { endTake(); halts++; const was = !!running || taking > 0; running?.abort(); return was; },
  };
}
