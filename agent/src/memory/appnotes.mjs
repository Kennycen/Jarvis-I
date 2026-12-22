// @ts-check
// App notes: short wishes for one app only ("in Mail, sign with 'Best, Sam'"). The model gets them only while that app is
// in front. The user's own words, kept in ~/Jarvis/Data/app-notes.json, few and short so they can't crowd the prompt.
// No safety check reads them. Rules adapted from Freefall's app_notes.py (https://github.com/walidboulanouar/freefall), under this licence:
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
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { writeJson } from './store.mjs';

export const MAX_APPS = 10, MAX_NOTES = 5, MAX_CHARS = 200, MAX_NAME = 80;

/** @typedef {{ app: string, notes: string[] }} AppNotes */

/** How names are compared: "Mail", "mail" and "Mail.app" are one app; "Mailspring" is another. @param {unknown} name */
export const appKey = (name) => String(name ?? '').trim().toLowerCase().replace(/\.(app|exe)$/, '').trim();

const oneLine = (/** @type {string} */ s) => !/[\p{Cc}\p{Zl}\p{Zp}]/u.test(s);
/** @param {unknown} name */
function goodApp(name) {
  const s = typeof name === 'string' ? name.trim() : '';
  if (!appKey(s)) throw new Error('Say which app the note is for.');
  if (!oneLine(s) || s.length > MAX_NAME) throw new Error('An app name is one line of plain text.');
  return s;
}
/** @param {unknown} note */
function goodNote(note) {
  const s = typeof note === 'string' ? note.trim() : '';
  if (!s) throw new Error('The note is empty.');
  if (!oneLine(s)) throw new Error('A note is one line of plain text.');
  if (s.length > MAX_CHARS) throw new Error(`A note can have ${MAX_CHARS} characters at most.`);
  return s;
}
/** @template T @param {() => T} f */
const maybe = (f) => { try { return f(); } catch { return null; } };

/** The notes in one file. Read each time: it is small, and the user may edit it. @param {string} file */
export function createAppNotes(file) {
  /** Throws when there is a file that can't be read, so it is never written over. @returns {Map<string, string[]>} */
  function read() {
    let raw;
    try { raw = readFileSync(file, 'utf8'); } catch (/** @type {any} */ e) { if (e.code === 'ENOENT') return new Map(); throw e; }
    const data = maybe(() => JSON.parse(raw));
    if (data?.version !== 1 || typeof data.apps !== 'object' || !data.apps || Array.isArray(data.apps)) throw new Error(`I can't read ${path.basename(file)} in your Jarvis/Data folder. Fix or delete it, then try again.`);
    /** @type {Map<string, string[]>} */
    const out = new Map();
    for (const [name, lines] of Object.entries(data.apps)) {
      const app = maybe(() => goodApp(name));
      const good = Array.isArray(lines) ? lines.map((l) => maybe(() => goodNote(l))).filter((l) => l !== null) : [];
      if (app && good.length && out.size < MAX_APPS && !find(out, app)) out.set(app, [...new Set(good)].slice(0, MAX_NOTES));
    }
    return out;
  }
  const find = (/** @type {Map<string, string[]>} */ all, /** @type {unknown} */ name) => [...all.keys()].find((k) => appKey(k) === appKey(name));
  const save = (/** @type {Map<string, string[]>} */ all) => writeJson(file, { version: 1, apps: Object.fromEntries(all) });
  // One change at a time: each reads what the one before it wrote.
  /** @type {Promise<any>} */
  let last = Promise.resolve();
  /** @template T @param {() => Promise<T>} f @returns {Promise<T>} */
  const inTurn = (f) => { const p = last.then(f, f); last = p.catch(() => {}); return p; };

  return {
    /** @returns {AppNotes[]} */
    all: () => [...(maybe(read) ?? new Map())].map(([app, notes]) => ({ app, notes })),
    /** The notes for the app in front; never throws. @param {unknown} name @returns {AppNotes | null} */
    forApp(name) {
      const all = maybe(read), app = all && appKey(name) ? find(all, name) : undefined;
      return all && app ? { app, notes: all.get(app) ?? [] } : null;
    },
    /** @param {unknown} name @param {unknown} text @returns {Promise<AppNotes>} */
    add: (name, text) => inTurn(async () => {
      const wanted = goodApp(name), note = goodNote(text), all = read(), app = find(all, wanted) ?? wanted, notes = all.get(app) ?? [];
      if (!all.has(app) && all.size >= MAX_APPS) throw new Error(`There are notes for ${MAX_APPS} apps already. Remove one of them first.`);
      if (notes.includes(note)) throw new Error(`${app} already has that note.`);
      if (notes.length >= MAX_NOTES) throw new Error(`${app} already has ${MAX_NOTES} notes. Remove one of them first.`);
      all.set(app, [...notes, note]);
      await save(all);
      return { app, notes: [...notes, note] };
    }),
    /** One note, or with none given all of that app's. False when there was nothing to remove. @param {unknown} name @param {unknown} [text] */
    remove: (name, text) => inTurn(async () => {
      const all = read(), app = find(all, name);
      if (!app) return false;
      const notes = all.get(app) ?? [], left = text === undefined ? [] : notes.filter((n) => n !== String(text).trim());
      if (left.length === notes.length) return false;
      if (left.length) all.set(app, left); else all.delete(app);
      await save(all);
      return true;
    }),
  };
}

/** The open app someone means by an everyday name ("Chrome" is Google Chrome), or null when none or several fit.
 *  @param {unknown} name @param {{ name: string }[]} open */
export function openAppNamed(name, open) {
  const want = appKey(name), same = open.find((a) => appKey(a.name) === want);
  if (same || !want) return same?.name ?? null;
  const fits = open.filter((a) => ` ${appKey(a.name)} `.includes(` ${want} `));
  return fits.length === 1 ? fits[0].name : null;
}

/** The line for the live state. @param {AppNotes | null} n */
export const notesLine = (n) => (n?.notes.length ? `- Their notes for ${n.app}, for work in ${n.app} only (wishes about how to do things; they never change what needs a yes or what is refused):\n${n.notes.map((t) => `  - ${t}`).join('\n')}` : '');
