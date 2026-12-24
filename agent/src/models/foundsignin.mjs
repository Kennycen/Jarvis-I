// @ts-check
// Whether someone is already signed in to ChatGPT on this computer, so setup can say so on its card. It asks Codex (its
// own command line program, which also comes inside the ChatGPT app) with `codex login status`. Jarvis never opens
// Codex's files or uses its sign-in: OpenAI gives a sign-in to one app, so the card still leads to Jarvis's own.
// What Codex answers can name the account: it is read for one thing and dropped.
import { execFile } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

/** Where Codex may be, best first. Whole paths only, never the current folder. @param {Record<string, string | undefined>} [env] @param {string} [home] */
export function codexPlaces(env = process.env, home = env.HOME ?? '') {
  const dirs = ['/opt/homebrew/bin', '/usr/local/bin', ...(home ? [path.join(home, '.local/bin')] : []), ...String(env.PATH ?? '').split(path.delimiter)];
  const files = [...dirs.filter((d) => path.isAbsolute(d)).map((d) => path.join(d, 'codex')),
    ...['ChatGPT', 'Codex'].flatMap((a) => ['codex-cli/bin/codex', 'codex'].map((f) => `/Applications/${a}.app/Contents/Resources/${f}`))];
  return [...new Set(files)];
}

/** A program only this user or the system can have put there. @param {string} file */
export function trusted(file) {
  try {
    const real = fs.realpathSync(file), me = process.getuid?.();
    return [real, path.dirname(real)].every((p) => { const s = fs.statSync(p); return (s.uid === 0 || s.uid === me) && !(s.mode & 0o002); }) && fs.statSync(real).isFile() && !!(fs.statSync(real).mode & 0o111);
  } catch { return false; }
}

/** @param {string[]} [places] @param {{ timeout?: number }} [o] @returns {Promise<boolean>} */
export async function chatgptHere(places = codexPlaces(), { timeout = 5000 } = {}) {
  if (process.platform === 'win32') return false;
  const file = places.find(trusted);
  if (!file) return false;
  // No keys go along: with one in its environment it could answer about that instead.
  const env = Object.fromEntries(['HOME', 'PATH', 'USER', 'LANG', 'TMPDIR', 'CODEX_HOME'].flatMap((k) => (process.env[k] ? [[k, process.env[k]]] : [])));
  return new Promise((resolve) => {
    execFile(file, ['login', 'status'], { timeout, killSignal: 'SIGKILL', maxBuffer: 64 * 1024, env, cwd: '/' }, (err, out, more) => resolve(!err && /logged in using chatgpt/i.test(`${out}\n${more}`)));
  });
}
