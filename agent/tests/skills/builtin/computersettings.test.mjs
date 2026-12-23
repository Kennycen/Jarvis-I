// computer_settings: the risk of each action, the exact commands it runs (never the user's words), undo, and errors that say
// what to do. With a stand-in Mac: nothing on the real one changes. Run: npm test -- builtin/computersettings
import assert from 'node:assert/strict';
import { PAGES, parseVolume, scriptProblem, skill, wifiDevice } from '../../../src/skills/builtin/computersettings.mjs';

// ---------- reading what the commands print (real output, addresses changed) ----------
assert.deepEqual(parseVolume('output volume:44, input volume:78, alert volume:100, output muted:false\n'), { volume: 44, muted: false });
assert.deepEqual(parseVolume('output volume:0, input volume:78, alert volume:100, output muted:true'), { volume: 0, muted: true });
assert.equal(parseVolume('output volume:missing value, input volume:78, alert volume:100, output muted:missing value'), null);
const PORTS = `
Hardware Port: Ethernet Adapter (en3)
Device: en3
Ethernet Address: 00:00:00:00:00:01

Hardware Port: Wi-Fi
Device: en0
Ethernet Address: 00:00:00:00:00:02

Hardware Port: Thunderbolt 1
Device: en1
Ethernet Address: 00:00:00:00:00:03
`;
assert.equal(wifiDevice(PORTS), 'en0');
assert.equal(wifiDevice('Hardware Port: Ethernet\nDevice: en0\n'), null);
assert.match(scriptProblem('execution error: Not authorized to send Apple events to System Events. (-1743)'), /Privacy & Security, Automation/);
assert.match(scriptProblem('osascript is not allowed to send keystrokes. (1002)'), /Accessibility/);
assert.match(scriptProblem('User canceled. (-128)'), /cancel/i);

// ---------- a stand-in Mac ----------
function mac({ volume = 44, muted = false, dark = false, wifi = true, fixed = false, deny = false, platform = 'darwin', stuck = false } = {}) {
  const s = { volume, muted, dark, wifi, calls: [] };
  const ok = (stdout = '') => ({ stdout, stderr: '', err: null });
  const bad = (stderr) => ({ stdout: '', stderr, err: Object.assign(new Error('exit 1'), { code: 1 }) });
  const run = async (cmd, args) => {
    s.calls.push([cmd, ...args]);
    const line = args.join(' ');
    if (cmd === '/usr/bin/osascript') {
      if (/get volume settings/.test(line)) return ok(fixed ? 'output volume:missing value, input volume:78, alert volume:100, output muted:missing value' : `output volume:${s.volume}, input volume:78, alert volume:100, output muted:${s.muted}\n`);
      if (/set volume output volume/.test(line)) { if (!stuck) { s.volume = Number(args.at(-2)); s.muted = args.at(-1) === 'true'; } return ok(); }
      if (deny) return bad('execution error: Not authorized to send Apple events to System Events. (-1743)');
      const d = /set dark mode to (true|false)/.exec(line);
      if (d) s.dark = d[1] === 'true';
      return ok();
    }
    if (cmd === '/usr/bin/defaults') return s.dark ? ok('Dark\n') : bad("Could not find key 'AppleInterfaceStyle'");
    if (cmd === '/usr/sbin/networksetup') {
      if (args[0] === '-listallhardwareports') return ok(PORTS);
      if (args[0] === '-setairportpower') s.wifi = args[2] === 'on';
      return ok(`Wi-Fi Power (${args[1]}): ${s.wifi ? 'On' : 'Off'}\n`);
    }
    return ok();
  };
  return { s, env: { run, platform, userName: 'Sam' } };
}
const go = (env, args) => skill.execute(skill.parameters.parse(args), env);
const last = (s) => s.calls.at(-1).join(' ');

// ---------- risk and question ----------
const risk = (action) => skill.risk({ action });
assert.equal(risk('volume_level'), 'read');
for (const a of ['restart', 'shut_down', 'log_out', 'wifi_off']) { assert.equal(risk(a), 'danger', a); assert.match(skill.question({ action: a }), /\?/, a); }
for (const a of ['volume_up', 'set_volume', 'mute', 'dark_mode_on', 'wifi_on', 'display_sleep', 'lock_screen', 'open_settings', 'undo']) assert.equal(risk(a), 'change', a);
assert.equal(risk('something_new'), 'danger', 'what it does not know asks first');
assert.match(skill.question({ action: 'wifi_off' }), /internet/i);
assert.match(skill.question({ action: 'restart' }), /unsaved/i);
for (const action of skill.parameters.shape.action.options) {
  assert.ok(skill.dryRun({ action }).length > 3, action);
  assert.ok(skill.activity({ action }).every((t) => t.length > 3 && t.length < 50), action);
  assert.ok(['read', 'change', 'danger'].includes(risk(action)));
}

// ---------- volume ----------
{
  const { s, env } = mac();
  assert.match(await go(env, { action: 'volume_level' }), /44%/);
  assert.match(await go(env, { action: 'volume_up' }), /54%/); assert.equal(s.volume, 54);
  assert.match(await go(env, { action: 'undo' }), /44%/); assert.equal(s.volume, 44);
  await assert.rejects(go(env, { action: 'undo' }), /nothing to undo/i);
  assert.match(await go(env, { action: 'set_volume', level: 30 }), /30%/);
  // The number is an argument of a fixed script, not part of it.
  const set = s.calls.find((c) => /set volume output volume/.test(c.join(' ')) && c.at(-2) === '30');
  assert.ok(set && !set.slice(0, -2).join(' ').includes('30'));
  assert.match(await go(env, { action: 'mute' }), /off/i); assert.equal(s.muted, true); assert.equal(s.volume, 30, 'mute keeps the level');
  assert.match(await go(env, { action: 'volume_level' }), /muted/i);
  assert.match(await go(env, { action: 'volume_up' }), /40%/); assert.equal(s.muted, false, 'louder also means not muted');
  await go(env, { action: 'mute' }); await go(env, { action: 'unmute' }); assert.equal(s.muted, false);
  await go(env, { action: 'set_volume', level: 95 }); await go(env, { action: 'volume_up' }); assert.equal(s.volume, 100);
  await go(env, { action: 'set_volume', level: 5 }); await go(env, { action: 'volume_down' }); assert.equal(s.volume, 0);
  await assert.rejects(go(env, { action: 'set_volume' }), /0 to 100/);
}
for (const level of [-1, 101, 3.5, '40; say hi']) assert.equal(skill.parameters.safeParse({ action: 'set_volume', level }).success, false, String(level));
await assert.rejects(go(mac({ fixed: true }).env, { action: 'volume_up' }), /screen|speaker/i);
await assert.rejects(go(mac({ stuck: true }).env, { action: 'set_volume', level: 90 }), /didn't change/);

// ---------- dark mode ----------
{
  const { s, env } = mac();
  await go(env, { action: 'dark_mode' + '_toggle' }); assert.equal(s.dark, true);
  assert.match(await go(env, { action: 'dark_mode_on' }), /already/);
  await go(env, { action: 'undo' }); assert.equal(s.dark, false);
  await go(env, { action: 'dark_mode_on' }); await go(env, { action: 'dark_mode_off' }); assert.equal(s.dark, false);
}
{ const { s, env } = mac({ deny: true }); await assert.rejects(go(env, { action: 'dark_mode_on' }), /Automation/); assert.equal(s.dark, false); }

// ---------- Wi-Fi, screen, settings, power ----------
{
  const { s, env } = mac();
  assert.match(await go(env, { action: 'wifi_off' }), /off/); assert.equal(s.wifi, false);
  assert.ok(s.calls.some((c) => c.join(' ') === '/usr/sbin/networksetup -setairportpower en0 off'));
  await go(env, { action: 'wifi_on' }); assert.equal(s.wifi, true);
  await go(env, { action: 'display_sleep' }); assert.equal(last(s), '/usr/bin/pmset displaysleepnow');
  await go(env, { action: 'lock_screen' }); assert.match(last(s), /keystroke "q" using/);
  await go(env, { action: 'open_settings', page: 'sound' }); assert.equal(last(s), '/usr/bin/open x-apple.systempreferences:com.apple.Sound-Settings.extension');
  await go(env, { action: 'open_settings' }); assert.equal(last(s), '/usr/bin/open -b com.apple.systempreferences');
  assert.match(await go(env, { action: 'restart' }), /unsaved/); assert.match(last(s), /System Events" to restart$/);
  await go(env, { action: 'shut_down' }); assert.match(last(s), /System Events" to shut down$/);
  await go(env, { action: 'log_out' }); assert.match(last(s), /System Events" to log out$/);
}
assert.equal(skill.parameters.safeParse({ action: 'open_settings', page: 'x-apple:evil' }).success, false);
for (const id of Object.values(PAGES)) assert.match(id, /^com\.apple\.[\w.-]+(\?[A-Za-z_]+)?$/);
{ const { s, env } = mac({ platform: 'win32' }); await assert.rejects(go(env, { action: 'volume_up' }), /isn't available on this computer yet/); assert.equal(s.calls.length, 0); }
console.log('computer settings ok');
