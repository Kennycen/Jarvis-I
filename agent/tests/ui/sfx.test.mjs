import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

// The HUD sound kit (jarvis/sfx.js): every name the overlay plays still exists, built from the helmet rig, and
// reply text chirps on a letter count rather than on every vowel.
const src = (p) => readFileSync(fileURLToPath(new URL(p, import.meta.url)), 'utf8');
const sfx = src('../../../apps/desktop/ui/overlay/sfx.js'), agent = src('../../../apps/desktop/ui/overlay/agent.js');
const body = sfx.slice(sfx.indexOf('const SOUNDS = {'), sfx.indexOf('\n  };', sfx.indexOf('const SOUNDS = {')));
const names = new Set([...body.matchAll(/^\s{4}(\w+): \(/gm)].map((m) => m[1]));
const PLAYED = [
  'boop', 'grab', 'pip', 'whoosh', 'bonk', 'wave', 'hype', 'hop', 'remind', 'upset', 'stomp', 'motivate', 'yawn', 'snore', 'wake',
  'blip', 'pop', 'poof', 'hmm', 'tick', 'toolstart', 'done', 'error', 'focus', 'shutter', 'scan', 'gulp', 'page', 'scribble', 'crunch',
  'key', 'ping', 'listen', 'heard', 'materialize', 'dematerialize', 'crt_on', 'crt_off', 'drop', 'land', 'jump', 'expand',
];
for (const n of PLAYED) assert.ok(names.has(n), `sound "${n}" is still defined`);
// Every sound any overlay file asks for by name exists.
for (const f of ['agent.js', 'agent-tools.js', 'agent-home.js', 'agent-cards.js', 'host.js', 'pen.js', '10-dither.js']) {
  for (const m of src(`../../../apps/desktop/ui/overlay/${f}`).matchAll(/\bS\('(\w+)'|sfx\??\.play\('(\w+)'/g)) {
    const n = m[1] ?? m[2];
    assert.ok(names.has(n), `${f} plays "${n}", which sfx.js defines`);
  }
}
// The helmet: comb delays for the metallic ring and a small room, and the servo whirr.
assert.match(sfx, /createDelay/, 'a comb send for the helmet ring');
assert.match(sfx, /createConvolver/, 'a small room');
assert.match(sfx, /const servo = /, 'a servo whirr');
assert.ok(!/createPeriodicWave/.test(sfx), 'no chiptune pulse waves left');
// Reply text: a chirp about every third letter, not one per vowel.
assert.ok(!/\[aeiouy\]\/i\.test\(ch\)\) k\.S\('blip'/.test(agent), 'no blip per vowel');
assert.match(agent, /% 3 === 0[^\n]*k\.S\('blip'/, 'a chirp every third letter');
console.log('sfx tests: passed');
