// @ts-check
// The abilities Jarvis has built in (weather, YouTube, computer settings, ...): what the old Python "skills" did, now in Node.
// A skill file in builtin/ describes one tool; this turns them into tools with the rules every tool has: the mode, Private mode,
// the question for what can't be undone, and plain errors. Written fresh from the tools' behaviour and the services' public docs.
import { SKILLS } from './builtin/index.mjs';

/** @typedef {'read' | 'change' | 'danger'} Risk
 *  read: only looks. change: acts, so Background and Drive only. danger: acts and asks first, also with "Skip Allow prompts" on.
 *  @typedef {{ stdout: string, stderr: string, err: (Error & { code?: number | string, signal?: string }) | null }} RunResult
 *  @typedef {{
 *    fetch: (url: string, init?: RequestInit) => Promise<Response>,
 *    run: (cmd: string, args: string[], opts?: object) => Promise<RunResult>,
 *    open: (target: string, app?: string) => Promise<string>,
 *    act: (target: string, steps: Record<string, any>[], o?: { approved?: string }) => Promise<string>, look: (target: string) => Promise<string>,
 *    confirm: (question: string) => Promise<boolean>, checkRead: (path: string) => string, mayWrite: (path: string) => Promise<string>,
 *    page?: (url: string, max?: number) => Promise<string>, search?: (query: string, o?: { recent?: string, max?: number }) => Promise<string>,
 *    words?: (sound: Buffer, o?: { mime?: string, lang?: string }) => Promise<string>,
 *    made?: import('../screen/madefiles.mjs').MadeFiles, paint?: import('../models/pictures.mjs').Painter,
 *    show?: (card: Record<string, any>) => Promise<boolean>,
 *    hands: (...args: string[]) => Promise<any>, home: string, platform: NodeJS.Platform, userName: string, now: () => number, signal?: AbortSignal,
 *  }} SkillEnv
 *  What a skill gets from outside.
 *  fetch: refuses addresses on this computer or network. run: one program with its arguments, never a shell or the user's words
 *  as code. open, act, look: the open, act_in_app and read_window tools with all their checks; target is 'front' or an app's name.
 *  approved: the kind of risk ('send') they already said yes to through confirm, for this one call. confirm: always asks.
 *  page: a web page as text; it throws when that can't be read. search: what the web search engines find, as text.
 *  words: what is said in a recording; not given where nothing can listen.
 *  made: where files it makes are kept; not given where none may be made. paint: an AI service that makes pictures, for money.
 *  show: puts a card of the skill's own on the screen; whether it's there. Not given where nobody is looking.
 *  checkRead: the real path, or it throws. mayWrite: the same for a file to be made; it throws when file edits are switched off,
 *  and asks before one is overwritten. hands: the Swift helper.
 *  @typedef {{
 *    name: string, description: string, parameters: import('zod').ZodObject<any>, risk: Risk | ((args: any) => Risk),
 *    reachesApps?: boolean, dryRun?: (args: any) => string, question?: (args: any) => string, timeoutMs?: number,
 *    activity?: (args: any) => [string, string],
 *    execute: (args: any, env: SkillEnv) => Promise<string | { content: any[] }>,
 *  }} Skill  reachesApps: whether it touches or names other apps, which Private mode refuses; left out: when it does more than look.
 *  dryRun: what it would have done, in the past ("sent the message"). activity: [while it runs, once done] for the panel. */

/** @type {Map<string, Skill>} */
const byName = new Map(SKILLS.map((s) => [s.name, s]));
export const skillNames = () => [...byName.keys()];

/** How risky a call to this skill is; null when it isn't one of these. @param {string} name @param {any} args @returns {Risk | null} */
export function skillRisk(name, args) {
  const s = byName.get(name);
  if (!s) return null;
  try { return typeof s.risk === 'function' ? s.risk(args ?? {}) : s.risk; } catch { return 'danger'; }
}
/** What a dry run says it would have done. @param {string} name @param {any} args */
export function skillDryRun(name, args) {
  const s = byName.get(name);
  try { return s?.dryRun?.(args ?? {}) ?? `run ${name}`; } catch { return `run ${name}`; }
}
/** What the panel shows for it, or null. @param {string} name @param {any} args @returns {[string, string] | null} */
export function skillActivity(name, args) {
  const s = byName.get(name);
  try { return s?.activity?.(args ?? {}) ?? null; } catch { return null; }
}
/** The skills that reach other apps (open them, change settings, send, or say which are running): Private mode refuses them. */
export const reachingSkills = () => SKILLS.filter((s) => s.reachesApps ?? s.risk !== 'read').map((s) => s.name);

/** The skills as tools. makeEnv gives the environment for one call.
 *  @param {(ctx: any) => SkillEnv} makeEnv @param {{ skills?: Skill[] }} [o]
 *  @returns {{ name: string, description: string, parameters: import('zod').ZodObject<any>, execute: (args: any, ctx?: any) => Promise<string | { content: any[] }>, executionMode: 'sequential', timeoutMs: number }[]} */
export function createSkillTools(makeEnv, { skills = SKILLS } = {}) {
  return skills.map((s) => ({
    name: s.name, description: s.description, parameters: s.parameters, executionMode: /** @type {const} */ ('sequential'), timeoutMs: (s.timeoutMs ?? 60_000) + 130_000,
    async execute(args, ctx) {
      // Stop, and running out of time, both reach the ability itself: it must not go on alone after the user was told it stopped.
      const over = new AbortController();
      const signal = ctx?.signal ? AbortSignal.any([ctx.signal, over.signal]) : over.signal;
      const env = makeEnv({ ...ctx, signal });
      const risk = typeof s.risk === 'function' ? s.risk(args) : s.risk;
      if (risk === 'danger' && !s.question) throw new Error(`${s.name} has no question to ask, so it wasn't done.`);
      if (risk === 'danger' && s.question && !(await env.confirm(s.question(args)))) {
        throw new Error(`${env.userName} said no (or didn't answer), so I didn't. Don't try it another way; ask what they'd like instead.`);
      }
      if (ctx?.signal?.aborted) throw new Error('Stopped before it started.');
      /** @type {ReturnType<typeof setTimeout> | undefined} */
      let timer;
      const late = new Promise((_, no) => { timer = setTimeout(() => { no(new Error('That took too long, so I stopped it. Try again in a moment.')); over.abort(); }, s.timeoutMs ?? 60_000); });
      try {
        const out = await Promise.race([s.execute(args, env), late]);
        // Pictures for the model go through as they are.
        return typeof out === 'object' && Array.isArray(out?.content) ? out : String(out ?? '').trim() || 'Done.';
      } finally { clearTimeout(timer); }
    },
  }));
}
