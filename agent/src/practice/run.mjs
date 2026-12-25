// @ts-check
// The practice test: opens the practice page in the browser and does its exercises (exercises.mjs) with the same tool as
// always, behind the same mode and safety rules. No AI is asked. The page, not the tool, says what really happened.
import { modeOf } from '../safety/modes.mjs';
import { EXERCISES, judge } from './exercises.mjs';
import { startServer } from './server.mjs';

/** @typedef {{ id: string, label: string, result: import('./exercises.mjs').Result }} Row
 *  @typedef {{ running: boolean, note: string, rows: Row[] }} PracticeState */
const SEEN_MS = 10_000;

/** Why the test can't start now, or ''. @param {{ mac: boolean, hands: boolean, mode: string, privateApp: object | null, busy: boolean }} o */
export function whyNot({ mac, hands, mode, privateApp, busy }) {
  if (!mac || !hands) return 'This test only works on a Mac for now.';
  if (privateApp) return 'Turn off Private mode first, then start the test.';
  if (mode === 'guide' || mode === 'dry-run') return `Switch to Background or Drive first. In ${modeOf(mode).label} I don't click or type.`;
  return busy ? "I'm still busy with something. Try again when I'm done." : '';
}

/** @param {{ server?: typeof startServer, open: (url: string) => void, act: (args: { target: string, steps: object[] }, signal: AbortSignal) => Promise<string>,
 *  begin: () => void, log: (kind: string, data: object) => void, changed: () => void, mode: () => string, settle?: number }} o
 *  begin: a new request, so the loop guard starts over with each exercise. settle: ms for the page to report the last step. */
export function createPractice({ server = startServer, open, act, begin, log, changed, mode, settle = 300 }) {
  /** @type {AbortController | null} */
  let ctl = null;
  let note = '';
  /** @type {Row[]} */
  let rows = [];

  /** @param {Awaited<ReturnType<typeof startServer>>} page @param {AbortSignal} signal @returns {Promise<string>} the note */
  async function all(page, signal) {
    open(page.url);
    const real = mode() === 'drive';
    for (const ex of EXERCISES.filter((e) => real || !e.drive)) {
      page.show(ex.id);
      // Only once the page itself says it shows this one: otherwise the clicks would land in whatever is in front.
      const there = await page.seen(ex.id, SEEN_MS, signal);
      if (signal.aborted) return 'Stopped.';
      if (!there) return "The practice page isn't open in front, so I stopped. Start the test again and leave the page as it is.";
      begin();
      const answer = { text: '', error: '' };
      try { answer.text = String(await act({ target: 'browser', steps: ex.steps }, signal)); } catch (e) { answer.error = String(/** @type {any} */ (e)?.message || e); }
      await new Promise((r) => { setTimeout(r, settle); });
      if (signal.aborted) return 'Stopped.';
      const got = page.got(ex.id), result = judge(ex, got, answer);
      // Lengths say where text went wrong (a lost line break, a split line); the text itself stays out of the log.
      if (result !== 'worked') log('practice_miss', { id: ex.id, clicks: got.clicks.length, fields: Object.values(got.fields).map((v) => v.length), lines: got.lines.map((v) => v.length) });
      rows.push({ id: ex.id, label: ex.label, result });
      changed();
    }
    const n = (/** @type {Row['result']} */ r) => rows.filter((x) => x.result === r).length;
    log('practice', { worked: n('worked'), failed: n('failed'), false: n('false'), ids: rows.filter((r) => r.result !== 'worked').map((r) => r.id) });
    return `${n('worked')} of ${rows.length} worked.${real ? '' : ' Switch to Drive and run it again to test dragging, double clicks and right clicks.'}`;
  }

  return {
    async start() {
      if (ctl) return;
      const { signal } = ctl = new AbortController();
      note = ''; rows = []; changed();
      try {
        const page = await server();
        try { note = await all(page, signal); } finally { await page.close(); }
      } catch (e) { console.error('practice', e); note = "I couldn't open the practice page. Try the test again."; }
      ctl = null; changed();
    },
    stop() { ctl?.abort(); },
    /** @returns {PracticeState} */
    state: () => ({ running: !!ctl, note, rows: [...rows] }),
  };
}
