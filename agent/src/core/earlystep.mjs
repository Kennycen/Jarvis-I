// @ts-check
// Reads an act_in_app plan while the model is still writing it, so its first step can start before the rest is there.
// Only that one step, and only a click on words or filling a named field: if it turns out not to work, nothing was done
// and the plan runs as usual. Everything else (keys, typing, spots, anything risky or secret) waits for the whole plan.
// tools.mjs runs the step through the hands helper, which checks the mode and asks for a yes as always.
import { SECRET_FIELDS, SECRET_INSIDE, readings, riskyWord } from '../safety/riskwords.mjs';

/** @typedef {{ do: string, [k: string]: any }} Step */

/** push(chunk): the next letters of the call's arguments. Gives the app and the first step, once, when the second step
 *  has begun: a plan of one step is whole by then, and a wait right after a click is best left to one run of the helper. */
export function createPlanReader() {
  let text = '', depth = 0, inString = false, escaped = false, over = false;
  /** @type {{ target: string, step: Step } | null} */
  let first = null;
  let rest = 0; // where what follows the first step begins
  return {
    /** @param {string} chunk @returns {{ target: string, step: Step } | null} */
    push(chunk) {
      if (over) return null;
      const from = text.length;
      text += chunk;
      for (let i = from; i < text.length && !first; i++) {
        const c = text[i];
        if (inString) { if (escaped) escaped = false; else if (c === '\\') escaped = true; else if (c === '"') inString = false; }
        else if (c === '"') inString = true;
        else if (c === '{' || c === '[') depth++;
        else if (c === '}' || c === ']') {
          depth--;
          if (depth < 2) { over = true; return null; } // the list, or the call, ended without a second step
          if (depth > 2 || c !== '}') continue;
          /** @type {any} */
          let o = null;
          try { o = JSON.parse(`${text.slice(0, i + 1)}]}`); } catch { /* not a plan */ }
          if (typeof o?.target !== 'string' || !o.target.trim() || !Array.isArray(o.steps) || o.steps.length !== 1 || typeof o.steps[0]?.do !== 'string') { over = true; return null; }
          first = { target: o.target, step: o.steps[0] }; rest = i + 1;
        }
      }
      if (!first) return null;
      const next = /^\s*,\s*\{\s*"do"\s*:\s*"(\w+)"/.exec(text.slice(rest));
      if (!next) { if (/^\s*\]/.test(text.slice(rest))) over = true; return null; }
      over = true;
      if (['wait', 'wait_for', 'read_window', 'take_screenshot', 'screenshot'].includes(next[1])) return null;
      try { JSON.parse(text); return null; } catch { return first; } // written in one go: nothing to gain
    },
  };
}

/** Listens to one reply of the model. Only its first tool call counts: one before it in that reply hasn't run yet.
 *  @param {(first: { target: string, step: Step }) => void} onStep @returns {(id: string, name: string, json: string) => void} */
export function watchReply(onStep) {
  /** @type {string | null} */
  let first = null;
  const reader = createPlanReader();
  return (id, name, json) => {
    first ??= id;
    if (id !== first || name !== 'act_in_app') return;
    const got = reader.push(json);
    if (got) onStep(got);
  };
}

const SECRET = new RegExp(`(?<!\\p{L})(${SECRET_FIELDS.map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|')})(?!\\p{L})|${SECRET_INSIDE.join('|')}|pass(?:word|code|wort)`, 'iu');
const BAR = /address|search field|smart search|url|location|new tab|omnibox/i; // tools.mjs opens a typed address itself

/** Whether a plan's first step may start before the plan is whole. @param {{ target: string, step: Step }} p */
export function mayStartEarly({ step }) {
  if (step.how) return false; // a double or right click opens something: with the rest of the plan
  if (step.do === 'click_text') return typeof step.text === 'string' && !!step.text.trim() && !BAR.test(step.text) && !riskyWord(step.text);
  if (step.do !== 'fill' || step.id != null || typeof step.field !== 'string' || typeof step.text !== 'string') return false;
  return !!step.field.trim() && !/^\s*\d+\s*$/.test(step.field) && !/[\r\n]/.test(step.text) && !readings(step.field).some((r) => SECRET.test(r));
}

/** @param {any} v @returns {any} */
const sorted = (v) => (v && typeof v === 'object' && !Array.isArray(v) ? Object.fromEntries(Object.keys(v).sort().map((k) => [k, sorted(v[k])])) : v);
/** @param {Step | undefined} a @param {Step | undefined} b */
export const sameStep = (a, b) => !!a && !!b && JSON.stringify(sorted(a)) === JSON.stringify(sorted(b));
