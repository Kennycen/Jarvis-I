// @ts-check
// What this person has on their computer: their default browser and email app, and the apps they installed. The model
// gets it as one line, so "check my email" opens what they use, not whatever most people use.

/** @typedef {{ browser: string, mail: string, apps: string[] }} Usual */

const MAX_APPS = 60, MAX_NAME = 60;
/** @param {unknown} s */
const oneLine = (s) => String(s ?? '').replace(/[\s\p{C}]+/gu, ' ').trim().slice(0, MAX_NAME);

/** The line for the model, '' when there's nothing to say. hidden: apps they hid from Jarvis, never named. only: Private
 *  mode's app, when it's on: then nothing is said about the others.
 *  @param {Usual | null | undefined} u @param {{ who: string, hidden?: string[], only?: string | null }} o */
export function usualLine(u, { who, hidden = [], only = null }) {
  if (!u || only) return '';
  const shown = (/** @type {unknown} */ n) => { const s = oneLine(n); return s && !hidden.includes(s) ? s : ''; };
  const apps = [...new Set(u.apps.map(shown).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'en')), more = apps.length - MAX_APPS;
  const parts = [
    shown(u.browser) && `default browser ${shown(u.browser)}`,
    // Every Mac says Mail until it's changed, also for people who read their email somewhere else.
    shown(u.mail) && (u.mail === 'Mail' ? 'email links open in Mail (what every Mac starts with, so maybe not what they use)' : `email app ${shown(u.mail)}`),
    apps.length && `installed besides the system's own: ${apps.slice(0, MAX_APPS).join(', ')}${more > 0 ? ` and ${more} more` : ''}`,
  ].filter(Boolean);
  return parts.length ? `What's on ${who}'s computer (use these, not brands they don't have): ${parts.join('; ')}.` : '';
}

/** Kept from one look to the next, so no request waits for it. @param {{ look: () => Promise<Usual | null>, now?: () => number, everyMs?: number }} o */
export function createUsual({ look, now = Date.now, everyMs = 10 * 60_000 }) {
  /** @type {Usual | null} */
  let known = null;
  let at = -Infinity;
  return {
    get: () => known,
    async refresh() {
      if (now() - at < everyMs) return;
      at = now();
      try { known = await look() ?? known; } catch { /* what was known stays */ }
    },
  };
}
