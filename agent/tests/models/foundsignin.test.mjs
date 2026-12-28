// Noticing a ChatGPT sign-in that's already on this computer, by asking Codex itself. Run: npm test -- foundsignin
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { chatgptHere, codexPlaces, trusted } from '../../src/models/foundsignin.mjs';

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'jarvis-found-'));
process.on('exit', () => fs.rmSync(dir, { recursive: true, force: true }));
const codex = (name, out, code = 0) => {
  const f = path.join(dir, name);
  fs.writeFileSync(f, `#!/bin/sh\n[ "$1 $2" = "login status" ] || exit 9\n[ -z "$OPENAI_API_KEY" ] || exit 8\necho '${out}' >&2\nexit ${code}\n`); fs.chmodSync(f, 0o755);
  return f;
};
if (process.platform !== 'win32') {
  process.env.OPENAI_API_KEY = 'sk-test';
  assert.equal(await chatgptHere([codex('a', 'Logged in using ChatGPT')]), true, 'and it gets no keys from here');
  delete process.env.OPENAI_API_KEY;
  assert.equal(await chatgptHere([codex('b', 'Logged in using an API key - sk-***')]), false, 'a key is not a plan');
  assert.equal(await chatgptHere([codex('c', 'Not logged in', 1)]), false);
  assert.equal(await chatgptHere([codex('d', 'Not logged in to ChatGPT')]), false);
  assert.equal(await chatgptHere([path.join(dir, 'none')]), false, 'no Codex here');
  assert.equal(await chatgptHere([path.join(dir, 'none'), codex('e', 'Logged in using ChatGPT')]), true, 'the first that is there');
  const slow = path.join(dir, 'slow'); fs.writeFileSync(slow, '#!/bin/sh\nsleep 5\n'); fs.chmodSync(slow, 0o755);
  const t0 = Date.now(); assert.equal(await chatgptHere([slow], { timeout: 200 }), false); assert.ok(Date.now() - t0 < 3000, 'setup never waits for it');
  // A program anyone could have swapped isn't run.
  const open = codex('f', 'Logged in using ChatGPT'); fs.chmodSync(open, 0o777);
  assert.equal(trusted(open), false); assert.equal(await chatgptHere([open]), false);
}
const places = codexPlaces({ PATH: ['', '.', 'bin', '/opt/x'].join(path.delimiter) }, '/Users/me');
assert.ok(places.includes(path.join('/opt/x', 'codex')) && places.every((p) => path.isAbsolute(p)), 'only whole paths');
assert.ok(places.some((p) => p.startsWith('/Applications/ChatGPT.app/')), 'the one inside the ChatGPT app');
// It asks Codex and never reads its files.
assert.doesNotMatch(fs.readFileSync(new URL('../../src/models/foundsignin.mjs', import.meta.url), 'utf8').replace(/^\s*\/\/.*$/gm, ''), /auth\.json|\.codex\b|readFile/);
console.log('found sign-in tests: passed');
