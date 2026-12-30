// Who gets what: the lines are true for every kind of setup, and say so when nothing leaves the computer.
// Run: npm test -- whogets
import assert from 'node:assert/strict';
import { companyOf, whoGets } from '../../src/safety/whogets.mjs';

const base = { model: { provider: 'gemini', id: 'gemini-3-flash' }, computer: 'Mac' };
const line = (o, what) => whoGets({ ...base, ...o }).lines.find((l) => l.id === what);
const text = (o) => whoGets({ ...base, ...o }).text;

// The model: what you ask, and the screen when it looks.
assert.match(line({}, 'screen').text, /Google/);
assert.match(line({ model: { provider: 'anthropic', id: 'claude-opus-5-6' } }, 'screen').text, /Anthropic/);
assert.match(line({ model: { provider: 'openrouter', id: 'google/gemini-3-flash' } }, 'screen').text, /OpenRouter \(which passes them on to whoever runs that model\)/, 'a router: others get it too, and the maker is not always the one');
assert.match(line({ model: { provider: 'openrouter', id: 'openrouter/auto' } }, 'screen').text, /OpenRouter/);
assert.match(line({ model: { provider: 'brand-new', id: 'x' }, labels: { 'brand-new': 'Brand New' } }, 'screen').text, /Brand New/, 'a service nobody listed is named, never left out');
assert.match(line({ model: { provider: 'brand-new', id: 'x' } }, 'screen').text, /brand-new/);
// A model on this computer, and one on another computer.
assert.match(line({ model: { provider: 'local', id: 'x' }, serverOf: () => ({ label: 'Ollama', baseUrl: 'http://127.0.0.1:11434' }) }, 'screen').text, /stay on this Mac/);
for (const u of ['http://localhost:1234/v1', 'http://[::1]:1/v1']) assert.match(line({ model: { provider: 'local', id: 'x' }, serverOf: () => ({ label: 'A', baseUrl: u }) }, 'screen').text, /stay on this Mac/, u);
for (const u of ['http://192.168.1.20:11434', 'https://localhost.example.com', 'http://127.0.0.1.example.com']) assert.match(line({ model: { provider: 'local', id: 'x' }, serverOf: () => ({ label: 'Home', baseUrl: u }) }, 'screen').text, new RegExp(`Home.*${new URL(u).hostname}`), u);
assert.ok(!/stay on/.test(line({ model: { provider: 'local', id: 'x' } }, 'screen').text), 'a local server nobody knows the address of is not called private');
// Ollama's cloud models are listed next to the ones on this computer, but run on Ollama's servers (Freefall's pull request #3031).
for (const id of ['local:ollama/qwen3-vl:235b-cloud', 'local:ollama/gemma4:cloud']) {
  const o = { model: { provider: 'local', id }, serverOf: () => ({ label: 'Ollama', baseUrl: 'http://127.0.0.1:11434/v1' }) };
  assert.match(line(o, 'screen').text, /Ollama Cloud/, id);
  for (const what of ['screen', 'read', 'apps']) assert.doesNotMatch(line(o, what).text, /stay on this Mac/, `${id}: ${what}`);
}
assert.match(line({ model: { provider: 'local', id: 'x:cloud' }, serverOf: () => ({ label: 'Home', baseUrl: 'http://192.168.1.20:11434' }) }, 'screen').text, /Ollama Cloud.*192\.168\.1\.20/, 'both are named');
assert.match(line({ model: { provider: 'local', id: 'cloudy:8b' }, serverOf: () => ({ label: 'Ollama', baseUrl: 'http://127.0.0.1:1' }) }, 'screen').text, /stay on this Mac/);
assert.match(line({ model: null }, 'screen').text, /nowhere/i);
// Other models that heavier jobs, agents or backups use.
assert.match(line({ others: [{ provider: 'openai', id: 'gpt-6' }, { provider: 'gemini', id: 'y' }] }, 'screen').text, /Google.*OpenAI/);
assert.equal(line({ others: [{ provider: 'gemini', id: 'y' }] }, 'screen').text.match(/Google/g).length, 1, 'nobody is named twice');

// Which apps they have and are in goes along with every question, so it's said.
assert.match(line({}, 'apps').text, /the apps you have, .*browser and email app.*Google/);
assert.match(line({ model: { provider: 'local', id: 'x' }, serverOf: () => ({ label: 'Ollama', baseUrl: 'http://127.0.0.1:1' }) }, 'apps').text, /stay on this Mac/);
assert.doesNotMatch(line({ onlyApp: 'Safari' }, 'apps').text, /apps you have/, "Private mode: only its app's page");
assert.equal(line({ model: null }, 'apps'), undefined);
assert.doesNotMatch(line({}, 'apps').text, /last 10 minutes/); assert.match(line({ lately: true }, 'apps').text, /last 10 minutes.*in memory only/);
assert.doesNotMatch(line({ lately: true }, 'apps').text, /Claude Code/);
assert.match(line({ lately: true, model: { provider: 'anthropic', id: 'x' } }, 'apps').text, /Claude Code keeps a copy/, 'its own transcripts are named');

// Visuals: another request, with what to show and nothing else.
assert.match(line({ visuals: { provider: 'openai', id: 'x' } }, 'visuals').text, /any facts it needs go to OpenAI: never your screen/);
assert.match(line({ visuals: { provider: 'local', id: 'x' }, serverOf: () => ({ label: 'Ollama', baseUrl: 'http://127.0.0.1:1' }) }, 'visuals').text, /on this Mac/);
assert.equal(line({ model: null }, 'visuals'), undefined);

// The camera: who gets the pictures, that it's only when asked, and that Jarvis saves none.
assert.equal(line({}, 'camera'), undefined, 'no camera on this computer: no line');
assert.match(line({ camera: false }, 'camera').text, /off/i);
assert.match(line({ camera: true }, 'camera').text, /only when you ask.*Google.*don't save/is);
assert.match(line({ camera: true, model: { provider: 'local', id: 'x' }, serverOf: () => ({ label: 'Ollama', baseUrl: 'http://127.0.0.1:1' }) }, 'camera').text, /stay on this Mac/);
assert.match(line({ camera: true, model: { provider: 'anthropic', id: 'x' } }, 'camera').text, /Claude Code may keep a copy/);
assert.match(line({ camera: true, voice: { on: true, online: false, live: 'openai' } }, 'camera').text, /OpenAI.*until you say stop/s);
assert.match(line({ camera: true, onlyApp: 'Safari' }, 'camera').text, /Private mode/);

// The microphone.
assert.match(line({ voice: { on: true, online: false } }, 'voice').text, /stays on this Mac/);
assert.match(line({ voice: { on: true, online: true } }, 'voice').text, /Apple/, "macOS sends it to Apple for a language it can't do itself");
assert.match(line({ voice: { on: true, online: null } }, 'voice').text, /may go to Apple/, 'not known yet: not promised');
assert.match(line({ voice: { on: false } }, 'voice').text, /off/);
assert.match(line({ voice: { on: true, online: false, live: 'gemini' } }, 'voice').text, /Google.*call/);
assert.match(line({ voice: { on: true, online: false, live: 'openai' } }, 'voice').text, /OpenAI.*call/);
assert.match(line({ model: { provider: 'local', id: 'x' }, serverOf: () => ({ label: 'Ollama', baseUrl: 'http://127.0.0.1:1' }), voice: { on: true, online: false, live: 'gemini' } }, 'screen').text, /Google/, 'a call gets the questions and the screen, whatever the model');
assert.match(line({ voice: { on: true, online: false, live: 'openai' } }, 'screen').text, /OpenAI and Google/);
// A call that watches the screen: said, in both versions. One that doesn't, or no call, isn't.
const watched = { voice: { on: true, online: false, live: 'openai', watching: true } };
assert.match(line(watched, 'screen').text, /During a call, OpenAI gets a new picture of your screen about once a second while something changes/);
assert.match(text(watched), /During a call, OpenAI sees your screen the whole time\./);
assert.doesNotMatch(text({ voice: { on: true, online: false, live: 'openai' } }), /whole time/); assert.doesNotMatch(line({ voice: { on: true, online: false, watching: true } }, 'screen').text, /During a call/);
assert.match(line({ ...watched, onlyApp: 'Safari' }, 'screen').text, /of Safari about once a second/, "Private mode's app only"); assert.match(text({ ...watched, onlyApp: 'Safari' }), /sees Safari the whole time/);
assert.match(line({}, 'web').text, /search engine/); assert.match(line({}, 'web').text, /Wikipedia/);
// Who can search is named: the AI in use, when it's one that can (web/aisearch.mjs), and the service that reads pages (web/secondtry.mjs).
assert.match(line({ model: { provider: 'openai', id: 'x' } }, 'web').text, /Bing\) or to OpenAI/); assert.doesNotMatch(line({ model: { provider: 'xai', id: 'x' } }, 'web').text, /or to xAI/);
assert.match(line({}, 'reader').text, /Jina/);
assert.match(line({ voice: { on: true, online: false }, computer: 'computer' }, 'voice').text, /this computer/);
// Spoken replies and the phone, only when they are used.
assert.equal(line({}, 'replies'), undefined);
for (const [tts, who] of [['gemini', /Google/], ['openai', /OpenAI/], ['fish', /Fish Audio/], ['mac', /this Mac/], ['voicestudio', /this Mac/], ['new-one', /new-one/]]) assert.match(line({ replies: tts }, 'replies').text, who, tts);
assert.equal(line({}, 'phone'), undefined);
assert.match(line({ phone: 'OpenAI' }, 'phone').text, /OpenAI/);
assert.match(line({ phone: 'this Mac' }, 'phone').text, /stay on this Mac/);
assert.match(line({ phone: 'this Mac', phoneElse: 'Google' }, 'phone').text, /stay on this Mac.*can't make out.*Google/);
// What comes from the phone, and the voice it plays.
assert.equal(line({}, 'phonefiles'), undefined); assert.equal(line({}, 'phonevoice'), undefined);
assert.match(line({ phone: 'this Mac' }, 'phonefiles').text, /^A photo (goes to|stays on) .*file is saved on this Mac/);
assert.match(line({ phoneVoice: 'gemini' }, 'phonevoice').text, /go to Google.*over your Wi-Fi/); assert.match(line({ phoneVoice: 'mac' }, 'phonevoice').text, /made on this Mac/);

// The short version for the command centre: who gets the screen, and where the voice goes.
assert.equal(text({ voice: { on: true, online: false } }), 'Your questions and screen pictures go to Google. Your voice stays on this Mac.');
assert.ok(text({ voice: { on: true, online: false }, replies: 'openai', phone: 'OpenAI' }).length < 180);
assert.equal(companyOf('xai'), 'xAI');
// Each local model by its own server: a backup on another computer isn't covered by a main model on this one.
const homes = { a: { label: 'Ollama', baseUrl: 'http://127.0.0.1:1' }, b: { label: 'Home', baseUrl: 'http://192.168.1.20:1' } };
const two = { model: { provider: 'local', id: 'a' }, others: [{ provider: 'local', id: 'b' }], serverOf: (id) => homes[id] };
assert.match(text(two), /Home at 192\.168\.1\.20/);
assert.doesNotMatch(text(two), /stay on/);
// The short version leaves out nobody who gets something of theirs.
assert.match(text({ phone: 'OpenAI' }), /OpenAI gets recordings from your phone/);
assert.doesNotMatch(text({ phone: 'this Mac' }), /phone/);
assert.match(text({ connections: ['linear', 'notion'] }), /linear and notion\) get/);
assert.match(line({ connections: ['linear'] }, 'connections').text, /^linear gets/);
assert.match(text({ connections: ['a', 'b', 'c', 'd'] }), /\(a, b and 2 more\)/);
assert.match(text({ voice: { on: true, online: false, live: 'gemini' }, replies: 'fish' }), /Fish Audio reads replies out/, 'typed questions are still read out while Live is picked');
assert.equal(companyOf('codex'), 'OpenAI');
// Other AI apps that may use Jarvis: only while it's switched on.
assert.equal(line({}, 'outside'), undefined); assert.ok(!/AI apps/.test(text({})));
assert.match(line({ outside: [] }, 'outside').text, /^The AI apps you allow can see your screen/); assert.match(text({ outside: [] }), /AI apps you allow can see your screen/);
assert.match(line({ outside: ['Codex', 'Cursor'] }, 'outside').text, /^Codex and Cursor can see your screen/); assert.match(text({ outside: ['Codex'] }), /Codex can see your screen/);

// The built-in abilities: each service is named, and what they read for the user goes where the questions go.
// The sound of a file they ask about: on this Mac, or where the key they gave belongs.
assert.match(line({ pictures: 'OpenAI' }, 'pictures').text, /description.*OpenAI.*asks? .*each time/i); assert.equal(line({}, 'pictures'), undefined);
assert.match(line({ recordings: 'this Mac' }, 'read').text, /recording.*stays on this Mac/); assert.match(line({ recordings: 'OpenAI' }, 'read').text, /recording.*goes to OpenAI/); assert.doesNotMatch(line({}, 'read').text, /recording/);
for (const who of [/Google News/, /Bing/]) assert.match(line({}, 'web').text, who);
for (const who of [/Open-Meteo/, /YouTube/, /Google Flights/]) assert.match(line({}, 'abilities').text, who);
assert.match(line({}, 'livecams').text, /YouTube[\s\S]*search engine/);
assert.match(line({}, 'abilities').text, /message.*Messages or WhatsApp/); assert.doesNotMatch(line({ computer: 'computer' }, 'abilities').text, /message/, 'only a Mac can send them');
assert.match(line({}, 'read').text, /calendar.*files.*programs.*Google, with your question/i);
assert.match(line({ model: { provider: 'local', id: 'x' }, serverOf: () => ({ label: 'Ollama', baseUrl: 'http://127.0.0.1:1' }) }, 'read').text, /stay on this Mac/);
assert.equal(line({ model: null }, 'read'), undefined, 'nothing reads anything yet');

// Apps the user hid are named where the pictures are explained.
{
  const line = (hidden) => whoGets({ model: { provider: 'gemini', id: 'x' }, hidden }).lines.find((l) => l.id === 'screen').text;
  assert.match(line(['My Bank', 'Mail']), /I never see My Bank and Mail\.$/); assert.doesNotMatch(line([]), /never see/);
}
{ // A call's longer tasks go to a worker: who that is, and what it gets.
  const call = { voice: { on: true, online: false, live: 'gemini' }, model: { provider: 'anthropic', id: 'x' }, shared: true };
  assert.match(line({ ...call, worker: { provider: 'anthropic', id: 'x' } }, 'calls').text, /^Longer tasks in a call go to Anthropic, with what you said, what I know about you and pictures of the screen\. After a call, /);
  assert.match(line({ ...call, worker: { provider: 'openai', id: 'y' } }, 'calls').text, /Longer tasks in a call go to OpenAI/); assert.match(text({ ...call, others: [{ provider: 'openai', id: 'y' }] }), /OpenAI/);
  assert.match(line({ ...call, worker: { provider: 'local', id: 'x' }, serverOf: () => ({ label: 'Ollama', baseUrl: 'http://127.0.0.1:1' }) }, 'calls').text, /Longer tasks in a call stay on this Mac\./);
  assert.doesNotMatch(line(call, 'calls').text, /Longer tasks/);
}
{ // Meeting alerts: read on the Mac without an AI; a voice made online gets the sentence.
  const m = (o) => line({ meetings: true, ...o }, 'meetings')?.text;
  assert.equal(line({}, 'meetings'), undefined, 'off: no line'); assert.match(m({ model: null }), /^I look in your calendar on this Mac, and no AI gets it\.$/);
  assert.match(m({ replies: 'gemini' }), /meeting's name and time, goes to Google, to be read out\.$/); assert.doesNotMatch(m({ replies: 'mac' }), /goes to/); assert.doesNotMatch(m({ replies: 'voicestudio' }), /goes to/);
}
console.log('whogets tests: passed');

// Calls and the chat: who gets a call's words afterwards, and what a new call is told. Only while Live is picked.
{
  const o = { model: { provider: 'anthropic', id: 'x' }, voice: { on: true, online: false, live: 'gemini' } };
  assert.equal(line({ ...o, shared: true }, 'calls').text, 'After a call, Anthropic gets what was said, to sum it up and remember lasting facts about you. A new call starts with the latest of today\'s chat and calls, so Google gets that.');
  assert.equal(line({ ...o, shared: false }, 'calls').text, 'After a call, Anthropic gets what was said, to remember lasting facts about you.');
  assert.match(text({ ...o, shared: true }), /Calls and typed chats share what was said\./); assert.doesNotMatch(text(o), /share what was said/);
  const home = { ...o, model: { provider: 'local', id: 'x' }, serverOf: () => ({ label: 'Ollama', baseUrl: 'http://127.0.0.1:1' }) };
  assert.match(line({ ...home, shared: true }, 'calls').text, /^After a call, what was said is read again on this Mac, to sum it up/);
  assert.equal(line({ shared: true }, 'calls'), undefined, 'no calls'); assert.equal(line({ ...o, model: null, shared: true }, 'calls'), undefined, 'no chat AI: nothing is passed on');
}
