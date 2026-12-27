// Voice mode: Classic (default) or Live, stored in config; the Settings switch and the panel show it. Run: npm test
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { DEFAULT_VOICE_MODE, DEFAULT_LIVE_MODEL, voiceModeOf, setVoiceMode, liveVoiceOf, setLiveVoice } from '../../src/voice/voicemode.mjs';
import { GEMINI_VOICES } from '../../src/voice/gemini.mjs';

const src = (p) => readFileSync(fileURLToPath(new URL(p, import.meta.url)), 'utf8');

// A fresh config, an old config with no field, or a hand-edited bad value is Classic.
assert.equal(DEFAULT_VOICE_MODE, 'classic');
assert.equal(voiceModeOf({}), 'classic');
assert.equal(voiceModeOf({ voiceMode: 'banana' }), 'classic');
assert.equal(voiceModeOf({ voiceMode: 'live' }), 'live');
assert.equal(DEFAULT_LIVE_MODEL, 'gemini-3.8-live');

// Picking a mode sets it; a bad pick changes nothing and says so.
const c = {};
assert.equal(setVoiceMode(c, 'live'), true);
assert.equal(c.voiceMode, 'live');
assert.equal(setVoiceMode(c, 'classic'), true);
assert.equal(c.voiceMode, 'classic');
assert.equal(setVoiceMode(c, 'nope'), false);
assert.equal(c.voiceMode, 'classic');

// The Live voice: the configured one, else the one closest to the current look's voice.
assert.equal(liveVoiceOf({ liveVoice: 'Kore' }, 'Charon'), 'Kore');
assert.equal(liveVoiceOf({ liveVoice: null }, 'Charon'), 'Charon');
assert.equal(liveVoiceOf({}, 'Puck'), 'Puck');
// Picking the Live voice saves a prebuilt one to liveVoice (what a Live call reads); anything else changes nothing.
const lv = {};
assert.equal(setLiveVoice(lv, 'Puck', GEMINI_VOICES), true);
assert.equal(liveVoiceOf(lv, 'Charon'), 'Puck');
assert.equal(setLiveVoice(lv, 'Nobody', GEMINI_VOICES), false);
assert.equal(lv.liveVoice, 'Puck');

// The Gemini Live model: 3.8, or the older one whose voice stays the same, until Google switches that off.
{
  const { LIVE_MODELS, setLiveModel, liveModelOf, mayStayQuiet, takesLanguage, talkModeOf } = await import('../../src/voice/voicemode.mjs');
  // Live without a key for calls: Classic, as long as Classic can listen. The pick stays Live, for when there is a key.
  const mode = (voiceMode, key, classic) => talkModeOf({ voiceMode }, { key, classic });
  assert.equal(mode('live', true, true), 'live'); assert.equal(mode('live', false, true), 'classic');
  assert.equal(mode('live', false, false), 'live', 'the call then says what it needs'); assert.equal(mode('classic', true, true), 'classic'); assert.equal(mode(undefined, true, false), 'classic');
  const OLD = 'gemini-2.5-flash-native-audio-preview-12-2025', now = Date.parse('2027-03-31T12:00:00Z'), after = Date.parse('2027-04-02T00:00:00Z');
  assert.deepEqual(LIVE_MODELS.map((m) => m.id), [DEFAULT_LIVE_MODEL, 'gemini-live-1', OLD]);
  // Live 1 (December 2026) is there to try: nobody is moved to it, and what it does by itself isn't assumed.
  const one = {}; assert.equal(setLiveModel(one, 'gemini-live-1'), true); assert.equal(liveModelOf(one, after), 'gemini-live-1');
  assert.equal(liveModelOf({ liveModel: 'gemini-3.8-live' }, after), 'gemini-3.8-live', 'a pick stays');
  assert.equal(LIVE_MODELS[1].trial, true); assert.equal(takesLanguage('gemini-live-1'), false); assert.equal(mayStayQuiet('gemini-live-1'), false);
  const m = {};
  assert.equal(liveModelOf(m, now), DEFAULT_LIVE_MODEL);
  assert.equal(setLiveModel(m, 'gemini-9'), false); assert.deepEqual(m, {});
  assert.equal(setLiveModel(m, OLD), true);
  assert.equal(liveModelOf(m, now), OLD);
  assert.equal(liveModelOf(m, after), DEFAULT_LIVE_MODEL, "a model that's gone can't take a call"); assert.equal(m.liveModel, OLD, 'their pick is left as it is');
  assert.equal(liveModelOf({ liveModel: 'my-own' }, after), 'my-own', 'one set by hand is used as it is');
  assert.equal(takesLanguage(DEFAULT_LIVE_MODEL), true); assert.equal(takesLanguage(OLD), false); assert.equal(takesLanguage('gemini-live-duplex-1'), false);
}

// One voice for calls and for typed messages, until they pick another. The old Gemini for calls is only listed for who uses it.
{
  const { liveModelsFor, sameVoice } = await import('../../src/voice/voicemode.mjs');
  const now = { tts: 'gemini', service: 'gemini', own: 'Kore', call: 'Kore' };
  assert.equal(sameVoice(now), true); assert.equal(sameVoice({ ...now, call: 'Puck' }), false);
  assert.equal(sameVoice({ ...now, tts: 'mac' }), false); assert.equal(sameVoice({ ...now, tts: 'openai', service: 'openai', call: 'cedar' }), true, 'OpenAI has one voice for both');
  const OLD = 'gemini-2.5-flash-native-audio-preview-12-2025';
  assert.deepEqual(liveModelsFor('gemini-3.8-live').map((m) => m.name), ['Gemini 3.8 Live', 'Gemini Live 1']);
  assert.deepEqual(liveModelsFor(OLD).map((m) => m.id).at(-1), OLD, 'whoever picked it still sees it');
}
// Wiring (sidekick.mjs runs at import, so it is read as text): defaults, menu pick that saves, panel state, panel row.
const side = src('../../src/sidekick.mjs'), panel = src('../../../apps/desktop/ui/panel/panel.js');
assert.match(side, /voiceMode: DEFAULT_VOICE_MODE/);
assert.match(side, /liveVoice: null/);
assert.match(side, /liveModel: DEFAULT_LIVE_MODEL/);
const branch = side.match(/\/\^voicemode_\(classic\|live\)\$\/\.test\(id\)\)[^\n]*/)?.[0] ?? '';
assert.match(branch, /switchVoiceMode\(id\.slice\(10\)\)/, 'the menu pick goes through switchVoiceMode');
const sw = side.slice(side.indexOf('function switchVoiceMode(mode)'), side.indexOf('\n}\n', side.indexOf('function switchVoiceMode(mode)')));
assert.match(sw, /setVoiceMode\(config, mode\)/);
assert.match(sw, /saveConfig\(\)/);
assert.match(sw, /menu\(\)/);
assert.match(side, /voiceMode: voiceModeOf\(config\)/, 'panelState reports the active mode');
assert.match(panel, /cards\('How we talk', ways, state\.voiceMode/);
assert.match(side, /id\.startsWith\('livemodel:'\)/);
{ // A Live call has its own rule for talking before a tool, so Classic's line is taken out of its prompt (and is there to be).
  const cut = side.match(/const SPEAK_FIRST = \/(.*)\/m;/)[1];
  assert.match(side, new RegExp(cut, 'm')); assert.match(side, /liveSystem = .*system\(\)\.replace\(SPEAK_FIRST, ''\)/);
}
assert.match(panel, /act\(`livemodel:\$\{x\}`\)/);
assert.match(panel, /act\(`voicemode_\$\{x\}`\)/);
// Setup's "Give me a brain" step asks Classic or Live first: the pick goes through switchVoiceMode, obState reports it,
// Live opens the Gemini key field (and Continue needs that key), and Classic's sign-in row has a Gemini card.
const guide = src('../../../apps/desktop/ui/onboarding/onboarding.js'), page = src('../../../apps/desktop/ui/onboarding/index.html');
assert.match(side, /m\.type === 'ob_voicemode'\) \{ switchVoiceMode\(m\.mode\); obState\(\); \}/, 'the setup pick saves through switchVoiceMode');
const ob = side.slice(side.indexOf('function obState()'), side.indexOf('\n}\n', side.indexOf('function obState()')));
assert.match(ob, /voiceMode: voiceModeOf\(config\)/, 'obState reports the mode, so setup starts on the saved one');
assert.match(page, /id="ai-version" role="radiogroup"/);
assert.match(page, /class="providers" id="providers"/, 'three sign-in cards a row, not two');
assert.match(guide, /send\(\{ type: 'ob_voicemode', mode: id \}\)/);
assert.match(guide, /\['classic', 'Classic', 'Type or hold keys to talk\. Works with Claude, ChatGPT, Gemini and others'\], \['live', 'Live call', 'Hands-free, like a phone call\. Needs a Gemini key \(free\) or an OpenAI key'\]/);
assert.match(guide, /ver: \(\) => ai\.version \?\? \(state\?\.voiceMode === 'live' \? 'live' : 'classic'\)/, 'Classic unless Live was saved');
assert.match(guide, /ready: \(\) => \(ai\.ver\(\) === 'live' \? ai\.liveOn\(\) : !!state\?\.connected\)/, 'Live continues on a key for who it talks through');
assert.match(guide, /if \(live\) ai\.key = ai\.liveWith\(\);/, 'Live shows the key field straight away');
assert.match(guide, /\.\.\.\(gem \? \[ai\.geminiCard\(gem\)\] : \[\]\)/, 'Classic lists a Gemini card after the sign-ins');
assert.match(guide, /name: 'ai',[^\n]*ready: \(\) => ai\.ready\(\)/);
assert.match(guide, /'sizes', 'ai-version'\]\)/, 'arrow keys move between Classic and Live');
// Setup's "How should I reply?" step in Live: no Text or Voice pick, Continue on, and the voice picker saves the Live
// voice (ob_livevoice → setLiveVoice → config.liveVoice, which the Live call reads), shown from obState's liveVoice.
assert.match(side, /m\.type === 'ob_livevoice'\) \{ keepSame\(\(\) => \{ if \(setLiveVoice\(config, m\.voice, GEMINI_VOICES\)\) saveConfig\(\); \}\); obState\(\); \}/);
assert.match(ob, /liveVoice: liveVoiceOf\(config, geminiVoice\(\)\)/, 'obState reports the voice Live speaks in');
assert.match(side, /voice: liveVoiceOf\(config, geminiVoice\(\)\) \};\n    return createLiveBrain\(\{ emit, key, \.\.\.who, tools, system: liveSystem/, 'the Live call speaks in that same voice');
assert.match(guide, /ready: \(\) => replies\.live\(\) \|\| replies\.mode\(\) === 'text' \|\| replies\.on\(\)/, 'Live continues straight away');
assert.match(guide, /if \(replies\.live\(\)\) return replies\.renderLive\(\);/);
const rl = guide.slice(guide.indexOf('renderLive() {'), guide.indexOf('choose(id) {'));
assert.match(rl, /\$\('replies'\)\.hidden = true;/, 'Live hides the two ways to answer');
assert.match(rl, /\['tts-row', 'studio-row', 'fish-form', 'fish-change'\]/, 'and the services and key field');
assert.match(rl, /\$\('gvoice'\)\.value = state\.liveVoice/);
assert.match(guide, /else if \(replies\.live\(\)\) \{ state\.liveVoice = v; send\(\{ type: 'ob_livevoice', voice: v \}\); \}/);
assert.match(page, /<p class="lead" id="voice-lead">/);
assert.match(src('../../../apps/desktop/ui/onboarding/onboarding.css'), /\.rows\[hidden\] \{ display: none; \}/, 'Live hides the mic rows (a grid ignores hidden)');
console.log('voice mode tests: passed');
