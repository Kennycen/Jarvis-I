// Updates: the app is set up to find and check them, and the feed the release build writes only names files that
// installed copies will accept. Run: npm test
import assert from 'node:assert/strict';
import { createHash, generateKeyPairSync, sign } from 'node:crypto';
import fs from 'node:fs';
import { checkSignature, updateFeed, UPDATE_FILES } from '../../../scripts/update-feed.mjs';

const read = (p) => fs.readFileSync(new URL(`../../../${p}`, import.meta.url), 'utf8');
const b64 = (x) => Buffer.from(x).toString('base64');

// Keys and signatures in the form Tauri writes them (minisign, wrapped in base64 once more).
function signer(id) {
  const { publicKey, privateKey } = generateKeyPairSync('ed25519');
  const raw = publicKey.export({ type: 'spki', format: 'der' }).subarray(-32);
  const keyId = Buffer.from(id.padEnd(8, '.'));
  return {
    pubkey: b64(`untrusted comment: minisign public key\n${b64(Buffer.concat([Buffer.from('Ed'), keyId, raw]))}\n`),
    sign(data, version) {
      const sig = sign(null, createHash('blake2b512').update(data).digest(), privateKey);
      const comment = `timestamp:1\tfile:x${version ? `\tversion:${version}` : ''}`;
      const all = sign(null, Buffer.concat([sig, Buffer.from(comment)]), privateKey);
      return b64(`untrusted comment: signature\n${b64(Buffer.concat([Buffer.from('ED'), keyId, sig]))}\ntrusted comment: ${comment}\n${b64(all)}\n`);
    },
  };
}
const ours = signer('ours'), other = signer('other');
const data = Buffer.from('an installer');
const good = { data, signature: ours.sign(data, '0.3.1'), pubkey: ours.pubkey, version: '0.3.1' };

checkSignature(good);
assert.throws(() => checkSignature({ ...good, signature: other.sign(data, '0.3.1') }), /another key/);
assert.throws(() => checkSignature({ ...good, data: Buffer.from('changed') }), /doesn't match the file/);
assert.throws(() => checkSignature({ ...good, signature: ours.sign(data, '0.3.0') }), /made for 0\.3\.0/);
assert.throws(() => checkSignature({ ...good, signature: ours.sign(data) }), /made for no version/);
{ // the version was changed after signing
  const text = Buffer.from(good.signature, 'base64').toString().replace('version:0.3.1', 'version:0.3.2');
  assert.throws(() => checkSignature({ ...good, signature: b64(text), version: '0.3.2' }), /comment was changed/);
}

// The feed: both systems, each with the file's own address on this version's release page.
const files = Object.fromEntries(Object.values(UPDATE_FILES).map((name) => [name, { data, signature: good.signature }]));
const feed = updateFeed({ version: '0.3.1', pubkey: ours.pubkey, files, date: '2026-12-26T00:00:00.000Z' });
assert.equal(feed.version, '0.3.1');
assert.equal(feed.pub_date, '2026-12-26T00:00:00.000Z');
assert.deepEqual(Object.keys(feed.platforms).sort(), ['darwin-aarch64', 'windows-x86_64']);
assert.deepEqual(feed.platforms['windows-x86_64'], {
  signature: good.signature,
  url: 'https://github.com/Kennycen/Jarvis-I/releases/download/v0.3.1/Jarvis-windows-x64-setup.exe',
});
assert.throws(() => updateFeed({ version: '0.3.1', pubkey: ours.pubkey, files: {}, date: '' }), /is missing/);

// The app: looks at the newest published release, over https, and refuses anything our key didn't sign for that version.
const conf = JSON.parse(read('apps/desktop/src-tauri/tauri.conf.json'));
const updater = conf.plugins?.updater;
assert.deepEqual(updater?.endpoints, ['https://github.com/Kennycen/Jarvis-I/releases/latest/download/latest.json']);
assert.match(Buffer.from(updater.pubkey, 'base64').toString(), /minisign public key/);
assert.equal(updater.requireSignedVersion, true);
assert.ok(!Object.keys(updater).some((k) => /dangerous|downgrade/i.test(k)));
const main = read('apps/desktop/src-tauri/src/main.rs');
assert.match(main, /const UPDATES_ENABLED: bool = !cfg!\(debug_assertions\);/, 'on in the app people install, off in a debug build');
assert.match(main, /\.plugin\(tauri_plugin_updater::Builder::new\(\)\.build\(\)\)/);
// Building on your own Mac needs no key: only the release build makes the signed files.
assert.equal(conf.bundle.createUpdaterArtifacts, false);

// The release build: no key, no release; and it writes the feed.
const build = read('.github/workflows/installers.yml');
assert.match(build, /createUpdaterArtifacts/);
assert.match(build, /TAURI_SIGNING_PRIVATE_KEY/);
assert.match(build, /scripts\/update-feed\.mjs/);
for (const name of Object.values(UPDATE_FILES)) assert.ok(build.includes(name), name);

// Windows can't replace a program that is running, so an update closes the helpers first.
const hooks = JSON.parse(read('apps/desktop/src-tauri/tauri.windows.conf.json')).bundle.windows?.nsis?.installerHooks;
const nsh = read(`apps/desktop/src-tauri/${hooks}`);
for (const exe of ['jarvis-node.exe', 'jarvis-voice.exe', 'jarvis-hands.exe']) assert.ok(nsh.includes(exe), exe);
assert.match(nsh, /\$UpdateMode = 1/);
// /T would also close what Jarvis started, and that includes this installer.
assert.doesNotMatch(nsh.replace(/^\s*;.*$/gm, ''), /\/T\b/);

// Without a fixed certificate macOS shows Jarvis as allowed after an update when it isn't: the words say what to do.
assert.equal(read('agent/src/core/tools.mjs').split('already on, remove Jarvis').length - 1, 2);
console.log('updates tests: passed');
