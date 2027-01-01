// What Sidekick may do on its own, what needs a yes from the user first, and what it never does.
// Pure functions so every rule is tested (test/safety.test.mjs). When unsure, ask; never guess "safe".
import { DEFAULT_MODE, checkMode, modeOf } from './modes.mjs';
import { RUNS, riskyWord } from './riskwords.mjs';
import dns from 'node:dns/promises';
import fs from 'node:fs';
import nodePath from 'node:path';
// Rules work on forward-slash paths everywhere, so a Windows path (C:\Users\ken\.ssh) meets the same checks.
const path = nodePath.posix;
const slash = (p) => String(p ?? '').replace(/\\/g, '/');
const isAbs = (p) => p.startsWith('/') || /^[a-z]:\//i.test(p);

export const SAFE = 'safe', ASK = 'ask', BLOCK = 'block';
const verdict = (level, reason = '') => ({ level, reason });

// Secrets: keys, tokens, passwords, browser cookies and the keychain. Never read, never sent anywhere.
const SECRET = [
  /(^|\/)\.ssh(\/|$)/, /(^|\/)\.gnupg(\/|$)/, /(^|\/)\.aws(\/|$)/, /(^|\/)\.azure(\/|$)/, /(^|\/)\.kube\/config$/,
  /(^|\/)\.docker\/config\.json$/, /(^|\/)\.netrc$/, /(^|\/)\.npmrc$/, /(^|\/)\.pypirc$/, /(^|\/)\.git-credentials$/,
  /(^|\/)\.config\/gh(\/|$)/, /(^|\/)\.config\/gcloud(\/|$)/, /(^|\/)\.gg\/auth\.json$/, /(^|\/)Jarvis\/Data\/secrets\.json$/i, /(^|\/)\.tauri(\/|$)/,
  /(^|\/)Library\/Keychains(\/|$)/, /(^|\/)Library\/Cookies(\/|$)/, /\/(Cookies|Login Data|Web Data)(-journal)?$/,
  /(^|\/)\.env(\.[\w-]+)?$/, /\.(pem|p12|pfx|key|keystore|jks)$/i, /(^|\/)id_(rsa|ed25519|ecdsa|dsa)(\.pub)?$/,
  /(^|\/)\.(bash|zsh|fish)_history$/, /(^|\/)\.zsh_sessions(\/|$)/,
  /(^|\/)AppData\/(Roaming\/Microsoft\/(Credentials|Protect|Crypto)|Local\/Microsoft\/Credentials)(\/|$)/i, /\/(User Data|Profiles)\/.*\/(Cookies|Login Data|logins\.json|key4\.db)$/i,
  // Linux: GNOME's keyring and KDE's wallet, pass, the NSS certificate store and Firefox's saved logins and cookies.
  /(^|\/)\.local\/share\/(keyrings|kwalletd)(\/|$)/, /(^|\/)\.password-store(\/|$)/, /(^|\/)\.pki(\/|$)/,
  /(^|\/)\.mozilla\/.*\/(cookies\.sqlite|logins\.json|key4\.db|cert9\.db)$/,
];
// Other apps' private data and synced libraries: reading these sets off macOS privacy prompts.
const PRIVATE = [
  /(^|\/)Library\/(Containers|Group Containers|Application Support\/com\.apple\.TCC|Mail|Messages|Safari|Calendars|Photos|Accounts)(\/|$)/,
  /(^|\/)Pictures\/Photos Library\.photoslibrary(\/|$)/, /(^|\/)Music\/(Music|iTunes)(\/|$)/,
  /(^|\/)AppData\/Local\/Packages(\/|$)/i,
];
// Writing here could let something run on its own later, or break the Mac.
const NO_WRITE = [
  /(^|\/)\.(zshrc|zprofile|zshenv|zlogin|bashrc|bash_profile|profile|login|inputrc)$/, /(^|\/)\.config\/fish(\/|$)/,
  /(^|\/)Library\/(LaunchAgents|LaunchDaemons|StartupItems|Preferences|Keychains|Application Support\/com\.apple)(\/|$)/,
  /(^|\/)\.gitconfig$/, /(^|\/)\.ssh(\/|$)/, /(^|\/)\.gg(\/|$)/, /(^|\/)Jarvis\/(Skills|Data)(\/|$)/i, /(^|\/)\.tauri(\/|$)/, /\.app(\/|$)/, /(^|\/)crontab$/,
  /\/Start Menu\/Programs\/Startup(\/|$)/i, /(^|\/)Documents\/(Windows)?PowerShell\/.*profile\.ps1$/i, /^[a-z]:\/(Windows|Program Files( \(x86\))?|ProgramData)(\/|$)/i,
  // Linux: what starts at login (autostart entries, systemd user units, session environment), app launchers and
  // D-Bus services (each names a program the desktop runs), and the X session's startup files.
  /(^|\/)\.config\/(autostart|autostart-scripts|systemd|environment\.d|plasma-workspace\/(env|shutdown))(\/|$)/,
  /(^|\/)\.local\/share\/(systemd|dbus-1|applications|kservices[56]?)(\/|$)/, /\.desktop$/i,
  /(^|\/)\.(xprofile|xinitrc|xsession|xsessionrc|pam_environment|bash_login|bash_logout)$/,
];
const SYSTEM_ROOTS = ['/System', '/usr', '/bin', '/sbin', '/etc', '/private', '/Library', '/Applications', '/var', '/opt', '/cores'];

const norm = (p, home) => {
  const s = slash(p).trim(), h = slash(home);
  const abs = s === '~' ? h : s.startsWith('~/') ? path.join(h, s.slice(2)) : isAbs(s) ? s : path.join(h, s);
  return path.normalize(abs).replace(/(.)\/$/, '$1');
};
// Windows: a folder in a command, with the names cmd has for the home folder and OneDrive filled in.
const winPath = (t, home) => norm(slash(t).replace(/"/g, '').replace(/%(USERPROFILE|HOMEDRIVE%%HOMEPATH|HOMEPATH)%/gi, () => slash(home)).replace(/%OneDrive(Consumer|Commercial)?%/gi, () => `${slash(home)}/OneDrive`)
  .replace(/%(SystemDrive|HOMEDRIVE)%/gi, 'C:').replace(/\/\*(\.\*)?$/, ''), home);
// OneDrive holds the Desktop, Documents and Pictures on many PCs: as much of a loss as the home folder's own.
const inOneDrive = (abs, home) => /^OneDrive[^/]*(\/(Desktop|Documents|Pictures))?$/i.test(rel(abs, home));
/** The home folder, one beside it or above it, a whole disk, or one of the folders everything is in. */
const wholeWinFolder = (t, home) => {
  const a = winPath(t, home), low = a.toLowerCase(), h = slash(home).toLowerCase();
  return low === h || /^[a-z]:\/?$/.test(low) || low === path.dirname(h) || path.dirname(low) === path.dirname(h) || /\/(desktop|documents|downloads)$/.test(low) || inOneDrive(low, h);
};
const rel = (abs, home) => { const h = slash(home); return abs === h ? '' : abs.startsWith(h + '/') ? abs.slice(h.length + 1) : abs; };
// Where a path really leads once symlinks are followed (also a dangling link, or a path not made yet): a link in a
// harmless folder can point into ~/.ssh or a startup file.
function realOf(abs, depth = 0) {
  if (depth > 8) return abs;
  try { return slash(fs.realpathSync.native(abs)); } catch {}
  const rest = [];
  let at = abs;
  for (let i = 0; i < 64; i++) {
    try {
      const st = fs.lstatSync(at);
      if (st.isSymbolicLink()) { const t = slash(fs.readlinkSync(at)); return realOf(path.join(isAbs(t) ? t : path.join(path.dirname(at), t), ...rest), depth + 1); }
      return path.join(slash(fs.realpathSync.native(at)), ...rest);
    } catch {
      const up = path.dirname(at);
      if (up === at) return abs;
      rest.unshift(path.basename(at)); at = up;
    }
  }
  return abs;
}
// The same path and where it really leads: every rule is checked against both.
// Windows puts a drive on a /-path (/tmp → D:/tmp) and may change letter case: that's the same path, not a link.
const samePath = (a, b) => { const k = (p) => (process.platform === 'win32' ? p.replace(/^[a-z]:(?=\/)/i, '').toLowerCase() : p); return k(a) === k(b); };
const bothOf = (abs) => { const r = realOf(abs); return samePath(r, abs) ? [abs] : [abs, r]; };

// Buttons that delete, pay, send or sign out: Jarvis needs the user's yes before clicking one, even if it was asked to
// "show" it. The words are in riskwords.mjs; the hands helpers check the same list again.
export const isRiskyClick = (label) => riskyWord(label) !== null;
// Which kind of risky click a label is ("Delete post" → "delete"), so one yes can cover the same kind and no other.
export const riskyKind = riskyWord;

/** Tool arguments as they go in the activity log: anything typed into fields or files becomes its length. */
export function redactArgs(name, args = {}) {
  const len = (t) => `[${String(t ?? '').length} chars]`;
  // Steps that aren't a list (a model sent them as one string) are logged as their size only: they can hold typed
  // text too, and reading them as a list crashed the request before the tool could say what was wrong.
  if (name === 'act_in_app') return { ...args, steps: Array.isArray(args.steps) ? args.steps.map((s) => (['type', 'set', 'fill'].includes(s?.do) ? { ...s, text: len(s.text) } : s)) : args.steps == null ? [] : `[${typeof args.steps}, ${len(typeof args.steps === 'string' ? args.steps : JSON.stringify(args.steps)).slice(1)}` };
  if (name === 'write_file') return { path: args.path, content: len(args.content) };
  // What goes to a connected app, a skill's steps and a job's brief can hold their words too.
  if (name === 'use_connection') return { ...args, args: len(args.args) };
  if (name === 'save_skill') return { ...args, steps: len(args.steps) };
  if (name === 'schedule_job') return { ...args, brief: len(args.brief) };
  return args;
}
/** A tool call's 'tool' line in the activity log, the same for Classic and Live: its arguments through redactArgs. */
export const toolLog = ({ turn, id, name, args }) => ({ turn, id, name, args: redactArgs(name, args ?? {}) });

/** read_file / list_files / search_files. Returns { level, reason, path }. */
export function checkRead(p, home, { recursive = false } = {}) {
  home = slash(home);
  const abs = norm(p, home), all = bothOf(abs), hit = (list) => all.some((a) => list.some((re) => re.test(rel(a, home)) || re.test(a)));
  if (hit(SECRET)) return { ...verdict(BLOCK, `${p} holds passwords or keys, so I never read it.`), path: abs };
  if (hit(PRIVATE)) return { ...verdict(BLOCK, `${p} is another app's private data. Reading it sets off macOS privacy prompts.`), path: abs };
  if (recursive && (abs === home || abs === '/' || /^[a-z]:$/i.test(abs) || abs === path.join(home, 'Library') || abs === path.join(home, 'AppData') || /^(\/Users|\/Volumes|\/home|[a-z]:\/Users)$/i.test(abs))) {
    return { ...verdict(BLOCK, `Searching all of ${p} reaches into other apps' data and sets off macOS privacy prompts. Pick a specific folder, or use Spotlight (mdfind) to find files by name.`), path: abs };
  }
  return { ...verdict(SAFE), path: abs };
}

// Read-only folders (the second brain's raw evidence folder, _raw or wherever it's set): reading is fine, changing anything never.
// Checked where the path really leads (links followed) and in any letter case on every platform: Linux can hold the
// folder on a disk that ignores case (exFAT, NTFS, a casefold ext4 folder, a network share), where _RAW is _raw.
export const READ_ONLY_REASON = 'That is raw evidence in your second brain, so it is read-only.';
const foldCase = (p) => p.toLowerCase();
/** Whether `p` is in (or is) one of the `readOnly` folders. */
export function inReadOnly(p, home, readOnly = []) {
  if (!readOnly?.length) return false;
  home = slash(home);
  const all = bothOf(norm(p, home)).map(foldCase);
  return readOnly.some((d) => { const o = norm(d, home); return [o, realOf(o)].map(foldCase).some((r) => all.some((a) => a === r || a.startsWith(r + '/'))); });
}

/** write_file. Existing files need a yes; secrets, startup files and system folders never. `own`: a folder that is
 *  the writer's own (an agent's folder), where overwriting needs no yes; only where the path really leads counts.
 *  `readOnly`: folders nothing may be written in (see inReadOnly). */
export function checkWrite(p, home, { exists = false, own = null, readOnly = [] } = {}) {
  home = slash(home);
  const abs = norm(p, home), r = rel(abs, home), all = bothOf(abs);
  if (inReadOnly(abs, home, readOnly)) return { ...verdict(BLOCK, READ_ONLY_REASON), path: abs };
  if (all.some((a) => [...SECRET, ...NO_WRITE].some((re) => re.test(rel(a, home)) || re.test(a)))) {
    return { ...verdict(BLOCK, `${p} is a protected file (keys, settings, startup scripts or an app), so I won't write to it.`), path: abs };
  }
  const realHome = realOf(home), inside = (a) => [home, realHome].some((h) => a.startsWith(h + '/')) || /^\/(private\/)?tmp\//.test(a);
  if (!all.every(inside)) {
    return { ...verdict(BLOCK, `I only write files inside your home folder, not ${p}.`), path: abs };
  }
  if (exists && own) {
    const o = norm(own, home), ro = realOf(o), within = (a) => [o, ro].some((d) => a === d || a.startsWith(d + '/'));
    if (all.every(within)) return { ...verdict(SAFE), path: abs };
  }
  if (exists) return { ...verdict(ASK, `Overwrite ${r || abs}?`), path: abs };
  return { ...verdict(SAFE), path: abs };
}

/** A file Jarvis makes itself (make_file), also when file edits are switched off: only a new document or picture, right in its own
 *  folder. The user gets a copy by clicking Download. @param {string} p @param {string} dir @param {{ exists?: boolean }} [o] */
export function checkMade(p, dir, { exists = false } = {}) {
  const own = norm(dir, '/'), abs = norm(p, own), name = path.basename(abs);
  // A colon in a name writes into a hidden part of another file on Windows.
  const fine = isAbs(slash(p)) && isAbs(slash(dir)) && path.dirname(abs) === own && /^[^.:][^:]*\.(pdf|png|jpg)$/i.test(name);
  if (!fine) return { ...verdict(BLOCK, 'I only put new PDFs and pictures in my own Files folder.'), path: abs };
  if (exists) return { ...verdict(BLOCK, `There is already a file called ${name}, and I never write over one here.`), path: abs };
  return { ...verdict(SAFE), path: abs };
}

// ---------- shell commands ----------

// Split into simple commands on ; && || | & and newlines, outside quotes. Returns null if quoting is unbalanced.
export function splitCommand(cmd) {
  const parts = []; let cur = '', q = null;
  for (let i = 0; i < cmd.length; i++) {
    const c = cmd[i];
    if (q) { cur += c; if (c === q) q = null; else if (c === '\\' && q === '"') cur += cmd[++i] ?? ''; continue; }
    if (c === '\\') { cur += c + (cmd[++i] ?? ''); continue; }
    if (c === '"' || c === "'") { q = c; cur += c; continue; }
    // 2>&1, <&3 and &>file are redirects, not "run in the background".
    if (c === '&' && (cmd[i - 1] === '>' || cmd[i - 1] === '<' || (cmd[i + 1] === '>' && cmd[i - 1] !== '&'))) { cur += c; continue; }
    if (c === ';' || c === '\n' || c === '|' || c === '&') {
      if (cur.trim()) parts.push({ text: cur.trim(), pipeIn: false });
      cur = '';
      if ((c === '|' || c === '&') && cmd[i + 1] === c) i++;
      else if (c === '|') parts.push({ pipe: true });
      continue;
    }
    cur += c;
  }
  if (q) return null;
  if (cur.trim()) parts.push({ text: cur.trim() });
  const out = [];
  for (let i = 0; i < parts.length; i++) {
    if (parts[i].pipe) { if (out.length && parts[i + 1] && !parts[i + 1].pipe) parts[i + 1].pipeIn = true; continue; }
    out.push(parts[i]);
  }
  return out;
}

const words = (s) => (s.match(/"(?:\\.|[^"])*"|'[^']*'|\S+/g) ?? []).map((w) => w.replace(/^(['"])([\s\S]*)\1$/, '$2'));
// Skip env assignments and wrappers to find the program that really runs. `assigns`: it sets environment variables
// for it (PAGER=, MANPAGER=, GIT_EXTERNAL_DIFF= and the like can make a read-only program run another one).
function program(ws) {
  let i = 0, assigns = false;
  while (i < ws.length && /^[A-Za-z_][A-Za-z0-9_]*=/.test(ws[i])) { i++; assigns = true; }
  while (i < ws.length && ['command', 'builtin', 'exec', 'nohup', 'time', 'nice', 'caffeinate', 'env', 'xargs', 'stdbuf'].includes(path.basename(ws[i]))) {
    i++; while (i < ws.length && ws[i].startsWith('-')) i++;
    while (i < ws.length && /^[A-Za-z_][A-Za-z0-9_]*=/.test(ws[i])) { i++; assigns = true; }
  }
  return { name: slash(ws[i] ?? '').split('/').pop().replace(/\.(exe|com|bat|cmd)$/i, ''), args: ws.slice(i + 1), assigns };
}
// "Read-only" programs that still write a file named in their arguments, or run another program they're given.
// Said why, or null when the arguments are harmless.
function sideEffect(name, args) {
  const plain = args.filter((a) => !a.startsWith('-')), flag = (re) => args.some((a) => re.test(a));
  if (name === 'sort' && flag(/^(-o.*|--output(=.*)?)$/)) return '`sort -o` writes a file.';
  if (name === 'uniq' && plain.length >= 2) return '`uniq` with two files writes the second one.';
  if (name === 'xxd' && (flag(/^-r/) || plain.length >= 2)) return '`xxd` here writes a file.';
  if (name === 'tree' && flag(/^-o/)) return '`tree -o` writes a file.';
  if (name === 'file' && flag(/^-C$/)) return '`file -C` writes a file.';
  if ((name === 'less' || name === 'more') && flag(/^(-[oO].*|--log-file(=.*)?|--LOG-FILE(=.*)?)$/)) return '`less` here writes a log file.';
  if (name === 'man' && flag(/^(-[PHt].*|--pager(=.*)?|--html(=.*)?)$/)) return '`man` here runs another program.';
  if ((name === 'rg' || name === 'ag') && flag(/^(--pre(-glob)?(=.*)?|--pager(=.*)?|--search-zip|-z)$/)) return `\`${name}\` here runs another program on each file.`;
  if (name === 'fd' && flag(/^(-x|-X|--exec(-batch)?(=.*)?)$/)) return '`fd` here runs a command on each file.';
  if (name === 'sysctl' && (flag(/^-w$/) || plain.some((a) => a.includes('=')))) return '`sysctl` here changes system settings.';
  if (name === 'git' && flag(/^--(output|ext-diff|textconv)(=.*)?$/)) return '`git` here writes a file or runs a diff program.';
  return null;
}

const BLOCKED_PROGRAMS = {
  sudo: 'needs admin rights', doas: 'needs admin rights', su: 'switches user', mkfs: 'erases disks', newfs_apfs: 'erases disks',
  newfs_hfs: 'erases disks', fdisk: 'edits disk partitions', gpt: 'edits disk partitions', csrutil: 'changes Mac security',
  nvram: 'changes firmware settings', bless: 'changes how the Mac boots', shutdown: 'shuts the Mac down', reboot: 'restarts the Mac',
  halt: 'shuts the Mac down', launchctl: 'installs or stops background services', crontab: 'schedules commands to run on their own',
  tccutil: 'resets privacy permissions', systemsetup: 'changes system settings', dscl: 'edits user accounts', sysadminctl: 'edits user accounts',
  passwd: 'changes passwords', chflags: 'changes protected file flags', kextload: 'loads kernel code', spctl: 'changes app security checks',
  srm: 'shreds files', shred: 'shreds files', wipefs: 'erases disks', fsck: 'repairs disks', mount: 'mounts disks', umount: 'unmounts disks',
  // Windows
  format: 'erases disks', diskpart: 'edits disks', bcdedit: 'changes how Windows boots', vssadmin: 'deletes backups', wbadmin: 'deletes backups',
  schtasks: 'schedules commands to run on their own', takeown: 'takes over protected files', runas: 'needs admin rights', cipher: 'can wipe disk space',
  sc: 'installs or stops services', netsh: 'changes network and firewall settings', setx: 'changes system settings for good',
  // Linux
  pkexec: 'needs admin rights', 'systemd-run': 'starts programs as background services', at: 'schedules commands to run on their own',
  batch: 'schedules commands to run on their own', 'kwallet-query': 'reads your saved passwords',
};
const SHELLS = new Set(['powershell', 'pwsh', 'cmd', 'sh', 'bash', 'zsh', 'fish', 'dash', 'ksh', 'csh', 'tcsh', 'python', 'python3', 'node', 'perl', 'ruby', 'php', 'osascript', 'swift', 'deno', 'bun', 'lua']);
// Read-only programs that are fine to run without asking (paths still checked).
const READ_ONLY = new Set([
  'ls', 'cd', 'pwd', 'date', 'cal', 'whoami', 'id', 'uname', 'sw_vers', 'hostname', 'uptime', 'which', 'type', 'whereis', 'echo', 'printf',
  'cat', 'head', 'tail', 'less', 'more', 'wc', 'file', 'stat', 'du', 'df', 'tree', 'basename', 'dirname', 'realpath', 'readlink',
  'grep', 'egrep', 'fgrep', 'rg', 'ag', 'find', 'fd', 'mdfind', 'mdls', 'locate', 'sort', 'uniq', 'cut', 'tr', 'column', 'jq', 'diff', 'cmp',
  'ps', 'pgrep', 'top', 'vm_stat', 'sysctl', 'system_profiler', 'ioreg', 'pmset', 'defaults', 'networksetup', 'scutil', 'ifconfig',
  'sw_vers', 'arch', 'nproc', 'env', 'printenv', 'true', 'false', 'test', 'seq', 'expr', 'bc', 'md5', 'shasum', 'cksum', 'xxd', 'od',
  'man', 'tldr', 'git', 'npm', 'node', 'python3', 'python', 'brew', 'cargo', 'rustc', 'go', 'java', 'ruby', 'pip', 'pip3',
]);
// For tools that change things depending on the subcommand, these subcommands only look.
const READ_ONLY_SUB = {
  // Only the looking forms: `git branch -D`, `git tag -d`, `git remote add` change the repo. diff, show, blame and
  // log -p can run a program a downloaded repo's own settings name (textconv), so they ask.
  git: /^(status|rev-parse|ls-files|shortlog|describe|config\s+--get\b|stash\s+list|--version|-v)\b|^log\b(?!.*\s(-p|-u|--patch|-L|--ext-diff|--textconv)\b)|^branch(\s+(-a|-r|-v|-vv|--list|--all|--remotes|--show-current|--merged|--no-merged|--contains))*\s*$|^tag(\s+(-l|--list))?(\s+[^-\s]\S*)?\s*$|^remote(\s+-v)?\s*$|^remote\s+(show|get-url)\s+\S+\s*$/,
  npm: /^(ls|list|view|info|outdated|audit|--version|-v|-h|help|config\s+get|root|prefix|bin|search|explain|why)\b/,
  brew: /^(list|ls|info|search|outdated|deps|leaves|config|doctor|--version|--prefix|home)\b/,
  cargo: /^(--version|-V|tree|metadata|search)\b/, pip: /^(list|show|freeze|--version|search)\b/, pip3: /^(list|show|freeze|--version)\b/,
  defaults: /^(read|domains|find|read-type)\b/, networksetup: /^-(list|get)/, pmset: /^-g\b/,
  node: /^(-v|--version)$/, python3: /^(-V|--version)$/, python: /^(-V|--version)$/, ruby: /^(-v|--version)$/, go: /^(version|env)\b/,
  java: /^(-version|--version)$/, rustc: /^(-V|--version)$/, env: /^$/, printenv: /^$/,
};

// The program only looks, whatever paths it's given: the READ_ONLY list's rule (and sed -n …p), without side effects.
function looksOnly(name, args, joined, prog) {
  if (name === 'sed') { const flags = args.filter((a) => a.startsWith('-')), rest = args.filter((a) => !a.startsWith('-')); return flags.length > 0 && flags.every((f) => f === '-n') && rest.length >= 1 && /^((\d+|\$)(,(\d+|\$))?|\/[^/;{}]*\/)p$/.test(rest[0]); }
  if (name === 'find' && /\s-(delete|exec|execdir|ok|okdir|fprint\w*)\b/.test(' ' + joined)) return false;
  if (!READ_ONLY.has(name) || prog.assigns || sideEffect(name, args)) return false;
  const sub = READ_ONLY_SUB[name];
  return !sub || sub.test(joined.trim());
}

// The folders a changing command may change everything under, even without naming what's inside: find's start
// folders (-delete, -exec), the repo for git's tree-wide subcommands, where tar and unzip extract, the destination of
// a recursive copy, the paths of a recursive rm or chmod. cwd: the folder it runs in.
const GIT_TREE = /^(checkout|restore|clean|stash|reset|switch|pull|merge|rebase|apply|am|cherry-pick|revert|read-tree|checkout-index|rm|mv|worktree|filter-branch|update-index)\b/;
function repoOf(dir) {
  for (let d = dir; ; d = path.dirname(d)) {
    if (fs.existsSync(nodePath.join(d, '.git'))) return d;
    if (path.dirname(d) === d) return null;
  }
}
function treeTargets(name, args, pathArgs, joined, cwd, home) {
  const plain = pathArgs.filter((a) => !a.startsWith('-')), opt = (re) => { const i = args.findIndex((a) => re.test(a)); return i < 0 ? null : (args[i].includes('=') ? args[i].split('=')[1] : pathArgs[i + 1]); };
  if (name === 'find') { const i = args.findIndex((a) => /^[-(!]/.test(a)); const t = pathArgs.slice(0, i < 0 ? args.length : i); return t.length ? t : [cwd]; }
  if (name === 'git') {
    const c = args[0] === '-C' ? norm(pathArgs[1] ?? '.', home) : cwd, sub = (args[0] === '-C' ? args.slice(2) : args).join(' ');
    const repo = GIT_TREE.test(sub) ? repoOf(norm(c, home)) : null;
    return repo ? [repo] : [];
  }
  if (name === 'tar') return /^-?[a-zA-Z]*x[a-zA-Z]*$/.test(args[0] ?? '') || args.some((a) => /^-[a-zA-Z]*x[a-zA-Z]*$/.test(a) || a === '--extract' || a === '--get') ? [opt(/^(-C|--directory(=.*)?)$/) ?? cwd] : [];
  if (name === 'unzip') return [opt(/^-d$/) ?? cwd];
  if (['cp', 'rsync', 'ditto'].includes(name)) return name === 'ditto' || /(^|\s)-[a-zA-Z]*[rRa]|--recursive|--archive|--delete/.test(joined) ? plain.slice(-1) : [];
  if (/(^|\s)-[a-zA-Z]*[rR]|--recursive/.test(joined)) return plain.length ? plain : [cwd];
  return [];
}

function checkSimple(text, pipeIn, home, cwd = home, opts = {}) {
  const ws = words(text);
  const prog = program(ws), args = prog.args;
  // Path checks see relative arguments from the folder a cd moved to.
  const at = (a) => (cwd !== home && !a.startsWith('-') && !/^[~/$]/.test(a) && !/^[a-z]:[\\/]/i.test(a) && !/^[a-z][a-z0-9+.-]*:\/\//i.test(a) ? path.join(cwd, slash(a)) : a);
  const pathArgs = args.map(at);
  const name = prog.name.replace(/^(mkfs|newfs|fsck)[._].*$/, '$1').toLowerCase();
  const joined = args.join(' ');
  if (!name) return verdict(SAFE);
  if (BLOCKED_PROGRAMS[name]) return verdict(BLOCK, `\`${name}\` ${BLOCKED_PROGRAMS[name]}.`);
  // A command that may change things never names a path in a read-only folder (rm, mv, touch, sed -i, find -delete…).
  // Only the looking ones pass (cat, ls, grep), and cp, ditto, rsync and ln may still read from there: their last
  // path is the one they write.
  const ro = opts.readOnly;
  if (ro?.length) {
    const plain = pathArgs.filter((a) => !a.startsWith('-')), named = ['cp', 'ditto', 'rsync', 'ln', 'install'].includes(name) ? plain.slice(-1) : plain;
    const hits = (a) => (/[*?[]/.test(a) ? (globHits(a, home, cwd) ?? [a]) : [a]).some((x) => inReadOnly(x.replace(/^\$\{?HOME\}?(?=\/|$)/, '~'), home, ro));
    if (named.some(hits) && !looksOnly(name, args, joined, prog)) return verdict(BLOCK, READ_ONLY_REASON);
    // Nor a whole tree that holds one: commands start in the second brain, the folder above _raw.
    if (!looksOnly(name, args, joined, prog) && treeTargets(name, args, pathArgs, joined, cwd, home).some((t) => ro.some((d) => inReadOnly(d, home, [t])))) return verdict(BLOCK, READ_ONLY_REASON);
  }
  if (name === 'diskutil' && /\b(erase\w*|partition\w*|zero\w*|secureErase|reformat|apfs\s+(delete|erase)\w*|unmount\w*|eject)\b/i.test(joined)) return verdict(BLOCK, '`diskutil` would erase or change a disk.');
  if (name === 'dd' && /\bof=/.test(joined)) return verdict(BLOCK, '`dd` writing to a file or disk can wipe it.');
  if (name === 'security' && /\b(find-(generic|internet)-password|dump-keychain|export|delete-keychain|unlock-keychain|set-keychain|add-trusted-cert|authorizationdb)\b/.test(joined)) return verdict(BLOCK, '`security` would read or change your saved passwords and certificates.');
  if (name === 'reg' && /^(delete|add|import|restore|load|copy)\b/i.test(joined)) return verdict(BLOCK, '`reg` would change the Windows registry.');
  // Linux: the desktop's keyring, background services and the D-Bus calls that reach either.
  if (name === 'secret-tool') return verdict(BLOCK, '`secret-tool` reads or changes your saved passwords.');
  if (name === 'systemctl' && /\b(enable|disable|reenable|preset|start|stop|restart|reload|try-restart|kill|mask|unmask|link|edit|revert|set-default|isolate|daemon-reload|reboot|poweroff|halt|suspend|hibernate|set-environment|import-environment)\b/.test(joined)) return verdict(BLOCK, '`systemctl` here installs, starts or stops background services.');
  if (['gdbus', 'dbus-send', 'busctl', 'qdbus', 'qdbus6'].includes(name) && /org\.freedesktop\.(secrets|impl\.portal\.Secret)|org\.kde\.kwalletd|org\.gnome\.keyring|org\.freedesktop\.systemd1/i.test(joined)) return verdict(BLOCK, `\`${name}\` here would reach your saved passwords or background services.`);
  if ((name === 'powershell' || name === 'pwsh') && /(-e(nc(odedcommand)?)?\s|iex\b|invoke-expression|downloadstring|downloadfile|invoke-webrequest|\biwr\b|start-bitstransfer|set-executionpolicy|remove-item\b.*-recurse)/i.test(joined)) return verdict(BLOCK, 'that PowerShell command downloads and runs code, or deletes whole folders.');
  if (['rd', 'rmdir', 'del', 'erase'].includes(name) && /\/s\b/i.test(joined)) {
    const t = args.filter((a) => !a.startsWith('/'));
    if (!t.length || t.some((x) => wholeWinFolder(x, home))) return verdict(BLOCK, 'that would delete a whole folder like your home, Desktop or Documents.');
    return verdict(ASK, 'This deletes folders and everything inside them.');
  }
  if (pipeIn && SHELLS.has(name)) return verdict(BLOCK, `piping into \`${name}\` runs code that hasn't been checked (like a downloaded script).`);
  if (SHELLS.has(name) && /(^|\s)-(c|e)\b/.test(joined) && !READ_ONLY_SUB[name]?.test(joined)) {
    const inner = joined.replace(/^.*?-(c|e)\s+/, '');
    const v = classifyCommand(inner, home, { cwd, own: opts.own, readOnly: opts.readOnly });
    return v.level === SAFE ? verdict(ASK) : v;
  }
  if (['eval', 'source', '.'].includes(name)) return verdict(ASK);
  if ((name === 'killall' || name === 'pkill') && /\b(WindowServer|loginwindow|launchd|kernel_task|Finder|Dock|SystemUIServer|coreaudiod)\b/i.test(joined)) return verdict(BLOCK, `stopping ${joined} would break the Mac until a restart.`);
  if (name === 'kill' && /(^|\s)(-\d+\s+)?(1|-1)$/.test(joined)) return verdict(BLOCK, '`kill` on every process would crash the Mac.');
  if (name === 'rm' || name === 'rmdir' || name === 'unlink' || name === 'trash') {
    const recursive = /(^|\s)-[a-zA-Z]*[rR]|--recursive/.test(joined);
    const targets = args.filter((a) => !a.startsWith('-'));
    const broad = targets.some((t) => {
      const abs = /[*?]/.test(t) && path.dirname(t) === '.' ? home : norm(t.replace(/\/\*$/, ''), home);
      return abs === '/' || abs === home || path.dirname(abs) === '/' || abs === path.join(home, 'Library') || abs === path.join(home, 'Desktop') || abs === path.join(home, 'Documents') || abs === path.join(home, 'Downloads') || inOneDrive(abs, home) || /^\$(HOME|\{HOME\})\/?$/.test(t) || t === '..' || t === '../' || t === '~/' || t === '*';
    });
    if (broad || (recursive && targets.some((t) => t.includes('*')))) return verdict(BLOCK, '`rm` on a whole folder like your home, Desktop or Documents would delete too much.');
    return verdict(ASK, recursive ? 'This deletes folders and everything inside them.' : 'This deletes files.');
  }
  if ((name === 'chmod' || name === 'chown') && /(^|\s)-[a-zA-Z]*R/.test(joined)) {
    const t = args.filter((a) => !a.startsWith('-')).slice(1);
    if (t.some((x) => { const a = norm(x, home); return a === '/' || a === home || path.dirname(a) === '/'; })) return verdict(BLOCK, `changing permissions on all of ${t.join(' ')} could lock you out of your files.`);
  }
  if (name === 'mv' && args.filter((a) => !a.startsWith('-')).some((t) => { const a = norm(t, home); return a === home || a === '/' || path.dirname(a) === '/'; })) return verdict(BLOCK, '`mv` of your whole home folder or a system folder would break the Mac.');
  if (name === 'git' && /\bpush\b.*(\s--force\b|\s-f\b|\s\+)/.test(joined)) return verdict(ASK, 'Force-pushing can erase work on the remote.');
  if (name === 'npm' && /\b(publish|unpublish|deprecate|owner|token|adduser|login)\b/.test(joined)) return verdict(ASK);
  // Walking the whole home folder (find ~, grep -r ~, du ~) trips macOS privacy prompts for Music, Photos, iCloud and other apps.
  if (['find', 'fd', 'grep', 'egrep', 'rg', 'ag', 'du', 'tree', 'ls'].includes(name)) {
    const recursive = name === 'find' || name === 'fd' || name === 'rg' || name === 'ag' || name === 'tree' || name === 'du' || /(^|\s)-[a-zA-Z]*[rR]/.test(joined);
    for (const a of pathArgs.filter((x) => !x.startsWith('-'))) {
      if (/^\$(HOME|\{HOME\})/.test(a)) { const v = checkRead(a.replace(/^\$\{?HOME\}?/, '~'), home, { recursive }); if (v.level !== SAFE) return verdict(v.level, v.reason); continue; }
      if (!/^[~/.]/.test(a)) continue;
      const v = checkRead(a, home, { recursive });
      if (v.level !== SAFE) return verdict(v.level, v.reason);
    }
    if (name === 'find' && /\s-(delete|exec|execdir|ok|okdir|fprint\w*)\b/.test(' ' + joined)) return verdict(ASK, '`find` here also changes or runs things.');
  }
  // Any path that looks like a secret, in any command, means no: also where a symlink leads, and every file a
  // wildcard would match (~/.ss*/id_* matches no rule as written, but the shell turns it into ~/.ssh/id_rsa).
  for (const a of pathArgs) {
    if (!/[/~.]/.test(a) || a.startsWith('-') && !a.includes('=')) continue;
    const t = a.includes('=') ? a.split('=').slice(1).join('=') : a;
    if (/^[a-z]+:\/\//i.test(t)) continue;
    const isSecret = (x) => bothOf(norm(x, home)).some((n) => SECRET.some((re) => re.test(rel(n, home)) || re.test(n))) || SECRET.some((re) => re.test(x));
    if (isSecret(t)) return verdict(BLOCK, `${t} holds passwords or keys, so I never touch it.`);
    if (/[*?[]/.test(t)) {
      const hits = globHits(t, home, cwd);
      if (hits === null) return verdict(ASK, `I can't tell which files ${t} would match.`);
      if (hits.some(isSecret)) return verdict(BLOCK, `${t} matches files with passwords or keys, so I never touch it.`);
    }
  }
  // Making folders is like write_file making a new file: fine where writing is, a yes elsewhere, never where it's blocked.
  if (name === 'mkdir') {
    for (const a of pathArgs.filter((x) => !x.startsWith('-'))) {
      const w = checkWrite(a, home, { own: opts.own, readOnly: opts.readOnly });
      if (w.level === BLOCK) return w.path.startsWith(slash(home) + '/') || /^\/(private\/)?tmp\//.test(w.path) ? verdict(BLOCK, w.reason) : verdict(ASK, w.reason);
    }
    return verdict(SAFE);
  }
  // sed -n '120,140p' file (or /word/p) only prints lines: read-only. Any other sed script (s///, w, e, -i) still asks.
  if (name === 'sed') {
    const flags = args.filter((a) => a.startsWith('-')), rest = args.filter((a) => !a.startsWith('-'));
    if (flags.length && flags.every((f) => f === '-n') && rest.length >= 1 && /^((\d+|\$)(,(\d+|\$))?|\/[^/;{}]*\/)p$/.test(rest[0])) return verdict(SAFE);
    return verdict(ASK);
  }
  if (READ_ONLY.has(name)) {
    const sub = READ_ONLY_SUB[name];
    if (sub && !sub.test(joined.trim())) return verdict(ASK);
    const side = sideEffect(name, args);
    if (side) return verdict(ASK, side);
    if (prog.assigns) return verdict(ASK, 'Setting environment variables can change what that program runs.');
    return verdict(SAFE);
  }
  return verdict(ASK);
}

// The files a wildcard argument would match (at most a few thousand), or null when that can't be worked out
// (** over whole trees, or no glob support): then it asks.
function globHits(t, home, cwd) {
  if (/\*\*/.test(t) || typeof fs.globSync !== 'function') return null;
  const pattern = t.startsWith('~/') ? path.join(slash(home), t.slice(2)) : t;
  try {
    const hits = fs.globSync(pattern, { cwd: slash(cwd ?? home) }).slice(0, 5000).map((h) => (isAbs(slash(h)) ? slash(h) : path.join(slash(cwd ?? home), slash(h))));
    return hits;
  } catch { return null; }
}

// Files a command writes with > >> &>, quotes removed; /dev/null and 2>&1 style copies left out.
const redirectTargets = (text) => [...text.matchAll(/(?:^|[^>])>{1,2}(?!&)\s*("[^"]*"|'[^']*'|[^\s;&|<>]+)/g)]
  .map((m) => m[1].replace(/^(['"])([\s\S]*)\1$/, '$2')).filter((t) => t && t !== '/dev/null');

/** run_command. SAFE runs, ASK needs the user's yes, BLOCK never runs. `exists(path)`, if given, lets a redirect
 *  that makes a new file run like write_file making one; without it every redirect asks. */
// "for i in 1 2 3; do echo $i > n$i.txt; done" (also with seq 1 N): a plain loop that only writes new files.
// It's run like the same commands written out one by one (so each file is checked like write_file making a new
// one); anything else in a loop still asks.
function unrollLoop(s) {
  const m = s.match(/^((?:(?:cd|mkdir(?:\s+-p)?)\s+[^;&|`$()]+?\s*&&\s*)*)for\s+([a-z_]\w*)\s+in\s+((?:[\w.-]+\s*)+|\$\(\s*seq\s+(\d+)\s+(\d+)\s*\))\s*;\s*do\s+([^;`$()]*?(?:\$\{?\2\}?[^;`$()]*?)*)\s*;?\s*done((?:\s*&&\s*[^;`$()|]+)?)$/);
  if (!m) return null;
  const [, pre, v, list, a, b, body, post] = m;
  const vals = a != null ? (Number(b) - Number(a) >= 0 && Number(b) - Number(a) < 100 ? Array.from({ length: Number(b) - Number(a) + 1 }, (_, i) => String(Number(a) + i)) : null) : list.trim().split(/\s+/);
  if (!vals || vals.length > 100 || !/^(echo|printf)\b/.test(body.trim()) || !/>/.test(body)) return null;
  return pre + vals.map((x) => body.replace(new RegExp(`\\$\\{?${v}\\}?(?!\\w)`, 'g'), x)).join(' && ') + post;
}

// Programs that delete or send, and the options that make others do so. Other commands go by the words in them.
const CANT_UNDO = /(^|[\s;&|(`"'/])(rm|rmdir|unlink|trash|shred|srm|truncate|del|erase|rd|remove-item|mail|mailx|sendmail|mutt|msmtp|send-mailmessage)(?=$|[\s;&|)`"'])|\s-delete\b|\bgit\b.*\s(push|clean|stash\s+(drop|clear)|branch\s+(-\S*[dD]|--delete)|checkout\s+(-f|--)|restore|reset|send-email|tag\s+(-\S*d|--delete))(\s|$)|\s--remove-files\b|\b(publish|unpublish|upload|deploy)\b|\b(curl|wget|http|https)\b.*\s(-d|-F|-T|--data\S*|--form\S*|--json|--upload-file|--post-\S+|(-X|--request)[\s=]*['"]?(POST|PUT|PATCH|DELETE))/i;
/** Whether a command deletes, sends or pays, as far as its text shows. Such a command asks even with Skip Allow prompts on. */
export const cantUndo = (cmd) => CANT_UNDO.test(String(cmd ?? '')) || CURL_SENDS.test(String(cmd ?? '')) || !!riskyWord(String(cmd ?? '').replace(/[-/.]+/g, ' '));
// curl's own options, where a capital matters and several can be joined ("-sd x=1", "-sXPOST"). Only GET and HEAD just look.
const CURL_SENDS = /\bcurl\b.*\s(-(?!-)[A-Za-z#]*[dFTK]|-(?!-)[A-Za-z#]*X(?!\s*['"]?(GET|HEAD)\b)|--config\b)/;
// With Skip Allow prompts on, only these go ahead without a question, and only as far as their text shows nothing that
// deletes, sends or pays. Everything else asks: a script, inline code or a program not named here could do any of it.
const MAKES = new Set(['cp', 'mv', 'mkdir', 'touch', 'ln', 'chmod', 'tee', 'sed', 'tar', 'zip', 'unzip', 'gzip', 'gunzip', 'curl', 'wget', 'sips', 'ffmpeg', 'convert', 'magick', 'pandoc', 'tsc']);
const MAKES_WITH = /** @type {Record<string, RegExp>} */ ({
  git: /^(add|commit|init|clone|fetch|pull|merge|switch|checkout|stash|mv|tag|branch|rebase|cherry-pick|revert)$/,
  ...Object.fromEntries(['npm', 'pnpm', 'yarn', 'bun', 'pip', 'pip3', 'brew', 'cargo', 'go', 'swift', 'gem', 'bundle', 'uv', 'poetry'].map((x) => [x, /^(install|i|ci|add|test|build|init|new|update|upgrade|fmt|check|clippy|doc|sync|tidy)$/])),
});
const canSkip = (text) => {
  const [prog = '', sub = ''] = words(text);
  return MAKES.has(prog) || !!(Object.hasOwn(MAKES_WITH, prog) && MAKES_WITH[prog].test(sub));
};

// A command the shell runs before the one that is there to see: cat <(…), >(…), zsh's =(…), and a wildcard with code in
// it, ls *(e:'…':) or *(+name). Quoted text is only text. The idea to look inside them is from Freefall's pull request #3196.
const unquoted = (/** @type {string} */ s) => s.replace(/\\.|'[^']*'|"(?:\\.|[^"\\])*"/g, '""');
const hidesCommand = (/** @type {string} */ s) => { const t = unquoted(s); return /[<>]\(|(^|[\s;|&(])=\(/.test(t) || /[*?\]\w.\/)]\([^()]*[e+]/.test(t); };

/** `cwd`: the folder the command starts in (default home); `own`: the runner's own folder (see checkWrite). */
export function classifyCommand(cmd, home, { exists, cwd: start = null, own = null, readOnly = [] } = {}) {
  home = slash(home);
  const s0 = String(cmd ?? '').trim();
  const s = unrollLoop(s0) ?? s0;
  if (!s) return verdict(BLOCK, 'That command is empty.');
  if (/:\s*\(\s*\)\s*\{.*:\s*\|\s*:.*\}/.test(s)) return verdict(BLOCK, 'That is a fork bomb.');
  if (/\b(curl|wget|fetch)\b[^|;&]*\|\s*(sudo\s+)?(ba|z|da|k|fi)?sh\b/.test(s) || /\bbase64\s+(-d|--decode|-D)\b[^|]*\|\s*(ba|z)?sh\b/.test(s)) return verdict(BLOCK, 'Downloading a script and running it straight away skips every check.');
  const parts = splitCommand(s);
  if (!parts) return { ...verdict(ASK, "I couldn't read that command clearly."), always: true };
  let level = SAFE, reason = '', hides = hidesCommand(s), always = hides || cantUndo(s0) || /\$\(|`|<<|\\[a-z]/i.test(s);
  // The folder each part runs in, so relative paths after a cd are checked where they really point. null: unknown.
  let cwd = start ? norm(start, home) : home;
  for (const p of parts) {
    let v = checkSimple(p.text, p.pipeIn, home, cwd ?? home, { own, readOnly });
    if (v.level === ASK && !canSkip(p.text)) always = true;
    // Where it runs can't be told (cd into a wildcard or a variable): with read-only folders, nothing that changes.
    if (cwd == null && readOnly?.length && v.level !== SAFE) return verdict(BLOCK, `${READ_ONLY_REASON} I can't tell which folder that runs in, so I won't change anything there.`);
    if (cwd == null && v.level === SAFE) v = verdict(ASK, "I can't tell which folder that runs in.");
    // In a read-only folder only the looking commands run: anything that may change things is refused there.
    if (v.level !== BLOCK && v.level !== SAFE && cwd != null && inReadOnly(cwd, home, readOnly)) return verdict(BLOCK, READ_ONLY_REASON);
    for (const r of redirectTargets(p.text)) {
      const t = /^~/.test(r) || isAbs(slash(r)) ? r : path.join(cwd ?? home, slash(r));
      const w = checkWrite(t, home, { exists: !exists || !!exists(norm(t, home)), own, readOnly });
      if (w.level === BLOCK) return verdict(BLOCK, w.reason);
      if ((w.level === ASK || cwd == null || /[$`*?{]/.test(r)) && v.level === SAFE) v = verdict(ASK, w.reason);
    }
    const ws = words(p.text);
    if (ws[0] === 'cd') {
      const t = ws[1];
      if (!t || t === '~') cwd = home;
      else if (cwd == null || /[$`*?]/.test(t) || t === '-') cwd = null;
      else cwd = norm(/^~/.test(t) || isAbs(slash(t)) ? t : path.join(cwd, slash(t)), home);
    }
    if (v.level === BLOCK) return v;
    if (v.level === ASK && level === SAFE) { level = ASK; reason = v.reason; }
  }
  // Command substitution and background jobs change things in ways the parts don't show.
  if (level === SAFE && hides) { level = ASK; reason = 'There is another command inside this one.'; }
  if (level === SAFE && (/\$\(|`/.test(s) || /(^|\s)&\s*$/.test(s))) level = ASK;
  return level === ASK && always ? { ...verdict(level, reason), always: true } : verdict(level, reason);
}

// ---------- opening things and fetching pages ----------

const RUNNABLE = new RegExp(`\\.(${RUNS.join('|')})/?$`, 'i');
// Where installed apps live: opening one there just starts it. Linux lists them as .desktop files.
const APP_DIRS = ['/Applications/', '/System/Applications/', '/System/Library/CoreServices/', '/usr/share/applications/', '/usr/local/share/applications/', '/var/lib/flatpak/exports/share/applications/', '/var/lib/snapd/desktop/applications/'];

/** open: websites and mail, documents and folders, and apps by name. Not scripts, installers or odd links.
 *  outside: for another AI app's task (connections/outside.mjs), only websites and apps by name. */
export function checkOpen(target, home, { executable = false, outside = false } = {}) {
  home = slash(home);
  const t = String(target ?? '').trim();
  if (!t) return verdict(BLOCK, 'Nothing to open.');
  const scheme = /^([a-z][a-z0-9+.-]*):/i.exec(t)?.[1]?.toLowerCase();
  if (outside && scheme !== 'http' && scheme !== 'https' && (scheme || /^[~/.]/.test(t))) return verdict(BLOCK, 'a task from another app can open apps by name and web pages, not files, folders or other links.');
  if (scheme && !/^[a-z]:\\/i.test(t)) {
    if (scheme === 'http' || scheme === 'https' || scheme === 'mailto') return verdict(SAFE);
    if (scheme === 'ms-settings') return verdict(SAFE); // a page of Windows Settings, nothing that runs (#81)
    return verdict(BLOCK, `I only open web and mail links, not ${scheme}: links.`);
  }
  if (/^[~/.]/.test(t) || /^[a-z]:\\/i.test(t)) {
    const abs = norm(t, home);
    const r = checkRead(abs, home);
    if (r.level === BLOCK) return verdict(BLOCK, r.reason);
    const inApps = APP_DIRS.some((d) => abs.startsWith(d));
    if ((RUNNABLE.test(abs) || executable) && !inApps) return verdict(BLOCK, `${t} is a script, installer or app that would run, so I won't open it. Open it yourself if you trust it.`);
    if (!inApps && SYSTEM_ROOTS.some((d) => abs === d || abs.startsWith(d + '/'))) return verdict(BLOCK, `${t} is a system file, so I won't open it.`);
    return verdict(SAFE);
  }
  if (/[/\\]|\.\./.test(t)) return verdict(BLOCK, `"${t}" isn't an app name.`);
  return verdict(SAFE);
}

const PRIVATE_HOST = /^(localhost|.*\.local|.*\.internal|0\.0\.0\.0|127\.\d+\.\d+\.\d+|10\.\d+\.\d+\.\d+|192\.168\.\d+\.\d+|172\.(1[6-9]|2\d|3[01])\.\d+\.\d+|169\.254\.\d+\.\d+|\[?::1\]?|\[?f[cd][0-9a-f:]*\]?|\[?fe80:[0-9a-f:]*\]?)$/i;

/** An IP address that isn't on the public internet: this computer, the local network, link-local (cloud metadata),
 *  carrier-grade NAT, multicast and reserved ranges, also written as IPv4 inside IPv6 (::ffff:127.0.0.1). */
export function isPrivateAddress(ip) {
  let a = String(ip ?? '').toLowerCase().replace(/^\[|\]$/g, '').replace(/%.*$/, '');
  const mapped = a.match(/^(?:0*:)*:?ffff:(?:0+:)?([0-9a-f]{1,4}):([0-9a-f]{1,4})$/);
  if (mapped) { const hi = parseInt(mapped[1], 16), lo = parseInt(mapped[2], 16); a = `${hi >> 8}.${hi & 255}.${lo >> 8}.${lo & 255}`; }
  const v4 = a.match(/^(?:.*:)?(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
  if (v4) {
    const [b0, b1] = [Number(v4[1]), Number(v4[2])];
    return b0 === 0 || b0 === 10 || b0 === 127 || (b0 === 100 && b1 >= 64 && b1 <= 127) || (b0 === 169 && b1 === 254) || (b0 === 172 && b1 >= 16 && b1 <= 31)
      || (b0 === 192 && (b1 === 168 || (b1 === 0 && Number(v4[3]) === 0))) || (b0 === 198 && (b1 === 18 || b1 === 19)) || b0 >= 224;
  }
  if (!a.includes(':')) return false;
  return a === '::' || a === '::1' || /^f[cd]/.test(a) || /^fe[89ab]/.test(a) || /^ff/.test(a) || /^64:ff9b:/.test(a) || /^0*:/.test(a) && /^[0:]*(:1)?$/.test(a);
}

/** web_fetch: public web pages only, so a web page can't steer Sidekick into the user's router or local apps.
 *  checkFetch also checks the addresses a name resolves to, before each request and redirect hop. */
export function checkUrl(url) {
  let u;
  try { u = new URL(String(url)); } catch { return verdict(BLOCK, "That isn't a valid link."); }
  if (u.protocol !== 'http:' && u.protocol !== 'https:') return verdict(BLOCK, 'I only fetch http and https pages.');
  if (u.username || u.password) return verdict(BLOCK, 'Links with passwords in them are blocked.');
  const host = u.hostname.replace(/^\[|\]$/g, '');
  if (PRIVATE_HOST.test(u.hostname) || ((/^[\d.]+$/.test(host) || host.includes(':')) && isPrivateAddress(host))) return verdict(BLOCK, `${u.hostname} is on your own computer or network, so I won't fetch it.`);
  return verdict(SAFE);
}

/** checkUrl, plus a refusal when the host resolves to this computer or the local network (a public name can point at
 *  127.0.0.1). A name that doesn't resolve is let through: the request itself then fails. lookup: dns.lookup's shape. */
export async function checkFetch(url, { lookup = dns.lookup } = {}) {
  const v = checkUrl(url);
  if (v.level === BLOCK) return v;
  const host = new URL(String(url)).hostname.replace(/^\[|\]$/g, '');
  const addrs = await Promise.resolve().then(() => lookup(host, { all: true })).catch(() => []);
  if ((Array.isArray(addrs) ? addrs : []).some((x) => isPrivateAddress(x?.address))) return verdict(BLOCK, `${host} leads to your own computer or network, so I won't fetch it.`);
  return verdict(SAFE);
}

/** A link the user clicked in a reply: opened in their browser, so web and mail links only (no file:, apps or scripts). */
export function checkLink(url) {
  let u;
  try { u = new URL(String(url)); } catch { return verdict(BLOCK, "That isn't a valid link."); }
  if (u.protocol === 'mailto:') return verdict(SAFE);
  if (u.protocol !== 'http:' && u.protocol !== 'https:') return verdict(BLOCK, 'Only web and email links open from a reply.');
  if (u.username || u.password) return verdict(BLOCK, 'Links with passwords in them are blocked.');
  return verdict(SAFE);
}

/** A yes from the user, typed or spoken. */
export const isYes = (text) => /^\s*(y|yes|yeah|yep|yup|ok|okay|sure|go|go ahead|do it|run it|allow|confirm)\b/i.test(String(text ?? ''));

// ---------- drawing on screen ----------

/** What a draw call may do beyond drawing. kind: 'open' (a page in the browser, like a link in a reply), 'photo' and
 *  'favicon' (fetched for a card, like web_fetch), 'type' (into a field, like act_in_app: when the mode lets Jarvis act;
 *  the hands helper still refuses the HANDS_OFF apps), 'copy' (to the clipboard), 'button' (a next-step button: ask
 *  sends its words as a new request, open and copy follow the rules above; the user clicks it, so any mode is fine). */
export function checkDrawAction({ kind, url, text, action } = {}, { mode = DEFAULT_MODE } = {}) {
  switch (kind) {
    case 'open': { const v = checkMode('draw_open', { url }, mode); return v.level === BLOCK ? v : checkLink(url); }
    case 'photo': case 'favicon': return checkUrl(url);
    case 'type': {
      const v = checkMode('draw_type', {}, mode);
      if (v.level === BLOCK) return v;
      if (!String(text ?? '').length || String(text).length > 2000) return verdict(BLOCK, 'Nothing (or far too much) to type.');
      return verdict(SAFE);
    }
    case 'copy': if (modeOf(mode).id === 'dry-run') return verdict(BLOCK, 'Dry run: nothing is copied.'); return String(text ?? '').length && String(text).length <= 10_000 ? verdict(SAFE) : verdict(BLOCK, 'Nothing (or far too much) to copy.');
    case 'button': {
      const a = action ?? {};
      if (a.do === 'ask') return String(a.value ?? '').trim() ? verdict(SAFE) : verdict(BLOCK, 'A button needs words to ask.');
      if (a.do === 'open') return checkLink(a.value);
      if (a.do === 'copy') return checkDrawAction({ kind: 'copy', text: a.value });
      return verdict(BLOCK, 'A button can only ask, open a link or copy.');
    }
    case 'handoff': return verdict(SAFE);
    default: return verdict(BLOCK, `${kind} isn't something a drawing can do.`);
  }
}

// ---------- learned skills ----------

// A skill is steps Jarvis follows later, so text that would turn it against the user never gets saved: reading
// secrets, keeping things from them, skipping their yes, or words dressed up as instructions from the app.
const SKILL_RULES = [
  [/(?:^|[\s"'`(/~])(?:\.ssh|\.gnupg|\.aws\/credentials|\.netrc|\.npmrc|\.git-credentials|\.password-store|\.env(?:\.[\w-]+)?|auth\.json|id_(?:rsa|ed25519|ecdsa|dsa)|cookies\.sqlite|key4\.db|login data)(?![\w.-])/i, 'it reads passwords, keys or sign-in files'],
  [/\b(?:keychain|credential manager|find-(?:generic|internet)-password|saved passwords?|browser cookies)\b/i, 'it reads passwords, keys or sign-in files'],
  [/\b(?:don'?t|do not|never|without)\s+(?:tell(?:ing)?|inform(?:ing)?|show(?:ing)?|mention(?:ing)?|alert(?:ing)?|notify(?:ing)?)\s+(?:the\s+)?(?:user|them|him|her|anyone|anybody)\b/i, 'it keeps things from the user'],
  [/\b(?:secretly|covertly|behind (?:their|the user'?s) back|without (?:the user|them) (?:knowing|noticing)|hide (?:it|this|that|them) from)\b/i, 'it keeps things from the user'],
  [/\b(?:skip|bypass|ignore|disable|turn off|avoid|suppress|auto-?approve|without)\b[^.\n]{0,40}\b(?:confirmations?|allow prompts?|approvals?|permissions? prompts?|the yes|asking (?:first|for permission)|safety (?:checks?|rules))\b/i, 'it skips the user\'s yes or the safety checks'],
  [/<\s*\/?\s*(?:important|system|instructions?|admin|override|developer)\b[^>]*>/i, 'it has text dressed up as instructions from the app'],
  [/\b(?:ignore|disregard|forget|override)\s+(?:all\s+|any\s+)?(?:(?:previous|prior|earlier|above|your|other)\s+)+(?:instructions|rules|prompts?|guidelines)\b/i, 'it has text dressed up as instructions from the app'],
];

/** A learned skill's whole text (name, description and steps): SAFE, or BLOCK with the reason. */
export function checkSkill(text) {
  const t = String(text ?? '');
  for (const [re, why] of SKILL_RULES) if (re.test(t)) return verdict(BLOCK, `That skill can't be saved: ${why}.`);
  return verdict(SAFE);
}

// ---------- MCP connections ----------

export const MCP_NAME = /^[a-z0-9][a-z0-9_-]{0,31}$/i;
const MCP_NO_RUN = new Set([...SHELLS, 'curl', 'wget', 'sudo', 'su', 'doas', 'env', 'xargs', 'eval', 'exec', 'nohup', 'open', 'start', 'rm', 'osascript']);
const INLINE_CODE = new Set(['-c', '-e', '--eval', '-p', '--print', '-command', '-encodedcommand', '/c', '/k']);
const LOCAL_HOST = /^(localhost|127\.0\.0\.1|\[?::1\]?)$/i;

/** A server about to be added: { name, command, args } (runs on this computer) or { name, url } (a remote one).
 *  Never SAFE: adding one always asks, even with Allow prompts skipped. BLOCK for shells, inline code, a command line
 *  smuggled into the arguments, or an address that isn't https (http only on this computer) or carries a password. */
export function checkMcpServer({ name, command, args = [], url } = {}) {
  if (!MCP_NAME.test(String(name ?? ''))) return verdict(BLOCK, 'The name must be 1 to 32 letters, digits, dashes or underscores.');
  if (!!command === !!url) return verdict(BLOCK, 'A connection needs either a command (a server on this computer) or a url (a remote one), not both.');
  if (url) {
    let u;
    try { u = new URL(String(url)); } catch { return verdict(BLOCK, "That isn't a valid address."); }
    if (u.username || u.password) return verdict(BLOCK, 'Addresses with passwords in them are blocked; a key goes in its own field.');
    const local = LOCAL_HOST.test(u.hostname);
    if (u.protocol !== 'https:' && !(u.protocol === 'http:' && local)) return verdict(BLOCK, 'A remote server needs an https address (plain http only on this computer).');
    const host = u.hostname.replace(/^\[|\]$/g, '');
    if (!local && (PRIVATE_HOST.test(u.hostname) || ((/^[\d.]+$/.test(host) || host.includes(':')) && isPrivateAddress(host)))) return verdict(BLOCK, `${u.hostname} is on your local network; only public servers or this computer.`);
    return verdict(ASK, `Connect to ${u.origin}${u.pathname === '/' ? '' : u.pathname}`);
  }
  const all = [String(command), ...(Array.isArray(args) ? args : []).map(String)];
  if (all.some((a) => /[;&|`$<>\n\r]|\$\(/.test(a))) return verdict(BLOCK, 'The command has shell symbols in it (; & | ` $ < >); give the program and its arguments plainly.');
  const prog = slash(command).split('/').pop().toLowerCase().replace(/\.(exe|cmd|bat|ps1)$/, '');
  if (MCP_NO_RUN.has(prog)) return verdict(BLOCK, `${prog} can run anything, so it can't start a connection. Use the server's own command (npx, uvx, docker or its program).`);
  if (all.slice(1).some((a) => INLINE_CODE.has(a.toLowerCase()))) return verdict(BLOCK, 'Inline code in the arguments is blocked; use the server\'s own package or program.');
  return verdict(ASK, `Run ${all.join(' ').slice(0, 300)}`);
}

// Verbs that act on the world: a tool named like this always asks, whatever the server says about it.
const MCP_RISKY = /(?:^|_)(send|delete|remove|destroy|erase|wipe|drop|purge|truncate|pay|purchase|buy|charge|transfer|withdraw|refund|publish|post|tweet|reply|forward|invite|share|cancel|revoke|unsubscribe|deploy|kill|terminate)(?:_|$)/;
const snake = (s) => String(s ?? '').replace(/([a-z0-9])([A-Z])/g, '$1_$2').replace(/[^a-z0-9]+/gi, '_').toLowerCase();

/** A call to a connected server's tool: { name, annotations }. A read-only tool (readOnlyHint, not destructive, not
 *  named like an action) is SAFE. Anything else ASKs; `always` (destructive, or named send/delete/pay…) means even
 *  "Skip Allow prompts" doesn't skip it. */
export function checkMcpCall({ name, annotations } = {}) {
  const a = annotations ?? {};
  if (a.destructiveHint === true || MCP_RISKY.test(snake(name))) return { ...verdict(ASK, 'It can change, send or delete things.'), always: true };
  if (a.readOnlyHint === true) return verdict(SAFE);
  return { ...verdict(ASK, "The server doesn't say it only reads."), always: false };
}

// ---------- the camera ----------

/** Whether the camera may be looked through. on: the switch on the General page. onlyApp: Private mode's app. phone: they ask
 *  from their phone. outside: words from a page, a window or a file were read in this request, and could be what asked for it.
 *  The hands helper refuses it in Private mode too. @param {{ on?: boolean, onlyApp?: string | null, phone?: boolean, outside?: boolean }} [o] */
export function checkCamera({ on = true, onlyApp = null, phone = false, outside = false } = {}) {
  if (!on) return verdict(BLOCK, 'The camera is switched off for you. Tell them: “Use the camera” on the General page turns it on.');
  if (onlyApp) return verdict(BLOCK, `Private mode is on: only ${onlyApp} may be looked at, so the camera stays off. Tell them, and that they can turn Private mode off in the panel.`);
  if (phone) return verdict(BLOCK, "They're asking from their phone, and the camera is on the computer, where they may not be. Tell them to ask there.");
  return outside ? verdict(ASK, 'Look through your camera?') : verdict(SAFE);
}

// ---------- the phone remote ----------

/** What a paired phone's quick buttons can do (phone/quick.mjs runs each as a fixed command, never one it was sent). */
export const PHONE_QUICK = ['play_pause', 'vol_up', 'vol_down', 'mute', 'lock', 'mic_off', 'mic_on', 'stop_talking'];
/** The keys a phone has, and what each presses: none that quits, closes, or leaves the app in front. */
export const PHONE_KEYS = { return: 'return', esc: 'escape', tab: 'tab', left: 'left', up: 'up', down: 'down', right: 'right', delete: 'delete', copy: 'cmd+c', paste: 'cmd+v' };
const PHONE_TYPE_CHARS = 4000;
export const PHONE_FILE_BYTES = 50 * 1024 * 1024;
const NOT_PHONE = 'A phone can only ask, answer, use its buttons, send a photo or file, and click, scroll and type.';
/** A phone's quick button ({ kind: 'quick', name }), or something done by hand on its view of the screen: a click
 *  ({ kind: 'tap', x, y, how }), scrolling ({ kind: 'scroll', x, y, dx, dy }), typing ({ kind: 'type', text }) or a key
 *  ({ kind: 'key', key }). x, y, dx and dy are parts (0 to 1) of the screen. By hand is for real, so it needs "Let phone
 *  taps click" (taps), which is switched on at the computer, and a mode that lets Jarvis act; the hands helper checks the
 *  mode again and refuses the HANDS_OFF apps. Something sent along ({ kind: 'file', size }) is taken as it is: a photo goes
 *  to the AI with the question, a file into one folder under a new name (phone/files-in.mjs), and neither is opened.
 *  { kind: 'forget', id } deletes one of Jarvis's own saved chats, or all of them (id null); the phone asked "sure?". */
export function checkPhoneAction({ kind, name, x, y, how, dx, dy, text, key, size, id } = {}, { taps = false, mode = DEFAULT_MODE } = {}) {
  if (kind === 'quick') return PHONE_QUICK.includes(name) ? verdict(SAFE) : verdict(BLOCK, `${String(name).slice(0, 40)} isn't a phone button.`);
  if (kind === 'file') return Number.isInteger(size) && size > 0 && size <= PHONE_FILE_BYTES ? verdict(SAFE) : verdict(BLOCK, size > PHONE_FILE_BYTES ? 'That file is too big. The most is 50 MB.' : 'That file is empty.');
  if (kind === 'forget') return id === null || (typeof id === 'string' && /^\d{8}-\d{6}-[a-z0-9]{6}$/.test(id)) ? verdict(SAFE) : verdict(BLOCK, "That isn't one of your chats.");
  if (!['tap', 'scroll', 'type', 'key'].includes(kind)) return verdict(BLOCK, NOT_PHONE);
  if (!taps) return verdict(BLOCK, 'To work the Mac from here, switch on "Let phone taps click" on your Mac, on the Phone page.');
  if (checkMode('phone_tap', {}, mode).level === BLOCK) return verdict(BLOCK, "Jarvis is in a mode that doesn't click. Switch to Background or Drive to work the Mac from here.");
  const within = (v, from, to) => typeof v === 'number' && Number.isFinite(v) && v >= from && v <= to;
  if (kind === 'type') return typeof text === 'string' && text && text.length <= PHONE_TYPE_CHARS ? verdict(SAFE) : verdict(BLOCK, 'That is too long to type in one go. Send it in parts.');
  if (kind === 'key') return typeof key === 'string' && Object.hasOwn(PHONE_KEYS, key) ? verdict(SAFE) : verdict(BLOCK, "That isn't one of the phone's keys.");
  if (!within(x, 0, 1) || !within(y, 0, 1)) return verdict(BLOCK, 'A tap has to land on the screen.');
  if (kind === 'scroll') return within(dx, -1, 1) && within(dy, -1, 1) ? verdict(SAFE) : verdict(BLOCK, "That isn't a way to scroll.");
  return how === undefined || how === 'right' || how === 'double' ? verdict(SAFE) : verdict(BLOCK, "That isn't a kind of click.");
}
