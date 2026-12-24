// @ts-check
// What the AI is told when the words of a click aren't in the window: why not, and what is there instead, so its next try
// isn't a guess. Pure: the helper's answers come in (`ui … controls`, `find-text`, `why-missing`), words go out.

/** The reasons, as they go into the log. Never words from the screen. */
export const WHYS = ['covered', 'longer', 'other_window', 'popup', 'long_page', 'empty_page', 'not_there', 'unknown'];
const LISTED = 20;

/** @typedef {{ id?: number, app?: string, title?: string }} Win */
/** @typedef {{ label?: unknown, offscreen?: boolean, web?: boolean, popup?: boolean }} Control */
/** The helper's `why-missing`. words: how many texts of the page are in view; popup: its name ('' without one), null when
 *  none is open; longer: texts that hold the words only as part of longer ones; cut: the window was too big to read whole.
 *  @typedef {{ page: boolean, words: number, covered: boolean, popup: string | null, longer: string[], cut: boolean }} Miss */

/** @param {unknown} s */
const quoted = (s) => `"${String(s ?? '').replace(/"/g, "'").slice(0, 60)}"`;

/** What is there: a popup's buttons, then the page's. The browser's own (toolbar, bookmarks) only when the page has none.
 *  @param {Control[]} controls */
function listed(controls) {
  const seen = controls.filter((c) => !c.offscreen && String(c.label ?? '').trim());
  const web = seen.filter((c) => c.web), from = web.length ? web : seen;
  const names = new Set([...from.filter((c) => c.popup), ...from.filter((c) => !c.popup)].map((c) => c.label));
  return [...names].slice(0, LISTED).map(quoted).join(', ');
}

/** @param {{ here?: { window?: Win, controls?: Control[] } | null, matches?: { match?: string, window?: Win }[], miss?: Miss | null }} found
 *  @returns {{ why: string, text: string }} */
export function missHint({ here, matches, miss }) {
  const popup = miss?.popup ? ` (${quoted(miss.popup)})` : '';
  if (miss?.covered) return { why: 'covered', text: ` It is there, but behind a popup${popup}. Close the popup first, then try again.` };
  const other = (matches ?? []).find((m) => m.match !== 'partial' && m.window?.id != null && m.window.id !== here?.window?.id)?.window;
  const elsewhere = other ? ` It is in another window: target window:${other.id} (${quoted(other.app)}, ${quoted(other.title)}).` : '';
  const longer = [...new Set(miss?.longer ?? [])];
  if (longer.length) return { why: 'longer', text: ` These words are only part of longer words here: ${longer.map(quoted).join(', ')}. If one of them is what you mean, use its words in full.${elsewhere}` };
  if (elsewhere) return { why: 'other_window', text: elsewhere };

  const names = listed(here?.controls ?? []), there = names ? ` What is there now: ${names}.` : ' This window lists no buttons: take_screenshot, then click_at.';
  if (!miss) return { why: 'unknown', text: there };
  if (miss.popup != null) return { why: 'popup', text: ` A popup${popup} is open and may be hiding the rest.${there}` };
  if (miss.cut) return { why: 'long_page', text: ` The page is too long for me to have read all of it: scroll closer, or take_screenshot.${there}` };
  if (miss.page && !miss.words) return { why: 'empty_page', text: ` The page shares none of its words with me: take_screenshot, then click_at.${names ? there : ''}` };
  return { why: 'not_there', text: there };
}
