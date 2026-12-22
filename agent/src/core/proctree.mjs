// @ts-check
// Ends a process and everything it started. Killing only the shell of a command leaves what it ran going.
import { execFileSync } from 'node:child_process';

/** Every descendant of a process, from `ps` lines of "pid ppid". @param {number} pid @param {string} table */
export function descendants(pid, table) {
  /** @type {Map<number, number[]>} */
  const kids = new Map();
  for (const line of table.split('\n')) {
    const [p, parent] = line.trim().split(/\s+/).map(Number);
    if (p > 1 && Number.isInteger(parent)) kids.set(parent, [...(kids.get(parent) ?? []), p]);
  }
  /** @type {number[]} */
  const out = [];
  const queue = [pid];
  for (let p; (p = queue.shift()) !== undefined;) for (const k of kids.get(p) ?? []) if (k !== pid && !out.includes(k)) { out.push(k); queue.push(k); }
  return out;
}

/** Ends a command we started, with what it started. Takes the child itself, never a bare number: one that has ended is
 *  left alone, as its number may belong to something else by now.
 *  @param {import('node:child_process').ChildProcess | null | undefined} child */
export function killTree(child) {
  const pid = child?.pid;
  if (!child || !Number.isInteger(pid) || Number(pid) <= 1 || child.exitCode != null || child.signalCode != null) return;
  if (process.platform === 'win32') { try { execFileSync('taskkill', ['/PID', String(pid), '/T', '/F'], { stdio: 'ignore', windowsHide: true, timeout: 3000 }); } catch { /* gone already */ } return; }
  let table = '';
  try { table = execFileSync('ps', ['-axo', 'pid=,ppid='], { encoding: 'utf8', timeout: 3000 }); } catch { /* the shell itself is still ended below */ }
  // The list is made before anything ends: a child whose parent is gone can't be found any more.
  const kids = descendants(Number(pid), table);
  child.kill('SIGKILL');
  for (const p of kids) { try { process.kill(p, 'SIGKILL'); } catch { /* gone already */ } }
}
