// @ts-check
// Macros: a task that worked, kept so "run <name>" does it again without the AI. What is kept is names: the app, the words
// on a button, the name of a field. Never a place on screen, never typed text (only which words of the request went in),
// never a request that reads like it holds a secret. A step that can't be kept that way is left to the AI.
// macrorun.mjs plays them. Rules adapted from Freefall's tasks/routines.py (https://github.com/walidboulanouar/freefall), under this licence:
//
// MIT License. Copyright (c) 2026 Freefall contributors
// Permission is hereby granted, free of charge, to any person obtaining a copy of this software and associated
// documentation files (the "Software"), to deal in the Software without restriction, including without limitation the
// rights to use, copy, modify, merge, publish, distribute, sublicense, and/or sell copies of the Software, and to permit
// persons to whom the Software is furnished to do so, subject to the following conditions: The above copyright notice and
// this permission notice shall be included in all copies or substantial portions of the Software.
// THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO THE
// WARRANTIES OF MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE AUTHORS OR
// COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR
// OTHERWISE, ARISING FROM, OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE SOFTWARE.
import { createHash, randomBytes } from 'node:crypto';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { writeJson } from '../memory/store.mjs';
import { skillRisk } from '../skills/builtin.mjs';

export const MAX_MACROS = 40, MAX_STEPS = 40, MAX_NAME = 60, MAX_REQUEST = 600, MAX_LABEL = 200, MAX_SEEN = 100;

/** @typedef {{ do: string, text?: string, how?: string, near?: string, field?: string, option?: string, words?: [number, number], key?: string, direction?: string, amount?: number, to_end?: boolean, seconds?: number }} MacroStep
 *  @typedef {{ do: 'open', target: string, app?: string } | { do: 'act', app: string, steps: MacroStep[] }} Call
 *  @typedef {{ request: string, calls: Call[], finish: 'ai' | null, why?: string }} Task  why: it can't be a macro
 *  @typedef {{ id: string, name: string, request: string, calls: Call[], finish: 'ai' | null, runs: number, at: number }} Macro */

// ---------- secrets ----------
const SECRET_WORD = /pass\s?(?:word|code|phrase|wort)s?|\bpasswd\b|contrase(?:ñ|n)a|mot de passe|\bsenha\b|\bparola d'ordine\b|wachtwoord|парол|كلمة (?:ال)?(?:مرور|سر)|סיסמ|密码|密碼|パスワード|비밀번호|\bapi[ -]?keys?\b|\bsecret key\b|\baccess token\b|\bcvv\b|\bcvc\b|\biban\b|\bPIN\b(?=\W*\d)|\bpin (?:code|number)\b/iu;
const SECRET_SHAPE = /\b(?:sk|pk|rk|ghp|gho|ghs|xox[abp]|glpat|hf)[-_][\w-]{8,}|\bAIza[\w-]{20,}|\bAKIA[A-Z0-9]{12,}|\beyJ[\w-]{10,}\.|(?:\d[ -]?){13,19}\b|\b(?:code|otp|pin|código|kod)\b\D{0,12}\d{4,8}\b/iu;
/** Whether a line reads like it holds a password, a key, a card number or a sign-in code. @param {unknown} s */
export const readsSecret = (s) => SECRET_WORD.test(String(s ?? '')) || SECRET_SHAPE.test(String(s ?? ''));
const SECRET_PARAM = /(?:^|_)(?:\w*token|\w*key|sig|signature|auth|\w*code|\w*password|pwd|pass|\w*secret|session|session_?id|sid|jwt|otp|ticket|invite|invitation)$/;
/** "inviteCode", "invite-code" → "invite_code". @param {string} k */
const plainKey = (k) => k.replace(/([a-z\d])([A-Z])/g, '$1_$2').replace(/[^A-Za-z\d]+/g, '_').toLowerCase();
const PRIVATE_LINK = /reset|magic|invit|verif|confirm|activat|hook|token|log-?in|sign-?in|unsubscribe/i;
/** A part of an address that is a code and no words: letters mixed with digits, or capitals inside. @param {string} s */
const isCode = (s) => s.split(/[-_.]/).some((p) => p.length >= 8 && ((/\d/.test(p) && /[a-z]/i.test(p)) || /[a-z][A-Z]/.test(p) || /^\d+$/.test(p)));
/** A page that opens for whoever has its address, such as "reset-password/<code>". @param {string} host @param {string} path */
function privateLink(host, path) {
  const parts = path.split('/').filter(Boolean);
  return parts.some((p, i) => isCode(p) && (PRIVATE_LINK.test(host) || parts.slice(0, i).some((x) => PRIVATE_LINK.test(x))));
}
/** An address or a name that may be kept. A mail link carries typed text, so it may not. @param {string} t */
function openable(t) {
  if (!t || t.length > 500 || !oneLine(t)) return false;
  if (!/^[a-z][a-z0-9+.-]*:/i.test(t) || /^[a-z]:[\\/]/i.test(t)) return !readsSecret(t);
  try {
    const u = new URL(t);
    if (!/^https?:$/.test(u.protocol) || u.username || u.password) return false;
    const hash = u.hash.slice(1), [page, ...query] = hash.split('?'); // "#a=1", or a page of its own: "#/inbox?a=1"
    if (privateLink(u.hostname, u.pathname) || privateLink(u.hostname, page)) return false;
    return ![...u.searchParams, ...new URLSearchParams(hash), ...new URLSearchParams(query.join('?'))].some(([k, v]) => (v && SECRET_PARAM.test(plainKey(k))) || SECRET_SHAPE.test(v) || SECRET_WORD.test(v)) && !SECRET_SHAPE.test(u.pathname.replace(/\d+/g, '0'));
  } catch { return false; }
}

// ---------- one step ----------
const oneLine = (/** @type {string} */ s) => !/[\p{Cc}\p{Zl}\p{Zp}]/u.test(s);
/** A label as it can be kept, or ''. @param {unknown} s */
function label(s) {
  const t = String(s ?? '').replace(/\s+/g, ' ').trim();
  return t && t.length <= MAX_LABEL && oneLine(t) ? t : '';
}
const NAMED_KEY = /^(?:return|enter|tab|escape|esc|space|up|down|left|right|arrow ?(?:up|down|left|right)|page ?(?:up|down)|home|end|f\d{1,2})$/i;
/** Keys that only move or are a shortcut. A single letter spells something; delete keys take away more the second time. @param {unknown} k */
function keepKey(k) {
  const s = String(k ?? '').trim();
  if (!s || s.length > 40 || /delete|backspace/i.test(s)) return false;
  const last = s.split('+').at(-1)?.trim() ?? '', mods = s.split('+').slice(0, -1).map((x) => x.trim().toLowerCase());
  return NAMED_KEY.test(last) || (/^[\p{L}\p{N}[\]\-=,./]$/u.test(last) && mods.some((m) => /^(cmd|command|ctrl|control|alt|option)$/.test(m)));
}
/** Where the typed text stands in the request, as [start, length]; null when they didn't say it. @param {string} request @param {unknown} text @returns {[number, number] | null} */
function saidAt(request, text) {
  const t = String(text ?? '').trim();
  if (!t) return null;
  const edge = (/** @type {string | undefined} */ c) => !c || !/[\p{L}\p{N}]/u.test(c);
  for (let i = request.indexOf(t); i >= 0; i = request.indexOf(t, i + 1)) if (edge(request[i - 1]) && edge(request[i + t.length])) return [i, t.length];
  return null;
}
/** A step as a macro keeps it: null when only the AI can do it. `words` in place of text when it comes from the file.
 *  @param {any} s @param {string} request @returns {MacroStep | null} */
function keepStep(s, request) {
  const near = s.near ? { near: label(s.near) } : {};
  if (s.near && !near.near) return null;
  switch (s.do) {
    case 'click_text': case 'click': {
      const text = label(s.do === 'click' ? s.label : s.text);
      return text ? { do: 'click_text', text, ...near, ...(s.how === 'double' || s.how === 'right' ? { how: s.how } : {}) } : null;
    }
    case 'fill': case 'set': {
      const field = label(s.do === 'set' || s.id != null ? s.label : s.field);
      const words = Array.isArray(s.words) ? s.words : saidAt(request, s.text);
      if (!field || /^\d+$/.test(field) || readsSecret(field) || !words || !fits(words, request)) return null;
      return { do: 'fill', field, words: [words[0], words[1]], ...near };
    }
    case 'choose': {
      const field = label(s.id != null ? s.label : s.field), option = label(s.option);
      // A picker with a search box takes typed words too: only what they said themselves is kept.
      return field && !/^\d+$/.test(field) && option && saidAt(request.toLowerCase(), option.toLowerCase()) ? { do: 'choose', field, option } : null;
    }
    case 'key': return keepKey(s.key) ? { do: 'key', key: String(s.key).trim() } : null;
    case 'scroll': {
      if (s.id != null) return null;
      const text = s.text ? label(s.text) : '';
      if (s.text && !text) return null;
      return { do: 'scroll', direction: ['up', 'left', 'right'].includes(s.direction) ? s.direction : 'down', ...(Number.isInteger(s.amount) ? { amount: Math.min(30, Math.max(1, s.amount)) } : {}), ...(s.to_end === true ? { to_end: true } : {}), ...(text ? { text } : {}) };
    }
    case 'wait': return { do: 'wait', seconds: Math.min(5, Math.max(0, Number(s.seconds) || 1)) };
    case 'wait_for': { // words that only stood on the screen aren't kept: a plain wait as long
      const text = label(s.text), seconds = Math.min(10, Math.max(1, Number(s.seconds) || 5));
      return text && saidAt(request.toLowerCase(), text.toLowerCase()) ? { do: 'wait_for', text, seconds } : { do: 'wait', seconds: Math.min(5, seconds) };
    }
    default: return null; // click_at, focus, type: a place, or a field nobody can name
  }
}
/** @param {any} w @param {string} request */
const fits = (w, request) => w.length === 2 && w.every(Number.isInteger) && w[0] >= 0 && w[1] > 0 && w[0] + w[1] <= request.length;
/** Whether a step, as the AI gave it or as it is kept, has to do with a secret. @param {any} s */
const secretStep = (s) => [s.text, s.near, s.field, s.option, s.label].some((x) => x && readsSecret(x));

// ---------- watching a task ----------
// These look, talk or draw. Anything else (also a tool this list doesn't know) did something a macro can't do again.
const LOOKS = new Set(['take_screenshot', 'list_windows', 'read_window', 'see_photo', 'look_through_camera', 'read_file', 'list_files', 'search_files', 'web_search', 'web_fetch', 'plan_steps', 'about_jarvis',
  'list_commitments', 'show_list', 'list_jobs', 'use_skill', 'connection_tools', 'agent_report', 'act_in_app', 'open', 'show_visual', 'world_cameras']);
/** @param {string} tool @param {any} args */
function onlyLooks(tool, args) {
  if (tool === 'macro') return args?.op !== 'run';
  if (tool === 'draw') return !(args?.beats ?? []).some((/** @type {any} */ b) => (b?.marks ?? []).some((/** @type {any} */ m) => ['type', 'open', 'handoff', 'copy'].includes(m?.kind ?? m?.do)));
  return LOOKS.has(tool) || skillRisk(tool, args) === 'read';
}

/** Watches one request at a time: begin(their words), did(what a tool did), other(another tool), end() → the task. */
export function createRecorder() {
  /** @type {(Task & { why: string }) | null} */
  let now = null;
  const spoil = (/** @type {string} */ why) => { if (now && !now.why) now.why = why; };
  return {
    /** @param {string} request */
    begin(request) { now = { request: String(request).trim(), calls: [], finish: null, why: '' }; },
    /** What act_in_app or open did (tools.mjs tells): 'broke' is a call that stopped halfway, 'secret' a password field.
     *  @param {{ do: 'open', target: string, app?: string } | { do: 'act', app: string, steps: any[] } | { do: 'broke' } | { do: 'secret' }} d */
    did(d) {
      if (!now) return;
      if (d.do === 'broke') return spoil('halfway');
      // Looked at in every step, also those that aren't kept: the request itself is, and the secret may be in it.
      if (d.do === 'secret' || (d.do === 'open' ? !openable(d.target) : d.steps.some(secretStep))) return spoil('secret');
      if (now.finish) return; // the AI does the rest
      if (d.do === 'open') {
        if (d.app && !label(d.app)) { now.finish = 'ai'; return; }
        now.calls.push({ do: 'open', target: d.target, ...(d.app ? { app: label(d.app) } : {}) });
      } else {
        const steps = [];
        for (const s of d.steps) {
          const k = label(d.app) ? keepStep(s, now.request) : null;
          if (!k) { now.finish = 'ai'; break; }
          steps.push(k);
        }
        if (steps.some((s) => s.do !== 'wait' && s.do !== 'wait_for')) now.calls.push({ do: 'act', app: label(d.app), steps });
      }
      if (count(now.calls) > MAX_STEPS) spoil('long');
    },
    /** Another tool was used. @param {string} tool @param {any} [args] */
    other(tool, args) { if (!onlyLooks(tool, args)) spoil('other'); },
    /** The request is over. null: none was being watched. @param {{ ok: boolean }} o @returns {Task | null} */
    end({ ok }) { const t = now; now = null; return t && taskOf(t, ok); },
    /** The one still going on, if it did something already ("open Notes and save that as a macro"). @returns {Task | null} */
    sofar() { const t = now && taskOf(now, true); return t && t.why !== 'nothing' ? t : null; },
  };
}
/** @param {Task & { why: string }} t @param {boolean} ok @returns {Task} */
function taskOf(t, ok) {
  // Nothing was done: that is what counts, also when it was stopped (it doesn't take the last task's place).
  const why = !t.calls.length && !t.why ? 'nothing' : !ok ? 'failed' : t.why || (readsSecret(t.request) ? 'secret' : t.request.length > MAX_REQUEST ? 'long' : '');
  return why ? { request: '', calls: [], finish: null, why } : { request: t.request, calls: [...t.calls], finish: t.finish };
}
const count = (/** @type {Call[]} */ calls) => calls.reduce((n, c) => n + (c.do === 'act' ? c.steps.length : 1), 0);

/** Why a task can't be saved, in words for the user. @param {Task | null} t */
export function cantSave(t) {
  switch (t?.why ?? (t?.calls.length ? '' : 'nothing')) {
    case '': return '';
    case 'secret': return "That task has something in it that looks like a password, a code or a private address, so I won't save it.";
    case 'other': return 'That task used more than clicking and opening things, such as files, commands or a connected app. A macro can only repeat clicks, fields and opening.';
    case 'halfway': case 'failed': return "That task didn't go through in one go, so there is nothing safe to repeat. Do it once more, then save it.";
    case 'long': return `That task has more than ${MAX_STEPS} steps. Save it in two parts.`;
    default: return "There's nothing to save yet: ask me to do something in an app first, then save it as a macro.";
  }
}

// ---------- what a macro does ----------
/** The steps of a call for act_in_app, with the words from the request put back in. @param {Extract<Call, { do: 'act' }>} call @param {string} request */
export const stepsOf = (call, request) => call.steps.map(({ words, ...s }) => (words ? { ...s, text: request.slice(words[0], words[0] + words[1]) } : s));
/** @param {MacroStep} s */
export function wordOf(s) {
  if (s.do === 'click_text') return `${s.how ? `${s.how}-` : ''}click “${s.text}”`;
  if (s.do === 'fill') return `fill in “${s.field}”`;
  if (s.do === 'choose') return `choose “${s.option}” in “${s.field}”`;
  if (s.do === 'key') return `press ${s.key}`;
  if (s.do === 'wait_for') return `wait for “${s.text}”`;
  return s.do === 'scroll' ? `scroll ${s.direction}` : 'wait';
}
/** Every step in a few words. @param {{ calls: Call[] }} t */
export const wordsOf = (t) => t.calls.flatMap((c) => (c.do === 'open' ? [`open ${c.target}`] : c.steps.map(wordOf)));

// ---------- names ----------
/** How names are compared: spoken words come without capitals and with other punctuation. @param {unknown} s */
const nameKey = (s) => String(s ?? '').normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{M}\p{N}]+/gu, ' ').trim();
/** A first name for it, from the request. @param {string} request */
export function nameFor(request) {
  const t = request.replace(/\s+/g, ' ').trim().replace(/^(?:(?:hey|ok|okay)[ ,]+)?(?:jarvis[ ,]+)?(?:(?:please|can you|could you)[ ,]+)?/i, '').replace(/[.!?]+$/, '');
  if (t.length <= 40) return t;
  const first = t.split(/[,;.]/)[0].trim();
  return first.length >= 8 && first.length <= 40 ? first : t.slice(0, 41).replace(/\s+\S*$/, '');
}
/** @param {unknown} name */
function goodName(name) {
  const s = typeof name === 'string' ? name.trim() : '';
  if (!oneLine(s)) throw new Error('A name is one line of plain text.');
  if (!nameKey(s)) throw new Error('Give the macro a name first.');
  if (s.length > MAX_NAME) throw new Error(`A name can have ${MAX_NAME} characters at most.`);
  if (readsSecret(s)) throw new Error("That name looks like it has a secret in it, so I didn't use it.");
  return s;
}
const RUN = /^(?:(?:hey|ok|okay)[ ,]+)?(?:jarvis[ ,]+)?(?:please[ ,]+)?(?:run|ejecuta|ejecutar|corre|lance|exécute|starte|avvia|esegui|executa|execute)\s+(?:(?:the|my)\s+)?(?:macro\s+)?(.+?)$/iu;
/** The macro that "run <name>" means: the whole name, or null. @param {unknown} text @param {Macro[]} macros */
export function matchRun(text, macros) {
  const s = String(text ?? '').trim(), m = s.length <= 120 ? RUN.exec(s) : null;
  if (!m) return null;
  // A name can itself begin with "my" or "macro".
  const names = [m[1], s.replace(/^.*?(?:run|ejecuta|ejecutar|corre|lance|exécute|starte|avvia|esegui|executa|execute)\s+/iu, '')].map((n) => nameKey(n.replace(/[ ,]+please[.!]?$/i, ''))).concat(nameKey(m[1]));
  return macros.find((x) => names.includes(nameKey(x.name))) ?? null;
}

// ---------- the file ----------
/** A macro as the file has it, checked by the same rules as a new one; null when it isn't one. @param {any} m @returns {Macro | null} */
function readMacro(m) {
  try {
    const request = m.request, name = goodName(m.name);
    if (typeof m.id !== 'string' || !/^m[a-z0-9]{6,12}$/.test(m.id) || typeof request !== 'string' || request.length > MAX_REQUEST || readsSecret(request) || !Array.isArray(m.calls)) return null;
    /** @type {Call[]} */
    const calls = [];
    for (const c of m.calls) {
      if (c.do === 'open' && typeof c.target === 'string' && openable(c.target)) calls.push({ do: 'open', target: c.target, ...(c.app ? { app: label(c.app) } : {}) });
      else if (c.do === 'act' && label(c.app) && Array.isArray(c.steps)) {
        const steps = c.steps.map((/** @type {any} */ s) => keepStep(s, request));
        if (!steps.length || steps.some((/** @type {MacroStep | null} */ s) => !s || secretStep(s))) return null;
        calls.push({ do: 'act', app: label(c.app), steps });
      } else return null;
    }
    if (!calls.length || count(calls) > MAX_STEPS) return null;
    return { id: m.id, name, request, calls, finish: m.finish === 'ai' ? 'ai' : null, runs: Number.isInteger(m.runs) ? m.runs : 0, at: Number(m.at) || 0 };
  } catch { return null; }
}
/** The steps as a number, so the same task is known again without keeping it. @param {Task} t */
const sameAs = (t) => createHash('sha256').update(JSON.stringify([t.calls.map((c) => (c.do === 'act' ? { ...c, steps: c.steps.map(({ words, ...s }) => ({ ...s, said: !!words })) } : c)), t.finish])).digest('hex').slice(0, 16);

/** The macros in one file. Read each time: it is small, and the user may edit it. @param {string} file @param {() => number} [clock] */
export function createMacros(file, clock = Date.now) {
  /** Throws when there is a file that can't be read, so it is never written over. @returns {{ macros: Macro[], seen: Record<string, number> }} */
  function read() {
    let raw;
    try { raw = readFileSync(file, 'utf8'); } catch (/** @type {any} */ e) { if (e.code === 'ENOENT') return { macros: [], seen: {} }; throw e; }
    let d;
    try { d = JSON.parse(raw); } catch { d = null; }
    if (d?.version !== 1 || !Array.isArray(d.macros)) throw new Error(`I can't read ${path.basename(file)} in your Jarvis/Data folder. Fix or delete it, then try again.`);
    /** @type {Macro[]} */
    const macros = [];
    for (const m of d.macros) { const good = readMacro(m); if (good && macros.length < MAX_MACROS && !macros.some((x) => x.id === good.id || nameKey(x.name) === nameKey(good.name))) macros.push(good); }
    const seen = Object.fromEntries(Object.entries(d.seen ?? {}).filter(([k, n]) => /^[a-f0-9]{16}$/.test(k) && Number.isInteger(n)));
    return { macros, seen: /** @type {Record<string, number>} */ (seen) };
  }
  const all = () => { try { return read().macros; } catch { return []; } };
  // One change at a time: each reads what the one before it wrote.
  /** @type {Promise<any>} */
  let last = Promise.resolve();
  /** @template T @param {(d: { macros: Macro[], seen: Record<string, number> }) => T} f @returns {Promise<T>} */
  const change = (f) => {
    const run = async () => {
      const d = read(), out = f(d);
      await writeJson(file, { version: 1, macros: d.macros, seen: Object.fromEntries(Object.entries(d.seen).slice(-MAX_SEEN)) });
      return out;
    };
    const p = last.then(run, run);
    last = p.catch(() => {});
    return p;
  };
  /** @param {Macro[]} macros @param {string} name @param {string} [except] */
  const free = (macros, name, except) => { if (macros.some((m) => m.id !== except && nameKey(m.name) === nameKey(name))) throw new Error(`There is already a macro called “${name}”. Pick another name.`); };

  return {
    all,
    /** @param {unknown} nameOrId */
    find: (nameOrId) => { const k = nameKey(nameOrId); return all().find((m) => m.id === nameOrId || (k && nameKey(m.name) === k)) ?? null; },
    /** @param {Task | null} task @param {string} [name] @returns {Promise<Macro>} */
    async save(task, name) {
      const no = cantSave(task);
      if (no || !task) throw new Error(no);
      const good = goodName(name ?? nameFor(task.request));
      return change((d) => {
        free(d.macros, good);
        if (d.macros.length >= MAX_MACROS) throw new Error(`You have ${MAX_MACROS} macros, which is the most. Remove one first.`);
        const m = { id: `m${randomBytes(4).toString('hex')}`, name: good, request: task.request, calls: task.calls, finish: task.finish, runs: 0, at: clock() };
        d.macros.push(m);
        return m;
      });
    },
    /** @param {string} id @param {unknown} name */
    rename: async (id, name) => {
      const good = goodName(name);
      return change((d) => {
        const m = d.macros.find((x) => x.id === id);
        if (!m) throw new Error("There's no macro like that any more.");
        free(d.macros, good, id);
        m.name = good;
        return m;
      });
    },
    /** @param {string} id */
    remove: (id) => (all().some((m) => m.id === id) ? change((d) => { const n = d.macros.length; d.macros = d.macros.filter((m) => m.id !== id); return d.macros.length < n; }) : Promise.resolve(false)),
    /** @param {string} id */
    ran: (id) => change((d) => { const m = d.macros.find((x) => x.id === id); if (m) m.runs++; }),
    /** Counts this task, and says whether to offer it: the second time, unless it's saved, tiny, or they said no. @param {Task | null} task */
    async worthOffering(task) {
      if (!task || cantSave(task) || count(task.calls) < 2) return false;
      const k = sameAs(task);
      return change((d) => {
        if (d.macros.length >= MAX_MACROS || d.macros.some((m) => sameAs(m) === k) || d.seen[k] < 0) return false;
        const n = (d.seen[k] ?? 0) + 1;
        delete d.seen[k]; d.seen[k] = n; // the newest last: the oldest are forgotten first
        return n >= 2;
      });
    },
    /** They said no to saving it: never asked again for these steps. @param {Task} task */
    dontOffer: (task) => change((d) => { d.seen[sameAs(task)] = -1; }),
  };
}
