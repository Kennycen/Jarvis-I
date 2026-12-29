import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { DEFAULT_ADDRESS, accentFor, cleanAddress, mannerText, personaLine } from '../../src/core/persona.mjs';
import { GEMINI_PACE, GeminiVoice } from '../../src/voice/gemini.mjs';

// The JARVIS look gets the persona; the others keep their own style.
const line = personaLine({ look: 'jarvis', address: 'sir' });
assert.ok(line.includes('"sir"') && line.includes('British'), 'calls them sir, in British phrasing');
assert.ok(line.length < 400, 'one short line');
assert.equal(personaLine({ look: 'sarah', address: 'sir' }), '');
assert.equal(personaLine({ look: 'glayos' }), '');
assert.ok(personaLine({ look: 'jarvis', address: '' }).includes(`"${DEFAULT_ADDRESS}"`), 'empty falls back to sir');
assert.ok(personaLine({ look: 'jarvis', address: "ma'am" }).includes('"ma\'am"'));
assert.ok(personaLine({ look: 'jarvis', address: 'Kenny' }).includes('"Kenny"'));
// The whole manner, for the full prompt: how he takes orders, reports, explains, jokes, warns and fails.
{
  const m = mannerText({ look: 'jarvis', address: 'sir' });
  assert.ok(m.startsWith(line), 'it opens with the same line');
  for (const [what, re] of [['orders', /- Orders:/], ['reports', /- Reports:.*figure first/], ['explaining', /- Explaining:.*briefing/], ['wit', /- Wit:.*at most one/], ['no jokes when it matters', /- Wit:.*none at all.*bad news/],
    ['advice', /- Advice:.*once.*then do it their way/], ['trouble', /- Trouble:/], ['words he never uses', /- Never:.*"Awesome"/]]) assert.match(m, re, what);
  assert.match(m, /"sir" in about every other reply, once/);
  // It is a manner, not a film role: no made-up suits or systems, and nothing claimed that wasn't done.
  assert.match(m, /never pretend.*suit/i);
  assert.match(m, /never at the end of a long sentence/, 'a one-sentence summary ended in "…as in Utrecht, sir"');
  // A name is said less often than "sir".
  assert.match(mannerText({ look: 'jarvis', address: 'Kenny' }), /"Kenny" now and then/);
  assert.doesNotMatch(mannerText({ look: 'jarvis', address: 'Kenny' }), /"sir"/);
  assert.equal(mannerText({ look: 'sarah' }), '');
  assert.ok(m.length < 4200, `${m.length} letters: sent with every request`);
}
assert.doesNotMatch(line, /Brief by default/, 'that made every answer short');
// A typed name can't break the prompt (quotes, brackets, newlines are dropped) and stays short.
assert.equal(cleanAddress('Ken"ny}\n[x]'), 'Kennyx');
assert.equal(cleanAddress('   '), 'sir');
assert.equal(cleanAddress('a'.repeat(80)).length, 30);
assert.equal(cleanAddress('Dr. Mary-Jane O\'Neil'), "Dr. Mary-Jane O'Neil");

// Both prompts carry it: Classic's (stablePrompt and Lite's), and Live's, which is built from system().
const side = readFileSync(fileURLToPath(new URL('../../src/sidekick.mjs', import.meta.url)), 'utf8');
const stable = side.slice(side.indexOf('const stablePrompt = () =>'), side.indexOf('// Made once per request.'));
assert.match(stable, /Personality: \$\{LOOK_STYLE\[config\.look\] \?\? LOOK_STYLE\.jarvis\}\$\{persona\(\)\}/, 'Classic: in the Personality line');
assert.match(side, /const litePrompt = \(\) => liteSystem\(\{[^\n]*style: `\$\{LOOK_STYLE\[config\.look\] \?\? ''\}\$\{persona\(\)\}`/, 'Lite: in its style');
assert.match(side, /const liveSystem = \(\) => \{[^\n]*\$\{system\(\)(\.replace\(SPEAK_FIRST, ''\))?\}/, 'Live: built from the same system prompt');
assert.match(side, /const persona = \(\) => \{ const p = \(config\.lite \? personaLine : mannerText\)\(\{ look: config\.look, address: config\.address \}\); return p \? ` \$\{p\}` : ''; \};/, 'the whole manner, and one line in Lite');
assert.match(side, /address: DEFAULT_ADDRESS/, 'config starts with sir');

// The Gemini voice asks for the accent on every sentence, after its mood and before the pace.
assert.match(accentFor('jarvis'), /^a calm, refined British accent, .*even.*dry/, 'level and dry, not only British');
assert.equal(accentFor('sarah'), '');
{
  const bodies = [];
  const fetchImpl = async (_url, init) => { bodies.push(JSON.parse(init.body)); throw new Error('offline'); };
  const v = new GeminiVoice({ key: 'k', voice: 'Charon', accent: accentFor('jarvis'), fetchImpl, onError() {} });
  v.say('[warm] Good evening.');
  await new Promise((r) => setTimeout(r, 10));
  const style = bodies[0].input[0].content[0].annotations[0].style;
  assert.equal(style, `warm, ${accentFor('jarvis')}, ${GEMINI_PACE}`);
  v.abort();
}
{
  const bodies = [];
  const fetchImpl = async (_url, init) => { bodies.push(JSON.parse(init.body)); throw new Error('offline'); };
  const v = new GeminiVoice({ key: 'k', voice: 'Kore', fetchImpl, onError() {} });
  v.say('Hello.');
  await new Promise((r) => setTimeout(r, 10));
  assert.equal(bodies[0].input[0].content[0].annotations[0].style, GEMINI_PACE, 'no accent unless asked');
  v.abort();
}
console.log('persona ok');
