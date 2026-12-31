// @ts-check
// Working this computer by hand from a phone: what a finger or a key on the phone's view of the screen becomes for the
// hands helper. checkPhoneAction (safety.mjs) decides first, in the moment each is done. One thing at a time, in order.
// What is typed is never logged and never shown to an AI, and what went wrong is told in fixed words: the helper's own
// can quote what is in the field.
import { BLOCK, PHONE_KEYS, checkPhoneAction } from '../safety/safety.mjs';

/** @typedef {{ kind: string, x?: number, y?: number, how?: string, dx?: number, dy?: number, text?: string, key?: string }} Action */

const WRONG = [
  [/Jarvis's own windows/i, "That is one of Jarvis's own windows, so I left it alone. Use it on the Mac."],
  [/Private mode/i, "Private mode is on, and that isn't in its app, so I left it alone."],
  [/Blocked for safety/i, 'I never click or type in that app: it holds passwords or could run commands. You can only do that at the Mac.'],
  [/isn't in a text field|cursor/i, 'Tap the text field on the screen first, then type.'],
  [/using the mouse|using the keyboard|user was typing/i, 'Someone is using the Mac right now, so I left the pointer alone. Try again in a moment.'],
  [/Accessibility/i, 'Jarvis needs the Accessibility permission on your Mac for this: System Settings, Privacy & Security, Accessibility.'],
  [/No matching window|no window/i, "There is no window there I can work in."],
];
/** @param {string} kind @param {unknown} err */
function told(kind, err) {
  const said = String(/** @type {any} */ (err)?.message ?? err);
  for (const [re, text] of /** @type {[RegExp, string][]} */ (WRONG)) if (re.test(said)) return text;
  return kind === 'type' ? "I couldn't tell whether all of it was typed. Check on the screen before you type it again." : "That didn't go through on the Mac. Try again.";
}

/** act: sends a plan to the hands helper. bounds: the screen the phone sees, in screen points ([x, y, w, h]), or null.
 *  allowed: "Let phone taps click", and the mode now. note: says something on the phones. askPointer: whether the real
 *  pointer may be used in Background, for as long as they look.
 *  @param {{ act: (plan: any) => Promise<any>, bounds: () => number[] | null, allowed: () => { taps: boolean, mode: import('../safety/modes.mjs').Mode }, note: (text: string) => void, askPointer: () => Promise<boolean>,
 *    touch?: (a: { x: number, y: number, how?: string, dx?: number, dy?: number }) => Promise<boolean> }} o
 *  touch: whether one of Jarvis's own cards was at that spot (in screen points), and took it (overlay/touch.js) */
export function createPhoneHand({ act, bounds, allowed, note, askPointer, touch = async () => false }) {
  let running = Promise.resolve(), pointer = false, stops = 0;
  /** @type {(Action & { at: number }) | null} */
  let waiting = null; // scrolling that hasn't begun: more of it is added to this
  /** @param {Action} a */
  function planOf(a) {
    const mode = allowed().mode;
    if (a.kind === 'type') return { mode, hand: true, steps: [{ do: 'type', text: a.text, confirmed: true }] };
    if (a.kind === 'key') return { mode, hand: true, steps: [{ do: 'key', key: PHONE_KEYS[/** @type {keyof typeof PHONE_KEYS} */ (a.key)], confirmed: true }] };
    const [bx, by, bw, bh] = /** @type {number[]} */ (bounds()), x = bx + /** @type {number} */ (a.x) * bw, y = by + /** @type {number} */ (a.y) * bh;
    const step = a.kind === 'scroll' ? { do: 'scroll', x, y, px: [Math.round((a.dx ?? 0) * bw), Math.round((a.dy ?? 0) * bh)] }
      : { do: 'click_at', x, y, global: true, ...(a.how ? { how: a.how } : {}), confirmed: true }; // confirmed: they chose the spot themselves, looking at it
    return { mode, hand: true, at: [x, y], steps: [step] };
  }
  /** @param {Action} a */
  async function one(a) {
    const v = checkPhoneAction(a, allowed());
    if (v.level === BLOCK) return note(v.reason);
    if ((a.kind === 'tap' || a.kind === 'scroll') && !bounds()) return note('Open the screen first, so I know where you tapped.');
    if (a.kind === 'tap' || a.kind === 'scroll') {
      const [bx, by, bw, bh] = /** @type {number[]} */ (bounds()), at = stops;
      if (await touch({ x: bx + /** @type {number} */ (a.x) * bw, y: by + /** @type {number} */ (a.y) * bh, ...(a.how ? { how: a.how } : {}), ...(a.kind === 'scroll' ? { dx: (a.dx ?? 0) * bw, dy: (a.dy ?? 0) * bh } : {}) })) return;
      if (at !== stops) return;
    }
    const send = () => act({ ...planOf(a), ...(pointer ? { borrow: true } : {}) });
    try {
      await send().catch(async (err) => {
        if (err?.needs !== 'drive' || pointer) throw err;
        const at = stops;
        if (!(await askPointer())) return;
        pointer = true;
        // The question took a while: whatever was changed or stopped meanwhile counts.
        if (at === stops && checkPhoneAction(a, allowed()).level !== BLOCK) await send();
      });
    } catch (err) { note(told(a.kind, err)); }
  }
  return {
    /** @param {Action} a */
    do(a) {
      if (a.kind === 'scroll' && waiting && waiting.at === stops) {
        waiting.x = a.x; waiting.y = a.y;
        waiting.dx = Math.max(-1, Math.min(1, (waiting.dx ?? 0) + (a.dx ?? 0))); waiting.dy = Math.max(-1, Math.min(1, (waiting.dy ?? 0) + (a.dy ?? 0)));
        return running;
      }
      const mine = { ...a, at: stops };
      waiting = a.kind === 'scroll' ? mine : null;
      running = running.then(() => { if (waiting === mine) waiting = null; const { at, ...action } = mine; return at === stops ? one(action) : undefined; });
      return running;
    },
    /** Whatever still waits is dropped. */
    stop() { stops++; waiting = null; },
    /** Nobody looks any more: the pointer is asked for again next time. */
    left() { pointer = false; },
  };
}
