import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { DEFAULT_VOICE } from '../../src/voice/fish.mjs';

// The one look, JARVIS, with its own voice; the characters with faces are gone everywhere.
const src = (p) => readFileSync(fileURLToPath(new URL(p, import.meta.url)), 'utf8');
const side = src('../../src/sidekick.mjs'), guide = src('../../../apps/desktop/ui/onboarding/onboarding.js'), panel = src('../../../apps/desktop/ui/panel/panel.js');
const looks = [...side.slice(side.indexOf('const LOOKS = ['), side.indexOf('];', side.indexOf('const LOOKS = ['))).matchAll(/\['(\w+)', '([^']+)', (DEFAULT_VOICE|'(\w+)')\]/g)];
assert.deepEqual(looks.map((m) => m[1]), ['jarvis'], 'JARVIS is the only look');
assert.equal(DEFAULT_VOICE, '2680da81de8348a68e1f4dbaa79272f1');
assert.equal(looks[0][4], 'e13fa398a7f445a685316a3de6089ce7', "JARVIS's own voice");
// Regression: the old blob spoke with JARVIS's voice (the default was JARVIS's ID).
assert.notEqual(DEFAULT_VOICE, looks[0][4]);
assert.ok(!/config\.fishVoice/.test(side), 'a saved fishVoice (the old JARVIS default) is never used');
{
  const obj = (text, name) => new Function(`return ${text.match(new RegExp(`const ${name} = (\\{[^}]*\\})`))[1]}`)();
  const said = obj(side, 'LOOK_GREETINGS');
  assert.deepEqual(Object.keys(said), ['jarvis'], 'a greeting for the look');
  assert.deepEqual(obj(panel, 'QUIPS'), said, 'Settings shows the spoken greeting');
  assert.deepEqual(Object.keys(obj(side, 'LOOK_STYLE')), ['jarvis'], 'a talking style for the look');
  assert.match(side, /Personality: \$\{LOOK_STYLE\[config\.look\] \?\? LOOK_STYLE\.jarvis\}/);
  assert.match(side, /style: `\$\{LOOK_STYLE\[config\.look\] \?\? ''\}\$\{persona\(\)\}`/);
}
// No characters, no people.js, and no look picker in the setup guide.
{
  const pages = ['../../../apps/desktop/ui/desktop.html', '../../../apps/desktop/ui/panel/index.html', '../../../apps/desktop/ui/onboarding/index.html'].map(src).join('');
  assert.ok(!/people\.js/.test(pages), 'no page loads people.js');
  assert.throws(() => src('../../../apps/desktop/ui/overlay/people.js'), 'people.js is gone');
  const all = side + guide + panel + pages + src('../../src/voice/gemini.mjs') + src('../../../apps/desktop/ui/overlay/host.js') + src('../../../apps/desktop/ui/overlay/notch.js') + src('../../../apps/desktop/ui/overlay/10-dither.js');
  assert.ok(!/GlayOS|Ultren|Rita X|'sarah'|'adrian'|'glayos'|'ultren'|'rita'|Jarvis\.people|R\.people/.test(all), 'the characters are gone');
  assert.ok(!/id="looks"/.test(src('../../../apps/desktop/ui/onboarding/index.html')), 'the setup guide has no look picker');
}
console.log('looks tests: passed');

// Regression: a selected stage canvas showed as a grey box around Jarvis (WebKit tints selected canvases).
assert.match(src('../../../apps/desktop/ui/desktop.html'), /canvas \{[^}]*-webkit-user-select: none; user-select: none;[^}]*\}/);

// Regression: after a drawing the Sidekick stopped following the cursor and hopped away from it instead.
{
  const agent = src('../../../apps/desktop/ui/overlay/agent.js'), rel = agent.slice(agent.indexOf('async release()'), agent.indexOf('place: (x, y) =>'));
  assert.match(agent, /pen\.follow = !!station\.byCursor/, 'take() remembers whether it was following the cursor');
  assert.match(rel, /if \(pen\.follow && presence\.ptr\) station\.byCursor = presence\.ptr\.slice\(\)/, 'release() goes back to following');
}

// The bubbles, tags and step list draw with glass.js, so the overlay loads it before them.
{
  const page = src('../../../apps/desktop/ui/desktop.html'), at = (f) => page.indexOf(`overlay/${f}`);
  assert.ok(at('glass.js') > 0 && at('glass.js') < at('agent.js') && at('glass.js') < at('agent-cards.js'), 'desktop.html loads glass.js before agent.js and agent-cards.js');
}

// The speech panel sits beside the HUD orb with no leader line connecting them.
{
  const agent = src('../../../apps/desktop/ui/overlay/agent.js');
  const draw = agent.slice(agent.indexOf('const drawBubble ='), agent.indexOf('// ---- the bubble\'s words'));
  assert.doesNotMatch(draw, /G\.chrome\([^)]*tail/, 'the speech bubble draws no leader line to the orb');
  assert.match(draw, /G\.chrome\(ctx, f\.x, f\.y, f\.w, f\.h\);/, 'the speech panel is a HUD card on its own');
}

// Regression: the hands trailed behind the body when it moved fast (they sprang after screen points, not body ones).
{
  const kit = src('../../../apps/desktop/ui/overlay/10-dither.js');
  assert.match(kit, /spring\(h\.o, tg\[0\] \* R, tg\[1\] \* R/, 'hands spring in the body\'s own space');
  assert.match(kit, /h\.y = m\.y \+ oy \+ h\.o\.y/, 'and ride its hop once');
  assert.match(kit, /lerp\(sx, bx \+ h\.o\.x, arms\)/, 'hands are drawn from where the body is drawn');
}

// JARVIS is the default look, and a saved look that's gone (the old blob, 'classic', or 'anime') becomes JARVIS.
assert.match(side, /const DEFAULT_LOOK = 'jarvis';/);
assert.match(side, /look: DEFAULT_LOOK, introDone/, 'a fresh install starts as JARVIS');
assert.match(side, /if \(!LOOKS\.some\(\(\[id\]\) => id === config\.look\)\) config\.look = DEFAULT_LOOK;/, 'a gone look falls back to JARVIS');
assert.ok(!/'anime'|Anime Girl/.test(side + guide + panel + src('../../../apps/desktop/ui/overlay/host.js')), 'Anime Girl is gone');
