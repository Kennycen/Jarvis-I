import assert from 'node:assert/strict';
import { aboutJarvis } from '../../src/core/about.mjs';

// The app's manual for about_jarvis: each platform's own wording, and only the features this copy has.
const base = { name: 'JARVIS', mac: false, linux: false, snap: false, pointer: false, voice: false, hotkeys: false };
const mac = aboutJarvis({ ...base, mac: true, snap: true, pointer: true, voice: true, hotkeys: true, wake: true });
const win = aboutJarvis(base);
const linux = aboutJarvis({ ...base, linux: true, voice: true, wake: true });
// Privacy: what is hidden and where to change it, and no promise where it can't be kept.
assert.match(mac, /What I can see[^]*Private mode[^]*Password fields are blacked out/);
for (const s of [win, linux]) { assert.doesNotMatch(s, /Private mode/); assert.match(s, /Password fields are not hidden/); }
for (const s of [mac, win, linux]) { assert.match(s, /App Notes/); assert.match(s, /who gets/); }
assert.match(mac, /lives in the menu bar at the top of the screen/);
assert.match(mac, /Show JARVIS, Ask JARVIS…, Ask About an Area…, Stop, Mode, Quit Jarvis/);
assert.match(mac, /Look: JARVIS, a light-blue LED globe of light/);
assert.ok(!/GlayOS|Ultren|Sarah|Adrian|Rita X/.test(mac), 'only the one look');
assert.match(mac, /Wake word \(say "Hey Jarvis"/);
assert.match(mac, /one voice to pick[^]*Also read aloud when you type[^]*When I answer[^]*Mac voice/); assert.match(mac, /Voice quality: Standard[^]*or Best/); assert.ok(!/Read out by|Flash Lite/.test(mac));
assert.match(win, /bottom right of the taskbar/);
assert.ok(!/Ask About an Area|Wake word|Voice Control|Cursor, a little arrow/.test(win), 'features this copy lacks are left out');
assert.match(linux, /AppIndicator extension/);
assert.match(linux, /In-app updates are off in this build/);
assert.match(linux, /Wake word \(say "Hey Jarvis"/, 'the wake word on Windows and Linux too (#97)');
assert.match(mac, /sum up the news[^]*make a PDF or a picture[^]*Download/); for (const s of [win, linux]) { assert.match(s, /sum up the news/); assert.doesNotMatch(s, /make a PDF/); }
// The settings pages as the panel names them (Speaking, Listening, Shortcuts, General since the split; Routines is an Abilities tab).
assert.match(mac, /Speaking \(How we talk:.*Listening \(Voice Control.*Shortcuts \(.*General \(Sound Effects/);
assert.match(linux, /Shortcuts \(the commands to bind/, 'no global keys there: the commands to bind');
for (const t of [mac, win, linux]) assert.ok(!/Behavior \(|, Voice \(/.test(t), 'no old page names');
// The AI models page's local servers (#63, #66): Ollama, LM Studio and any other server, as the panel names them.
assert.match(win, /AI models \(.*Ollama and LM Studio, each with Connect or Disconnect.*Another server with Add server.*Its models can see images/);
for (const t of [mac, win, linux]) {
  assert.match(t, /Save Diagnostics/);
  assert.match(t, /github\.com\/Kennycen\/Jarvis-I/);
  assert.ok(!/\$\{|undefined/.test(t), 'every part is filled in');
}
// The built-in abilities, and only on a Mac the ones that need one.
for (const t of [mac, win, linux]) assert.match(t, /Without connecting anything[^.]*weather[^.]*YouTube[^.]*flights/);
assert.match(mac, /Internet Accounts/); for (const t of [win, linux]) assert.doesNotMatch(t, /Internet Accounts/);
console.log('about tests: passed');
// Scheduled jobs, skills and connections: one Abilities page with a tab each, and that they're made by asking.
for (const t of [mac, win, linux]) {
  assert.match(t, /Memory: three tabs, What I Remember[^]*, Commitments \([^]*and App Notes \(/);
  assert.match(t, /Abilities: four tabs, Skills \(how-tos you learned, each with View[^]*Learn Skills on the General page[^]*Macros \(tasks you did in apps[^]*Connections \([^]*and Routines \(Morning Briefing/);
  assert.ok(!/, (Routines|Connections) \(/.test(t.slice(t.indexOf('Then the settings pages'))), 'not settings pages any more');
  assert.match(t, /Scheduled Jobs: work a background agent does at set times, made by asking you \(schedule_job\)[^]*Run Now, Pause or Resume, and Remove/);
  assert.match(t, /Connections \(apps and services you use through their MCP servers[^]*only added by asking you[^]*the button Connect an App/);
  assert.match(t, /the switch Let Other AI Apps Use Jarvis, off at first[^]*never change the mode or answer a question for them\. Then the settings pages/);
}
assert.match(mac, /kept in the Keychain\) and Routines/);
assert.match(win, /kept in the Windows key store\) and Routines/);
console.log('about (jobs, skills, connections) tests: passed');
