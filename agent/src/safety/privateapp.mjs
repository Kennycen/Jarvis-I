// @ts-check
// Private mode: one app is picked in the panel, and Jarvis only looks at and works in that app until it is turned off.
// The hands helper does the keeping: it reads JARVIS_ONLY_APP from its environment and then sees no other window
// (native/macos/shared/shot.swift). Setting it here, for the whole process, means no helper can be started without it.
// Hidden apps go the same way (JARVIS_HIDE_APPS): the helper treats them like password managers (shared/vaults.swift).
// What doesn't go through that helper but could still reach another app is refused here (checkMode asks first).
import { reachingSkills } from '../skills/builtin.mjs';

/** @typedef {{ id: string, name: string }} App  id: its bundle id */

// A process started while it is on (a background agent) finds the id in its environment, before it hears the name.
/** @type {App | null} */
let app = process.env.JARVIS_ONLY_APP ? { id: process.env.JARVIS_ONLY_APP, name: process.env.JARVIS_ONLY_APP } : null;

/** A saved or picked app, or null when it isn't one. @param {any} a @returns {App | null} */
export function cleanPrivateApp(a) {
  if (typeof a?.id !== 'string' || typeof a?.name !== 'string') return null;
  const name = a.name.replace(/\s+/g, ' ').trim().slice(0, 80);
  return /^[\w.-]{1,200}$/.test(a.id) && name ? { id: a.id, name } : null;
}

export const privateApp = () => app;
let turns = 0;
/** Counts every switch: what was started before one (a picture, a reading) may not be used after it. */
export const privateTurn = () => turns;
/** @param {any} a the app, or null to turn it off */
export function setPrivateApp(a) {
  const next = cleanPrivateApp(a);
  if (next?.id !== app?.id) turns++;
  app = next;
  if (app) process.env.JARVIS_ONLY_APP = app.id;
  else delete process.env.JARVIS_ONLY_APP;
}

/** @param {any} list @returns {App[]} each app once, at most 50 */
export const cleanHiddenApps = (list) => (Array.isArray(list) ? list : []).map(cleanPrivateApp).filter((a, i, all) => a && all.findIndex((b) => b?.id === a.id) === i).slice(0, 50).map((a) => /** @type {App} */ (a));
/** @type {App[]} */
let hidden = [];
export const hiddenApps = () => hidden;
/** The apps Jarvis never looks at or works in. One more ends what was started before (privateTurn), one less doesn't. @param {any} list */
export function hideApps(list) {
  const next = cleanHiddenApps(list);
  if (next.some((a) => !hidden.some((b) => b.id === a.id))) turns++;
  hidden = next;
  if (hidden.length) process.env.JARVIS_HIDE_APPS = hidden.map((a) => a.id).join(',');
  else delete process.env.JARVIS_HIDE_APPS;
}

/** Told to the hands helper the same way: the pointer drifts by itself, so in Drive mode only a real move is the user's.
 *  @param {unknown} on */
export function steadyPointer(on) { if (on) process.env.JARVIS_STEADY_POINTER = '1'; else delete process.env.JARVIS_STEADY_POINTER; }

// Opens other apps, or runs things that can: a command can take a picture or steer an app, and so can a connection.
const REACH = new Set(['open', 'draw_open', 'run_command', 'use_connection', 'add_connection', ...reachingSkills()]);
/** @param {unknown} s */
const plain = (s) => String(s ?? '').trim().replace(/^(?:\/System)?\/Applications\/(?=[^/]+$)/i, '').replace(/\.app$/i, '').toLowerCase();

/** Whether a tool may run while Private mode is on. @param {string} tool @param {any} args @param {App | null} [only]
 *  @returns {{ level: 'safe' | 'block', reason: string }} */
export function checkPrivate(tool, args, only = app) {
  if (!only || !REACH.has(tool) || (tool === 'open' && [args?.target, args?.app ?? only.name].every((n) => plain(n) === plain(only.name)))) return { level: 'safe', reason: '' };
  return { level: 'block', reason: `Private mode is on: only ${only.name} may be looked at or used, so this was not done. Tell the user, and that they can turn Private mode off in the panel. Don't try it another way.` };
}
