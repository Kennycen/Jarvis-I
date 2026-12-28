// @ts-check
// Where Windows keeps the user's own folders. OneDrive's backup moves the Desktop, Documents and Pictures into its own
// folder, so ~\Desktop is often not there or not the one they see; the registry says where each really is.
import { execFileSync } from 'node:child_process';
import path from 'node:path';

const KEY = 'HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Explorer\\User Shell Folders';
// The registry's own names, what people call them, and where they'd be if nothing was moved.
const NAMES = /** @type {const} */ ([['Desktop', 'Desktop'], ['Personal', 'Documents'], ['My Pictures', 'Pictures'], ['My Music', 'Music'], ['My Video', 'Videos'], ['{374DE290-123F-4565-9164-39C4925E467B}', 'Downloads']]);

/** The folders that aren't where ~ suggests: { Desktop: 'C:\\Users\\kim\\OneDrive\\Desktop' }. {} off Windows, or when
 *  Windows doesn't say.
 *  @param {string} home @param {{ platform?: string, env?: Record<string, string | undefined>, run?: (cmd: string, args: string[]) => string }} [o]
 *  @returns {Record<string, string>} */
export function movedFolders(home, { platform = process.platform, env = process.env, run = (cmd, args) => execFileSync(cmd, args, { encoding: 'utf8', timeout: 2000, windowsHide: true, stdio: ['ignore', 'pipe', 'ignore'] }) } = {}) {
  if (platform !== 'win32') return {};
  let text = '';
  try { text = String(run('reg', ['query', KEY]) ?? ''); } catch { return {}; }
  /** @type {Record<string, string>} */ const out = {};
  for (const line of text.split(/\r?\n/)) {
    const m = /^\s+(.+?)\s+REG_(?:EXPAND_)?SZ\s+(.+?)\s*$/.exec(line), name = NAMES.find(([n]) => n === m?.[1])?.[1];
    if (!m || !name) continue;
    const dir = m[2].replace(/%([^%]+)%/g, (all, k) => (k.toUpperCase() === 'USERPROFILE' ? home : Object.entries(env).find(([n]) => n.toUpperCase() === k.toUpperCase())?.[1] ?? all));
    if (dir.includes('%') || !path.win32.isAbsolute(dir)) continue;
    if (path.win32.normalize(dir).toLowerCase() !== path.win32.join(home, name).toLowerCase()) out[name] = path.win32.normalize(dir);
  }
  return out;
}

/** "~/Desktop" as a said command has it → the real folder. Anything else stays as it is. (A PC's films are in Videos.)
 *  @param {string} target @param {Record<string, string>} moved @param {string} [platform] */
export function realFolder(target, moved, platform = process.platform) {
  if (platform !== 'win32') return target;
  const name = target === '~/Movies' ? 'Videos' : /^~\/(\w+)$/.exec(target)?.[1] ?? '';
  return moved[name] ?? (target === '~/Movies' ? '~/Videos' : target);
}

/** For the platform line: where those folders are, so files are looked for and saved in the right one.
 *  @param {Record<string, string>} moved */
export const foldersLine = (moved) => (Object.keys(moved).length ? ` These folders of theirs aren't directly under ~: ${Object.entries(moved).map(([n, d]) => `${n} is ${d}`).join('; ')}.` : '');
