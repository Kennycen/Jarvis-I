// @ts-check
// Spoken replies in Windows' own voices: free, no key, no internet, nothing leaves the PC. The twin of macvoice.mjs:
// each sentence is one run of the voice helper (say.rs) into a sound file. In the settings and the pages it takes the
// Mac voice's place (its id is 'mac' there), so everything that knows the Mac voice works with it.
import { execFile } from 'node:child_process';
import { MacVoice } from './macvoice.mjs';

export const WIN_RATE = 16000; // what Windows' voices are recorded in; one that differs says so in its file
export const WIN_DEFAULT_VOICE = ''; // whichever Windows uses, until the list is known (winDefault)

/**
 * The helper's list, worded for the pages: their own language first, then English, then the rest.
 * @param {string} text what `jarvis-voice --voices` prints @param {string} [lang] a locale like 'en-GB'
 */
export function parseWinVoices(text, lang = 'en-US') {
  /** @type {any} */ let said;
  try { said = JSON.parse(text.trim().split('\n').pop() || '{}'); } catch { return []; }
  const mine = lang.split(/[-_]/)[0], names = new Intl.DisplayNames(['en'], { type: 'language' });
  const rank = (/** @type {string} */ l) => (l.startsWith(mine) ? 0 : l.startsWith('en') ? 1 : 2);
  return (Array.isArray(said.voices) ? said.voices : []).flatMap((/** @type {any} */ v) => {
    if (typeof v?.id !== 'string' || !v.id) return [];
    const l = String(v.lang ?? '');
    let where = l;
    try { where = names.of(l) ?? l; } catch {}
    return [{ id: v.id, label: `${v.id.replace(/^Microsoft /, '')} · ${where}`, lang: l, male: v.male === true, usual: v.id === said.usual }];
  }).sort((/** @type {any} */ a, /** @type {any} */ b) => rank(a.lang) - rank(b.lang) || a.label.localeCompare(b.label));
}
/** @param {string} helper @param {string} [lang] @returns {Promise<ReturnType<typeof parseWinVoices>>} */
export const winVoices = (helper, lang) => new Promise((res) => {
  if (!helper) return res([]);
  execFile(helper, ['--voices'], { timeout: 8000, maxBuffer: 1 << 20, windowsHide: true }, (e, out) => res(e ? [] : parseWinVoices(out, lang)));
});

/** The voice until they pick one, closest to Jarvis: a British man, else a man in their language, else Windows' usual one.
 *  @param {ReturnType<typeof parseWinVoices>} list @param {string} [lang] */
export function winDefault(list, lang = 'en-US') {
  const mine = lang.split(/[-_]/)[0], men = list.filter((/** @type {any} */ v) => v.male);
  const pick = (mine === 'en' && men.find((/** @type {any} */ v) => v.lang === 'en-GB')) || men.find((/** @type {any} */ v) => v.lang.startsWith(mine)) || list.find((/** @type {any} */ v) => v.usual) || list[0];
  return pick?.id ?? WIN_DEFAULT_VOICE;
}

export class WinVoice extends MacVoice {
  /** @param {any} o */
  constructor({ voice = WIN_DEFAULT_VOICE, say = process.env.JARVIS_VOICE || '', ...rest }) { super({ voice, say, ...rest }); }
  /** @param {string} file */
  args(file) { return ['--say', file, ...(this.voice ? ['--voice', this.voice] : [])]; }
  get name() { return 'Windows'; }
}
