// The phone's quick buttons that run on the Mac: each a fixed command (checkPhoneAction in safety.mjs allows only
// PHONE_QUICK names). The mic and "stop talking" buttons are handled in sidekick.mjs, not here.
import { execFile } from 'node:child_process';

// Play/pause presses the keyboard's media key, so it reaches whatever is playing (Music, Spotify, a browser tab).
const MEDIA_KEY = `ObjC.import('AppKit'); ObjC.import('CoreGraphics');
function press(down) {
  const e = $.NSEvent.otherEventWithTypeLocationModifierFlagsTimestampWindowNumberContextSubtypeData1Data2(14, $.NSMakePoint(0, 0), down ? 0xa00 : 0xb00, 0, 0, $(), 8, (16 << 16) | ((down ? 0xa : 0xb) << 8), -1);
  $.CGEventPost(0, e.CGEvent);
}
press(true); press(false);`;
const VOLUME = (step) => `set volume output volume ((output volume of (get volume settings)) ${step < 0 ? '-' : '+'} ${Math.abs(step)}) without output muted`;

/** [command, args] for a quick button on macOS, or null when this one isn't a command. */
export function quickCommand(name, platform = process.platform) {
  if (platform !== 'darwin') return null;
  switch (name) {
    case 'play_pause': return ['osascript', ['-l', 'JavaScript', '-e', MEDIA_KEY]];
    case 'vol_up': return ['osascript', ['-e', VOLUME(10)]];
    case 'vol_down': return ['osascript', ['-e', VOLUME(-10)]];
    case 'mute': return ['osascript', ['-e', 'set volume output muted (not (output muted of (get volume settings)))']];
    case 'lock': return ['pmset', ['displaysleepnow']];
    default: return null;
  }
}

/** Runs a quick button's command: true when it ran. */
export function runQuick(name, { run = execFile } = {}) {
  const c = quickCommand(name);
  if (!c) return Promise.resolve(false);
  return new Promise((res) => run(c[0], c[1], { timeout: 5000 }, (err) => res(!err)));
}
