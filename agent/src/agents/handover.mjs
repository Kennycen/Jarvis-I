// @ts-check
// Who does what in a Live call. The call's model talks and does a step or two in an app itself; the rest of a longer task
// goes to a worker: an operator agent (agents.mjs) on the "Computer use" model, else the chat's. The prompt alone didn't
// make that happen, so act_in_app stops here after IN_CALL_STEPS. With one AI for everything the call does it all (callWorker). This only ever refuses a step: what the worker may do
// is decided by the same mode and safety rules as always.
import { clickVerb } from '../core/actplan.mjs';
import { redact, secretish } from '../core/brain.mjs';

/** Who a call hands a longer task to; null: the call does it itself. The same service's chat model is no help: it is
 *  the smaller one, and starts from nothing in the middle of a task. A model they picked for working in apps is.
 *  @template {{ provider: string }} P @param {P | null} pick who could work @param {{ talks: string, picked?: boolean }} o talks: the call's service */
export const callWorker = (pick, { talks, picked = false }) => (pick && (picked || pick.provider !== talks) ? pick : null);

/** How many steps that change something a call does itself, per request. */
export const IN_CALL_STEPS = 2;
const TALK_CHARS = 1500, DONE_KEPT = 8;

const line = (/** @type {unknown} */ s, n = 60) => { const t = String(s ?? '').replace(/\s+/g, ' ').trim(); return t.length > n ? `${t.slice(0, n - 1)}…` : t; };
/** Only looks, waits, or closes a menu. @param {any} s */
const quiet = (s) => ['scroll', 'wait', 'wait_for', 'focus', 'read_window', 'take_screenshot', 'screenshot'].includes(s?.do) || (s?.do === 'key' && /^(escape|esc)$/i.test(String(s.key ?? '').trim()));
const stepsOf = (/** @type {any} */ args) => (Array.isArray(args?.steps) ? args.steps : []);

/** Whether an act_in_app call changes something. @param {any} args */
export const changesApp = (args) => stepsOf(args).some((/** @type {any} */ s) => !quiet(s));

/** What an act_in_app call did, in a few words: never what was typed. @param {any} args */
export function stepWords(args) {
  const said = stepsOf(args).filter((/** @type {any} */ s) => !quiet(s)).map((/** @type {any} */ s) => {
    const name = line(s.field ?? s.near);
    if (s.do === 'click_text' || s.do === 'click') return `${clickVerb(s)} ${s.text ? `"${line(s.text)}"` : 'a control'}`;
    if (s.do === 'click_at') return `${clickVerb(s)} a spot`;
    if (s.do === 'drag') return `dragged ${s.text ? `"${line(s.text)}"` : 'something'}`;
    if (s.do === 'fill' || s.do === 'set') return name ? `filled in "${name}"` : 'filled in a field';
    if (s.do === 'choose') return `picked "${line(s.option ?? s.text)}"`;
    if (s.do === 'key') return `pressed ${line(s.key, 20)}`;
    return 'typed text';
  });
  return `${line(args?.target ?? 'the app in front', 40)}: ${said.join(', ')}`;
}

/**
 * request: the current request's number (a new one each time they speak). inCall: a tool call now comes from the Live
 * call. worker: who takes longer tasks ({ name }), null when nobody can. working: a worker is on the screen now.
 * @param {{ request: () => unknown, inCall: () => boolean, worker: () => { name: string } | null, working?: () => boolean, log?: (kind: string, data: any) => void }} o
 */
export function createHandover({ request, inCall, worker, working = () => false, log = () => {} }) {
  /** @type {{ req: unknown, did: string[], n: number, alone: boolean }} alone: the hand-over didn't start, so the call does it */
  let now = { req: null, did: [], n: 0, alone: false };
  const current = () => { const req = request(); if (now.req !== req) now = { req, did: [], n: 0, alone: false }; return now; };
  /** @param {any} t */
  function wrapOne(t) {
    const run = t.execute;
    /** @this {any} @param {any} args @param {any} ctx */
    t.execute = async function execute(args, ctx) {
      if (!inCall()) return run.call(this, args, ctx);
      const mine = current();
      if (t.name === 'send_agent') {
        try { return await run.call(this, args, ctx); } catch (e) { mine.alone = true; throw e; }
      }
      if (!changesApp(args)) return run.call(this, args, ctx);
      if (working()) throw new Error("Nothing was done: your operator is working on the screen, and two would fight over the mouse and keys. Pass it on with tell_agent, or stop it first with stop_agent if they ask for that.");
      const who = mine.n >= IN_CALL_STEPS && !mine.alone ? worker() : null;
      if (who) {
        log('handover', { steps: mine.n });
        throw new Error(`Nothing was done: this is more than ${IN_CALL_STEPS} steps, so ${who.name} does the rest while you keep talking. Call send_agent with type operator now. In the brief: what they want, every app, page, name and value, what is left to do and what done looks like. What you did already is passed on for you. If it was finished already, just say so.`);
      }
      const out = await run.call(this, args, ctx);
      mine.n++; mine.did = [...mine.did, stepWords(args)].slice(-DONE_KEPT);
      return out;
    };
  }
  return {
    /** @param {any[]} tools */
    wrap(tools) { for (const t of tools) if (t.name === 'act_in_app' || t.name === 'send_agent') wrapOne(t); return tools; },
    /** The worker started and then broke down: the call finishes this request itself. */
    failed() { current().alone = true; },
    /** What the call did for this request, for the worker. */
    done: () => [...current().did],
  };
}

/**
 * What a worker is told about the call besides its brief; '' for nothing. talk: the last things said, oldest first.
 * @param {{ name: string, talk?: { who: string, text: string }[], done?: string[], facts?: string[] }} o
 */
export function callContext({ name, talk = [], done = [], facts = [] }) {
  /** @type {string[]} */
  const said = [];
  let room = TALK_CHARS;
  for (const m of [...talk].reverse()) {
    if (secretish(m.text)) continue;
    const t = `${m.who === 'user' ? name : 'Jarvis'}: ${line(redact(m.text), 400)}`;
    if (t.length > room) break;
    said.unshift(t); room -= t.length + 1;
  }
  return [
    said.length ? `The last things said in the call (background: the brief says what to do):\n${said.join('\n')}` : '',
    done.length ? `Already done in the call, so look at the screen first and don't do these again:\n${done.map((d) => `- ${d}`).join('\n')}` : '',
    facts.length ? `What is known about ${name} (background; for a form, use the values that fit, and never put any of it where the task doesn't ask for it):\n${facts.map((f) => `- ${f}`).join('\n')}` : '',
  ].filter(Boolean).join('\n\n');
}

/** Which AIs are at work, for Home and the AI models page. One line that says whether it's one AI or several.
 *  @param {{ talks: string, works: string, types: string, worker?: string }} o talks: who a Live call is with ('' in Classic).
 *  works: who does the longer tasks ('' when the mode allows none). types: the main AI. worker: the model that does those
 *  tasks, when it isn't the main AI's.
 *  @returns {{ line: string, tasks: boolean, worker: string }} */
export function whoDoes({ talks, works, types, worker = '' }) {
  const who = [...new Set([talks, types, works].filter(Boolean))];
  const line = !who.length ? '' : who.length < 2 ? `${who[0]} does it all.` : `${who.slice(0, -1).join(', ')} and ${who.at(-1)} share the work.`;
  return { line, tasks: !!works, worker };
}
