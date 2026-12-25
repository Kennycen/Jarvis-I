// @ts-check
// From a question to a picture on the screen: opens the window at once, asks the AI for the program, has the window
// check it, and shows it only when nothing is wrong. What's wrong goes back to the AI once. The window and what it may
// do are the shell's (apps/desktop/src-tauri/src/visual.rs); the page in it is apps/desktop/ui/visual.
import { parseVisual } from './parse.mjs';
import { visualInput, visualPrompt } from './prompt.mjs';

/** @typedef {{ what?: string, goal?: string, facts?: string, change?: string }} Brief  change: to the one that is up
 *  @typedef {{ what: string, title: string, summary: string, program: string, lang: string }} Up
 *  @typedef {'closed' | 'replaced' | 'stopped' | 'no-reply' | 'problems' | 'window'} Why
 *  @typedef {{ ok: true, title: string, summary: string } | { ok: false, why: Why }} Result
 *  @typedef {{ what?: string, id?: string, problems?: string[], error?: string }} PageNews */

const TRIES = 2;
const LOOPS = 'The program never finished: it loops for ever, or does far too much.';
/** Why a run ended before it was done. */
class Ended extends Error { constructor(/** @type {Why} */ why) { super(why); this.why = why; } }

/** @param {{ ask: (o: { system: string, text: string, signal: AbortSignal }) => Promise<string>, send: (msg: object) => void,
 *    froze?: () => void, log?: (kind: string, data: object) => void, checkMs?: number }} o
 *  ask: one request to the AI that makes visuals. send: to the shell. froze: one stopped answering after it was shown. */
export function createVisualDesk({ ask, send, froze = () => {}, log = () => {}, checkMs = 8000 }) {
  /** @type {Up | null} */ let up = null;
  /** @type {{ stop: AbortController, heard: ((m: PageNews) => void) | null, id: string } | null} */ let now = null;
  let open = false, count = 0;
  /** @type {Up | null} what the window that is open shows; a new window shows nothing. */ let shown = null;
  const tell = (/** @type {object} */ m) => send({ type: 'visual', ...m });
  const end = (/** @type {Why} */ why) => { now?.stop.abort(new Ended(why)); now = null; };

  /** Loads a program into the window → what's wrong with it. @param {NonNullable<typeof now>} run @param {{ title: string, program: string, lang: string }} v @returns {Promise<string[]>} */
  function check(run, v) {
    return new Promise((resolve, reject) => {
      const late = setTimeout(() => done([LOOPS]), checkMs), stopped = () => { clearTimeout(late); reject(run.stop.signal.reason); };
      const done = (/** @type {string[]} */ problems) => { clearTimeout(late); run.heard = null; run.stop.signal.removeEventListener('abort', stopped); resolve(problems); };
      run.stop.signal.addEventListener('abort', stopped, { once: true });
      run.id = `v${++count}`;
      run.heard = (m) => { if (m.what === 'stuck') done([LOOPS]); else if (m.id === run.id) done((m.problems ?? []).map(String)); };
      tell({ do: 'load', id: run.id, title: v.title, program: v.program, lang: v.lang });
    });
  }

  /** @param {Brief} brief @param {{ signal?: AbortSignal, lang?: string }} [o] @returns {Promise<Result>} */
  async function run(brief, { signal, lang = 'en' } = {}) {
    end('replaced');
    const mine = now = { stop: new AbortController(), heard: null, id: '' }, before = brief.change ? up : null, what = brief.what || before?.what || '';
    const stop = () => { if (now === mine) { now = null; settle(); } mine.stop.abort(new Ended('stopped')); };
    // Nothing new to show: what was there stays, or comes back; without one the window goes.
    const settle = () => {
      if (!up) { tell({ do: 'close' }); open = false; } else if (open && shown === up) tell({ do: 'idle' });
      else { if (!open) tell({ do: 'open', drawing: up.title }); open = true; shown = up; const id = `v${++count}`; tell({ do: 'load', id, title: up.title, program: up.program, lang: up.lang }); tell({ do: 'show', id }); }
    };
    const drawing = (brief.change || what).replace(/\s+/g, ' ').slice(0, 80), started = Date.now();
    const start = () => { tell({ do: 'open', drawing }); open = true; };
    if (signal?.aborted) { now = null; return { ok: false, why: 'stopped' }; }
    signal?.addEventListener('abort', stop, { once: true });
    /** @type {Why} */ let why = 'problems';
    /** @type {string[]} */ let problems = [];
    start();
    try {
      let input = visualInput({ ...brief, what, before: before?.program });
      for (let n = 1; n <= TRIES; n++) {
        why = 'no-reply';
        const text = await Promise.race([ask({ system: visualPrompt(), text: input, signal: mine.stop.signal }), new Promise((_, no) => { mine.stop.signal.addEventListener('abort', () => no(mine.stop.signal.reason), { once: true }); })]);
        why = 'problems';
        let program = '';
        try {
          const v = parseVisual(String(text));
          program = v.program;
          const next = { what, title: v.title, summary: v.summary, program, lang: v.lang ?? lang };
          if (!open) start(); // the one before froze and took the window with it, or this one's first try did
          problems = await check(mine, next);
          if (!problems.length) {
            up = shown = next; now = null;
            tell({ do: 'show', id: mine.id });
            log('visual', { ok: true, tries: n, ms: Date.now() - started, letters: program.length });
            return { ok: true, title: v.title, summary: v.summary };
          }
        } catch (e) {
          if (e instanceof Ended) throw e;
          problems = [/** @type {Error} */ (e).message]; program = /** @type {any} */ (e).program ?? '';
        }
        log('visual_problems', { try: n, problems: problems.slice(0, 6) });
        input = program ? visualInput({ what, goal: brief.goal, facts: brief.facts, before: program, problems }) : visualInput({ ...brief, what, before: before?.program, problems });
      }
    } catch (e) {
      if (e instanceof Ended) { log('visual', { ok: false, why: e.why }); return { ok: false, why: e.why }; }
      if (why !== 'no-reply') throw e;
      log('visual_error', { error: String(/** @type {any} */ (e)?.message ?? e).slice(0, 300) });
    } finally { signal?.removeEventListener('abort', stop); }
    now = null;
    settle();
    log('visual', { ok: false, why, ms: Date.now() - started });
    return { ok: false, why };
  }

  return {
    run,
    /** What the shell passes on from the window. @param {PageNews} m */
    onPage(m) {
      if (m.what === 'checked') { if (m.id === now?.id) now?.heard?.(m); return; }
      if (!['stuck', 'closed', 'window'].includes(String(m.what))) return;
      open = false; shown = null;
      // The one being checked. With none being checked, it was the one on show: that doesn't come back.
      if (m.what === 'stuck' && now) { if (now.heard) now.heard(m); else up = null; return; }
      const had = up;
      up = null;
      if (m.what === 'stuck') { if (had) { log('visual_froze', {}); froze(); } } else end(m.what === 'closed' ? 'closed' : 'window');
    },
    /** Closes what is up or being made. Whether there was anything. */
    close() {
      const was = open || !!now;
      end('stopped');
      if (was) tell({ do: 'close' });
      up = shown = null; open = false;
      return was;
    },
    /** The one on the screen. */
    get up() { return up; },
  };
}
