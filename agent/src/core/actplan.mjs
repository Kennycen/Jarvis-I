// @ts-check
// Runs an act_in_app plan through the hands helper. The helper stops *before* a step that needs the user's yes or their
// real pointer and says which; this asks, then sends the rest of the plan. The asking itself comes from tools.mjs.

/** @typedef {{ do: string, id?: number, key?: string, text?: string, label?: string, said?: { kind: string, label: string }[], [k: string]: any }} Step */
/** where: the app and site the button is in, as the helper read it (safety/standingyes.mjs).
 *  @typedef {{ kind: string, label: string, app?: string, step: Step, where?: any }} Risk */

/** @param {{ steps: Step[], [k: string]: any }} plan
 *  @param {{ send: (plan: any) => Promise<any>, mode: () => string, askDrive: (step: Step) => Promise<boolean>, askRisk: (risk: Risk) => Promise<boolean>, userName?: string, signal?: AbortSignal, start?: { from: number, done: string[] } }} o
 *  start: the steps before these already ran, on their own (earlystep.mjs): how many, and what they did.
 *  @returns {Promise<any>} the helper's result, with everything done in `done` */
export async function runPlan(plan, { send, mode, askDrive, askRisk, userName = 'The user', signal, start = { from: 0, done: [] } }) {
  let from = start.from, borrow = false;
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
  const lines = res.plan.filter((s) => s.do !== 'wait').map((s) => {
    const name = s.label ? (s.do === 'key' || s.do === 'scroll' ? ` ${s.label}` : ` "${s.label}"`) : '';
    return `${s.i + 1}. ${VERB[s.do] ?? s.do}${name}${s.asks ? ' (would ask first)' : ''}${s.later ? ' (shows up after an earlier step)' : ''}${s.missing ? ' (not found: check the exact words)' : ''}`;
  });
  return `Dry run in ${res.window.app}. Nothing was clicked or typed; the places are marked on screen. It would:\n${lines.join('\n')}`;
}
