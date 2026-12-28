// The sign-in pages a browser shows come from GG Coder's libraries and named GG Coder ("You're signed in to GG
// Coder."). bundle.sh runs rebrand.mjs over the bundle so they say Jarvis, and fails the build when a page's words
// are no longer there (a library update changed them), so it can't quietly go back. Run: npm test
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { REBRAND, rebrandFiles } from '../../src/models/rebrand.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
// Every .js file in a library's dist folder (its chunk names change with each release).
const distJs = (pkg) => {
  const dir = path.join(here, '..', '..', 'node_modules', '@kenkaiiii', pkg, 'dist');
  return fs.readdirSync(dir, { recursive: true }).filter((f) => /\.(c|m)?js$/.test(f)).map((f) => fs.readFileSync(path.join(dir, f), 'utf8')).join('\n');
};

// Each page's words are still in the libraries as installed (else the build would fail; this says why sooner).
const libs = distJs('gg-core') + distJs('ggcoder') + distJs('gg-ai') + distJs('gg-agent');
for (const [from] of REBRAND) assert.ok(libs.includes(from), `still in the library: ${from}`);
assert.ok(REBRAND.some(([from, to]) => /signed in to GG Coder/.test(from) && /signed in to Jarvis\./.test(to)), 'the ChatGPT sign-in page');
assert.ok(REBRAND.some(([from, to]) => /return to GG Coder/.test(from) && /return to Jarvis\./.test(to)), 'a connection\'s sign-in page');

// What OpenAI is told: "Sign in with ChatGPT" asks each app to use its own name.
assert.ok(REBRAND.some(([from, to]) => from === 'AGENT_NAME = "GG Coder"' && to === 'AGENT_NAME = "Jarvis"'), 'the name in the sign-in');
assert.ok(REBRAND.some(([from, to]) => /Bearer \$\{options\.apiKey\}/.test(from) && /"User-Agent": GG_CODER_USER_AGENT/.test(from) && /"User-Agent": "Jarvis"/.test(to)), 'and in every request on a ChatGPT plan');
assert.ok(REBRAND.some(([from, to]) => from === 'client_name: "GG Coder"' && to === 'client_name: "Jarvis"'), 'the name a connected service asks about');
// Setup's own pages don't name it either: the credits are in the README and LICENSES.
for (const f of ['index.html', 'onboarding.js']) assert.doesNotMatch(fs.readFileSync(path.join(here, '..', '..', '..', 'apps', 'desktop', 'ui', 'onboarding', f), 'utf8'), /GG Coder/, f);
// And Jarvis is registered as itself: not under a registration GG Coder made on this computer.
const side = fs.readFileSync(path.join(here, '..', '..', 'src', 'sidekick.mjs'), 'utf8');
assert.match(side, /loginChatGPT\(cb, \{ registrationFile: path\.join\(DATA_DIR, 'openai-client\.json'\)/);

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'jarvis-rebrand-'));
process.on('exit', () => fs.rmSync(tmp, { recursive: true, force: true }));
const a = path.join(tmp, 'a.mjs'), b = path.join(tmp, 'b.mjs');
{ // Every page is rebranded across the files, wherever it landed; the rest of the file is left as it was.
  fs.writeFileSync(a, `x("${REBRAND[0][0]}"); const OTHER = "GG Coder";`);
  fs.writeFileSync(b, REBRAND.slice(1).map(([f]) => `y(\`${f}\`)`).join('\n'));
  rebrandFiles([a, b]);
  const out = fs.readFileSync(a, 'utf8') + fs.readFileSync(b, 'utf8');
  for (const [from, to] of REBRAND) { assert.ok(!out.includes(from)); assert.ok(out.includes(to)); }
  assert.match(out, /OTHER = "GG Coder"/, 'nothing else changes');
}
{ // A page missing from every file fails, naming it.
  fs.writeFileSync(a, 'nothing here'); fs.writeFileSync(b, 'nor here');
  assert.throws(() => rebrandFiles([a, b]), /signed in to GG Coder/);
  // And as bundle.sh runs it: a non-zero exit.
  const r = spawnSync(process.execPath, [path.join(here, '..', 'rebrand.mjs'), a, b], { encoding: 'utf8' });
  assert.notEqual(r.status, 0);
}
// bundle.sh runs it over both bundles, after esbuild.
assert.match(fs.readFileSync(path.join(here, '..', '..', 'scripts', 'bundle.sh'), 'utf8'), /node src\/models\/rebrand\.mjs dist\/sidekick\.mjs dist\/agentrun\.mjs/);
console.log('rebrand ok');
