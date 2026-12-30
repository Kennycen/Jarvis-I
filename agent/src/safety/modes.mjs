// @ts-check
// The four modes: how much Jarvis may do by itself. checkMode is the first of two checks; the hands helper gets the mode
// with every plan and checks again. gateTools puts checkMode in front of every tool, for the chat, Live calls and agents.
// Private mode (privateapp.mjs) is asked first, in every mode.
import { skillDryRun, skillRisk } from '../skills/builtin.mjs';
import { checkPrivate, privateApp } from './privateapp.mjs';

/** @typedef {'guide' | 'dry-run' | 'background' | 'drive'} Mode */

/** Weakest first. `short` is the panel's one line.
 *  @type {{ id: Mode, label: string, short: string }[]} */
export const MODES = [
  { id: 'guide', label: 'Guide', short: 'Shows you where to click. Never clicks or types itself.' },
  { id: 'dry-run', label: 'Dry run', short: 'Marks where it would click and type, and does nothing.' },
  { id: 'background', label: 'Background', short: 'Works in your apps without moving your pointer.' },
  { id: 'drive', label: 'Drive', short: 'Uses your real pointer. Move the mouse or type to pause it.' },
];
/** @type {Mode} */
export const DEFAULT_MODE = 'background';
const rank = (/** @type {unknown} */ m) => MODES.findIndex((x) => x.id === m);
/** A saved or given mode, or Background when it isn't one. @param {unknown} m @returns {Mode} */
export const cleanMode = (m) => (rank(m) >= 0 ? /** @type {Mode} */ (m) : DEFAULT_MODE);
/** @param {unknown} m */
export const modeOf = (m) => MODES[rank(cleanMode(m))];
/** Whether going from `from` to `to` lets Jarvis do more. @param {unknown} to @param {unknown} from */
export const isStronger = (to, from) => rank(cleanMode(to)) > rank(cleanMode(from));

const cut = (/** @type {unknown} */ s, n = 80) => { const t = String(s ?? '').replace(/\s+/g, ' ').trim(); return t.length > n ? `${t.slice(0, n - 1)}…` : t; };

// Tools that act on the computer, on other apps or on the world, and what a dry run says it would have done.
/** @type {Map<string, (a: any) => string>} */
const ACTS = new Map(Object.entries({
  act_in_app: (/** @type {any} */ a) => `worked in ${cut(a.target ?? 'the app in front', 40)}`,
  open: (/** @type {any} */ a) => `opened ${cut(a.target)}`,
  write_file: (/** @type {any} */ a) => `written ${cut(a.path)}`,
  run_command: (/** @type {any} */ a) => `run \`${cut(a.command)}\``,
  send_agent: (/** @type {any} */ a) => `started an agent${a.title ? ` for "${cut(a.title, 50)}"` : ''}`,
  add_connection: (/** @type {any} */ a) => `connected ${cut(a.name, 40)}`,
  remove_connection: (/** @type {any} */ a) => `removed the ${cut(a.name, 40)} connection`,
  use_connection: (/** @type {any} */ a) => `used ${cut(a.server, 40)}: ${cut(a.tool, 60)}`,
  phone_tap: () => 'clicked where you tapped',
  draw_type: () => 'typed into the field',
  draw_open: (/** @type {any} */ a) => `opened ${cut(a.url)}`,
}));
// Tools that only look, talk, draw, or change Jarvis' own notes and settings. draw's typing and links are checked inside it.
const FREE = new Set(['take_screenshot', 'list_windows', 'read_window', 'draw', 'show_visual', 'world_cameras', 'see_photo', 'look_through_camera', 'read_file', 'list_files', 'search_files', 'web_search', 'web_fetch',
  'remember_commitment', 'update_commitment', 'snooze_reminder', 'list_commitments', 'show_list', 'forget_fact', 'plan_steps', 'about_jarvis', 'set_mode',
  'schedule_job', 'update_job', 'list_jobs', 'use_skill', 'install_skill', 'save_skill', 'forget_skill', 'start_focus', 'stop_focus',
  'connection_tools', 'app_note', 'macro', 'tell_agent', 'stop_agent', 'answer_agent', 'agent_report', 'plan', 'finish']);

/** Whether a tool may run in this mode: { level: 'safe' | 'block', reason }.
 *  `reads`: for use_connection, whether that server's tool only reads (checkMcpCall found it SAFE).
 *  Dry-run lets act_in_app through: the helper gets the mode, finds the places and touches nothing.
 *  @param {string} tool @param {any} args @param {unknown} mode @param {{ reads?: boolean }} [more] */
export function checkMode(tool, args, mode, { reads = false } = {}) {
  /** @type {{ level: 'safe' | 'block', reason: string }} */
  const ok = { level: 'safe', reason: '' };
  const m = cleanMode(mode), only = checkPrivate(tool, args);
  if (only.level === 'block') return only;
  const risk = skillRisk(tool, args); // a built-in ability (skills/builtin): it says itself whether it only looks
  if (m === 'background' || m === 'drive' || FREE.has(tool) || risk === 'read') return ok;
  if (tool === 'use_connection' && reads) return ok;
  const did = ACTS.get(tool) ?? (risk ? () => skillDryRun(tool, args) : undefined);
  if (!did) return { level: 'block', reason: `${modeOf(m).label} mode is on, and ${tool} isn't on the list of things allowed in it.` };
  if (m === 'dry-run') return tool === 'act_in_app' ? ok : { level: 'block', reason: `Dry run: I would have ${did(args ?? {})}. Nothing was done. Tell the user that, and carry on with the steps that can be shown.` };
  return { level: 'block', reason: 'Guide mode is on: explain and point (draw) instead of doing it. Tell the user where to click; if they want you to do it, they can switch to Background mode.' };
}

/** Puts checkMode in front of every tool's execute, once. use_connection checks itself (only it knows if a call reads).
 *  @template {{ name: string, execute?: Function }} T @param {T[]} tools @param {() => unknown} mode @returns {T[]} */
export function gateTools(tools, mode) {
  for (const t of tools) {
    const run = /** @type {any} */ (t.execute);
    if (typeof run !== 'function' || run.moded || t.name === 'use_connection') continue;
    /** @this {any} @param {any} args @param {any} ctx */
    const gated = async function execute(args, ctx) {
      const v = checkMode(t.name, args, mode());
      if (v.level === 'block') throw Object.assign(new Error(v.reason), { refused: true });
      return run.call(this, args, ctx);
    };
    t.execute = /** @type {any} */ (Object.assign(gated, { moded: true, ...(run.guarded ? { guarded: true } : {}) }));
  }
  return tools;
}

/** What the model is told each request. @param {unknown} mode */
export function modeLine(mode) {
  const m = modeOf(mode);
  const rule = {
    guide: 'you only explain, point and draw. Anything that acts is refused; use draw to show them where to click and what to type.',
    'dry-run': 'act_in_app finds each place and marks it on screen without touching it; everything else that acts is refused. Say what you would do, never that you did it.',
    background: 'you act in apps without moving their pointer. If a step needs the real pointer, Jarvis asks them by itself.',
    drive: 'you use their real pointer and keyboard. If they move the mouse or type, you pause until they stop.',
  }[m.id];
  const only = privateApp();
  return `- Mode: ${m.label}: ${rule} They change it in the panel, the menu bar icon's menu, or by asking you (set_mode, only when they ask).${only ? `\n- Private mode is on: you only see and work in ${only.name}. Everything else on screen is black or missing on purpose; other apps, links, commands and connections are refused. Only they can turn it off, in the panel.` : ''}`;
}
