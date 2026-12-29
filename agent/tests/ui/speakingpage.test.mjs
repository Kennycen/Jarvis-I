// The Speaking page as people read it: the real panel/index.html and panel.js in a linkedom DOM, in the browser preview.
// It follows situations (in a call, when you type), says what each choice means without hovering, and there is only ever one
// voice to pick. Run: npm test -- speakingpage
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import { parseHTML } from 'linkedom';

const ROOT = new URL('../../../apps/desktop/ui/panel/', import.meta.url);
const tick = (ms = 0) => new Promise((r) => setTimeout(r, ms));
const html = fs.readFileSync(new URL('index.html', ROOT), 'utf8').replace(/<script[\s\S]*?<\/script>/g, '');
const w = parseHTML(html);
const noop = new Proxy(function () {}, { get: (t, k) => (k === Symbol.toPrimitive ? () => 0 : k === 'then' ? undefined : noop), apply: () => noop, construct: () => noop });
const sent = [];
const capture = (...a) => { const s = a.map(String).join(' '); const m = s.match(/^\[preview\] would send (.*)$/); if (m) sent.push(JSON.parse(m[1])); };
const page = {
  matchMedia: () => ({ matches: true, addEventListener() {} }), innerWidth: 800, innerHeight: 600, devicePixelRatio: 1, Jarvis: noop,
  requestAnimationFrame: () => 0, cancelAnimationFrame() {}, performance, Date, Math, JSON, Promise, Map, Set, setTimeout, clearTimeout, setInterval, clearInterval, URLSearchParams,
  location: { search: '?tab=speaking' }, navigator: { platform: 'MacIntel', userAgent: 'Macintosh' },
  console: { log: capture, info() {}, warn() {}, error() {}, debug() {} },
  fetch: () => Promise.resolve({ json: () => ({ updates: [] }) }), CSS: { escape: (s) => String(s).replace(/["\\]/g, '\\$&') },
  getComputedStyle: () => ({ rowGap: '0', getPropertyValue: () => '' }),
  document: w.document,
};
for (const k of ['Event', 'CustomEvent', 'KeyboardEvent', 'MouseEvent', 'Node', 'HTMLElement']) if (k in w.window) page[k] = w.window[k];
page.window = page; page.self = page;
page.addEventListener = () => {}; page.removeEventListener = () => {};
w.window.HTMLCanvasElement.prototype.getContext = () => noop;
w.window.HTMLElement.prototype.focus = function () {};
w.window.HTMLElement.prototype.getClientRects = () => [];
w.window.HTMLElement.prototype.getBoundingClientRect = () => ({ top: 0, left: 0, width: 10, height: 10, right: 10, bottom: 10 });
w.window.HTMLElement.prototype.animate = () => ({ finished: Promise.resolve(), cancel() {} });
vm.createContext(page);
for (const f of ['command.js', 'room.js', 'tour.js', 'panel.js']) vm.runInContext(fs.readFileSync(new URL(f, ROOT), 'utf8'), page); // in index.html's order
await tick(30);
const base = { geminiKey: true, geminiVoices: [{ id: 'Kore', style: 'Firm' }, { id: 'Puck', style: 'Upbeat' }], geminiVoice: 'Kore', liveVoice: 'Kore', liveProvider: 'gemini', liveModel: 'gemini-3.8-live', liveDuplex: false,
  liveModels: [{ id: 'gemini-3.8-live', name: 'Gemini 3.8 Live' }, { id: 'gemini-live-1', name: 'Gemini Live 1', trial: true }], geminiModel: 'gemini-3.8-flash-lite-tts',
  geminiModels: [{ id: 'gemini-3.8-flash-lite-tts', name: 'Gemini 3.8 Flash-Lite', per10s: 0.0015 }, { id: 'gemini-3.8-flash-tts', name: 'Gemini 3.8 Flash', per10s: 0.00225 }],
  openaiKey: false, fishKey: false, macKey: true, macVoice: 'Daniel', macVoices: [{ id: 'Daniel', name: 'Daniel' }, { id: 'Samantha', name: 'Samantha' }], studio: null, tts: 'gemini', replies: 'voice', voiceSame: true, voiceMode: 'live' };
let sample; { const real = page.__panel; page.__panel = (m) => { if (m.state) sample ??= m.state; return real(m); }; }
page.__panel({ kind: 'state', state: { ...(await new Promise((r) => { const old = page.__panel; page.__panel = (m) => { if (m.state) r(m.state); return old(m); }; w.document.querySelector('[data-k^="voicemode:live"]').dispatchEvent(new page.Event('click')); })), ...base } });
const $ = (q) => w.document.querySelector(q), $$ = (q) => [...w.document.querySelectorAll(q)];
// From here on only the states of this test: the preview answers a click with its own a moment later.
const panel = page.__panel; page.__panel = () => {};
const show = async (o) => { panel({ kind: 'state', state: { ...sample, ...base, ...o } }); await tick(20); };
const click = async (q) => { assert.ok($(q), q); $(q).dispatchEvent(new page.Event('click')); await tick(10); };
const text = () => $$('.group').map((g) => g.textContent).join('\n'), heads = () => $$('.group h2').map((h) => h.textContent);
const values = (k) => [...$(`select[data-k="${k}"]`).querySelectorAll('option')].map((o) => o.value);
const acts = () => sent.filter((m) => m.type === 'panel_act' || m.id).map((m) => m.id);

const voicePicks = () => $$('#pane-speaking select').length;
{ // In Live: one voice, for the call and for what they type. Typing only has a switch: read aloud, or not.
  await show({});
  assert.deepEqual(heads(), ['How we talk', 'Live call']);
  assert.match(text(), /always answer out loud/); assert.match(text(), /Hands-free/);
  for (const old of [/Read out by/i, /Spoken replies/i, /Steadier/i, /\bUsual\b/, /Flash Lite/, /Live voice model/i, /Same as in calls/]) assert.doesNotMatch(text(), old);
  assert.equal(voicePicks(), 1); assert.equal($('select[data-k="callvoice"]').value, 'output:live:Kore'); assert.equal($('[data-k="more-voice"]'), null);
  assert.equal($('[data-k="aloud"]').getAttribute('aria-checked'), 'true'); assert.match(text(), /When you type.*same voice/s);
  await click('[data-k="aloud"]'); assert.equal(acts().at(-1), 'replies:text');
  // Switched on, it is the call's voice, whatever read aloud before.
  await show({ replies: 'text', tts: 'mac', voiceSame: false }); assert.equal($('[data-k="aloud"]').getAttribute('aria-checked'), 'false'); assert.equal($('[data-k="onevoice"]'), null);
  await click('[data-k="aloud"]'); assert.equal(acts().at(-1), 'output:same'); assert.equal(voicePicks(), 1);
}
{ // Somebody who has two voices from before keeps them, sees that, and one press makes it one.
  await show({ voiceSame: false, tts: 'mac' }); assert.equal(voicePicks(), 1); assert.match(text(), /My answers are still read aloud by the Mac voice/); assert.doesNotMatch(text(), /same voice/);
  await click('[data-k="onevoice"]'); assert.equal(acts().at(-1), 'output:same');
  await show({ voiceSame: false, geminiVoice: 'Puck' }); assert.match(text(), /still read aloud by Puck/);
}
{ // With OpenAI: its voices, and nothing more to pick.
  await show({ liveProvider: 'openai', tts: 'openai', openaiKey: true, openaiVoice: 'cedar', openaiVoices: [{ id: 'cedar', name: 'Cedar' }, { id: 'marin', name: 'Marin' }] });
  assert.equal(voicePicks(), 1); assert.deepEqual(values('callvoice'), ['output:live-openai:cedar', 'output:live-openai:marin']); assert.equal($('[data-k="more-call"]'), null);
  await show({});
}
{ // The Gemini models by their real names, with what they are for in sight, once asked for.
  assert.equal($('[data-k="livemodel:gemini-live-1"]'), null, 'not at first');
  await click('[data-k="more-call"]');
  assert.equal($('[data-k="more-call"]').getAttribute('aria-expanded'), 'true');
  const one = $('[data-k="livemodel:gemini-live-1"]'), usual = $('[data-k="livemodel:gemini-3.8-live"]');
  assert.match(usual.textContent, /Gemini 3\.8 Live.*Recommended.*Tried the most/s); assert.match(one.textContent, /Gemini Live 1.*New.*tried less.*about 20 requests a day/s); assert.doesNotMatch(one.textContent, /longer tasks/, 'those go to the main AI');
  assert.equal(usual.getAttribute('aria-checked'), 'true'); assert.equal(one.dataset.tip, undefined, 'nothing hides in a tooltip');
  await click('[data-k="more-call"]'); assert.equal($('[data-k="livemodel:gemini-live-1"]'), null);
}
{ // What that Gemini is for, and who gets the longer tasks: their main AI by name, the one picked for tasks, or nobody else.
  const line = async (o) => { await show(o); if (!$('[data-k="livemodel:gemini-3.8-live"]')) await click('[data-k="more-call"]'); return text(); };
  const claude = { id: 'claude-sonnet-5-5', name: 'Claude Sonnet 5.5', provider: 'anthropic' }, does = (o) => ({ model: claude, whoDoes: { line: '', tasks: true, worker: '', ...o } });
  assert.match(await line(does({})), /Which Gemini you talk to.*It listens, thinks and talks with you in a call\. Longer tasks go to your main AI, Claude Sonnet 5\.5\..*Not sure\? Keep the recommended one/s);
  assert.match(await line({ ...does({}), model: { id: 'x', name: 'Borrowed' }, chosen: claude }), /your main AI, Claude Sonnet 5\.5/, 'not the model a job is borrowing');
  assert.match(await line(does({ worker: 'GPT-6.2 Sol' })), /Longer tasks go to GPT-6\.2 Sol\./);
  assert.match(await line(does({ tasks: false })), /It does the longer tasks too\./); assert.doesNotMatch(text(), /go to/);
}
{ // Classic: quality instead of Flash and Flash Lite, with the price and the model.
  await show({ voiceMode: 'classic' });
  await click('[data-k="more-voice"]');
  assert.match($('[data-k="geminimodel:gemini-3.8-flash-lite-tts"]').textContent, /Standard.*\$0\.18 per 100 short replies.*Gemini 3\.8 Flash-Lite/s);
  assert.match($('[data-k="geminimodel:gemini-3.8-flash-tts"]').textContent, /Best.*\$0\.27 per 100 short replies.*Gemini 3\.8 Flash/s);
  for (const s of ['openai', 'fish']) assert.ok($(`[data-k="addkey:${s}"]`), `a key for ${s} can be added here`);
}
{ // Google's price changes on a day: said before it, and the new one after.
  const at = (from) => show({ voiceMode: 'classic', geminiModels: base.geminiModels.map((m) => ({ ...m, next: { from, per10s: m.per10s * 2 } })) });
  await at('2199-01-01'); assert.match($('[data-k="geminimodel:gemini-3.8-flash-lite-tts"]').textContent, /\$0\.18 per 100 short replies \(\$0\.36 from /);
  await at('2020-01-01'); assert.match($('[data-k="geminimodel:gemini-3.8-flash-lite-tts"]').textContent, /\$0\.36 per 100 short replies, with/); assert.doesNotMatch(text(), /\$0\.18/);
}
{ // Live picked without a key: they talk in Classic for now, and it says so.
  await show({ liveNeedsKey: true, geminiKey: false, tts: 'mac' });
  assert.deepEqual(heads(), ['How we talk', 'Live call', 'When I answer']); assert.equal(voicePicks(), 1, 'the one of Classic'); assert.equal($('[data-k="more-call"]'), null); assert.doesNotMatch($('[data-k="voicemode:live"]').textContent, /Uses your/); await show({ liveProvider: 'openai', liveNeedsKey: true, tts: 'mac' });
  assert.match($('[data-k="voicemode:live"]').textContent, /Needs an OpenAI key/, 'the service they picked, not the other one that has a key'); await show({ liveNeedsKey: true, geminiKey: false, tts: 'mac' });
  assert.match(text(), /need a Gemini API key, so we talk in Classic for now/); assert.ok(!values('answervoice').includes('output:same'));
}
{ // Classic: no call, and other words for the rest.
  await show({ voiceMode: 'classic' });
  assert.deepEqual(heads(), ['How we talk', 'When I answer']); assert.equal(voicePicks(), 1); assert.ok(!values('answervoice').includes('output:same'));
  assert.equal($('select[data-k="answervoice"]').value, 'output:gemini:Kore');
}
{ // Classic, text only: no voice to choose. Reading aloud starts with something that works and costs nothing by surprise.
  await show({ voiceMode: 'classic', replies: 'text' }); assert.equal($('select[data-k="answervoice"]'), null); assert.equal($('[data-k="more-voice"]'), null);
  await click('[data-k="replies:voice"]'); assert.equal(acts().at(-1), 'replies:voice', 'their own voice works: it stays');
  await show({ replies: 'text', tts: 'fish', voiceMode: 'classic', geminiKey: false, openaiKey: true }); await click('[data-k="replies:voice"]'); assert.equal(acts().at(-1), 'output:mac', 'the free one, not the billed key');
}
{ // The way to a key opens the part it is in.
  await show({ voiceMode: 'classic' }); if ($('[data-k="more-voice"]').getAttribute('aria-expanded') === 'true') await click('[data-k="more-voice"]');
  const s = $('select[data-k="answervoice"]'); Object.defineProperty(s, 'value', { value: 'add:voice', writable: true }); s.dispatchEvent(new page.Event('change')); await tick(10);
  assert.equal($('[data-k="more-voice"]').getAttribute('aria-expanded'), 'true');
}
console.log('speaking page tests: passed');
process.exit(0); // the page's own timers would keep it running
