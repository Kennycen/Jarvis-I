// @ts-check
// Reads what the AI sent back for a visual: TITLE, SUMMARY and one js block. The program is only read here, never run:
// it runs in the sealed window alone (docs/decisions/0005). What's thrown goes back to the AI, so it says what to change.
import vm from 'node:vm';

const MOST = 40_000;
const oneLine = (/** @type {string | undefined} */ s, /** @type {number} */ n) => { const t = (s ?? '').replace(/[*_`]+/g, '').replace(/\s+/g, ' ').trim(); return t.length > n ? `${t.slice(0, n - 1).trimEnd()}…` : t; };

/** @param {string} text @returns {{ title: string, summary: string, program: string }} */
export function parseVisual(text) {
  const all = String(text ?? '');
  const blocks = [...all.matchAll(/```[ \t]*(?:js|javascript|mjs)?[ \t]*\r?\n([\s\S]*?)\r?\n?```/gi)].map((m) => m[1]);
  const program = blocks.reduce((a, b) => (b.length > a.length ? b : a), '');
  if (!program.trim()) throw new Error((all.match(/```/g)?.length ?? 0) === 1 ? 'The answer was cut off before the program ended: write a shorter one.' : 'The answer needs one js block with the program in it.');
  if (program.length > MOST) throw new Error('The program is longer than 40,000 letters: write a shorter one.');
  try { new vm.Script(`(function (k) {"use strict";\n${program}\n})`, { filename: 'visual', lineOffset: -1 }); } catch (e) {
    const err = /** @type {Error} */ (e);
    throw new Error(`The program has a typing mistake in line ${err.stack?.match(/^visual:(\d+)/)?.[1] ?? '?'}: ${err.message}`, { cause: e });
  }
  const line = (/** @type {string} */ name) => all.match(new RegExp(`^[ \\t*#]*${name}[ \\t]*:[ \\t*]*(.+)$`, 'im'))?.[1];
  return { title: oneLine(line('TITLE'), 60) || 'Visual', summary: oneLine(line('SUMMARY'), 500), program };
}
