// Jarvis's own app ID and project address: the same everywhere, with keys saved under the old ID still found. Run: npm test
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createSecrets } from '../../src/safety/secrets.mjs';

const read = (p) => fs.readFileSync(new URL(`../../../${p}`, import.meta.url), 'utf8');
const ID = 'io.github.kennycen.jarvis', OLD = 'com.erictech.jarvis';

const conf = JSON.parse(read('apps/desktop/src-tauri/tauri.conf.json'));
assert.equal(conf.identifier, ID);
assert.equal(/^version = "(.*)"/m.exec(read('apps/desktop/src-tauri/Cargo.toml'))[1], conf.version, 'both files give the same version');

// The helpers know the app by its ID (never point at Jarvis, never picture it), and the old app too, which may still be there.
for (const f of ['apps/desktop/native/macos/hands/main.swift', 'apps/desktop/native/macos/shared/shot.swift']) {
  assert.ok(read(f).includes(`"${ID}"`) && read(f).includes(`"${OLD}"`), f);
}
// Help links lead to this project.
for (const f of ['agent/src/sidekick.mjs', 'agent/src/core/about.mjs', 'agent/src/core/diagnostics.mjs', 'apps/desktop/src-tauri/src/linux.rs']) {
  assert.ok(!read(f).includes('EricTechPro/jarvis'), `${f} links to this project`);
}

// Mac: read under the new ID, then the old one; a deleted key is deleted under both, or it would come back.
const hands = read('apps/desktop/native/macos/hands/main.swift');
const part = (name) => hands.split(`case "secret-${name}":`)[1].split('\ncase ')[0];
assert.match(part('get'), /oldSecretService/);
assert.match(part('delete'), /oldSecretService/);

// Linux: the same, through secret-tool.
{
  const ring = new Map([[`${OLD}/gemini`, 'old-key']]);
  const exec = async (_cmd, args, input = '') => {
    const at = `${args[args.indexOf('service') + 1]}/${args.at(-1)}`;
    if (args[0] === 'store') ring.set(at, input);
    if (args[0] === 'clear') ring.delete(at);
    return args[0] !== 'lookup' || ring.has(at) ? { code: 0, stdout: ring.get(at) ?? '', stderr: '' } : { code: 1, stdout: '', stderr: '' };
  };
  const s = createSecrets({ platform: 'linux', exec });
  assert.equal(await s.get('gemini'), 'old-key');
  await s.set('gemini', 'new-key');
  assert.equal(await s.get('gemini'), 'new-key');
  await s.delete('gemini');
  assert.equal(await s.get('gemini'), null, 'the old one is gone too');
}
console.log('identity tests: passed');
