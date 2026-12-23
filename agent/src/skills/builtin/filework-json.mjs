// @ts-check
// work_on_file: where a JSON file is wrong, in plain words, and JSON with neat spacing. Pure. Neither calls itself for each level,
// so a file nested very deep can't crash it.

/** @typedef {{ line: number, column: number, why: string, near: string }} JsonProblem */

/** The first mistake in the text, or null when it is good JSON. @param {string} text @returns {JsonProblem | null} */
export function jsonProblem(text) {
  try { JSON.parse(text); return null; } catch { /* look for it below */ }
  const at = (/** @type {number} */ i) => { const before = text.slice(0, i), nl = before.lastIndexOf('\n'); let line = 1; for (let k = -1; (k = before.indexOf('\n', k + 1)) >= 0;) line++; return { line, column: i - nl }; };
  const bad = (/** @type {number} */ i, /** @type {string} */ why) => ({ ...at(i), why, near: text.slice(Math.max(0, i - 30), i + 30).replace(/\s+/g, ' ').trim() });
  /** @type {{ sign: string, at: number }[]} */
  const open = [];
  /** @type {'value' | 'first value' | 'name' | 'first name' | 'colon' | 'comma'} */
  let want = 'value';
  let i = 0, comma = -1;
  if (!text.trim()) return bad(0, 'The file is empty.');
  while (i < text.length) {
    const c = text[i];
    if (c === ' ' || c === '\n' || c === '\r' || c === '\t') { i++; continue; }
    if (want === 'comma' && !open.length) return bad(i, 'There is something after the end of the data. Only one value may be in the file.');
    if (c === '}' || c === ']') {
      const o = open.at(-1);
      if (want === 'colon') return bad(i, 'A colon and a value are missing after the name.');
      if (!o || (o.sign === '{') !== (c === '}')) return bad(i, o ? `This closes with ${c}, but the ${o.sign} from line ${at(o.at).line} is still open.` : `This ${c} closes nothing.`);
      if (want === 'value' || want === 'name') return bad(i, comma >= 0 ? `There is an extra comma before this ${c}, or something is missing after it.` : 'A value is missing here.');
      open.pop(); i++; want = 'comma';
      continue;
    }
    if (want === 'comma') {
      if (c !== ',') return bad(i, 'A comma is missing before this.');
      comma = i; i++; want = open.at(-1)?.sign === '{' ? 'name' : 'value';
      continue;
    }
    if (want === 'colon') {
      if (c !== ':') return bad(i, 'A colon is missing between the name and its value.');
      comma = -1; i++; want = 'value';
      continue;
    }
    if (c === '/' || c === '#') return bad(i, "Notes (comments) aren't allowed in JSON.");
    if (c === "'" || c === '“' || c === '”' || c === '‘') return bad(i, 'Text needs straight double quotes: "like this".');
    if (c === '"') {
      const start = i++;
      for (;; i++) {
        if (i >= text.length || text[i] === '\n' || text[i] === '\r') return bad(start, 'This text has no closing quote on its line.');
        if (text[i] === '"') break;
        if (text[i] < ' ') return bad(i, 'There is a tab or another invisible character inside the text. Write it as \\t.');
        if (text[i] !== '\\') continue;
        if (!/^(?:["\\/bfnrt]|u[0-9a-fA-F]{4})/.test(text.slice(i + 1, i + 6))) return bad(i, 'This backslash is not allowed here. Write two of them for a real backslash.');
        i++;
      }
      i++; want = want.endsWith('name') ? 'colon' : 'comma';
      continue;
    }
    if (want.endsWith('name')) return bad(i, 'A name needs double quotes around it.');
    if (c === '{' || c === '[') { open.push({ sign: c, at: i }); comma = -1; i++; want = c === '{' ? 'first name' : 'first value'; continue; }
    const word = /^[^\s,:{}[\]"]+/.exec(text.slice(i, i + 400))?.[0] ?? c;
    if (/^(true|false|null)$/.test(word) || /^-?(0|[1-9]\d*)(\.\d+)?([eE][-+]?\d+)?$/.test(word) || word.length === 400) { i += word.length; want = 'comma'; continue; }
    if (/^(true|false|null)$/i.test(word)) return bad(i, `Write ${word.toLowerCase()} in small letters.`);
    if (/^(None|undefined|NaN|[-+]?Infinity)$/.test(word)) return bad(i, `${word} doesn't exist in JSON. Use null.`);
    if (/^[-+.]?\d/.test(word)) return bad(i, "This number isn't written the way JSON wants: no 0 or + in front, and a digit on both sides of the point.");
    return bad(i, 'Text needs double quotes around it.');
  }
  const o = open.at(-1);
  return bad(text.length, o ? `The file ends too early: the ${o.sign} opened on line ${at(o.at).line} is never closed.` : "This isn't valid JSON.");
}

/** Good JSON with neat spacing. Only the spacing changes: long numbers, 1.0 and double names stay as written. @param {string} text */
export function tidyJson(text) {
  const out = [], pad = (/** @type {number} */ n) => `\n${'  '.repeat(n)}`;
  let depth = 0;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (c === ' ' || c === '\n' || c === '\r' || c === '\t') continue;
    if (c === '"') {
      let j = i + 1;
      while (text[j] !== '"') j += text[j] === '\\' ? 2 : 1;
      out.push(text.slice(i, j + 1)); i = j;
    } else if (c === '{' || c === '[') {
      let j = i + 1;
      while (/\s/.test(text[j])) j++;
      if (text[j] === '}' || text[j] === ']') { out.push(c + text[j]); i = j; continue; }
      if (++depth > 1000) throw new Error('This JSON is nested too deep to lay out neatly.');
      out.push(c, pad(depth));
    } else if (c === '}' || c === ']') out.push(pad(--depth), c);
    else if (c === ',') out.push(c, pad(depth));
    else if (c === ':') out.push(': ');
    else out.push(c);
  }
  return `${out.join('')}\n`;
}
