// @ts-check
// Runs an act_in_app plan through the hands helper. The helper stops *before* a step that needs the user's yes or their
// real pointer and says which; this asks, then sends the rest of the plan. The asking itself comes from tools.mjs.

import { isShare } from '../safety/riskwords.mjs';

/** @typedef {{ do: string, id?: number, key?: string, text?: string, label?: string, said?: { kind: string, label: string }[], [k: string]: any }} Step */
/** where: the app and site the button is in, as the helper read it (safety/standingyes.mjs).
 *  @typedef {{ kind: string, label: string, app?: string, step: Step, where?: any }} Risk */

const CLICKS = new Set(['click', 'click_text', 'click_at', 'drag']);
/** Whether a step is the same click as the one written right before it. @param {Step | undefined} a @param {Step | undefined} b */
const sameClick = (a, b) => {
  const id = (/** @type {Step} */ s) => JSON.stringify([s.do, s.how, s.id, s.text, s.near, s.x, s.y, s.to && JSON.stringify([s.to.text, s.to.id, s.to.x, s.to.y])].map((v) => (typeof v === 'string' ? v.trim().toLowerCase() : v ?? null)));
  return !!a && !!b && CLICKS.has(b.do) && id(a) === id(b);
};
// ponytail: the same click this many times in a row, then the plan ends and the model looks. A small model can write one
// line until it runs out of room (Freefall's pull request #3019: 60 clicks on one spot). Raise it if real work (a plus
// button) gets cut off.
export const SAME_CLICKS = 5;
/** What a click step did, in one word. @param {{ how?: string }} s */
export const clickVerb = (s) => (s.how === 'double' ? 'double-clicked' : s.how === 'right' ? 'right-clicked' : 'clicked');
/** A plan up to where one click repeats without end, and what to tell the model then. @param {Step[]} steps */
export function cutRepeats(steps) {
  for (let i = 1, n = 1; i < steps.length; i++) {
    n = sameClick(steps[i - 1], steps[i]) ? n + 1 : 1;
    if (n <= SAME_CLICKS) continue;
    let all = n;
    while (sameClick(steps[i], steps[i + all - n + 1])) all++;
    return { steps: steps.slice(0, i), note: `\nThe same click was written ${all} times in a row. Only the first ${SAME_CLICKS} ran; the others and every step after them did not run. Look at what they changed, then click again only if it's still needed.` };
  }
  return { steps, note: '' };
}
/** What a question is about: the same button in the same place gives the same words. @param {any} err */
const aboutOf = (err) => JSON.stringify([err.kind, err.label, err.where?.bundle, err.where?.site, err.where?.near]);

/** @param {{ steps: Step[], [k: string]: any }} plan
 *  @param {{ send: (plan: any) => Promise<any>, mode: () => string, askDrive: (step: Step) => Promise<boolean>, askRisk: (risk: Risk) => Promise<boolean>, userName?: string, signal?: AbortSignal, start?: { from: number, done: string[] } }} o
 *  start: the steps before these already ran, on their own (earlystep.mjs): how many, and what they did.
 *  @returns {Promise<any>} the helper's result, with everything done in `done` */
export async function runPlan(plan, { send, mode, askDrive, askRisk, userName = 'The user', signal, start = { from: 0, done: [] } }) {
  let from = start.from, borrow = false, risked = { at: -1, about: '' };
  /** @type {Set<string>} */
  const asked = new Set();
  let steps = plan.steps;
  /** @type {string[]} */
  const done = [...start.done];
  for (;;) {
    try {
      const res = await send({ ...plan, steps, mode: mode(), ...(borrow ? { borrow: true } : {}) });
      // The mode was changed to Dry run while a question was open: what the helper did is look.
      if (res.dry) throw new Error(`The mode is Dry run now, so the rest was not done.${done.length ? ` Done before it: ${done.join(', ')}.` : ''}`);
      return { ...res, done: [...done, ...(res.done ?? [])] };
    } catch (/** @type {any} */ err) {
      const at = Number.isInteger(err?.at) ? err.at : -1, step = steps[at];
      const key = JSON.stringify([err?.needs, from + at, err?.kind, err?.label]);
      if (!step || !['drive', 'yes'].includes(err.needs) || asked.has(key)) {
        // An ordinary failure. Steps are numbered from where this part began, so count from the start again.
        if (from) err.message = String(err.message).replace(/^Step (\d+)/, (/** @type {string} */ _, /** @type {string} */ n) => `Step ${+n + from}`);
        throw done.length ? Object.assign(err, { done: [...done, ...(err.done ?? [])], ...(done.length > start.done.length ? { partial: true } : {}) }) : err;
      }
      asked.add(key);
      done.push(...(err.done ?? []));
      const label = String(err.label ?? '');
      // Send (delete, pay) written twice in a row: the copy was planned before anyone saw what the first one did, and a yes
      // for the rest of the request, or for good, would let every copy through. A dialog's own button is another place.
      if (err.needs === 'yes') {
        const now = from + at - start.from, about = aboutOf(err);
        if (risked.at === now - 1 && risked.about === about && sameClick(plan.steps[now - 1], plan.steps[now])) {
          throw Object.assign(new Error(`"${label}" was clicked once, not twice. The plan had that click twice in a row, so the copy and every step after it did not run. Look at what the first click did, then click it again only if it's still needed.`), { done: [...done], partial: true });
        }
        risked = { at: now, about };
      }
      const yes = err.needs === 'drive' ? await askDrive(step) : await askRisk({ kind: String(err.kind ?? 'send'), label, step, ...(err.where ? { where: err.where } : {}) });
      if (signal?.aborted) throw new Error('Stopped.');
      if (!yes) {
        const what = err.needs === 'drive' ? "so I didn't use the mouse" : `so I didn't ${err.kind === 'password' ? 'type the password' : err.kind === 'card' ? `type in ${label ? `"${label}"` : 'that field'}` : label ? `do "${label}"` : 'do it'}`;
        throw Object.assign(new Error(`${userName} said no (or didn't answer), ${what}. Nothing after it ran.${done.length ? ` Done before it: ${done.join(', ')}.` : ''} Don't try it another way; ask what they'd like instead.`), { done: [...done], partial: done.length > 0, declined: true });
      }
      if (err.needs === 'drive') borrow = true;
      from += at;
      steps = steps.slice(at);
      // Saying yes took their pointer to the button: the click still goes to where they pointed when they asked.
      if (step.pointer && Array.isArray(err.spot)) { const { pointer: _p, ...rest } = steps[0]; steps = [{ ...rest, x: err.spot[0], y: err.spot[1], global: true }, ...steps.slice(1)]; }
      // Exactly what they said yes to goes along: the helper asks again when it is something else by now.
      if (err.needs === 'yes') steps = [{ ...steps[0], said: [...(step.said ?? []), { kind: String(err.kind ?? ''), label }] }, ...steps.slice(1)];
    }
  }
}

/** The question for a step that can't be undone. Never shows what would be typed. @param {Risk} risk */
export function riskQuestion({ kind, label, app = '', step }) {
  const where = app && !/^(front|browser)$/i.test(app) ? ` in ${app}` : '';
  if (kind === 'password') return `Type a password${where}?${label ? ` It goes in "${label}".` : ''}`;
  if (kind === 'card') return `Type card, bank or security code details${where}?${label ? ` It goes in "${label}".` : ''}`;
  if (kind === 'quit') return `Quit ${where ? app : 'the app in front'}? Anything you haven't saved there could be lost.`;
  if (kind === 'close') return `Close the window or tab${where || ' in front'}? Anything you haven't saved there could be lost.`;
  if (kind === 'run' && step.how === 'right') return `Open the menu of "${label}"${where}? I can't tell whether it's a program, and its menu can start it.`;
  if (kind === 'run') return `Open "${label}"${where}? I can't tell whether it's a program.`;
  if (step.do === 'drag') {
    const what = step.text || step.label;
    return `Drop ${what ? `"${what}"` : 'it'} on "${label}"${where}? ${kind === 'delete' ? 'That deletes it.' : isShare(kind) ? 'It would hand over personal data.' : 'It could delete, pay, send or sign out.'}`;
  }
  if (isShare(kind)) return `${step.do === 'key' ? 'Press' : 'Click'} "${label}"${where}? It would hand over personal data.`;
  if (step.do === 'key' || ['type', 'fill', 'set'].includes(step.do)) {
    if (kind === 'send') return `Send this message${where}?`;
    if (kind === 'delete' && !/^delete\b/i.test(label)) return `Delete ${label || 'this'}${where}?`;
    return `Press "${label}"${where}? It could delete, pay, send or sign out.`;
  }
  return `Click "${label}"${where}? It could delete, pay, send or sign out.`;
}

const VERB = /** @type {Record<string, string>} */ ({ click: 'click', click_text: 'click', press_button: 'click', click_at: 'click the marked spot', fill: 'fill', set: 'fill', type: 'type', choose: 'choose from', focus: 'click into', key: 'press', scroll: 'scroll' });
/** A dry run's result in words, for the model. @param {{ window: { app: string }, plan: any[] }} res */
export function dryRunText(res) {
  const lines = res.plan.filter((s) => s.do !== 'wait' && s.do !== 'wait_for').map((s) => {
    const name = s.label ? (s.do === 'key' || s.do === 'scroll' ? ` ${s.label}` : ` "${s.label}"`) : '';
    return `${s.i + 1}. ${s.how ? `${s.how}-` : ''}${VERB[s.do] ?? s.do}${name}${s.to ? ` to ${s.to.label ? `"${s.to.label}"` : 'the marked spot'}` : ''}${s.asks ? ' (would ask first)' : ''}${s.later ? ' (shows up after an earlier step)' : ''}${s.missing ? ' (not found: check the exact words)' : ''}`;
  });
  return `Dry run in ${res.window.app}. Nothing was clicked or typed; the places are marked on screen. It would:\n${lines.join('\n')}`;
}
