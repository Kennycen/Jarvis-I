// The panel's pages: every sidebar button has its pane and its render function, the About page is gone (nothing
// links to it, and an old request for it opens Home), and the Second brain page is there. Run: npm test
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

const read = (p) => fs.readFileSync(fileURLToPath(new URL(p, import.meta.url)), 'utf8');
const html = read('../../../apps/desktop/ui/panel/index.html'), js = read('../../../apps/desktop/ui/panel/panel.js');
const navPages = [...html.matchAll(/data-page="([a-z]+)"/g)].map((x) => x[1]);
const panes = [...html.matchAll(/id="pane-([a-z]+)"/g)].map((x) => x[1]);
const PANES = js.match(/const PANES = \{([^}]+)\}/)[1].split(',').map((x) => x.trim().split(':')[0].trim()).filter(Boolean);
assert.deepEqual(navPages, panes, 'a pane per sidebar button, in order');
assert.deepEqual(PANES, navPages, 'a render function per page, in order');
assert.ok(navPages.includes('secondbrain') && /function secondBrainPage\(\)/.test(js), 'the Second brain page');
assert.match(html, />Second brain</);

// The pages are in named groups, so the list can be read at a glance; every button has its icon.
const nav = html.match(/<nav[^]*?<\/nav>/)[0];
assert.deepEqual([...nav.matchAll(/<h2 class="nav-h" id="([a-z-]+)">/g)].map((m) => m[1]), [...nav.matchAll(/aria-labelledby="([a-z-]+)"/g)].map((m) => m[1]), 'each group is named');
assert.equal((nav.match(/<button/g) ?? []).length, (nav.match(/<svg[^>]*aria-hidden="true"/g) ?? []).length);
assert.deepEqual(navPages.slice(0, 3), ['home', 'features', 'activity']);
assert.match(nav, />What I can do</);

// About: no button, pane, render code or link left.
assert.ok(!navPages.includes('about') && !/nav-about|pane-about/.test(html));
assert.ok(!/aboutPage|function maker|const KEN\b|show\('about'/.test(js), 'no About render code');
for (const f of ['../../src/sidekick.mjs', '../../../apps/desktop/src-tauri/src/main.rs', '../../../apps/desktop/ui/overlay/host.js', '../../../apps/desktop/ui/onboarding/onboarding.js']) {
  assert.ok(!/openPanel\('about'\)|tab: 'about'|"about"\)|page=about/.test(read(f)), `${f} opens no About page`);
}
// Its help links moved to General, and the manual says so.
assert.match(js, /group\('Help', null, null,[^]*Save diagnostics/);
assert.match(js, /group\('Help', null, null,[^]*Test clicking and typing/, 'the practice test'); assert.match(js, /className: 'practice', role: 'status'/);
const { aboutJarvis } = await import('../../src/core/about.mjs');
const man = aboutJarvis({ name: 'R', looks: ['A', 'B'], mac: true, linux: false, snap: true, pointer: true, voice: true, hotkeys: true, wake: true });
assert.ok(!/and About \(|in About/.test(man), 'the manual has no About page');
assert.match(man, /Second brain \(/);
assert.match(man, /Test Clicking and Typing/, 'the manual knows the practice test');
assert.match(man, /What I can do/); assert.ok(!/Settings button|Back returns/.test(man), 'the manual describes the one window');
assert.ok(navPages.includes('phone') && /function phonePage\(\)/.test(js), 'the Phone page');
assert.match(man, /Phone \(Phone remote, off until/, 'and the manual knows it');
assert.match(js, /act\(`phone:\$\{p\.enabled \? 'off' : 'on'\}`\)/, 'its switch sends phone:on / phone:off');
assert.match(js, /armed\('Remove', 'Confirm', `phone:remove:\$\{d\.id\}`/, 'Remove asks to confirm');

// A request for a page that's gone (an old 'about') falls back to Home instead of throwing: run show()'s guard.
const guard = js.match(/if \(!PANES\[name\]\) name = [^;]+;/)[0];
const show = vm.runInNewContext(`(name) => { ${guard} return name; }`, { PANES: Object.fromEntries(PANES.map((k) => [k, 1])) });
assert.equal(show('about'), 'home');
assert.equal(show('settings'), 'model');
assert.equal(show('secondbrain'), 'secondbrain');

// Out of credit or usage: shown on top of every tab of the AI models page, in the header and in the list of pages.
assert.equal((js.match(/return \[\.\.\.\(notice \? \[notice\] : \[\]\), head, tabPanel\(/g) ?? []).length, 2);
assert.match(js, /mark\('model', s\.state === 'off' \? 'not signed in' : state\.outages\?\.length \?/);
assert.match(js, /role: 'status' \}, \.\.\.state\.outages\.map/, 'read out by a screen reader');
assert.ok(!/\bel\('[a-z0-9]+', null\b/.test(js), 'el() needs an object for its settings: null stops the whole page');

// ChatGPT, as OpenAI asks apps to show it (developers.openai.com/siwc/ui-ux-guidelines): its own words on the button, a
// message after the first sign-in only, and the way to the plan's usage page.
assert.match(js, /p\.id === 'openai' \? 'Continue with ChatGPT' : 'Sign in'/);
assert.match(html, /<dialog[^>]*id="plan-note"[^]*You’re using your ChatGPT plan[^]*Manage usage[^]*Got it/); assert.match(js, /act\('plan_ok'\)/); assert.match(js, /Manage usage/);
const agent = read('../../src/sidekick.mjs');
assert.match(agent, /if \(provider === 'openai' && !config\.chatgptWelcome\)/, 'the first time only');
assert.match(agent, /id === 'plan_ok'/); assert.match(agent, /id === 'usage:openai'\) openUrl\(CHATGPT_USAGE\)/);
assert.match(agent, /if \(!onboarding && panelOpen\) openPanel\(/, 'back in front once the browser is done');
console.log('panel pages tests: passed');

// Calls and the chat share what was said: a switch that says what crosses over, and the summaries where they can be read and forgotten.
assert.match(js, /toggle\('Calls and chats share what we said', '[^']+', state\.shareTalk, \(\) => act\('sharetalk'\), 'sharetalk'\)/);
assert.match(js, /group\('From our calls',/); assert.match(js, /armed\('Forget', 'Confirm', 'forgetcalls', 'forgetcalls'/);
// Long summaries in a small window: the page scrolls then, since a page with a list alone never does.
assert.match(js, /classList\.toggle\('paged', !!pane\.querySelector\('\.pagebox'\) && !pane\.querySelector\('\.calls'\)\)/); assert.match(js, /classList\.add\('calls'\)/);
// A task handed over from a call quotes the call, not the last typed request, and follows no model named there.
assert.match(agent, /userWords: \(\) => \(!liveCall\.open \? turnWords : busy \? '' : liveCall\.said\(\)\)/);
assert.match(agent, /const named4turn = liveCall\.open && !busy \? null : turnNamed;/);
