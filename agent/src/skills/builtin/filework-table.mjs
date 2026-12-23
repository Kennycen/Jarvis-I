// @ts-check
// work_on_file: tables (CSV, a sheet's rows, a JSON list) as rows of text. Numbers per column, filter, sort, a short view for
// the model, and CSV that a spreadsheet can't be tricked into running. Pure.

export const MAX_ROWS = 200_000;
const MAX_CELLS = 4_000_000, SHOWN = 12_000, CELL = 200;

/** @typedef {{ columns: string[], rows: string[][], comma: boolean, unsure?: boolean }} Table  comma: its numbers are written 1.234,56. unsure:
 *  there are numbers like 1.234 and nothing tells whether that is a thousand or a bit over one.
 *  @typedef {{ name: string, kind: 'number' | 'text' | 'empty' | 'unsure', filled: number, empty: number, notNumbers?: number, min?: number, max?: number, average?: number, sum?: number }} ColumnFacts
 *  @typedef {{ column: string, is: string, value?: string }} Where */

/** What separates the cells: the sign that is there most evenly in the first lines, outside quotes. @param {string} text */
export function separatorOf(text) {
  const signs = [',', ';', '\t', '|'], lines = [[0, 0, 0, 0]];
  let quoted = false;
  for (let i = 0; i < Math.min(text.length, 50_000) && lines.length <= 20; i++) {
    const c = text[i];
    if (c === '"') quoted = !quoted;
    else if (quoted) continue;
    else if (c === '\n') lines.push([0, 0, 0, 0]);
    else { const k = signs.indexOf(c); if (k >= 0) lines[lines.length - 1][k]++; }
  }
  const used = lines.filter((l) => l.some(Boolean));
  const score = signs.map((_, k) => { const first = used[0]?.[k] ?? 0; return first ? used.filter((l) => l[k] === first).length * 1000 + first : 0; });
  return signs[score.indexOf(Math.max(...score))];
}

/** CSV or tab-separated text as rows of cells. @param {string} text @param {{ maxRows?: number }} [o] @returns {string[][]} */
export function csvToRows(text, { maxRows = MAX_ROWS } = {}) {
  text = text.replace(/^\uFEFF/, '');
  const told = /^sep=(.)\r?\n/i.exec(text);
  if (told) text = text.slice(told[0].length);
  const sep = told ? told[1] : separatorOf(text);
  /** @type {string[][]} */
  const rows = [];
  /** @type {string[]} */
  let row = [];
  let cells = 0, i = 0;
  const end = () => {
    rows.push(row); row = [];
    if (rows.length > maxRows) throw new Error(`This table has more than ${maxRows.toLocaleString('en-US')} rows, which is more than I can work with. Split the file first, or open it in a spreadsheet app.`);
  };
  while (i < text.length) {
    let cell = '';
    if (text[i] === '"') {
      i++;
      for (;;) {
        const q = text.indexOf('"', i);
        if (q < 0) { cell += text.slice(i); i = text.length; break; }
        cell += text.slice(i, q); i = q + 1;
        if (text[i] !== '"') break;
        cell += '"'; i++;
      }
    }
    const from = i;
    while (i < text.length && text[i] !== sep && text[i] !== '\n' && text[i] !== '\r') i++;
    row.push(cell + text.slice(from, i));
    if (++cells > MAX_CELLS) throw new Error('This table has too many cells for me to work with. Split the file first, or open it in a spreadsheet app.');
    if (text[i] === sep) { i++; if (i >= text.length) row.push(''); continue; }
    if (i >= text.length) break;
    if (text[i] === '\r' && text[i + 1] === '\n') i++;
    i++; end();
  }
  if (row.length) end();
  return rows;
}

const DOT = /^[-+]?(?:(?:\d{1,3}(?:,\d{3})+|\d+)(?:\.\d+)?|\.\d+)(?:[eE][-+]?\d{1,3})?$/, COMMA = /^[-+]?(?:\d{1,3}(?:\.\d{3})+|\d+)(?:,\d+)?$/;
/** A cell as a number, or null: money, percent, 1,234.5 and (300) count; postcodes, long ids and dates don't.
 *  @param {string} cell @param {boolean} [comma] numbers are written 1.234,56 @returns {number | null} */
export function numberOf(cell, comma = false) {
  let s = cell.length > 60 ? '' : cell.replace(/[\s$€£¥]/g, '').replace(/%$/, '');
  if (/^\(.*\)$/.test(s)) s = `-${s.slice(1, -1)}`;
  if (!(comma ? COMMA : DOT).test(s) || /^[-+]?0\d/.test(s) || s.replace(/\D/g, '').length > 15) return null;
  const n = Number(comma ? s.replace(/\./g, '').replace(',', '.') : s.replace(/,/g, ''));
  return Number.isFinite(n) ? n : null;
}

/** 1.234 or 1,234: a thousand or a bit over one. @param {string} cell */
const twoWays = (cell) => cell.length <= 60 && /^[-+(]?[1-9]\d{0,2}[.,]\d{3}\)?$/.test(cell.replace(/[\s$€£¥%]/g, ''));
const MANY = /^[-+]?\d{1,3}(?:\.\d{3}){2,}$|^[-+]?\d{1,3}(?:\.\d{3})+,\d+$|^[-+]?(?:0|\d+),(?:\d{1,2}|\d{4,})$|^[-+]?0,\d+$/, FEW = /^[-+]?\d{1,3}(?:,\d{3}){2,}$|^[-+]?\d{1,3}(?:,\d{3})+\.\d+$|^[-+]?\d+\.(?:\d{1,2}|\d{4,})$|^[-+]?0\.\d+$/;
const which = (/** @type {string} */ column) => `The numbers in "${clip(column, 80)}" are written like 1.234, and the file doesn't show whether that means a thousand or a bit over one. Ask the user, then call this again with decimals: "comma" (1.234 is a thousand) or "point".`;

/** Rows as a table: the first row names the columns, unless it is only numbers. Empty rows are left out.
 *  @param {string[][]} all @param {{ exact?: boolean, sep?: string, decimals?: 'point' | 'comma' }} [o] exact: numbers come from Excel or JSON, always with
 *  a point. sep: what separates the cells in a text file. decimals: what the user said. @returns {Table} */
export function toTable(all, { exact = false, sep = ',', decimals } = {}) {
  const rows = all.filter((r) => r.some((c) => c.trim()));
  if (!rows.length) return { columns: [], rows: [], comma: false };
  let withComma = 0, withDot = 0, both = 0, width = 0;
  for (const r of rows) {
    width = Math.max(width, r.length);
    if (exact || decimals) continue;
    for (const c of r) {
      if (c.length > 60) continue;
      const s = c.replace(/[\s$€£¥%]/g, '');
      if (MANY.test(s)) withComma++; else if (FEW.test(s)) withDot++; else if (twoWays(s)) both++;
    }
  }
  if (width * rows.length > MAX_CELLS) throw new Error('This table is too wide and long for me to work with. Split it first, or open it in a spreadsheet app.');
  const comma = decimals ? decimals === 'comma' : withComma > withDot;
  // Cells parted by commas: then a comma isn't what numbers are written with. A single column tells nothing.
  const unsure = !decimals && !withComma && !withDot && both > 0 && (sep !== ',' || width === 1);
  const names = rows[0].some((c) => c.trim() && numberOf(c, comma) === null) ? /** @type {string[]} */ (rows.shift()) : [];
  /** @type {Set<string>} */
  const taken = new Set();
  const columns = Array.from({ length: width }, (_, i) => {
    const name = (names[i] ?? '').replace(/\s+/g, ' ').trim() || `Column ${i + 1}`;
    let own = name;
    for (let n = 2; taken.has(own); n++) own = `${name} ${n}`;
    taken.add(own);
    return own;
  });
  return { columns, rows: rows.map((r) => (r.length === width ? r : [...r, ...Array(width - r.length).fill('')])), comma, ...(unsure ? { unsure } : {}) };
}

const neat = (/** @type {number} */ n) => Number(n.toPrecision(12));
/** Per column: how many cells are filled, and simple numbers when most of them are numbers. @param {Table} t @returns {ColumnFacts[]} */
export function columnFacts(t) {
  return t.columns.map((name, i) => {
    let filled = 0, count = 0, sum = 0, min = Infinity, max = -Infinity;
    for (const r of t.rows) {
      if (!r[i].trim()) continue;
      filled++;
      const n = numberOf(r[i], t.comma);
      if (n === null) continue;
      count++; sum += n; if (n < min) min = n; if (n > max) max = n;
    }
    const empty = t.rows.length - filled;
    if (!filled) return { name, kind: 'empty', filled, empty };
    if (t.unsure && t.rows.some((r) => twoWays(r[i]))) return { name, kind: 'unsure', filled, empty };
    if (count < filled * 0.8) return { name, kind: 'text', filled, empty };
    return { name, kind: 'number', filled, empty, notNumbers: filled - count, min, max, average: neat(sum / count), sum: neat(sum) };
  });
}

/** Which column a name means. @param {Table} t @param {string} name */
function columnAt(t, name) {
  const want = String(name ?? '').trim().toLowerCase(), i = t.columns.findIndex((c) => c.toLowerCase() === want);
  if (i < 0) throw new Error(`There is no column "${String(name).slice(0, 80)}". The columns are: ${clip(t.columns.join(', '), 1000)}.`);
  return i;
}
const clip = (/** @type {string} */ s, /** @type {number} */ n) => (s.length > n ? `${s.slice(0, n - 1)}…` : s);
const dateOf = (/** @type {string} */ s) => (/^\s*\d{4}-\d{2}(-\d{2})?([ T]\d{2}:\d{2}(:\d{2})?)?/.test(s) ? s.trim().replace('t', 'T') : null);

/** The rows that fit every condition. @param {Table} t @param {Where[]} where @returns {Table} */
export function filterRows(t, where) {
  const tests = where.map(({ column, is, value = '' }) => {
    const i = columnAt(t, column), want = String(value).trim().toLowerCase(), n = numberOf(want, t.comma) ?? numberOf(want), day = dateOf(want);
    const text = (/** @type {string[]} */ r) => r[i].trim().toLowerCase();
    const same = (/** @type {string[]} */ r) => text(r) === want || (n !== null && numberOf(r[i], t.comma) === n);
    /** @param {(d: number) => boolean} ok */
    const order = (ok) => {
      if (n === null && !day) throw new Error(`"${is}" needs a number or a date like 2026-01-31 to compare "${column}" with.`);
      if (n !== null && t.unsure && t.rows.some((r) => twoWays(r[i]))) throw new Error(which(column));
      return (/** @type {string[]} */ r) => {
        // Compared as exactly as they said it: 10:00 on a day is that day, not after it.
        if (day) { const d = dateOf(r[i])?.slice(0, day.length).replace(' ', day.includes('T') ? 'T' : ' ') ?? null; return d !== null && ok(d < day ? -1 : d > day ? 1 : 0); }
        const m = numberOf(r[i], t.comma);
        return m !== null && ok(m - /** @type {number} */ (n));
      };
    };
    switch (is) {
      case 'equals': return same;
      case 'not': return (/** @type {string[]} */ r) => !same(r);
      case 'contains': return (/** @type {string[]} */ r) => text(r).includes(want);
      case 'more': return order((d) => d > 0);
      case 'less': return order((d) => d < 0);
      case 'at_least': return order((d) => d >= 0);
      case 'at_most': return order((d) => d <= 0);
      case 'empty': return (/** @type {string[]} */ r) => !text(r);
      case 'filled': return (/** @type {string[]} */ r) => !!text(r);
      default: throw new Error(`I can't filter with "${is}".`);
    }
  });
  return { ...t, rows: t.rows.filter((r) => tests.every((ok) => ok(r))) };
}

/** Sorted by one column: numbers as numbers, then text, empty cells last. @param {Table} t @param {{ column: string, descending?: boolean }} by @returns {Table} */
export function sortRows(t, { column, descending = false }) {
  if (t.unsure && t.rows.some((r) => twoWays(r[columnAt(t, column)]))) throw new Error(which(column));
  const i = columnAt(t, column), way = descending ? -1 : 1, words = new Intl.Collator(undefined, { numeric: true, sensitivity: 'base' });
  const keyed = t.rows.map((r) => { const n = numberOf(r[i], t.comma), s = r[i].trim(); return { r, n, s, group: n !== null ? 0 : s ? 1 : 2 }; });
  keyed.sort((a, b) => a.group - b.group || way * (a.group === 0 ? Number(a.n) - Number(b.n) : words.compare(a.s, b.s)));
  return { ...t, rows: keyed.map((k) => k.r) };
}

/** The table for the model: names, numbers per column, then as many rows as fit in this part.
 *  @param {Table} t @param {{ part?: number, total?: number }} [o] total: rows before filtering @returns {{ text: string, parts: number }} */
export function tableView(t, { part = 1, total = t.rows.length } = {}) {
  const n = (/** @type {number} */ x) => x.toLocaleString('en-US');
  const facts = columnFacts(t).map((c) => {
    const left = c.empty ? `${n(c.empty)} empty` : '';
    if (c.kind === 'unsure') return `- ${clip(c.name, 80)}: numbers like 1.234, which can mean a thousand or a bit over one, so there is no sum. Ask the user, then call this again with decimals`;
    if (c.kind !== 'number') return `- ${clip(c.name, 80)}: ${c.kind === 'empty' ? 'empty' : `text${left ? ` (${left})` : ''}`}`;
    const odd = c.notNumbers ? `${n(c.notNumbers)} ${c.notNumbers === 1 ? "cell isn't a number" : "cells aren't numbers"}` : '';
    return `- ${clip(c.name, 80)}: numbers, min ${c.min}, max ${c.max}, average ${c.average}, sum ${c.sum}${left || odd ? ` (${[odd, left].filter(Boolean).join(', ')})` : ''}`;
  });
  let about = facts.join('\n');
  if (about.length > 4000) { const k = about.lastIndexOf('\n', 4000); about = `${about.slice(0, k)}\n- … and more columns`; }
  const count = `${n(t.rows.length)} rows${total !== t.rows.length ? ` fit, of ${n(total)}` : ''}, ${n(t.columns.length)} columns`;
  const line = (/** @type {string[]} */ r) => clip(r.map((c) => clip(c.replace(/\s+/g, ' ').trim(), CELL)).join(' | '), 3000);
  const names = line(t.columns), room = SHOWN - about.length - names.length - count.length - 200;
  /** @type {{ from: number, text: string }[]} */
  const pages = [];
  let text = '', from = 0;
  t.rows.forEach((r, i) => {
    const l = line(r);
    if (text && text.length + l.length + 1 > room) { pages.push({ from, text }); text = ''; from = i; }
    text += `${text ? '\n' : ''}${l}`;
  });
  if (t.rows.length) pages.push({ from, text });
  const parts = Math.max(1, pages.length);
  if (part > parts) throw new Error(`This only has ${parts} parts.`);
  const page = pages[part - 1], to = pages[part]?.from ?? t.rows.length;
  return { parts, text: `${count}.\nColumns:\n${about}${page ? `\n\nRows ${n(page.from + 1)} to ${n(to)} of ${n(t.rows.length)}:\n${names}\n${page.text}` : '\n\nNo rows.'}` };
}

/** A cell for a CSV file: text a spreadsheet would run as a formula gets a ' in front; ordinary numbers and phone numbers don't.
 *  @param {string} cell */
export function safeCell(cell) {
  const s = cell.trimStart();
  if (!/^[=+\-@＝＋－＠]/.test(s) || /^-+$/.test(s.trim())) return cell;
  return s.length <= 60 && /^[-+]\s?[$€£¥]?\d[\d.,\s'’]*([eE][-+]?\d+)?\s?[%€$£¥]?\s*$/.test(s) || (s.length <= 60 && /^[-+][.,]\d+\s*$/.test(s)) ? cell : `'${cell}`;
}
/** Rows as CSV text. @param {string[][]} rows @param {string} [sep] */
export function rowsToCsv(rows, sep = ',') {
  return rows.map((r) => `${r.map((c) => {
    const s = safeCell(c);
    return s.includes(sep) || /["\r\n]|^\s|\s$/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  }).join(sep)}\r\n`).join('');
}

/** A JSON list as rows, the first with the names. @param {string} text valid JSON @returns {string[][]} */
export function jsonToRows(text) {
  // A long whole number (an id) would lose its last digits as a number: it stays as written.
  const keep = /** @type {(this: any, k: string, v: any, c?: { source?: string }) => any} */ ((_k, v, c) => (typeof v === 'number' && c?.source && Number.isInteger(v) && !Number.isSafeInteger(v) ? c.source : v));
  let v = JSON.parse(text.replace(/^\uFEFF/, ''), keep);
  if (v && typeof v === 'object' && !Array.isArray(v)) {
    const lists = Object.values(v).filter((x) => Array.isArray(x) && x.length && x.every((y) => y && typeof y === 'object'));
    if (lists.length === 1) v = lists[0];
  }
  if (!Array.isArray(v)) throw new Error('Only JSON that is a list can become a table: [{"name": "Ana"}, …]. This one isn\'t.');
  if (v.length > MAX_ROWS) throw new Error(`This list has more than ${MAX_ROWS.toLocaleString('en-US')} rows, which is more than I can work with.`);
  const cell = (/** @type {any} */ x) => (x === null || x === undefined ? '' : typeof x === 'object' ? JSON.stringify(x) : String(x));
  if (v.length && v.every(Array.isArray)) return v.map((r) => r.map(cell));
  /** @type {Set<string>} */
  const names = new Set();
  const plain = (/** @type {any} */ x) => x && typeof x === 'object' && !Array.isArray(x);
  for (const x of v) { if (plain(x)) for (const k of Object.keys(x)) names.add(k); else names.add('value'); }
  if (names.size * v.length > MAX_CELLS) throw new Error('This list has too many different names in it to become a table.');
  const cols = [...names];
  return [cols, ...v.map((x) => cols.map((k) => cell(plain(x) ? (Object.hasOwn(x, k) ? x[k] : '') : k === 'value' ? x : '')))];
}
/** A table as a JSON list. Only text that is exactly how a number is written becomes one, so 00123 and 1.10 stay text, and so does
 *  1.234 where that isn't sure to be a bit over one. @param {Table} t */
export function rowsToJson(t) {
  const value = (/** @type {string} */ s) => { const n = Number(s); return s && Number.isFinite(n) && String(n) === s && (Number.isInteger(n) || !(t.comma || t.unsure)) ? n : s; };
  return `${JSON.stringify(t.rows.map((r) => Object.fromEntries(t.columns.map((c, i) => [c, value(r[i])]))), null, 2)}\n`;
}
