// @ts-check
// Finds a Mac app by the name people use for it: "Outlook" is "Microsoft Outlook". macOS' own `open -a` only knows the
// whole name, so this is asked when that finds nothing (the open tool and act_in_app in core/tools.mjs).
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';

/** @param {unknown} s @returns {string[]} */
const words = (s) => String(s ?? '').normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/\.app$/, '').match(/[\p{L}\p{N}]+/gu) ?? [];
const HELPERS = new Set(['uninstaller', 'uninstall', 'installer', 'install', 'updater', 'helper']);

/**
 * The app meant by a name: every word of it is a whole word in the app's name, and the app with the fewest other words
 * wins. Never a guess: two that fit as well are both named.
 * @param {string[]} names @param {string} want @returns {{ app: string | null, several: string[] }}
 */
export function pickApp(names, want) {
  const w = words(want).filter((x, i, all) => !(x === 'app' && i === all.length - 1));
  if (!w.length) return { app: null, several: [] };
  const fits = [...new Set(names)].map((name) => ({ name, has: words(name) }))
    .filter(({ has }) => w.every((x) => has.includes(x)) && !has.some((x) => HELPERS.has(x) && !w.includes(x)));
  const least = Math.min(...fits.map((f) => f.has.length)), best = fits.filter((f) => f.has.length === least).map((f) => f.name);
  return best.length === 1 ? { app: best[0], several: [] } : { app: null, several: best };
}

/** Where the apps are that they put there themselves. */
export const THEIR_APPS = ['/Applications', path.join(os.homedir(), 'Applications')];
const APP_FOLDERS = ['/System/Applications', ...THEIR_APPS];

/** The names of the apps in these folders, and one folder down (Utilities, Adobe's). @param {string[]} [dirs] @returns {Promise<string[]>} */
export async function listApps(dirs = APP_FOLDERS) {
  const read = (/** @type {string} */ d) => fs.readdir(d).catch(() => /** @type {string[]} */ ([]));
  const isApp = (/** @type {string} */ n) => n.endsWith('.app');
  const top = await Promise.all(dirs.map(async (d) => {
    const all = await read(d), inside = await Promise.all(all.filter((n) => !isApp(n) && !n.startsWith('.')).map((n) => read(path.join(d, n))));
    return [...all, ...inside.flat()].filter(isApp);
  }));
  return top.flat().map((n) => n.slice(0, -'.app'.length));
}

/** @param {string} want */
export const findMacApp = async (want) => pickApp(await listApps(), want);
