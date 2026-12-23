// @ts-check
// work_on_file: the words in Word (docx) and PowerPoint (pptx) files and the cells of Excel (xlsx) files, with Node alone. They are zips
// of XML made by strangers: a file that brings its own entities is refused, only the five standard ones are read, and
// every part has a size limit. Written from the public Office Open XML description (ECMA-376).
import path from 'node:path';
import fs from 'node:fs/promises';
import { readEntry, readZip } from './filework-archive.mjs';
import { MAX_ROWS } from './filework-table.mjs';

const MAX_PART = 40 * 1024 ** 2, MAX_ALL = 120 * 1024 ** 2, MAX_CELLS = 4_000_000;

/** @typedef {{ kind: 'docx' | 'pptx' | 'xlsx', main: string, sheets: string[], sheetPaths: string[], part: (name: string) => Promise<string> }} Office
 *  part: a part's XML, '' when it isn't there.
 *  @typedef {{ t: 'open' | 'close', name: string, raw: string, empty: boolean, text?: undefined } | { t: 'text', text: string, name?: undefined }} Token */

const ENTITY = /** @type {Record<string, string>} */ ({ amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" });
/** XML text as plain text. @param {string} s */
export const xmlText = (s) => (s.includes('&') ? s.replace(/&(?:#(\d{1,7})|#x([0-9a-f]{1,6})|(amp|lt|gt|quot|apos));/gi, (all, dec, hex, name) => {
  if (name) return ENTITY[name.toLowerCase()];
  const n = dec ? Number(dec) : parseInt(hex, 16);
  return n > 0 && n <= 0x10ffff && !(n >= 0xd800 && n < 0xe000) ? String.fromCodePoint(n) : all;
}) : s);

/** The tags and texts of an XML file, names without their prefix (w:p is p). It never goes back, so a broken file just ends.
 *  @param {string} xml @returns {Generator<Token>} */
export function* xmlTokens(xml) {
  if (/<!(DOCTYPE|ENTITY)/i.test(xml)) throw new Error("This file has something in it that isn't safe to read (its own XML definitions), so I didn't. Open it in its app and save it again as a new file.");
  for (let i = 0; i < xml.length;) {
    if (xml[i] !== '<') {
      const e = xml.indexOf('<', i), end = e < 0 ? xml.length : e;
      yield { t: 'text', text: xmlText(xml.slice(i, end)) };
      i = end;
      continue;
    }
    const skip = xml.startsWith('<!--', i) ? '-->' : xml.startsWith('<![CDATA[', i) ? ']]>' : xml.startsWith('<?', i) ? '?>' : '';
    if (skip) {
      const e = xml.indexOf(skip, i);
      if (e < 0) return;
      if (skip === ']]>') yield { t: 'text', text: xml.slice(i + 9, e) };
      i = e + skip.length;
      continue;
    }
    let e = i + 1, quote = '';
    for (; e < xml.length; e++) { const c = xml[e]; if (quote) { if (c === quote) quote = ''; } else if (c === '"' || c === "'") quote = c; else if (c === '>') break; }
    if (e >= xml.length) return;
    const close = xml[i + 1] === '/', raw = xml.slice(i + (close ? 2 : 1), Math.min(e, i + 8000)), name = /^[^\s/>]*/.exec(raw)?.[0] ?? '';
    yield { t: close ? 'close' : 'open', name: name.slice(name.indexOf(':') + 1), raw, empty: !close && xml[e - 1] === '/' };
    i = e + 1;
  }
}
/** An attribute of a tag; with prefix: only one that has one (r:id, not id). @param {string} raw @param {string} name @param {boolean} [prefix] */
function attr(raw, name, prefix = false) {
  for (const m of raw.matchAll(/\s(?:([\w.-]{1,60}):)?([\w.-]{1,60})=(?:"([^"]*)"|'([^']*)')/g)) if (m[2] === name && (!prefix || m[1])) return xmlText(m[3] ?? m[4]);
  return '';
}

/** Opens a docx, pptx or xlsx. @param {string} file @param {{ maxPart?: number }} [o] @returns {Promise<Office>} */
export async function openOffice(file, { maxPart = MAX_PART } = {}) {
  const h = await fs.open(file, 'r'), head = Buffer.alloc(4);
  try { await h.read(head, 0, 4, 0); } finally { await h.close(); }
  if (head.readUInt32BE(0) === 0xd0cf11e0) throw new Error('This file is locked with a password, or it is an older Office file with a new name. Open it in its app and save it as a new file without a password.');
  const zip = await readZip(file, { maxFiles: 20_000, maxBytes: 4 * 1024 ** 3 }), parts = new Map(zip.entries.map((e) => [e.name.toLowerCase(), e]));
  /** @type {Map<string, string>} */
  const had = new Map(); // every sheet needs the shared words again: read once
  let read = 0;
  const part = async (/** @type {string} */ name) => {
    const key = name.toLowerCase(), e = parts.get(key), before = had.get(key);
    if (!e || before !== undefined) return before ?? '';
    const b = await readEntry(e, Math.max(1, Math.min(maxPart, MAX_ALL - read)));
    read += b.length;
    const text = new TextDecoder(b[0] === 0xff && b[1] === 0xfe ? 'utf-16le' : b[0] === 0xfe && b[1] === 0xff ? 'utf-16be' : 'utf-8').decode(b);
    had.set(key, text);
    return text;
  };
  const told = [...(await links(part, '')).values()].find((r) => r.type === 'officeDocument')?.target.toLowerCase();
  const main = told && parts.has(told) ? told : ['word/document.xml', 'ppt/presentation.xml', 'xl/workbook.xml'].find((p) => parts.has(p)) ?? '';
  const kind = main.startsWith('word/') ? 'docx' : main.startsWith('ppt/') ? 'pptx' : main.startsWith('xl/') && !main.endsWith('.bin') ? 'xlsx' : null;
  if (!kind) throw new Error("This isn't a Word, PowerPoint or Excel file I can read. Open it in its app and save it as .docx, .pptx or .xlsx.");
  /** @type {Office} */
  const o = { kind, main, sheets: [], sheetPaths: [], part };
  if (kind === 'xlsx') {
    const to = await links(part, main);
    for (const t of xmlTokens(await part(main))) {
      const target = t.t === 'open' && t.name === 'sheet' ? to.get(attr(t.raw, 'id', true)) : null;
      if (target?.type === 'worksheet' && t.t === 'open') { o.sheets.push(attr(t.raw, 'name')); o.sheetPaths.push(target.target); }
    }
  }
  return o;
}
/** What a part points to, by id. @param {Office['part']} part @param {string} from '' for the file itself */
async function links(part, from) {
  const dir = path.posix.dirname(from);
  /** @type {Map<string, { type: string, target: string }>} */
  const out = new Map();
  for (const t of xmlTokens(await part(path.posix.join(dir, '_rels', `${path.posix.basename(from)}.rels`)))) {
    if (t.t !== 'open' || t.name !== 'Relationship' || attr(t.raw, 'TargetMode') === 'External') continue;
    const target = attr(t.raw, 'Target');
    out.set(attr(t.raw, 'Id'), { type: attr(t.raw, 'Type').split('/').at(-1) ?? '', target: target.startsWith('/') ? target.slice(1) : path.posix.join(dir, target) });
  }
  return out;
}

// Not words of the document: formatting, deleted text, field codes, page numbers, and the second copy older apps get of a text box.
const SKIP = new Set(['rPr', 'del', 'moveFrom', 'instrText', 'Fallback', 'fld', 'sectPr', 'tblPr', 'tcPr', 'trPr', 'tblGrid', 'binData']);
/** The words of a docx or pptx part: a line per paragraph, "# " before headings, "- " before list items, table cells with |. @param {string} xml */
function wordsOf(xml) {
  /** @type {string[]} */
  const out = [];
  let skip = '', deep = 0, inPr = false, inT = 0, cells = 0;
  const trimEnd = () => { while (out.length && /^( \| | )$/.test(out[out.length - 1])) out.pop(); };
  for (const t of xmlTokens(xml)) {
    if (skip) { if (t.name === skip && t.t === 'open' && !t.empty) deep++; else if (t.name === skip && t.t === 'close' && --deep === 0) skip = ''; continue; }
    if (t.t === 'text') { if (inT > 0) out.push(t.text); continue; }
    if (t.t === 'open') {
      if (SKIP.has(t.name)) { if (!t.empty) { skip = t.name; deep = 1; } continue; }
      if (t.name === 'pPr') inPr = !t.empty;
      else if (inPr) { if (t.name === 'numPr') out.push('- '); else if (t.name === 'pStyle') { const m = /^(?:heading\s?(\d)|title)$/i.exec(attr(t.raw, 'val')); if (m) out.push(`${'#'.repeat(Number(m[1] ?? 1) || 1)} `); } }
      else if (t.name === 't') { if (!t.empty) inT++; }
      else if (t.name === 'tab') out.push('\t');
      else if (t.name === 'br' || t.name === 'cr') out.push('\n');
      else if (t.name === 'tc' && !t.empty) cells++;
      continue;
    }
    if (t.name === 'pPr') inPr = false;
    else if (t.name === 't') inT = Math.max(0, inT - 1);
    else if (t.name === 'p') out.push(cells ? ' ' : '\n');
    else if (t.name === 'tc') { cells = Math.max(0, cells - 1); trimEnd(); out.push(' | '); }
    else if (t.name === 'tr') { trimEnd(); out.push('\n'); }
  }
  // Line by line: one pattern for "spaces, then a line end" takes minutes on a file that is a million spaces.
  return out.join('').split('\n').map((l) => l.trimEnd()).join('\n').replace(/\n{3,}/g, '\n\n').trim();
}

/** The words of a Word file, its footnotes at the end. @param {Office} o */
export async function docxText(o) {
  const text = wordsOf(await o.part(o.main)), notes = wordsOf(await o.part(path.posix.join(path.posix.dirname(o.main), 'footnotes.xml')));
  return notes ? `${text}\n\n[Footnotes]\n${notes}` : text;
}
/** The words of a PowerPoint file, slide by slide in the order they are shown, with the speaker's notes. @param {Office} o */
export async function pptxText(o) {
  const to = await links(o.part, o.main), slides = [];
  for (const t of xmlTokens(await o.part(o.main))) if (t.t === 'open' && t.name === 'sldId') { const s = to.get(attr(t.raw, 'id', true)); if (s) slides.push(s.target); }
  const out = [];
  for (const [i, s] of slides.slice(0, 2000).entries()) {
    const notes = [...(await links(o.part, s)).values()].find((r) => r.type === 'notesSlide'), said = notes ? wordsOf(await o.part(notes.target)) : '';
    out.push(`[Slide ${i + 1}]\n${wordsOf(await o.part(s)) || '(no words)'}${said ? `\nNotes: ${said}` : ''}`);
  }
  return { slides: slides.length, text: out.join('\n\n') };
}

const p2 = (/** @type {number} */ n) => String(n).padStart(2, '0');
/** A day number from Excel as people write it. @param {number} v @param {'date' | 'span'} how @param {boolean} from1904 */
function dayText(v, how, from1904) {
  const secs = Math.round(v * 86_400);
  if (how === 'span') return `${v < 0 ? '-' : ''}${Math.floor(Math.abs(secs) / 3600)}:${p2(Math.floor(Math.abs(secs) / 60) % 60)}:${p2(Math.abs(secs) % 60)}`;
  // Excel counts a 29 February 1900 that never was, so days before March 1900 are one off.
  const d = new Date(Date.UTC(1899, 11, 30 + (from1904 ? 1462 : v < 60 ? 1 : 0)) + secs * 1000);
  if (Number.isNaN(+d) || v < 0) return String(v);
  const iso = d.toISOString(), sec = iso.slice(17, 19) === '00' ? 16 : 19;
  return v < 1 ? iso.slice(11, sec) : secs % 86_400 ? `${iso.slice(0, 10)} ${iso.slice(11, sec)}` : iso.slice(0, 10);
}
/** Which cell styles are dates or lengths of time. @param {string} xml styles.xml @returns {(('date' | 'span') | null)[]} */
function dateStyles(xml) {
  /** @type {Map<number, string>} */
  const own = new Map();
  /** @type {(('date' | 'span') | null)[]} */
  const out = [];
  let inCells = false;
  for (const t of xmlTokens(xml)) {
    if (t.t === 'text') continue;
    if (t.name === 'cellXfs') inCells = t.t === 'open' && !t.empty;
    if (t.t !== 'open') continue;
    if (t.name === 'numFmt') own.set(Number(attr(t.raw, 'numFmtId')), attr(t.raw, 'formatCode'));
    if (t.name !== 'xf' || !inCells) continue;
    const id = Number(attr(t.raw, 'numFmtId')), code = own.get(id);
    if (code === undefined) out.push(id === 46 ? 'span' : (id >= 14 && id <= 22) || (id >= 27 && id <= 36) || id === 45 || id === 47 || (id >= 50 && id <= 58) ? 'date' : null);
    else out.push(/\[(h+|m+|s+)\]/i.test(code) ? 'span' : /[ymdhs]/i.test(code.replace(/"[^"]*"|\[[^\]]*\]|\\.|_.|\*./g, '').replace(/general/i, '')) ? 'date' : null);
  }
  return out;
}

/** A sheet's rows as text, empty rows left out: dates as 2026-01-31, formulas as their last result.
 *  @param {Office} o @param {string} sheet its name or number; '' for the first @returns {Promise<string[][]>} */
export async function sheetRows(o, sheet) {
  if (!o.sheets.length) throw new Error('This Excel file has no sheets with cells in it.');
  const want = sheet.trim().toLowerCase(), byName = o.sheets.findIndex((s) => s.trim().toLowerCase() === want), i = !want ? 0 : byName >= 0 ? byName : /^\d+$/.test(want) ? Number(want) - 1 : -1;
  if (!o.sheets[i]) throw new Error(`There is no sheet "${sheet.slice(0, 80)}". The sheets are: ${o.sheets.slice(0, 50).join(', ')}.`);
  const to = [...(await links(o.part, o.main)).values()], at = (/** @type {string} */ type) => o.part(to.find((r) => r.type === type)?.target ?? '');
  /** @type {string[]} */
  const shared = [];
  /** @type {string[] | null} */
  let words = null;
  let inT = false, phonetic = false;
  for (const t of xmlTokens(await at('sharedStrings'))) {
    if (t.t === 'text') { if (inT && !phonetic) words?.push(t.text); }
    else if (t.name === 'si') { if (t.t === 'open') words = []; if (t.t === 'close' || t.empty) { shared.push((words ?? []).join('')); words = null; } }
    else if (t.name === 't') inT = t.t === 'open' && !t.empty;
    else if (t.name === 'rPh') phonetic = t.t === 'open' && !t.empty;
  }
  const styles = dateStyles(await at('styles')), from1904 = /<(?:\w+:)?workbookPr\b[^>]{0,2000}\bdate1904="(?:1|true)"/.test(await o.part(o.main));
  /** @type {string[][]} */
  const rows = [];
  /** @type {string[]} */
  let row = [];
  let col = 0, type = '', style = 0, value = '', take = false, total = 0, inside = false;
  const cell = () => {
    if (col < 1 || col > 16_384 || value === '') return;
    let v = value;
    if (type === 's') v = shared[Number(value)] ?? '';
    else if (type === 'b') v = value === '1' ? 'TRUE' : 'FALSE';
    else if (type === '' || type === 'n') { const n = Number(value), how = styles[style]; if (Number.isFinite(n)) v = how ? dayText(n, how, from1904) : Number.isSafeInteger(n) ? String(n) : Number.isInteger(n) ? value : String(Number(n.toPrecision(15))); }
    total += Math.max(1, col - row.length);
    if (total > MAX_CELLS) throw new Error('This sheet has too many cells for me to read. Copy the part you need into its own file and try that.');
    while (row.length < col - 1) row.push('');
    row[col - 1] = v;
  };
  for (const t of xmlTokens(await o.part(o.sheetPaths[i]))) {
    if (t.t === 'text') { if (take && inside) value += t.text; continue; }
    if (t.name === 'v' || t.name === 't') take = t.t === 'open' && !t.empty;
    else if (t.name === 'rPh') inside = t.t === 'close' || t.empty;
    else if (t.name === 'c') {
      if (t.t === 'open') {
        const letters = /^[A-Z]+/.exec(attr(t.raw, 'r'))?.[0];
        col = letters ? [...letters.slice(0, 5)].reduce((n, c) => n * 26 + c.charCodeAt(0) - 64, 0) : col + 1;
        type = attr(t.raw, 't'); style = Number(attr(t.raw, 's')) || 0; value = ''; inside = !t.empty;
      } else { cell(); inside = false; }
    } else if (t.name === 'row') {
      if (t.t === 'open') { row = []; col = 0; }
      if ((t.t === 'close' || t.empty) && row.some((c) => c !== '')) { rows.push(row); if (rows.length > MAX_ROWS) throw new Error(`This sheet has more than ${MAX_ROWS.toLocaleString('en-US')} rows, which is more than I can work with.`); }
    }
  }
  return rows;
}
