// @ts-check
// Plays a macro (macros.mjs) through the same open and act_in_app tools the AI uses, so the mode, Private mode, the
// questions and the hands-off apps apply as they do for it. A step that isn't there any more goes to the AI. A no, a stop
// or a rule that refuses ends it: handing that over would ask the AI to find a way round the no.
import { stepsOf, wordOf, wordsOf } from './macros.mjs';

/** @typedef {{ end: 'done' } | { end: 'told', why: string } | { end: 'stopped', declined: boolean, why: string } | { end: 'ai', note: string }} Ended */
const WAITS = [400, 800, 1200, 1600]; // a page or an app that is still opening: about 4 s
// The first step's place isn't on screen (yet). Nothing of the call has run then.
const NOT_YET = /^(?:Step 1: no\b|No matching window)/i;
// Said by the hands helper: an app or a spot it never touches, Private mode, or it was stopped.
const REFUSED = /^Blocked\b|Blocked for safety|Private mode is on|^Stopped\b/i;
const TOOK_OVER = /using the mouse/i; // the user took the mouse back; the rest of that text is meant for the AI

/**
 * open, act: the tools' execute. mode(): the mode now. said: their request, for the AI's note.
 * @param {import('./macros.mjs').Macro} macro
 * @param {{ open: (args: any, ctx: any) => Promise<unknown>, act: (args: any, ctx: any) => Promise<unknown>, mode: () => string, sleep?: (ms: number) => Promise<unknown> }} deps
 * @param {AbortSignal} [signal] @returns {Promise<Ended>}
 */
export async function runMacro(macro, { open, act, mode, sleep = (ms) => new Promise((r) => { setTimeout(r, ms); }) }, signal) {
  const acts = () => mode() === 'background' || mode() === 'drive';
  if (!acts()) return { end: 'told', why: `${mode() === 'guide' ? 'Guide mode' : 'Dry run'} is on, so I didn't run it. It would ${wordsOf(macro).join(', ')}${macro.finish ? ', and then finish by looking at the screen' : ''}.` };
  const ctx = { signal, toolCallId: `macro-${macro.id}`, saved: true }; // saved: these steps ran before (cutRepeats in actplan.mjs)
  /** @type {string[]} */
  const done = [];
  const changed = () => stopped(false, 'The mode was changed, so I stopped the macro.');
  const stopped = (declined = false, why = '') => /** @type {Ended} */ ({ end: 'stopped', declined, why });
  for (const call of macro.calls) {
    if (signal?.aborted) return stopped();
    if (!acts()) return changed();
    const words = call.do === 'open' ? [`open ${call.target}`] : call.steps.map(wordOf);
    for (let tries = 0; ; tries++) {
      try {
        if (call.do === 'open') await open({ target: call.target, ...(call.app ? { app: call.app } : {}) }, ctx);
        else await act({ target: call.app, steps: stepsOf(call, macro.request) }, ctx);
        if (!acts()) return changed(); // in Dry run it only looked
        done.push(...words);
        break;
      } catch (/** @type {any} */ err) {
        const why = String(err?.message ?? err);
        if (signal?.aborted) return stopped();
        if (err?.declined) return stopped(true);
        if (!acts()) return changed();
        if (TOOK_OVER.test(why)) return stopped(false, "You were using the mouse or keyboard, so I stopped the macro. Run it again when you're ready.");
        if (err?.refused || REFUSED.test(why)) return stopped(false, why);
        const ran = !!err?.partial || !!err?.done?.length;
        if (call.do === 'act' && !ran && tries < WAITS.length && NOT_YET.test(why)) {
          await sleep(WAITS[tries]);
          if (signal?.aborted) return stopped();
          if (!acts()) return changed();
          continue;
        }
        return { end: 'ai', note: note(macro, done, `It stopped at: ${words.join('; ')}.${!ran && (call.do === 'open' || NOT_YET.test(why)) ? ' None of that was done.' : ' The first of those steps may have run already: look before doing them again.'} (${why.slice(0, 200)})`) };
      }
    }
  }
  return macro.finish ? { end: 'ai', note: note(macro, done, 'The macro only knows this far; the rest is yours, from what is on screen now.') } : { end: 'done' };
}
/** @param {import('./macros.mjs').Macro} macro @param {string[]} done @param {string} rest */
const note = (macro, done, rest) => `Their saved macro “${macro.name}” was run. Done already, don't repeat it: ${done.length ? done.join('; ') : 'nothing'}. ${rest} Look at the screen, then finish the request.`;
