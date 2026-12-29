// @ts-check
// Finding a past chat by any words said in it. Done on this computer, so the phone only gets the names of the chats and
// the line that was found.

/** @typedef {import('./chats.mjs').Row} Row
 *  @typedef {Omit<Row, 'items'> & { hit?: { id: string, text: string } }} Found */

const LINE = 110; // characters of what was said to show around the word
/** As it is read, without the marks of the layout. @param {unknown} s */
const plain = (s) => String(s ?? '').normalize('NFC').replace(/[*_`#>|~]+/g, '').replace(/\s+/g, ' ').trim();
/** Small letters without accents, each still one character long, so a place in it is the same place in the text. @param {string} s */
const fold = (s) => s.replace(/[^\x00-\x7f]/g, (c) => { const f = c.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase(); return f.length === 1 ? f : c; }).toLowerCase();

/** The line around a place in t. @param {string} t @param {number} at */
function around(t, at) {
  let from = Math.max(0, at - 40), to = Math.min(t.length, from + LINE);
  if (from > 0) from = Math.min(at, (t.indexOf(' ', from) + 1) || from);
  if (to < t.length) { const cut = t.lastIndexOf(' ', to); if (cut > at) to = cut; }
  return `${from > 0 ? '…' : ''}${t.slice(from, to)}${to < t.length ? '…' : ''}`;
}

/** The chats that have all the words of q, wherever they were said; all of them without words. hit: the message to go to.
 *  @param {Row[]} rows @param {unknown} [q] @returns {Found[]} */
export function findChats(rows, q = '') {
  const words = fold(plain(q)).split(' ').filter(Boolean);
  return rows.flatMap(({ items = [], ...row }) => {
    if (!words.length) return [row];
    const said = items.map((i) => ({ id: i.id, text: plain(i.text) })), folded = said.map((i) => fold(i.text)), title = fold(plain(row.title));
    if (!words.every((w) => title.includes(w) || folded.some((t) => t.includes(w)))) return [];
    // The message with all of the words, else the first with one of them.
    let n = folded.findIndex((t) => words.every((w) => t.includes(w)));
    if (n < 0) n = folded.findIndex((t) => words.some((w) => t.includes(w)));
    if (n < 0) return [row];
    const at = Math.min(...words.map((w) => folded[n].indexOf(w)).filter((i) => i >= 0));
    return [{ ...row, hit: { id: said[n].id, text: around(said[n].text, at) } }];
  });
}
