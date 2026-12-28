// The command centre (the panel's first view): what its pickers offer, and that its parts are wired up. Run: npm test
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const read = (p) => fs.readFileSync(new URL(`../../../apps/desktop/${p}`, import.meta.url), 'utf8');
const window = {};
vm.runInNewContext(read('ui/panel/command.js'), { window, setInterval, clearInterval });
const C = window.JarvisCommand;
const plain = (x) => JSON.parse(JSON.stringify(x)); // out of the other context, so deepEqual compares values
const values = (groups) => plain(groups.flatMap((g) => g.items.map((i) => i.value)));

const gemini = { id: 'gemini', label: 'Gemini', on: true, models: [{ id: 'flash', name: 'Gemini Flash' }] };
const claude = { id: 'anthropic', label: 'Anthropic', on: true, models: [{ id: 'haiku', name: 'Claude Haiku' }] };
const xai = { id: 'xai', label: 'xAI', on: false, models: [] };
const base = { model: { provider: 'anthropic', id: 'haiku', name: 'Claude Haiku', providerLabel: 'Anthropic' }, providers: [claude, xai, gemini] };

// Mode: the agent's list as it is, weakest first, and the one in use picked.
const { MODES } = await import('../../src/safety/modes.mjs');
let md = C.modePicker({ mode: 'background', modes: MODES });
assert.equal(md.value, 'mode:background');
assert.deepEqual(values(md.groups), ['mode:guide', 'mode:dry-run', 'mode:background', 'mode:drive']);
assert.equal(C.modePicker({}), null, 'an agent that sends no modes: nothing to pick');
for (const x of MODES) assert.ok(read('ui/panel/panel.js').includes(`id: '${x.id}', label: '${x.label}', short: '${x.short}'`), 'the preview shows the real modes');

// Private mode: every app or one of the open ones; the picked app stays in the list when it isn't open; none where it can't be kept.
const apps = [{ id: 'com.apple.mail', name: 'Mail' }, { id: 'com.apple.Safari', name: 'Safari' }];
let pv = C.privatePicker({ private: { app: null, apps } });
assert.equal(pv.value, 'private:'); assert.deepEqual(values(pv.groups), ['private:', 'private:com.apple.mail', 'private:com.apple.Safari']);
pv = C.privatePicker({ private: { app: apps[1], apps } });
assert.equal(pv.value, 'private:com.apple.Safari'); assert.equal(values(pv.groups).length, 3);
pv = C.privatePicker({ private: { app: apps[1], apps: [apps[0]] } });
assert.ok(values(pv.groups).includes('private:com.apple.Safari')); assert.match(JSON.stringify(plain(pv.groups)), /Safari \(not open\)/);
assert.equal(C.privatePicker({ private: null }), null); assert.equal(C.privatePicker({}), null);
{
  // Only the panel turns it on or off, and what was running with the old setting stops.
  const sk = fs.readFileSync(new URL('../../src/sidekick.mjs', import.meta.url), 'utf8');
  assert.match(sk, /id\.startsWith\('private:'\) && MAC && via === 'panel'/);
  assert.match(sk, /function setPrivate\(app, id\) \{[\s\S]{0,400}instant\.stop\(\); stopHands\(\); stopCommands\(\); controller\?\.abort\(\); asks\.cancelAll\(\);[\s\S]{0,300}agents\.setPrivate\(privateApp\(\)\);\n {2}voiceConfig\(\);/);
  assert.ok(!/setPrivate/.test(fs.readFileSync(new URL('../../src/core/tools.mjs', import.meta.url), 'utf8')), 'no tool can');
}

// Model: Gemini first and marked, then what's connected, then a way to add more. The pick stays what it was.
let m = C.modelPicker(base);
assert.equal(m.value, 'model:anthropic:haiku', 'the model in use stays picked');
assert.match(m.groups[0].label, /Gemini.*recommended.*free/i);
assert.deepEqual(values(m.groups), ['model:gemini:flash', 'model:anthropic:haiku', 'add:ai'], 'nothing that is not connected');
m = C.modelPicker({ ...base, providers: [claude, { ...gemini, on: false, models: [] }] });
assert.deepEqual(values(m.groups), ['add:gemini', 'model:anthropic:haiku', 'add:ai'], 'no Gemini key: the way to a free one is first');
m = C.modelPicker({ ...base, providers: [gemini] });
assert.ok(values(m.groups).includes('model:anthropic:haiku'), "a model whose service is away right now still shows as the one in use");
m = C.modelPicker({ ...base, chosen: { provider: 'gemini', id: 'flash', name: 'Gemini Flash' } });
assert.equal(m.value, 'model:gemini:flash', 'a job running on another model: the picker keeps showing the one that was chosen');
m = C.modelPicker({ model: null, providers: [{ ...gemini, on: false, models: [] }] });
assert.equal(m.value, '', 'nothing connected: nothing picked');

// Output: text, then only the voices that can speak now.
const out = { ...base, voiceMode: 'classic', replies: 'voice', tts: 'gemini', geminiKey: true, fishKey: false, geminiVoice: 'Kore', geminiVoices: [{ id: 'Kore', style: 'Firm' }, { id: 'Puck', style: 'Upbeat' }], studio: null };
let o = C.outputPicker(out);
assert.equal(o.value, 'output:gemini:Kore');
assert.deepEqual(values(o.groups), ['output:text', 'output:gemini:Kore', 'output:gemini:Puck', 'output:voicestudio', 'add:voice']);
assert.equal(C.outputPicker({ ...out, replies: 'text' }).value, 'output:text');
o = C.outputPicker({ ...out, tts: 'fish', fishKey: true, geminiKey: false });
assert.equal(o.value, 'output:fish');
assert.deepEqual(values(o.groups), ['output:text', 'output:fish', 'output:voicestudio', 'add:voice']);
o = C.outputPicker({ ...out, tts: 'voicestudio', studio: { ok: true, voices: [{ id: 'a1', name: 'Ben' }], voice: 'a1' } });
assert.equal(o.value, 'output:voicestudio:a1');
o = C.outputPicker({ ...out, voiceMode: 'live', liveVoice: 'Puck' });
assert.equal(o.value, 'output:live:Puck');
assert.deepEqual(values(o.groups), ['output:live:Kore', 'output:live:Puck'], 'a Live call only speaks in its own voices');

// Who a Live call is with: the ones with a key, and the way to a key for the other. Claude and ChatGPT plans can't make calls.
{
  let c = C.callPicker({ geminiKey: true, openaiKey: false, liveProvider: 'gemini' });
  assert.equal(c.value, 'liveprovider:gemini'); assert.deepEqual(values(c.groups), ['liveprovider:gemini', 'add:openai']);
  c = C.callPicker({ geminiKey: false, openaiKey: true, liveProvider: 'openai' });
  assert.equal(c.value, 'liveprovider:openai'); assert.deepEqual(values(c.groups), ['add:gemini', 'liveprovider:openai']);
  c = C.callPicker({ geminiKey: false, openaiKey: false, liveProvider: 'gemini' });
  assert.equal(c.value, 'liveprovider:gemini', 'the one in use stays picked without its key'); assert.match(JSON.stringify(plain(c.groups)), /Gemini \(needs a key\)/);
}

// Classic or Live, in words: what each is, and whether it can start now.
{
  const w = (s) => plain(C.talkWays({ voice: { on: true, keys: '⌃⌥' }, liveProvider: 'gemini', ...s }));
  let [classic, live] = w({ geminiKey: false, openaiKey: false });
  assert.deepEqual([classic.id, live.id], ['classic', 'live']);
  assert.match(classic.text, /Hold ⌃⌥/); assert.match(classic.with, /Claude, ChatGPT, Gemini/);
  assert.match(live.with, /Gemini key \(free\) or an OpenAI key/); assert.match(live.with, /Claude or ChatGPT plan can't/); assert.equal(live.ready, false);
  [, live] = w({ geminiKey: true }); assert.equal(live.ready, true); assert.match(live.with, /your Gemini key/);
  [, live] = w({ openaiKey: true, liveProvider: 'openai' }); assert.match(live.with, /your OpenAI key/); assert.equal(live.ready, true);
  [classic] = w({ voice: null }); assert.match(classic.text, /Type/, 'no microphone here');
}

// What each AI does, in the same words on Home and on the AI models page.
{
  const j = (s) => plain(C.jobWords({ model: { id: 'x' }, voiceMode: 'classic', replies: 'voice', tts: 'gemini', geminiKey: true, ...s }));
  assert.match(j().main, /all you say or type.*tasks/); assert.match(j().voice, /Only reads my answers aloud.*Gemini key/);
  const live = { voiceMode: 'live', liveProvider: 'gemini' };
  assert.match(j(live).main, /longer tasks.*what you type/); assert.match(j(live).call, /Talks with you.*quick things/); assert.match(j(live).voice, /Gemini sounds/);
  assert.match(j({ ...live, whoDoes: { tasks: true, worker: 'Claude Sonnet 5' } }).main, /Answers what you type\. Longer tasks go to Claude Sonnet 5/);
  assert.equal(j({ ...live, whoDoes: { tasks: false, worker: '' } }).main, 'Answers what you type.');
  assert.match(j({ ...live, geminiKey: false }).call, /can't start without a key/); assert.match(j({ model: null }).main, /free tier/);
}

// On a ChatGPT plan or not: signed in, and an OpenAI model answers.
{
  const oa = (signedIn, provider = 'openai') => C.onChatgptPlan({ model: { provider, id: 'x' }, providers: [{ id: 'openai', on: true, signedIn }] });
  assert.equal(oa(true), true); assert.equal(oa(false), false, 'an API key is not the plan'); assert.equal(oa(true, 'anthropic'), false);
  assert.equal(C.onChatgptPlan({ model: null }), false);
}
// OpenAI and the Mac's own voice: offered when they can speak, and a Live call can be with either service that has a key.
const more = { ...out, openaiKey: true, openaiVoice: 'cedar', openaiVoices: [{ id: 'cedar', name: 'Cedar' }], macKey: true, macVoice: 'Daniel', macVoices: [{ id: 'Daniel', name: 'Daniel · British English' }] };
assert.deepEqual(values(C.outputPicker(more).groups), ['output:text', 'output:gemini:Kore', 'output:gemini:Puck', 'output:openai:cedar', 'output:mac:Daniel', 'output:voicestudio', 'add:voice']);
assert.equal(C.outputPicker({ ...more, tts: 'mac' }).value, 'output:mac:Daniel'); assert.equal(C.outputPicker({ ...more, tts: 'openai' }).value, 'output:openai:cedar');
o = C.outputPicker({ ...more, voiceMode: 'live', liveVoice: 'Kore', liveProvider: 'openai' });
assert.equal(o.value, 'output:live-openai:cedar'); assert.deepEqual(values(o.groups), ['output:live-openai:cedar'], 'only the voices of the service the call is with');
o = C.outputPicker({ ...more, geminiKey: false, voiceMode: 'live', liveVoice: 'Kore', liveProvider: 'openai' });
assert.deepEqual(values(o.groups), ['output:live-openai:cedar'], 'only an OpenAI key: only its voices');

// Every value the picker offers is one the agent understands.
const { parseOutput } = await import('../../src/voice/output.mjs');
for (const st of [out, more, { ...more, voiceMode: 'live', liveVoice: 'Kore', liveProvider: 'openai' }, { ...out, fishKey: true }, { ...out, voiceMode: 'live', liveVoice: 'Kore' }, { ...out, tts: 'voicestudio', studio: { ok: true, voices: [{ id: 'a1', name: 'Ben' }], voice: null } }])
  for (const v of values(C.outputPicker(st).groups)) if (!v.startsWith('add:')) assert.ok(parseOutput(v), v);

// Microphone: automatic, the ones there are, off; a picked one that's unplugged keeps its place.
const mic = { voiceMode: 'classic', voice: { on: true, mic: '', micAuto: 'MacBook Mic', mics: [{ id: 'b', name: 'MacBook Mic' }] } };
let v = C.micPicker(mic);
assert.equal(v.value, 'mic:');
assert.match(v.groups[0].items[0].label, /Automatic.*MacBook Mic/);
assert.deepEqual(values(v.groups), ['mic:', 'mic:b', 'off']);
assert.equal(C.micPicker({ ...mic, voice: { ...mic.voice, on: false } }).value, 'off');
v = C.micPicker({ ...mic, voice: { ...mic.voice, mic: 'usb' } });
assert.equal(v.value, 'mic:usb'); assert.ok(values(v.groups).includes('mic:usb'));
assert.ok(!values(C.micPicker({ ...mic, voiceMode: 'live' }).groups).includes('off'), 'Live always needs a mic');
assert.equal(C.micPicker({ voice: null }), null, 'no voice input on this computer');
assert.deepEqual(plain(C.micActs('off', true)), ['voice'], 'off switches voice control off');
assert.deepEqual(plain(C.micActs('mic:b', true)), ['mic:b']);
assert.deepEqual(plain(C.micActs('mic:b', false)), ['mic:b', 'voice'], 'picking a mic while it is off switches it on');

// Now: working (with Stop), needing an AI, or the last thing done.
assert.deepEqual(plain(C.nowLine({ busy: true, busySince: 1000, status: { state: 'busy', text: 'Opening Safari' } }, 5000)), { text: 'Opening Safari', time: '0:04', stop: true });
assert.equal(C.nowLine({ busy: true, busySince: 0, status: { text: 'x' } }, 125000).time, '2:05');
assert.deepEqual(plain(C.nowLine({ busy: false, status: { state: 'ready' }, recent: [{ text: 'Opened Safari' }] }, 0)), { text: 'Last: Opened Safari', time: '', stop: false });
assert.equal(C.nowLine({ busy: false, status: { state: 'ready' }, recent: [] }, 0).text, 'Nothing running');

// The view itself, in a small DOM: what each control does.
const { parseHTML } = await import('linkedom');
const { document: doc, window: dw } = parseHTML('<main id="command"></main>');
const el = (tag, props = {}, ...kids) => {
  const n = doc.createElement(tag);
  for (const [k, x] of Object.entries(props)) if (k === 'on') for (const [ev, f] of Object.entries(x)) n.addEventListener(ev, f); else if (k.startsWith('aria-') || k === 'role') n.setAttribute(k, String(x)); else n[k] = x;
  n.append(...kids.flat().filter(Boolean)); return n;
};
// linkedom can't set a select's value; browsers can.
Object.defineProperty(Object.getPrototypeOf(doc.createElement('select')), 'value', { configurable: true, get() { return this.picked ?? ''; }, set(x) { this.picked = x; } });
const did = [];
let sends = true;
const tick = () => new Promise((r) => setTimeout(r, 0));
const view = C.create({ root: doc.querySelector('#command'), el, act: (id) => did.push(id), ask: async (t) => { did.push(`ask ${t}`); return sends; }, openSettings: (...a) => did.push(`settings ${a.join(' ')}`) });
const $ = (q) => doc.querySelector(q), last = () => did.splice(0);
const click = (q) => $(q).dispatchEvent(new dw.Event('click')), submit = () => $('form').dispatchEvent(new dw.Event('submit', { cancelable: true }));
const full = { ...out, ...mic, mode: 'background', modes: MODES, voice: { ...mic.voice, keys: '⌃⌥' }, busy: false, canNew: true, status: { state: 'ready', text: 'Ready' }, recent: [] };
view.update(full);
submit(); assert.deepEqual(last(), [], 'nothing typed: nothing sent');
sends = false; $('#command-ask').value = 'keep me'; submit(); await tick(); last();
assert.equal($('#command-ask').value, 'keep me', "it didn't send: the words are still there");
sends = true; $('#command-ask').value = '  hello '; submit(); await tick();
assert.deepEqual(last(), ['ask hello']); assert.equal($('#command-ask').value, '', 'and the field is clear for the next one');
click('.cmd-mic'); assert.deepEqual(last(), ['talk']);
assert.equal($('#cmd-talk').getAttribute('role'), 'radiogroup'); assert.ok($('#cmd-talk').getAttribute('aria-labelledby'));
assert.equal($('#talk-classic').getAttribute('aria-checked'), 'true'); assert.equal($('#talk-live').getAttribute('tabindex') ?? String($('#talk-live').tabIndex), '-1', 'one stop for the Tab key');
assert.equal($('#cmd-model').closest('.cmd-row').hidden, false); assert.equal($('#cmd-call').closest('.cmd-row').hidden, true);
click('#talk-classic'); assert.deepEqual(last(), [], 'the one in use: nothing to do');
click('#talk-live'); assert.deepEqual(last(), ['voicemode_live']);
view.update({ ...full, geminiKey: false }); click('#talk-live');
assert.deepEqual(last(), ['settings model gemini'], 'no key for a call yet: the way to a free one, and nothing switched');
view.update({ ...full, geminiKey: false, openaiKey: true, liveProvider: 'gemini' }); click('#talk-live');
assert.deepEqual(last(), ['liveprovider:openai', 'voicemode_live'], 'the call goes to the service there is a key for');
view.update({ ...full, model: { provider: 'openai', id: 'g', name: 'GPT' }, providers: [{ id: 'openai', label: 'OpenAI', on: true, signedIn: true, models: [{ id: 'g', name: 'GPT' }] }] });
assert.match($('#cmd-model-hint').textContent, /Using ChatGPT plan/); assert.equal($('#cmd-usage').hidden, false);
click('#cmd-usage'); assert.deepEqual(last(), ['usage:openai']);
view.update({ ...full, os: 'win' }); assert.match($('.cmd-try').textContent, /Open Notepad/); assert.ok(!/Safari/.test($('.cmd-try').textContent), 'Windows has no Safari');
view.update(full); assert.equal($('#cmd-usage').hidden, true);
click('.cmd-now button'); assert.deepEqual(last(), ['new']);
view.update({ ...full, busy: true, busySince: Date.now(), status: { state: 'busy', text: 'Opening Safari' } });
click('.cmd-now button'); assert.deepEqual(last(), ['stop'], 'while it works, the same button stops it');
view.stop();
view.update({ ...full, listening: 'mic' }); view.voice({ type: 'level', v: 0.6 }); view.voice({ type: 'partial', text: 'open saf' });
assert.ok($('form').classList.contains('listening')); assert.equal($('#command-ask').placeholder, 'open saf');
assert.equal(doc.querySelectorAll('.cmd-meter .on').length, 3);
assert.equal($('.cmd-mic').getAttribute('aria-pressed'), 'true');
view.update(full);
assert.equal(doc.querySelectorAll('.cmd-meter .on').length, 0, 'the meter goes dark'); assert.match($('#command-ask').placeholder, /hold ⌃⌥ to talk/);
const pick = (id, x) => { $(id).value = x; $(id).dispatchEvent(new dw.Event('change')); };
pick('#cmd-mode', 'mode:drive'); assert.deepEqual(last(), ['mode:drive']);
assert.match($('#cmd-mode-hint').textContent, /without moving your pointer/, 'what the mode in use means');
pick('#cmd-mic', 'off'); assert.deepEqual(last(), ['voice']);
pick('#cmd-model', 'model:gemini:flash'); assert.deepEqual(last(), ['model:gemini:flash']);
pick('#cmd-output', 'add:voice'); assert.deepEqual(last(), ['settings speaking']);
assert.equal($('#cmd-output').value, 'output:gemini:Kore', 'opening Settings changes no pick');
view.update({ ...full, voiceMode: 'live', listening: 'call' });
assert.equal($('.cmd-mic').getAttribute('aria-label'), 'End the call'); assert.match($('.cmd-doing').textContent, /call/i, 'a Live call shows as one');
assert.equal($('#talk-live').getAttribute('aria-checked'), 'true');
// The main AI stays in sight in a call: hiding it made the owner ask which AI does what.
assert.equal($('#cmd-model').closest('.cmd-row').hidden, false); assert.match($('#cmd-model-hint').textContent, /longer tasks.*what you type/); assert.match($('#cmd-call-hint').textContent, /Talks with you.*quick things/);
assert.equal($('#cmd-call').closest('.cmd-row').hidden, false); assert.equal($('#cmd-typed').hidden, true); assert.equal($('#cmd-line').textContent, '', 'nothing to say from an agent that sends none');
view.update({ ...full, voiceMode: 'live', whoDoes: { line: 'Gemini and Claude share the work.', tasks: true, worker: '' } });
assert.equal($('#cmd-line').textContent, 'Gemini and Claude share the work.'); assert.equal($('#cmd-typed').hidden, true);
assert.deepEqual([...doc.querySelectorAll('#cmd-who .cmd-row:not([hidden]) .cmd-name > span:first-child')].map((n) => n.textContent), ['Live call AI', 'Main AI', 'Voice'], 'every job has one name');
pick('#cmd-call', 'add:openai'); assert.deepEqual(last(), ['settings model openai']);
// Live picked, but no key for calls: Classic is what works, so that is what shows, with what would add Live.
view.update({ ...full, voiceMode: 'live', liveNeedsKey: true, geminiKey: false });
assert.equal($('#talk-classic').getAttribute('aria-checked'), 'true'); assert.equal($('#cmd-model').closest('.cmd-row').hidden, false); assert.equal($('.cmd-mic').getAttribute('aria-label'), 'Talk');
assert.match($('#cmd-typed').textContent, /Classic for now.*free Gemini key adds/); assert.equal($('#cmd-typed').hidden, false);
last(); click('#talk-live'); assert.deepEqual(last(), ['settings model gemini']);
view.update({ ...full, model: null, geminiKey: false });
submit(); click('#talk-live');
assert.deepEqual(last(), ['settings model gemini', 'settings model gemini'], 'no AI yet: both lead to the Gemini key');

// Words to try: they go in the field to be read and changed, never sent by themselves.
view.update(full); last();
view.fill("What's the weather today?");
assert.equal($('#command-ask').value, "What's the weather today?"); assert.equal($('.cmd-go').disabled, false); assert.deepEqual(last(), []);
$('#command-ask').value = '';
const say = doc.querySelectorAll('.cmd-try button'); assert.ok(say.length >= 3);
say[0].dispatchEvent(new dw.Event('click')); assert.ok($('#command-ask').value.length > 5); assert.deepEqual(last(), []);
click('#cmd-more'); assert.deepEqual(last(), ['settings features'], 'and the way to everything I can do');
view.update({ ...full, model: null }); assert.equal($('.cmd-try').hidden, true, 'nothing to try before an AI is connected');

// Wiring: its files load, the two views and their buttons are there, and every control has a name.
const html = read('ui/panel/index.html'), panel = read('ui/panel/panel.js'), rust = read('src-tauri/src/main.rs');
assert.ok(html.indexOf('command.js') > 0 && html.indexOf('command.js') < html.indexOf('src="panel.js"'), 'before panel.js');
assert.match(html, /href="command\.css"/);
for (const id of ['command', 'close-panel']) assert.ok(html.includes(`id="${id}"`), id);
assert.match(html, /id="close-panel"[^>]*aria-label="Close"/);
// One window: the command centre is its Home page, so there's no second view, no way back from it and no second size.
assert.ok(html.indexOf('id="pane-home"') < html.indexOf('id="command"') && html.indexOf('id="command"') < html.indexOf('id="pane-features"'), 'Home holds the command centre');
assert.ok(!/id="(open-settings|back|head-quit)"/.test(html), 'one button in the header closes it: Quit is on the General page');
assert.doesNotMatch(html.match(/<header[^]*?<\/header>/)[0], />\s*(Quit|Close)\s*</);
assert.match(panel, /armed\('Quit', 'Confirm', 'quit', 'quit', 'Quit Jarvis'\)/, 'and still asks first');
assert.ok(!/panel_view|resize_panel|COMMAND_SIZE|SETTINGS_SIZE/.test(rust + panel), 'one size, whatever page is open');
assert.equal((rust.match(/PANEL_SIZE: \(f64, f64\)/g) ?? []).length, 1);
assert.doesNotMatch(read('src-tauri/src/voice.rs').match(/matches!\(kind, Some\(([^)]*)\)/)[1], /state/, 'listening or not comes from the agent, so a hidden panel never misses it');
for (const c of ['panel_ask']) assert.match(rust, new RegExp(`generate_handler!\\[[^\\]]*\\b${c}\\b`), `${c} is a command`);
const side = fs.readFileSync(new URL('../../src/sidekick.mjs', import.meta.url), 'utf8');
assert.match(side, /m\.type === 'panel_ask'/); assert.match(side, /id\.startsWith\('output:'\)/); assert.match(side, /id === 'talk'/);
// A key page opens only for a service on the list, never a link from the page itself.
assert.match(side, /id\.startsWith\('keypage:'\) && Object\.hasOwn\(KEY_LINKS, id\.slice\(8\)\)/);

// It closes with the X (or Esc, or the icon), not with a click somewhere else.
assert.doesNotMatch(rust, /Focused\(false\)|PANEL_BLURRED|"blur"/, 'losing the keyboard never closes it');
assert.match(rust, /Focused\(true\)[^]{0,200}panel_front\(/, 'a click on it brings it to the front again');
// But it's never in the way: behind a page I open, and gone before Jarvis moves the real pointer.
assert.match(rust, /Some\("panel_low"\) => panel_low\(app\)/); assert.match(rust, /Some\("panel_aside"\) => panel_aside\(app\)/);
assert.match(rust, /async fn pick_folder[^]{0,500}panel_low\(&app\);[^]{0,300}panel_front\(&app\)/, "the folder dialog isn't under it");
assert.match(side, /function openUrl\(url\) \{\n[^\n]*\n? *if \(panelOpen\) send\(\{ type: 'panel_low' \}\);/);
assert.match(side, /if \(takesPointer\(msg, config\.mode\) && panelOpen\) send\(\{ type: 'panel_aside' \}\);/);
{
  const { takesPointer } = await import('../../src/core/panelaside.mjs');
  assert.equal(takesPointer({ kind: 'hands', on: true }, 'drive'), true);
  assert.equal(takesPointer({ kind: 'hands', on: true }, 'background'), false, 'working without the pointer leaves it open');
  assert.equal(takesPointer({ kind: 'hands', borrow: true }, 'background'), true, 'they said yes to the pointer');
  assert.equal(takesPointer({ kind: 'hands', on: false }, 'drive'), false); assert.equal(takesPointer({ kind: 'say', on: true }, 'drive'), false);
}
console.log('command panel tests: passed');
