// @ts-check
// The macro desk: keeps the last task that could become a macro, offers to save it, and holds the `macro` tool the AI uses
// when they say "save that as a macro" or "run …". The rules are in macros.mjs, playing one in macrorun.mjs.
import { z } from 'zod';
import { isYes } from '../safety/safety.mjs';
import { cantSave, createMacros, createRecorder, matchRun, nameFor, wordsOf } from './macros.mjs';

/** @typedef {import('./macros.mjs').Macro} Macro @typedef {import('./macros.mjs').Task} Task */

/**
 * play: runs one (macrorun.mjs) and says how it ended. offers: whether to ask at all. changed: the page has something new.
 * @param {{ file: string, userName?: string, ask: (o: any, signal?: AbortSignal) => Promise<string | null>, play: (m: Macro, signal?: AbortSignal) => Promise<import('./macrorun.mjs').Ended>, offers?: () => boolean, changed?: () => void }} deps
 */
export function createMacroDesk({ file, userName = 'The user', ask, play, offers = () => true, changed = () => {} }) {
  const macros = createMacros(file), recorder = createRecorder();
  /** @type {Task | null} */
  let last = null; // the last task that did something, also one that can't be saved (it says why)
  let counted = true; // each task is counted once, however much they talk after it
  /** @type {Set<string>} */
  const unanswered = new Set(); // offers nobody answered: not asked again until the next start
  const same = (/** @type {Task} */ t) => JSON.stringify([t.calls.map((c) => (c.do === 'act' ? [c.app, c.steps.map((s) => ({ ...s, words: !!s.words }))] : c))]);

  /** @param {string} [name] @param {Task | null} [task] */
  async function save(name, task = recorder.sofar() ?? last) {
    const m = await macros.save(task, name);
    if (task === last || (last && task && same(last) === same(task))) last = null;
    changed();
    return m;
  }
  /** Save on the page: the task it shows, whatever is going on now. */
  const saveShown = () => save(undefined, last);
  /** @param {string | undefined} name */
  function named(name) {
    const m = macros.find(name);
    if (!m) throw new Error(`There's no macro called "${name ?? ''}". ${macros.all().length ? `There are: ${macros.all().map((x) => x.name).join(', ')}.` : 'None are saved yet.'}`);
    return m;
  }
  const list = () => macros.all().map((m) => ({ id: m.id, name: m.name, steps: wordsOf(m), more: !!m.finish, runs: m.runs }));

  return {
    begin: recorder.begin, did: recorder.did, other: recorder.other,
    /** The request is over. @param {{ ok: boolean }} o */
    end(o) { const t = recorder.end(o); if (t && t.why !== 'nothing') { last = t; counted = false; changed(); } },
    /** Asks to save the last task when it's worth it. Call it when nothing else is going on; the signal takes the question
     *  away (something more important came up), which is no answer. @param {AbortSignal} [signal] */
    async offer(signal) {
      const t = last;
      if (!t || counted) return;
      counted = true;
      if (!(await macros.worthOffering(t)) || !offers() || unanswered.has(same(t))) return;
      const name = nameFor(t.request);
      unanswered.add(same(t));
      const a = await ask({ placeholder: `You've asked for this before. Save it as a macro called “${name}”? Then “run ${name}” does it at once.`, choices: ['Save', 'No thanks'] }, signal);
      if (signal?.aborted) { unanswered.delete(same(t)); return; }
      if (a === 'No thanks') return void await macros.dontOffer(t);
      if (a === 'Save') await save(undefined, t);
    },
    match: (/** @type {string} */ text) => matchRun(text, macros.all()),
    find: macros.find, ran: macros.ran, save, saveShown,
    /** @param {string} id @param {string} name */
    rename: async (id, name) => { const m = await macros.rename(id, name); changed(); return m; },
    /** @param {string} id */
    remove: async (id) => { const was = await macros.remove(id); changed(); return was; },
    /** For the Macros page. */
    state: () => ({ list: list(), last: last && !cantSave(last) ? { request: last.request, name: nameFor(last.request), steps: wordsOf(last) } : null, offers: offers() }),
    tool: {
      name: 'macro',
      description: `Saved macros: tasks ${userName} did with you before, done again without you deciding each step. save: keeps the last task that worked (or the one you are doing) under a short name; only when ${userName} asks for it. run: when they ask for one by name; if it stops partway you get what was done and carry on. list, rename (to: the new name), remove. Only clicking, filling in fields and opening things can be saved.`,
      parameters: z.object({ op: z.enum(['save', 'run', 'list', 'rename', 'remove']), name: z.string().max(80).optional(), to: z.string().max(80).optional() }),
      executionMode: /** @type {const} */ ('sequential'),
      timeoutMs: 10 * 60_000,
      /** @param {{ op: string, name?: string, to?: string }} args @param {any} [ctx] */
      execute: async ({ op, name, to }, ctx) => {
        if (op === 'list') return list().map((m) => `${m.name}: ${m.steps.join(', ')}${m.more ? ', then you finish it' : ''}`).join('\n') || 'No macros are saved yet.';
        if (op === 'save') { const m = await save(name || undefined); return `Saved as “${m.name}”: ${wordsOf(m).join(', ')}${m.finish ? ', then you finish it' : ''}. Tell them that saying "run ${m.name}" does it.`; }
        const m = named(name);
        if (op === 'rename') return `It is called “${(await macros.rename(m.id, to).then((x) => { changed(); return x; })).name}” now.`;
        if (op === 'remove') {
          if (!isYes(await ask({ placeholder: `Remove the macro “${m.name}”?`, choices: ['Allow', "Don't allow"] }, ctx?.signal))) throw new Error(`${userName} said no (or didn't answer), so it stays.`);
          await macros.remove(m.id); changed();
          return 'Removed.';
        }
        const r = await play(m, ctx?.signal);
        if (r.end === 'done') { await macros.ran(m.id); changed(); return `The macro “${m.name}” ran to the end. Say so in a few words.`; }
        if (r.end === 'ai') return r.note;
        if (r.end === 'told') return r.why;
        throw new Error(r.declined ? `${userName} said no (or didn't answer), so the macro stopped there. Don't try it another way; ask what they'd like instead.` : r.why || 'Stopped.');
      },
    },
  };
}
