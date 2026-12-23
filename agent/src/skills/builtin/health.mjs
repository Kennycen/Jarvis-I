// @ts-check
// computer_health: how the computer is doing (processor, memory, disk, battery, how long it's been on, the programs using
// the most), in a few plain lines with a remark only when something is wrong. On the Mac it reads macOS' own commands;
// elsewhere, what Node itself knows. It changes nothing and needs no permission.
import os from 'node:os';
import { z } from 'zod';

/** @typedef {{ name: string, cpu: number, mem: number }} Program  cpu: percent of the whole processor. mem: bytes. */
/** @typedef {{ percent: number, plugged: boolean, state: string, left: string }} Battery */
/** @typedef {{ busy?: number | null, cores?: number | null, memory?: { total: number, used: number } | null, pressure?: number | null, disk?: { total: number, free: number } | null,
 *    battery?: Battery | null, up?: number | null, byCpu?: Program[], byMemory?: Program[] }} Health  up: seconds. pressure: macOS' own word on memory: 1 fine, 2 tight, 4 very short. */

/** @param {string} text @param {RegExp} re */
const num = (text, re) => { const m = re.exec(text); return m ? Number(m[1]) : null; };

/** `sysctl hw.memsize hw.logicalcpu kern.boottime kern.memorystatus_vm_pressure_level`. @param {string} out */
export function parseSysctl(out) {
  return { memory: num(out, /^hw\.memsize: (\d+)/m), cores: num(out, /^hw\.logicalcpu: (\d+)/m), boot: num(out, /^kern\.boottime: \{ sec = (\d+)/m), pressure: num(out, /^kern\.memorystatus_vm_pressure_level: (\d+)/m) };
}
/** Bytes of memory in use, from `vm_stat`, counted like Activity Monitor's "Memory Used": the apps' own memory, what macOS
 *  keeps for itself and what's compressed. Cached files don't count: macOS gives that memory back at once. "Pages free"
 *  alone would say every Mac is full. @param {string} out @returns {number | null} */
export function memoryUsed(out) {
  const size = num(out, /page size of (\d+) bytes/), app = num(out, /^Anonymous pages: +(\d+)/m), wired = num(out, /^Pages wired down: +(\d+)/m), packed = num(out, /^Pages occupied by compressor: +(\d+)/m);
  if (size == null || app == null || wired == null || packed == null) return null;
  return (Math.max(0, app - (num(out, /^Pages purgeable: +(\d+)/m) ?? 0)) + wired + packed) * size;
}
/** `df -k` for one disk, in bytes. @param {string} out @returns {{ total: number, free: number } | null} */
export function parseDf(out) {
  const m = /^\/dev\/\S+ +(\d+) +\d+ +(\d+) +\d+%/m.exec(out);
  return m ? { total: Number(m[1]) * 1024, free: Number(m[2]) * 1024 } : null;
}
/** `pmset -g batt`; null on a Mac without a battery. @param {string} out @returns {Battery | null} */
export function parseBattery(out) {
  const m = /InternalBattery[^\t]*\t(\d+)%; ([^;]+);(?: (\d+:\d\d) remaining)?/.exec(out);
  return m ? { percent: Number(m[1]), plugged: /AC Power/.test(out.split('\n')[0]), state: m[2].trim(), left: m[3] && m[3] !== '0:00' ? m[3] : '' } : null;
}
const UNIT = /** @type {Record<string, number>} */ ({ B: 1, K: 1024, M: 1024 ** 2, G: 1024 ** 3, T: 1024 ** 4 });
/** `top -l 2 -stats pid,cpu,mem`: the second sample (the first has nothing to measure from).
 *  @param {string} out @returns {{ busy: number, rows: { pid: number, cpu: number, mem: number }[] } | null}  cpu: percent of one core */
export function parseTop(out) {
  const at = out.lastIndexOf('CPU usage:');
  const idle = at < 0 ? null : num(out.slice(at), /([\d.]+)% idle/);
  if (idle == null) return null;
  const rows = [...out.slice(at).matchAll(/^(\d+) +([\d.]+) +(\d+)([BKMGT])[+-]? *$/gm)].map((m) => ({ pid: Number(m[1]), cpu: Number(m[2]), mem: Number(m[3]) * UNIT[m[4]] }));
  return { busy: 100 - idle, rows };
}
/** `ps -Axco pid=,comm=`: every program's name. @param {string} out @returns {Map<number, string>} */
export const parseNames = (out) => new Map([...out.matchAll(/^ *(\d+) +(.+?) *$/gm)].map((m) => [Number(m[1]), m[2]]));

const PLAIN = /** @type {[RegExp, string][]} */ ([[/^kernel_task$/, 'macOS itself (kernel_task)'], [/^WindowServer$/, 'the screen itself (WindowServer)'], [/^com\.apple\.WebKit\./, 'web pages in Safari and other apps'], [/^(mds|mds_stores|mdworker.*)$/, 'Spotlight, indexing files']]);
/** @param {string} name */
const appName = (name) => PLAIN.find(([re]) => re.test(name))?.[1] ?? (name.replace(/ Helper\b.*$/, '') || name);
/** The programs using the most, an app and its helpers taken together.
 *  @param {{ pid: number, cpu: number, mem: number }[]} rows @param {Map<number, string>} names @param {number} cores @returns {{ byCpu: Program[], byMemory: Program[] }} */
export function programs(rows, names, cores) {
  /** @type {Map<string, Program>} */
  const all = new Map();
  for (const r of rows) {
    const raw = names.get(r.pid);
    if (!raw || raw === 'top' || raw === 'ps') continue; // gone by now, or this very measurement
    const name = appName(raw), p = all.get(name) ?? { name, cpu: 0, mem: 0 };
    p.cpu += r.cpu / Math.max(1, cores); p.mem += r.mem;
    all.set(name, p);
  }
  const list = [...all.values()];
  return { byCpu: [...list].sort((a, b) => b.cpu - a.cpu).slice(0, 3), byMemory: [...list].sort((a, b) => b.mem - a.mem).slice(0, 3) };
}

/** @param {number} n @param {string} unit */
const many = (n, unit) => `${n} ${unit}${n === 1 ? '' : 's'}`;
/** Seconds in words. @param {number} s */
export const lasts = (s) => (s >= 86400 ? many(Math.floor(s / 86400), 'day') : s >= 3600 ? many(Math.floor(s / 3600), 'hour') : many(Math.max(1, Math.floor(s / 60)), 'minute'));
/** @param {number} n */
const short = (n) => String(n >= 10 ? Math.round(n) : Math.round(n * 10) / 10);
/** Memory counts in 1024s and a disk in 1000s, as macOS shows them. @param {number} b */
const ram = (b) => (b >= UNIT.G ? `${short(b / UNIT.G)} GB` : `${Math.round(b / UNIT.M)} MB`);

/** The report for the model: a line for each thing that could be read. @param {Health} h @returns {string} */
export function report({ busy, cores, memory, pressure, disk, battery, up, byCpu = [], byMemory = [] }) {
  const out = [];
  if (busy != null) out.push(`Processor: ${Math.round(busy)}% busy${cores ? ` (${many(cores, 'core')})` : ''}.${busy >= 90 ? ' That is a lot; it may feel slow.' : ''}`);
  if (memory) {
    const [used, total] = [Math.min(memory.used, memory.total), memory.total];
    out.push(`Memory: ${ram(used).replace(/ GB$/, '')} of ${ram(total)} in use.${pressure != null && pressure >= 4 ? ' macOS is very short of memory: closing apps or browser tabs will help.' : pressure === 2 ? ' macOS says memory is getting tight; closing apps not in use helps.' : ''}`);
  }
  if (disk) {
    const share = disk.free / disk.total;
    out.push(`Disk: ${short(disk.free / 1e9)} GB free of ${short(disk.total / 1e9)} GB.${share < 0.05 || disk.free < 8e9 ? ' It is nearly full: free up space soon, or the computer slows down and updates fail.' : share < 0.1 ? ' It is getting full.' : ''}`);
  }
  if (battery) {
    const [h, m] = battery.left.split(':').map(Number);
    const left = battery.left ? `, about ${h ? `${h} h ` : ''}${m} min ${battery.plugged ? 'until full' : 'left'}` : '';
    const how = !battery.plugged ? 'running on battery' : battery.state === 'charging' ? 'charging' : battery.percent >= 100 || battery.state === 'charged' ? 'plugged in and full' : 'plugged in, not charging right now';
    out.push(`Battery: ${battery.percent}%, ${how}${left}.${!battery.plugged && battery.percent <= 10 ? ' Low: plug in the charger.' : ''}`);
  }
  if (up != null && up > 0) out.push(`Last restarted ${lasts(up)} ago.`);
  const cpu = byCpu.filter((p) => p.cpu >= 1), mem = byMemory.filter((p) => p.mem >= 100 * UNIT.M);
  if (cpu.length) out.push(`Using the processor most: ${cpu.map((p) => `${p.name} ${Math.round(p.cpu)}%`).join(', ')}.`);
  if (mem.length) out.push(`Using the most memory: ${mem.map((p) => `${p.name} ${ram(p.mem)}`).join(', ')}.`);
  return out.join('\n');
}

/** @param {import('../builtin.mjs').SkillEnv} env */
async function onMac(env) {
  /** @param {string} cmd @param {string[]} args */
  const read = (cmd, args) => env.run(cmd, args, { timeout: 15_000 }).then((r) => r.stdout, () => ''); // one that fails only leaves its line out
  const [sysctl, vm, df, batt, top] = await Promise.all([
    read('/usr/sbin/sysctl', ['hw.memsize', 'hw.logicalcpu', 'kern.boottime', 'kern.memorystatus_vm_pressure_level']),
    read('/usr/bin/vm_stat', []), read('/bin/df', ['-k', '/System/Volumes/Data']), read('/usr/bin/pmset', ['-g', 'batt']),
    read('/usr/bin/top', ['-l', '2', '-s', '1', '-stats', 'pid,cpu,mem']),
  ]);
  const names = parseNames(await read('/bin/ps', ['-Axco', 'pid=,comm=']));
  const s = parseSysctl(sysctl), used = memoryUsed(vm), t = parseTop(top);
  const text = report({
    busy: t?.busy, cores: s.cores, pressure: s.pressure, memory: s.memory && used != null ? { total: s.memory, used } : null, disk: parseDf(df), battery: parseBattery(batt),
    up: s.boot ? env.now() / 1000 - s.boot : null, ...(t ? programs(t.rows, names, s.cores ?? 1) : {}),
  });
  if (!text) throw new Error("I couldn't read how the Mac is doing. The user can look in the Activity Monitor app.");
  return `${text}\nThe temperature can't be read: macOS only gives it to administrators.`;
}
/** Windows and Linux: what Node knows by itself. */
async function elsewhere() {
  const times = () => os.cpus().reduce((a, c) => { const all = Object.values(c.times).reduce((x, y) => x + y, 0); return { all: a.all + all, idle: a.idle + c.times.idle }; }, { all: 0, idle: 0 });
  const a = times();
  await new Promise((r) => { setTimeout(r, 500); });
  const b = times(), all = b.all - a.all;
  return `${report({ busy: all > 0 ? 100 * (1 - (b.idle - a.idle) / all) : null, cores: os.cpus().length || null, memory: { total: os.totalmem(), used: os.totalmem() - os.freemem() }, up: os.uptime() })}\nThe disk, the battery and which programs use the most aren't available on this computer yet.`;
}

/** @type {import('../builtin.mjs').Skill} */
export const skill = {
  name: 'computer_health',
  description: 'How this computer is doing: processor, memory, disk space, battery, time since the last restart, and the programs using the most. For "why is it slow", "how much space or battery is left". It only looks. Tell the user what matters for their question in a sentence or two, not the whole list.',
  parameters: z.object({}),
  risk: 'read',
  reachesApps: true, // it names the programs that are running
  dryRun: () => 'checked how the computer is doing',
  activity: () => ['Checking the computer', 'Checked the computer'],
  timeoutMs: 40_000,
  execute: (_args, env) => (env.platform === 'darwin' ? onMac(env) : elsewhere()),
};
