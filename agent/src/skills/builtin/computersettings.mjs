// @ts-check
// computer_settings: volume, dark mode, Wi-Fi, the screen, System Settings pages, restart, shut down and log out, on the Mac.
// Only fixed commands and scripts run here; a number goes in as an argument and a page comes from a list, so nothing the
// user or the model says is ever read as code. Written from Apple's public docs (networksetup, pmset, AppleScript).
import { z } from 'zod';

/** @typedef {import('../builtin.mjs').SkillEnv} SkillEnv */
/** @typedef {{ volume: number, muted: boolean }} Sound */

/** The pages of System Settings that can be opened, and the id macOS knows each by. */
export const PAGES = /** @type {const} */ ({
  accessibility: 'com.apple.Accessibility-Settings.extension', appearance: 'com.apple.Appearance-Settings.extension', battery: 'com.apple.Battery-Settings.extension',
  bluetooth: 'com.apple.BluetoothSettings', date_time: 'com.apple.Date-Time-Settings.extension', desktop_dock: 'com.apple.Desktop-Settings.extension',
  displays: 'com.apple.Displays-Settings.extension', focus: 'com.apple.Focus-Settings.extension', general: 'com.apple.systempreferences.GeneralSettings',
  internet_accounts: 'com.apple.Internet-Accounts-Settings.extension', keyboard: 'com.apple.Keyboard-Settings.extension', language: 'com.apple.Localization-Settings.extension',
  lock_screen: 'com.apple.Lock-Screen-Settings.extension', login_items: 'com.apple.LoginItems-Settings.extension', mouse: 'com.apple.Mouse-Settings.extension',
  network: 'com.apple.Network-Settings.extension', notifications: 'com.apple.Notifications-Settings.extension', privacy: 'com.apple.settings.PrivacySecurity.extension',
  privacy_accessibility: 'com.apple.settings.PrivacySecurity.extension?Privacy_Accessibility', privacy_automation: 'com.apple.settings.PrivacySecurity.extension?Privacy_Automation',
  printers: 'com.apple.Print-Scan-Settings.extension', screen_time: 'com.apple.Screen-Time-Settings.extension', sharing: 'com.apple.Sharing-Settings.extension',
  software_update: 'com.apple.Software-Update-Settings.extension', sound: 'com.apple.Sound-Settings.extension', storage: 'com.apple.settings.Storage',
  time_machine: 'com.apple.Time-Machine-Settings.extension', trackpad: 'com.apple.Trackpad-Settings.extension', users: 'com.apple.Users-Groups-Settings.extension',
  vpn: 'com.apple.NetworkExtensionSettingsUI.NESettingsUIExtension', wallpaper: 'com.apple.Wallpaper-Settings.extension', wifi: 'com.apple.wifi-settings-extension',
});
const PAGE_NAMES = /** @type {[keyof typeof PAGES, ...(keyof typeof PAGES)[]]} */ (Object.keys(PAGES));

const OSASCRIPT = '/usr/bin/osascript', NETWORKSETUP = '/usr/sbin/networksetup';
const STEP = 10; // volume up and down, in percent
const SET_VOLUME = ['on run argv', 'set volume output volume ((item 1 of argv) as integer) output muted ((item 2 of argv) is "true")', 'end run'];
const DARK = { on: 'tell application "System Events" to tell appearance preferences to set dark mode to true', off: 'tell application "System Events" to tell appearance preferences to set dark mode to false' };
const LOCK = 'tell application "System Events" to keystroke "q" using {control down, command down}';
// System Events asks every app to quit first, so one with unsaved work can still ask, and saying Cancel there stops it.
const POWER = { restart: 'tell application "System Events" to restart', shut_down: 'tell application "System Events" to shut down', log_out: 'tell application "System Events" to log out' };

/** action: [while it runs, once done, in a dry run, the question when it's dangerous] */
const TEXT = /** @type {Record<string, [string, string, string, string?]>} */ ({
  volume_level: ['Checking the volume', 'Checked the volume', 'checked the volume'],
  volume_up: ['Turning the volume up', 'Turned the volume up', 'turned the volume up'],
  volume_down: ['Turning the volume down', 'Turned the volume down', 'turned the volume down'],
  set_volume: ['Setting the volume', 'Set the volume', 'set the volume'],
  mute: ['Muting the sound', 'Muted the sound', 'muted the sound'],
  unmute: ['Unmuting the sound', 'Unmuted the sound', 'turned the sound back on'],
  dark_mode_on: ['Turning dark mode on', 'Turned dark mode on', 'turned dark mode on'],
  dark_mode_off: ['Turning dark mode off', 'Turned dark mode off', 'turned dark mode off'],
  dark_mode_toggle: ['Switching dark mode', 'Switched dark mode', 'switched between light and dark mode'],
  wifi_on: ['Turning Wi-Fi on', 'Turned Wi-Fi on', 'turned Wi-Fi on'],
  wifi_off: ['Turning Wi-Fi off', 'Turned Wi-Fi off', 'turned Wi-Fi off', 'Turn Wi-Fi off? I may need that internet connection to answer you, so you might have to turn it back on yourself, from the menu bar.'],
  display_sleep: ['Turning the screen off', 'Turned the screen off', 'turned the screen off'],
  lock_screen: ['Locking the screen', 'Locked the screen', 'locked the screen'],
  open_settings: ['Opening System Settings', 'Opened System Settings', 'opened System Settings'],
  undo: ['Undoing the last change', 'Undid the last change', 'put the last volume or dark mode change back'],
  restart: ['Restarting the Mac', 'Asked the Mac to restart', 'restarted the Mac', 'Restart the Mac now? Apps with unsaved work can still ask you to save.'],
  shut_down: ['Shutting the Mac down', 'Asked the Mac to shut down', 'shut the Mac down', 'Shut the Mac down now? Apps with unsaved work can still ask you to save.'],
  log_out: ['Logging out', 'Asked the Mac to log out', 'logged you out of the Mac', 'Log out of the Mac now? Apps with unsaved work can still ask you to save.'],
});
const ACTIONS = /** @type {[string, ...string[]]} */ (Object.keys(TEXT));

/** `get volume settings` → the level and whether it's muted; null when this sound output has no volume of its own.
 *  @param {string} out @returns {Sound | null} */
export function parseVolume(out) {
  const v = /output volume:(\d+)/.exec(out), m = /output muted:(true|false)/.exec(out);
  return v ? { volume: Number(v[1]), muted: m?.[1] === 'true' } : null;
}
/** The Wi-Fi device ("en0") in `networksetup -listallhardwareports`, or null. @param {string} out @returns {string | null} */
export function wifiDevice(out) {
  return /^Hardware Port: *(?:Wi-?Fi|AirPort|WLAN)\s*\nDevice: *([a-z]+\d+)\s*$/im.exec(out)?.[1] ?? null;
}
/** What to tell the user when a script failed. @param {string} stderr @returns {string} */
export function scriptProblem(stderr) {
  if (/-1743|not authori[sz]ed to send apple events/i.test(stderr)) return 'macOS doesn\'t let Jarvis change this yet. Tell the user: open System Settings, Privacy & Security, Automation, and switch on System Events under Jarvis, then ask again.';
  if (/\b1002\b|not allowed (?:to send keystrokes|assistive access)|-25211|-1719/i.test(stderr)) return 'Accessibility is off for Jarvis. Tell the user: open System Settings, Privacy & Security, Accessibility, and switch on Jarvis, then ask again.';
  if (/-128|user cancell?ed/i.test(stderr)) return 'It was cancelled: the user, or an app with unsaved work, stopped it.';
  if (/-1712|timed out/i.test(stderr)) return 'The Mac didn\'t answer in time. There may be a question from macOS on the screen: ask the user to look, then try again.';
  return 'The Mac refused that change. Try again in a moment, or change it in System Settings.';
}

/** @param {SkillEnv} env @param {string[]} lines @param {string[]} [args] */
async function script(env, lines, args = []) {
  const r = await env.run(OSASCRIPT, [...lines.flatMap((l) => ['-e', l]), ...args], { timeout: 55_000 }); // the first time, macOS asks the user
  if (r.err) throw new Error(r.err.signal ? scriptProblem('timed out') : scriptProblem(r.stderr));
  return r.stdout;
}
/** @param {SkillEnv} env @returns {Promise<Sound>} */
async function readVolume(env) {
  const v = parseVolume(await script(env, ['get volume settings']));
  if (!v) throw new Error("The Mac can't change the volume of the sound output in use (often a screen or an outside speaker). Tell the user to use the volume control on that device, or pick another output in System Settings, Sound.");
  return v;
}
/** @param {SkillEnv} env @param {Sound} to */
async function writeVolume(env, to) {
  await script(env, SET_VOLUME, [String(Math.round(to.volume)), String(to.muted)]);
  return readVolume(env);
}
/** @param {Sound} v */
const volumeText = (v) => (v.muted ? `The sound is off (muted); the volume is at ${v.volume}%.` : `The volume is at ${v.volume}%.`);
/** @param {SkillEnv} env */
const isDark = async (env) => /dark/i.test((await env.run('/usr/bin/defaults', ['read', '-g', 'AppleInterfaceStyle'])).stdout);

/** What the last change replaced, for undo. @type {{ sound: Sound } | { dark: boolean } | null} */
let before = null;

/** @param {SkillEnv} env @param {string} action @param {number} [level] */
async function changeVolume(env, action, level) {
  const was = await readVolume(env);
  /** @type {Sound} */
  let to;
  if (action === 'mute' || action === 'unmute') to = { ...was, muted: action === 'mute' };
  else if (action === 'volume_up') to = { volume: Math.min(100, was.volume + STEP), muted: false };
  else if (action === 'volume_down') to = { ...was, volume: Math.max(0, was.volume - STEP) };
  else if (level == null) throw new Error('set_volume needs level, a whole number from 0 to 100.');
  else to = { volume: level, muted: false };
  const now = await writeVolume(env, to);
  before = { sound: was };
  // A sound output moves in its own steps, so a few percent off is fine; not moving at all isn't.
  if (now.muted !== to.muted || Math.abs(now.volume - to.volume) > 5) throw new Error(`The volume didn't change as asked: ${volumeText(now)} Tell the user to try the volume keys, or System Settings, Sound.`);
  return volumeText(now);
}
/** @param {SkillEnv} env @param {boolean} on */
async function changeDark(env, on) {
  const was = await isDark(env);
  if (was === on) return `Dark mode is already ${on ? 'on' : 'off'}.`;
  await script(env, [on ? DARK.on : DARK.off]);
  before = { dark: was };
  return `Dark mode is ${on ? 'on' : 'off'} now.`;
}
/** @param {SkillEnv} env */
async function undo(env) {
  const b = before;
  if (!b) throw new Error('There is nothing to undo: I only remember my last volume or dark mode change, once.');
  const said = 'sound' in b ? volumeText(await writeVolume(env, b.sound)) : await changeDark(env, b.dark);
  before = null;
  return `Put back as it was. ${said}`;
}
/** @param {SkillEnv} env @param {boolean} on */
async function changeWifi(env, on) {
  const dev = wifiDevice((await env.run(NETWORKSETUP, ['-listallhardwareports'])).stdout);
  if (!dev) throw new Error("I couldn't find Wi-Fi on this Mac. The user can switch it in System Settings, Wi-Fi.");
  await env.run(NETWORKSETUP, ['-setairportpower', dev, on ? 'on' : 'off']);
  // It can print a problem and still end well, so what counts is how Wi-Fi is now.
  const now = /: *(On|Off)\s*$/i.exec((await env.run(NETWORKSETUP, ['-getairportpower', dev])).stdout.trim())?.[1]?.toLowerCase();
  if (now !== (on ? 'on' : 'off')) throw new Error(`Wi-Fi didn't turn ${on ? 'on' : 'off'}. This Mac may need an administrator for that; the user can try the Wi-Fi icon in the menu bar.`);
  return on ? 'Wi-Fi is on. It can take a few seconds to connect.' : 'Wi-Fi is off. To turn it back on: the Wi-Fi icon in the menu bar.';
}

/** @type {import('../builtin.mjs').Skill} */
export const skill = {
  name: 'computer_settings',
  description: `Change one setting of this Mac, or say the volume. One action per call. volume_level says how loud it is; volume_up and volume_down go ${STEP}% at a time; set_volume needs level (0 to 100). dark_mode_*, wifi_on, wifi_off. display_sleep turns the screen off, lock_screen locks it. open_settings opens System Settings at page, for whatever isn't here (also for screen brightness: that can't be changed from here). undo puts back the last volume or dark mode change. restart, shut_down, log_out and wifi_off ask the user themselves, so call them right away when asked. Keyboard shortcuts, tabs, windows and scrolling are act_in_app's.`,
  parameters: z.object({
    action: z.enum(ACTIONS),
    level: z.number().int().min(0).max(100).optional().describe('set_volume only: percent'),
    page: z.enum(PAGE_NAMES).optional().describe('open_settings only'),
  }),
  risk: (args) => (args?.action === 'volume_level' ? 'read' : !TEXT[args?.action] || TEXT[args.action][3] ? 'danger' : 'change'),
  question: (args) => TEXT[args?.action]?.[3] ?? 'Change a setting of this computer?',
  dryRun: (args) => (args?.action === 'set_volume' && args.level != null ? `set the volume to ${args.level}%` : TEXT[args?.action]?.[2] ?? 'changed a setting'),
  activity: (args) => { const t = TEXT[args?.action]; return t ? [t[0], t[1]] : ['Changing a setting', 'Changed a setting']; },
  async execute({ action, level, page }, env) {
    if (env.platform !== 'darwin') throw new Error("Changing the computer's settings isn't available on this computer yet, only on a Mac. Tell the user where to find the setting instead.");
    switch (action) {
      case 'volume_level': return volumeText(await readVolume(env));
      case 'volume_up': case 'volume_down': case 'set_volume': case 'mute': case 'unmute': return changeVolume(env, action, level);
      case 'dark_mode_on': return changeDark(env, true);
      case 'dark_mode_off': return changeDark(env, false);
      case 'dark_mode_toggle': return changeDark(env, !(await isDark(env)));
      case 'undo': return undo(env);
      case 'wifi_on': return changeWifi(env, true);
      case 'wifi_off': return changeWifi(env, false);
      case 'display_sleep': {
        const r = await env.run('/usr/bin/pmset', ['displaysleepnow']);
        if (r.err) throw new Error("The screen didn't turn off. The user can lock it instead: Control, Command and Q together.");
        return 'The screen is off. Any key or the mouse wakes it.';
      }
      case 'lock_screen': await script(env, [LOCK]); return 'Asked the Mac to lock the screen.';
      case 'open_settings': {
        const id = page ? PAGES[/** @type {keyof typeof PAGES} */ (page)] : '';
        const r = await env.run('/usr/bin/open', id ? [`x-apple.systempreferences:${id}`] : ['-b', 'com.apple.systempreferences']);
        if (r.err) throw new Error("System Settings didn't open. The user can open it from the Apple menu, top left.");
        return `Opened System Settings${page ? ` at ${page.replaceAll('_', ' ')}` : ''}. You can point at things there, but not click or type in it.`;
      }
      case 'restart': case 'shut_down': case 'log_out': {
        await script(env, [POWER[/** @type {keyof typeof POWER} */ (action)]]);
        return `Asked the Mac to ${action.replace('_', ' ')}. An app with unsaved work may ask the user first, and cancelling there stops it.`;
      }
      default: throw new Error("I don't know that setting.");
    }
  },
};
