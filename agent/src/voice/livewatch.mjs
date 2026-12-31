// @ts-check
// Watching the screen during a Live call: when to look, and what to do with what comes back. The looking itself is the
// hands helper's `watch` command (native/macos/hands/watch.swift): it answers one question at a time, with a picture
// only when the screen has changed, passwords blacked out, and only Private mode's app when that is on. When they ask for it,
// it looks through the camera instead (`camera-watch`, hands/camera.swift), until they say stop or hang up.
// The pace comes from Freefall's live/agent.py (https://github.com/walidboulanouar/freefall), under this licence:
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
import { spawn } from 'node:child_process';

/** @typedef {{ jpg?: string, same?: boolean, held?: string, unsupported?: boolean, ended?: boolean }} Answer  jpg: base64
 *  @typedef {'screen' | 'camera' | 'phone'} Source  phone: the screen for a linked phone, with Jarvis's own cards on it; no AI gets that
 *  @typedef {{ look: (fresh: boolean, px?: number) => void, close: () => void }} Helper
 *  @typedef {{ fastMs: number, burstMs: number }} Pace  the shortest time between pictures, and right after acting */

/** Google drops more than one picture a second; OpenAI bills each one. @type {Record<string, Pace>} */
export const PACE = { gemini: { fastMs: 1000, burstMs: 1000 }, openai: { fastMs: 2000, burstMs: 400 } };
const VOICE_MS = 1000, TOOL_MS = 4000, ACT_MS = 2000, IDLE_MS = 3000; // how long talking, a tool and acting keep the pace up; the pace without them
const CHECK_MS = 1000; // looking whether anything changed costs nothing outside this Mac
const RETRIES = 3, RETRY_MS = 2000;
const ANSWER_MS = 20_000; // a look that takes this long is stuck: without an answer nothing would ever be looked at again
const ACTS = new Set(['act_in_app', 'open']);

/** How long after the last picture the next one may go. running: tools at work now. @param {{ now: number, voiceAt: number, toolAt: number, actAt: number, running: number }} s @param {Pace} pace */
export function frameGap({ now, voiceAt, toolAt, actAt, running }, pace) {
  if (now - actAt < ACT_MS) return Math.min(pace.fastMs, pace.burstMs);
  return running || now - voiceAt < VOICE_MS || now - toolAt < TOOL_MS ? pace.fastMs : Math.max(pace.fastMs, IDLE_MS);
}

/**
 * open(on, source): starts the helper for the screen or the camera, which answers through on(). onCameraLost(): the camera
 * stopped working, and it looks at the screen again. pace(): whose call it is. onSees(yes): whether it can see the
 * screen, when that changes.
 * @param {{ open: (on: (a: Answer) => void, source: Source) => Helper, onCameraLost?: () => void, pace?: () => Pace, onSees?: (sees: boolean) => void, now?: () => number,
 *   setTimer?: (fn: () => void, ms: number) => any, clearTimer?: (t: any) => void }} o
 */
export function createLiveWatch({ open, pace = () => PACE.gemini, onSees = () => {}, onCameraLost = () => {}, now = Date.now, setTimer = setTimeout, clearTimer = clearTimeout }) {
  /** @type {((jpg: string) => boolean) | null} */ let push = null; // null: no call to watch for
  /** @type {Helper | null} */ let helper = null;
  /** @type {any} */ let timer = null, /** @type {any} */ late = null;
  /** @type {Source} */ let source = 'screen';
  let gen = 0, asked = false, fresh = true, tries = 0, sees = true;
  let speaking = false; // her voice is being made: no pictures then, unless a tool is at work
  let sentAt = -Infinity, lookAt = -Infinity, voiceAt = -Infinity, toolAt = -Infinity, actAt = -Infinity, running = 0;

  const see = (/** @type {boolean} */ v) => { if (v !== sees) { sees = v; onSees(v); } };
  // Nothing more comes from what it looks at. The camera: back to the screen.
  const blind = () => {
    if (source !== 'camera') return see(false);
    source = 'screen'; relaunch(); onCameraLost();
  };
  function plan() {
    clearTimer(timer); timer = null;
    if (!helper || asked || (speaking && !running)) return;
    const t = now(), due = Math.max(sentAt + frameGap({ now: t, voiceAt, toolAt, actAt, running }, pace()), lookAt + Math.min(CHECK_MS, pace().fastMs, now() - actAt < ACT_MS ? pace().burstMs : Infinity));
    timer = setTimer(look, Math.max(0, due - t));
  }
  function look() {
    if (!helper) return;
    asked = true; lookAt = now();
    const g = gen;
    late = setTimer(() => hear(g, { ended: true }), ANSWER_MS);
    helper.look(fresh);
  }
  /** What a helper says; one that was replaced is no longer listened to. @param {number} g @param {Answer} a */
  function hear(g, a) {
    if (g !== gen || !push) return;
    asked = false; clearTimer(late);
    if (a.unsupported) { shut(); return blind(); }
    if (a.ended) {
      shut();
      if (++tries > RETRIES) return blind();
      timer = setTimer(launch, RETRY_MS);
      return;
    }
    tries = 0;
    if (a.jpg) {
      see(true);
      // Not sent (the call is reconnecting): ask for the whole picture again, or "nothing changed" would hide it for good.
      fresh = !push(a.jpg);
      if (!fresh) sentAt = now();
    } else if (a.held) blind();
    plan();
  }
  function shut() { clearTimer(timer); clearTimer(late); timer = null; gen++; helper?.close(); helper = null; asked = false; }
  function launch() {
    const g = ++gen;
    fresh = true; asked = false; lookAt = -Infinity;
    helper = open((a) => hear(g, a), source);
    plan();
  }
  function relaunch() { shut(); tries = 0; sentAt = -Infinity; launch(); }

  return {
    /** Whether it can see the screen, as far as it knows. */
    get sees() { return sees; },
    /** What it looks at. */
    get source() { return source; },
    /** Looks at something else from here on. False: there is no call to look for. @param {Source} next */
    use(next) {
      if (!push) return false;
      if (next !== source) { source = next; relaunch(); }
      return true;
    },
    /** Watches until stop(). give(jpg): puts a picture in the call; false: it couldn't. @param {(jpg: string) => boolean} give */
    start(give) {
      shut();
      push = give; tries = 0; sees = true; running = 0; speaking = false;
      sentAt = voiceAt = toolAt = actAt = -Infinity;
      launch();
    },
    stop() { push = null; source = 'screen'; shut(); },
    /** What may be seen has changed: from here on only a helper that knows it is listened to. */
    restart() { if (push) relaunch(); },
    talking() { voiceAt = now(); plan(); },
    /** Her voice is being made, or it ended. Gemini's 3.8 voice turns into another one far more often in replies made while
     *  pictures come in (Google's bug), so they wait. @param {boolean} on */
    speaking(on) { if (speaking !== on) { speaking = on; plan(); } },
    toolStart(/** @type {string} */ _name) { running++; plan(); },
    toolEnd(/** @type {string} */ name) { running = Math.max(0, running - 1); toolAt = now(); if (ACTS.has(name)) actAt = toolAt; plan(); },
  };
}

/** open() for the real helper at this path (a .mjs one, a test's, runs on this Node). It reads Private mode's app from
 *  the environment when it starts, so a switch needs a new one. @param {string} file @returns {(on: (a: Answer) => void, source?: Source) => Helper} */
export const watchHelper = (file) => (on, source = 'screen') => {
  const what = source === 'camera' ? ['camera-watch'] : source === 'phone' ? ['watch', 'cards'] : ['watch'], [cmd, args] = file.endsWith('.mjs') ? [process.execPath, [file, ...what]] : [file, what];
  const child = spawn(cmd, args, { stdio: ['pipe', 'pipe', 'ignore'] });
  let rest = '', over = false;
  const end = () => { if (!over) { over = true; on({ ended: true }); } };
  child.stdout.setEncoding('utf8');
  child.stdout.on('data', (d) => {
    const lines = (rest + d).split('\n');
    rest = lines.pop() ?? '';
    for (const l of lines) { let a; try { a = JSON.parse(l); } catch { continue; } on(a); }
  });
  child.stdin.on('error', () => {}); // it went away: 'close' follows
  child.on('error', end);
  child.on('close', end);
  return { look: (/** @type {boolean} */ fresh, /** @type {number | undefined} */ px) => { child.stdin.write(`${fresh ? 'fresh' : 'look'}${px ? ` ${px}` : ''}\n`); }, close: () => { child.stdin.end(); } };
};
