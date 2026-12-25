// @ts-check
// When Jarvis should doubt that its last step in an app worked, so it looks before it says "done". No second AI checks
// anything (the owner's choice): the hands helper says whether the last press changed the window ("changed", from
// hands/changed.swift), and the same text typed twice in a row may be there twice. The idea is Freefall's (done_check in
// its brain/loop.py); no code was taken.

/** @typedef {{ do: string, text?: string, label?: string, [k: string]: any }} Step */
/** still: nothing in the window changed. twice: the same text was typed again. @typedef {'still' | 'twice'} Doubt */

export const STILL_NOTE = "\nNot confirmed: nothing I can read in the window changed after the last step. Look with take_screenshot before you say it worked. If it didn't, try another way; if you can't tell, say so.";
export const TWICE_NOTE = '\nNot confirmed: this is the same text as you typed the time before, so it may be there twice. Look at the field before you say it is done, and take out the copy if there is one.';
/** Said and shown at the end of a reply when the AI never looked. */
export const DOUBT_LINE = "I couldn't check that the last step worked.";
/** On a worker's row, as what it needs. */
export const DOUBT_ROW = "Check it: I couldn't confirm the last step.";

// These often work without showing anything.
const QUIET = /(?<!\p{L})(copy|save|play|pause|mute|refresh)(?!\p{L})/iu;
const MIN_TYPED = 3; // shorter ones are typed again on purpose

/** The doubt of one conversation or worker. @param {{ log?: (kind: string, data: { why: Doubt }) => void }} [o] */
export function createDoubts({ log = () => {} } = {}) {
  /** @type {Doubt | null} */
  let open = null;
  /** What the plan before typed. @type {string[]} */
  let typed = [];
  return {
    /** A new request. */
    start() { open = null; typed = []; },
    /** A plan ran. changed: whether its last press did anything, when the helper could tell. It settles an earlier doubt.
     *  @param {{ steps: Step[], changed?: boolean }} o @returns {string} what the AI is told, or '' */
    acted({ steps, changed }) {
      const now = steps.filter((s) => s.do === 'type').map((s) => String(s.text ?? '').trim()).filter((t) => t.length >= MIN_TYPED);
      const twice = now.some((t) => typed.includes(t));
      const last = steps.filter((s) => s.do !== 'wait' && s.do !== 'wait_for').at(-1);
      typed = now;
      open = changed === false && last && !QUIET.test(String(last.text ?? last.label ?? '')) ? 'still' : twice ? 'twice' : null;
      if (open) log('doubt', { why: open });
      return open === 'still' ? STILL_NOTE : open === 'twice' ? TWICE_NOTE : '';
    },
    /** The AI looked at the screen, so it knows. */
    looked() { open = null; typed = []; },
    /** @returns {Doubt | null} */
    open: () => open,
  };
}

/** Keeps a worker from calling it finished with a doubt open: refused once, so it is never stuck; then its row says so.
 *  @param {{ open: () => Doubt | null }} doubts */
export function gateFinish(doubts) {
  let refused = false;
  return {
    /** Why it can't finish yet, or ''. */
    refuse() {
      if (refused || !doubts.open()) return '';
      refused = true;
      return "Not finished yet: nothing shows that your last step worked. Look with take_screenshot, put it right if it didn't, then call finish again.";
    },
    /** @template {{ needs_you: string | null }} R @param {R} result @returns {R} */
    mark: (result) => (doubts.open() && !result.needs_you ? { ...result, needs_you: DOUBT_ROW } : result),
  };
}
