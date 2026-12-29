// @ts-check
// Instant commands: small things people ask for all day ("scroll down", "next tab", "press command S", "open Notes"),
// read here without a model call. English, and Spanish for the common ones. A phrase that only looks like one of these
// ("open the settings and turn on dark mode", "type a reply to Anna") is null and goes to the model as before.
// Pure: instantrun.mjs runs what this returns, through the same tools and checks as the model's own calls.
//
// Ported from Freefall's src/freefall/instant.py (https://github.com/walidboulanouar/freefall), under this licence:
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

import { siteFor } from '../platform/sites.mjs';

/**
 * @typedef {{ kind: 'scroll', amount?: number, pages?: number }} Scroll  up is negative; amount in notches, pages in window heights
 * @typedef {Scroll | { kind: 'key', key: string, nav?: boolean } | { kind: 'click', how?: 'double' | 'right' } | { kind: 'type', text: string } | { kind: 'open', target: string }} Instant
 *   nav: a tab or zoom key, harmless enough to run before the talk keys are let go
 */

export const REPEAT_MS = 15_000;
const MAX_TYPE = 2000, MAX_OPEN = 60, NOTCHES = 3, MAX_NOTCHES = 30, MAX_PAGES = 10;

// Words that make a phrase a task for the model rather than an instant command.
const TASKY = /(?<!\p{L})(and|then|in|into|on|onto|to|with|for|from|at|about|after|before|until|so|that|which|if|y|en|con|para|de|del|luego|que)(?!\p{L})|[,;:!?]/iu;
const ARTICLE = /^(a|an|the|my|some|this|that|new|un|una|el|la|los|las|mi)(?!\p{L})/iu;
const POLITE = /^(?:(?:hey\s+)?jarvis[,.\s]+|please\s+|can you\s+|could you\s+|por favor,?\s+)+/i;
// "type out the email", "type it again", "type checking is failing": something to work out, not words to type.
const NOT_WORDS = /^(?:out|up|it|its|him|his|her|hers|them|their|your|our|us|me|what|whatever|whatever's|which|something|anything|everything|nothing|both|all|each|every|these|those|again|faster|slower|check|checking|errors?|numbers?|lo|eso|esto|su|tu|algo|todo)(?!\p{L})/iu;
// "Can you scroll down?" ends in the question mark of the polite form. "type" and "open" keep theirs: it may belong to the
// words, and "can you open bookmarks?" often means something on the screen. (This and OPEN_UP: Freefall's pull request #2765.)
const CAN_YOU = /\b(?:can|could) you\s/i, KEEPS_MARK = /^(?:type|open)\b|^press\b.*[\s+]\?$/i;
// "open up Chrome" is "open Chrome". A capital Up may begin a name ("open Up Next"), so it stays.
const OPEN_UP = /^([Oo]pen)\s+(?:(it)\s+up(?=[\s.!?]*$)|up(?=\s))/;
const ASKS_WHEN = /^(?:(?:today|tomorrow|yesterday)['’]?s|current) (?:date|day|time)$/i; // the date itself, not these words
const PLEASE = /[\s,]+(?:please|por favor|jarvis)[.!]*$/i;
const NUM = /** @type {Record<string, number>} */ ({ a: 1, one: 1, two: 2, three: 3, four: 4, five: 5 });

const SCROLL = /^scroll\s+(up|down)(?:\s+(?:by\s+)?(\d{1,3})(?:\s+(?:times|notches|steps|lines))?|\s+(a\s+(?:little\s+)?bit|a\s+little|a\s+lot|more))?$/;
const SCROLL_ES = /^(?:(?:desplaza(?:te)?|desplázate|desliza)\s+(?:hacia\s+)?)(abajo|arriba)(?:\s+(un poco|mucho))?$/;
const PAGE = /^(?:scroll|go|move)\s+(up|down)\s+(?:by\s+)?(?:(half)\s+(?:a\s+|of\s+a\s+)?|(a|one|two|three|four|five|\d{1,2})\s+(?:full\s+|whole\s+|entire\s+)?)(?:page|screen)s?$/;
const PAGE_KEY = /^(?:page\s+(up|down)|next\s+(?:page|screen))$/;
const ANOTHER = /^(?:another|one\s+more|more)\s+(?:full\s+)?(?:page|screen)$|^another(?:\s+one)?$/;
const REPEAT = /^(?:(again|once\s+more|one\s+more\s+time|keep\s+going|keep\s+scrolling|scroll\s+more|more|otra vez|más)|((?:a\s+)?(?:little|tiny|bit|wee)(?:\s+bit)?\s+more|un poco más))$/;
const TAB = /^(?:(?:go|switch)\s+to\s+)?(?:the\s+)?(next|previous|prev)\s+tab$/;
const TAB_ES = /^(?:(siguiente|próxima)\s+pestaña|pestaña\s+(siguiente|anterior))$/;
const CLICK = /^(?:(double|right)[\s-]?)?click(?:\s+here)?$/;
const ZOOM = /^(?:zoom\s+(in|out)|(acercar|alejar))$/;

// Common app shortcuts by exact phrasing only: anything longer ("find Jev on this page", "go back to the inbox") goes
// to the model.
const SHORTCUTS = /** @type {[string, RegExp][]} */ ([
  ['find', /^(?:find|find\s+(?:on|in)\s+(?:this\s+|the\s+)?page|(?:open|show)\s+(?:the\s+)?find(?:\s+bar)?|search\s+(?:on\s+)?(?:this|the)\s+page|abr[ea]\s+(?:la\s+)?barra\s+de\s+b[uú]squeda|buscar\s+en\s+(?:la|esta)\s+p[aá]gina)$/],
  ['back', /^(?:(?:go\s+)?back|go\s+back\s+a\s+page|(?:ir\s+)?atr[aá]s|vuelve\s+atr[aá]s|volver(?:\s+atr[aá]s)?|regresar)$/],
  ['forward', /^(?:go\s+forward|ir\s+adelante)$/], // a bare "forward" could mean an email, and "adelante" is "go ahead"
  ['reload', /^(?:(?:reload|refresh)(?:\s+(?:the|this)\s+page)?|(?:recarga|recargar|actualiza|actualizar)(?:\s+(?:la|esta)\s+p[aá]gina)?)$/],
  ['new_tab', /^(?:(?:open\s+)?(?:a\s+)?new\s+tab|(?:abr[ea]\s+)?(?:una\s+)?nueva\s+pesta[nñ]a)$/],
  ['undo', /^(?:undo|deshac(?:er|e))$/], // "undo that" can mean something the model did
]);
// These keys mean something else outside a browser: cmd+r is Run in Xcode and Reply in Mail. Undo is the same everywhere.
const BROWSER_ONLY = new Set(['find', 'back', 'forward', 'reload', 'new_tab']);
const BROWSERS = new Set(['chrome', 'msedge', 'edge', 'arc', 'orion', 'zen', 'zen browser', 'duckduckgo', 'librewolf', 'tor browser', 'mullvad browser', 'waterfox', 'floorp', 'vivaldi', 'sigmaos', 'dia', 'comet', 'thorium', 'yandex', 'whale', 'naver whale', 'epiphany', 'gnome web', 'konqueror']);
const BROWSER_FAMILY = /^(?:google\s+chrome|chromium|microsoft\s+edge|mozilla\s+firefox|firefox|safari|brave(?:\s+browser)?|opera)(?:\s.*)?$/;
/** @param {unknown} app */
export function isBrowser(app) {
  const name = String(app ?? '').trim().toLowerCase().replace(/\.exe$/, '').trim();
  return BROWSERS.has(name) || BROWSER_FAMILY.test(name);
}
/** @param {string} name @param {boolean} mac */
const shortcutKey = (name, mac) => {
  if (name === 'back') return mac ? 'cmd+[' : 'alt+left';
  if (name === 'forward') return mac ? 'cmd+]' : 'alt+right';
  return `${mac ? 'cmd' : 'ctrl'}+${/** @type {Record<string, string>} */ ({ find: 'f', reload: 'r', new_tab: 't', undo: 'z' })[name]}`;
};

// "press …": the names people say for keys, as the hands helpers know them.
const MODS = /** @type {Record<string, string>} */ ({ cmd: 'cmd', command: 'cmd', ctrl: 'ctrl', control: 'ctrl', opt: 'opt', option: 'opt', alt: 'opt', shift: 'shift' });
const KEYS = /** @type {Record<string, string>} */ ({
  ...Object.fromEntries([..."abcdefghijklmnopqrstuvwxyz0123456789=-/.,;'[]\\`"].map((k) => [k, k])),
  ...Object.fromEntries(Array.from({ length: 12 }, (_, i) => [`f${i + 1}`, `f${i + 1}`])),
  return: 'return', enter: 'return', escape: 'escape', esc: 'escape', tab: 'tab', space: 'space', spacebar: 'space', delete: 'delete', backspace: 'delete',
  up: 'up', down: 'down', left: 'left', right: 'right', home: 'home', end: 'end', pageup: 'pageup', pagedown: 'pagedown', minus: '-', plus: '=', comma: ',', period: '.', slash: '/',
});
/** @param {string} said @returns {string | null} */
export function keyCombo(said) {
  const words = said.toLowerCase().replace(/\s+arrow$/, '').replace(/^arrow\s+/, '').replace(/\bpage\s+(up|down)$/, 'page$1').replace(/\+/g, ' ').trim().split(/\s+/);
  if (!words[0] || words.length > 5) return null;
  const key = KEYS[/** @type {string} */ (words.pop())], mods = words.map((w) => MODS[w]);
  if (!key || mods.some((m) => !m) || new Set(mods).size !== mods.length) return null;
  return [...mods, key].join('+');
}

/** @param {string} s */
const quoted = (s) => { const m = /^(?:"([^"]*)"|'([^']*)'|“([^”"]*)[”"])$/.exec(s.trim()); return m ? m[1] ?? m[2] ?? m[3] : null; };
// A bare address needs a well-known ending: "budget.csv" and "Notes.app" are files and apps.
const DOMAIN = /^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+(?:com|org|net|io|dev|ai|co|edu|gov|info|tv|me|eu|uk|us|ca|au|de|fr|es|it|nl|be|ch|at|se|no|dk|fi|pl|pt|ie|jp|kr|cn|in|br|mx|ar|nz)(?::\d+)?(?:[/?#]\S*)?$/i;
/** @param {string} t */
const link = (t) => (/^https?:\/\/[^\s"\\<>]+$/i.test(t) ? t : DOMAIN.test(t) && !/^(?:com|org|net|io)\.[^/]*\./i.test(t) ? `https://${t}` : null);
const FOLDERS = /** @type {Record<string, string>} */ ({ downloads: '~/Downloads', documents: '~/Documents', desktop: '~/Desktop', pictures: '~/Pictures', movies: '~/Movies', music: '~/Music', applications: '/Applications', home: '~/' });

/** @param {string} rest @returns {Instant | null} */
function openWhat(rest) {
  const q = quoted(rest), said = q ?? rest;
  if (q !== null || !/\s/.test(rest)) {
    const url = link(said) ?? (q === null && said.endsWith('.') ? link(said.slice(0, -1)) : null); // a dictated sentence ends in a full stop
    if (url) return { kind: 'open', target: url };
  }
  const wants = said.replace(/^(the|my|la|mi)\s+/i, '').replace(/\s(app|application)$/i, '').trim();
  const folder = /\sfolder$/i.test(wants) || /^carpeta\s/i.test(wants), name = wants.replace(/\sfolder$/i, '').replace(/^carpeta\s+(?:de\s+)?/i, '').trim(), low = name.toLowerCase();
  if (!name || name.length > MAX_OPEN || name.split(/\s+/).length > 4 || !/^[\p{L}\p{N}_ .'&+~/-]+$/u.test(name) || ARTICLE.test(name) || TASKY.test(name)
    || ['tab', 'window', 'it', 'this', 'that', 'up', 'new tab', 'file', 'folder', 'link', 'door'].includes(low)) return null;
  if (/^[~/]/.test(name)) return { kind: 'open', target: name };
  // "Music" is an app; "the Music folder" isn't. Downloads, Documents and the Desktop are only ever folders.
  if (Object.hasOwn(FOLDERS, low) && (folder || ['downloads', 'documents', 'desktop'].includes(low))) return { kind: 'open', target: FOLDERS[low] };
  return folder ? null : { kind: 'open', target: name };
}

/**
 * The instant command a request is, or null (it goes to the model).
 * last: the last scroll that ran and when; "again" and "a little more" only mean something within 15 s of it.
 * app: the app in front; find, back, forward, reload and new tab only count in a known browser.
 * @param {unknown} text
 * @param {{ last?: { at: number, scroll: Scroll } | null, now?: number, mac?: boolean, app?: string }} [ctx]
 * @returns {Instant | null}
 */
export function matchInstant(text, { last = null, now = Date.now(), mac = true, app = '' } = {}) {
  if (typeof text !== 'string' || text.length > MAX_TYPE + 32 || /\n/.test(text.trim())) return null;
  const asked = text.trim(), polite = POLITE.exec(asked)?.[0] ?? '', said = asked.slice(polite.length);
  const request = (CAN_YOU.test(polite) && !KEEPS_MARK.test(said) ? said.replace(/\s*\?$/, '') : said).replace(PLEASE, '').replace(OPEN_UP, (_, open, it) => (it ? `${open} it` : open));
  const verbOf = /^(\S+)\s+([\s\S]*)$/.exec(request), verb = verbOf?.[1].toLowerCase(), rest = (verbOf?.[2] ?? '').trim();
  if ((verb === 'open' || verb === 'abre' || verb === 'abrir') && rest && link(quoted(rest) ?? rest.replace(/\.$/, ''))) return openWhat(rest);
  const s = request.replace(/’/g, "'").replace(/[\s.!]+$/, '').trim();
  // Dictation can send an accent as a letter and a mark: only this copy is joined up, what gets typed stays as it was.
  const low = s.toLowerCase().normalize('NFC').replace(/^[¡¿]+/, '').replace(/\s+/g, ' ').trim();
  if (!low) return null;

  if (!/["'“”‘«»]/.test(s)) { // quoted words are text to act on, never a shortcut
    const hit = SHORTCUTS.find(([, re]) => re.test(low))?.[0];
    if (hit) return BROWSER_ONLY.has(hit) && !isBrowser(app) ? null : { kind: 'key', key: shortcutKey(hit, mac) };
  }
  if (verb === 'type' && rest) {
    const q = quoted(rest) ?? quoted(rest.replace(/\.$/, '')), words = rest.replace(/[\s.!]+$/, ''), marks = rest.slice(words.length);
    const body = q ?? words + (marks === '.' ? '' : marks); // "Thank you!" keeps its mark; one full stop is dictation's
    // Without quotes it's literal text only when it doesn't read like a task ("a reply to Anna") or a thing ("2 diabetes").
    if (!body || body.length > MAX_TYPE || /\p{C}/u.test(body) || (q === null && (ARTICLE.test(words) || TASKY.test(words) || NOT_WORDS.test(words) || ASKS_WHEN.test(words) || /^\S*\d\S*\s/.test(words)))) return null;
    return { kind: 'type', text: body };
  }
  if ((verb === 'open' || verb === 'abre' || verb === 'abrir') && rest) return openWhat(rest.replace(/’/g, "'").replace(/[\s.!]+$/, ''));

  /** @type {RegExpExecArray | null} */
  let m;
  // "Go to YouTube": only a site known by name. A single letter ("go to X") is as likely a place on the page.
  if ((m = /^(?:go|take me)\s+to\s+(.{2,40})$/i.exec(s)) && siteFor(m[1])) return { kind: 'open', target: m[1] };
  const recent = last && now - last.at >= 0 && now - last.at <= REPEAT_MS ? last.scroll : null;
  if ((m = SCROLL.exec(low))) {
    const n = m[2] ? +m[2] : m[3] ? (/lot/.test(m[3]) ? 8 : m[3] === 'more' ? NOTCHES : 1) : NOTCHES;
    return n < 1 || n > MAX_NOTCHES ? null : { kind: 'scroll', amount: m[1] === 'down' ? n : -n };
  }
  if ((m = SCROLL_ES.exec(low))) { const n = m[2] ? (m[2] === 'mucho' ? 8 : 1) : NOTCHES; return { kind: 'scroll', amount: m[1] === 'abajo' ? n : -n }; }
  if ((m = PAGE.exec(low))) {
    const n = m[2] ? 0.5 : NUM[m[3]] ?? +m[3];
    return n <= 0 || n > MAX_PAGES ? null : { kind: 'scroll', pages: m[1] === 'down' ? n : -n };
  }
  if ((m = PAGE_KEY.exec(low))) return { kind: 'scroll', pages: m[1] === 'up' ? -1 : 1 };
  if (ANOTHER.test(low)) return recent ?? (/page|screen/.test(low) ? { kind: 'scroll', pages: 1 } : null);
  if ((m = TAB.exec(low))) return { kind: 'key', key: m[1] === 'next' ? 'ctrl+tab' : 'ctrl+shift+tab', nav: true };
  if ((m = TAB_ES.exec(low))) return { kind: 'key', key: m[2] === 'anterior' ? 'ctrl+shift+tab' : 'ctrl+tab', nav: true };
  if ((m = ZOOM.exec(low))) return { kind: 'key', key: `${mac ? 'cmd' : 'ctrl'}+${m[1] === 'in' || m[2] === 'acercar' ? '=' : '-'}`, nav: true };
  if (verb === 'press' && rest) { const key = keyCombo(rest.replace(/^the\s+/i, '').replace(/[\s.!]+$/, '').replace(/\s(key|keys)$/i, '')); return key ? { kind: 'key', key } : null; }
  // Only where they point: "click it" means something that was talked about, and that's for the model.
  if ((m = CLICK.exec(low))) return m[1] ? { kind: 'click', how: m[1] === 'right' ? 'right' : 'double' } : { kind: 'click' };
  if ((m = REPEAT.exec(low)) && recent) return m[2] ? half(recent) : recent;
  return null;
}
/** @param {Scroll} s @returns {Scroll} */
const half = (s) => (s.pages ? { kind: 'scroll', pages: s.pages / 2 } : { kind: 'scroll', amount: Math.sign(s.amount ?? 1) * Math.max(1, Math.round(Math.abs(s.amount ?? 1) / 2)) });

/** Whether it may run before the talk keys are let go: it only moves the view. @param {Instant | null} i */
export const isHarmless = (i) => i?.kind === 'scroll' || (i?.kind === 'key' && !!i.nav);

/** What it did, for the bubble and for the model's next message. @param {Instant} i */
export function saidOf(i) {
  if (i.kind === 'scroll') return `Scrolled ${(i.pages ?? i.amount ?? 1) < 0 ? 'up' : 'down'}.`;
  if (i.kind === 'key') return /** @type {Record<string, string>} */ ({ 'ctrl+tab': 'Next tab.', 'ctrl+shift+tab': 'Previous tab.' })[i.key] ?? `Pressed ${i.key}.`;
  if (i.kind === 'click') return i.how === 'double' ? 'Double-clicked.' : i.how === 'right' ? 'Right-clicked.' : 'Clicked.';
  if (i.kind === 'type') return 'Typed it.';
  return `Opening ${i.target.replace(/^https?:\/\/(www\.)?/, '').replace(/^~\/(?=.)/, '').replace(/\/$/, '')}.`;
}
