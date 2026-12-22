// mark-skills: registering Mark LV's skills server as a connection, and its Gemini key filled in from Jarvis's own
// store at connect time (never written to mcp.json). Runs against a throwaway HOME. Run: npm test
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'jarvis-markskills-test-'));
process.env.HOME = TMP; process.env.USERPROFILE = TMP; delete process.env.JARVIS_DATA_DIR;
process.on('exit', () => fs.rmSync(TMP, { recursive: true, force: true }));
const { GEMINI_FROM_JARVIS, NAME, markSkillsEntry, register } = await import('../../src/skills/markskills.mjs');
const { createMcp } = await import('../../src/connections/mcp.mjs');
const { DIR, flushWrites } = await import('../../src/memory/store.mjs');

const file = path.join(DIR, 'mcp.json');
const read = () => JSON.parse(fs.readFileSync(file, 'utf8'));

// The entry: the project's venv Python, isolated, running skills/server.py; the key is only a mark.
assert.deepEqual(markSkillsEntry('/p/JARVIS'), {
  command: '/p/JARVIS/skills/.venv/bin/python', args: ['-I', '/p/JARVIS/skills/server.py'], env: { GEMINI_API_KEY: GEMINI_FROM_JARVIS },
});

// Missing file: added, and it holds only mark-skills. Again: same. A moved project: updated.
assert.equal(await register('/p/JARVIS', { file }), 'added');
assert.deepEqual(Object.keys(read().mcpServers), [NAME]);
assert.equal(read().mcpServers[NAME].enabled, true);
assert.equal(await register('/p/JARVIS', { file }), 'same');
assert.equal(await register('/q/JARVIS', { file }), 'updated');
assert.equal(read().mcpServers[NAME].command, '/q/JARVIS/skills/.venv/bin/python');

// Other connections stay, and one the user switched off stays off.
const j = read(); j.mcpServers.github = { url: 'https://api.githubcopilot.com/mcp/', enabled: true }; j.mcpServers[NAME].enabled = false;
fs.writeFileSync(file, JSON.stringify(j));
assert.equal(await register('/r/JARVIS', { file }), 'updated');
assert.deepEqual(Object.keys(read().mcpServers).sort(), ['github', NAME].sort());
assert.equal(read().mcpServers[NAME].enabled, false, 'switched off stays off');
assert.doesNotMatch(fs.readFileSync(file, 'utf8'), /AIza[0-9A-Za-z_-]{20,}/, 'no key in the file');

// The CLI that setup.sh runs.
{
  const cli = fileURLToPath(new URL('../../src/skills/markskills.mjs', import.meta.url));
  const r = spawnSync(process.execPath, [cli, 'register', '/r/JARVIS'], { env: { ...process.env, HOME: TMP }, encoding: 'utf8' });
  assert.equal(r.status, 0, r.stderr);
  assert.equal(r.stdout.trim(), 'mark-skills: same');
  assert.equal(spawnSync(process.execPath, [cli, 'nope'], { encoding: 'utf8' }).status, 2);
  // Bundled into the app (one file), the command line part must stay quiet.
  const copy = path.join(TMP, 'sidekick.mjs');
  fs.writeFileSync(copy, fs.readFileSync(cli, 'utf8').replace(/^import .*'\.\.\/memory\/store\.mjs';$/m, "const DIR = '', flushWrites = 0, readJson = 0, writeJson = 0;"));
  assert.equal(spawnSync(process.execPath, [copy], { encoding: 'utf8' }).status, 0, 'not run as the app');
}

// Connecting: the mark becomes Jarvis's Gemini key; with none saved, the variable is left out (not '').
const KEY = 'AIzaSyFAKE_fake_fake_fake_fake_fake12';
const seen = [];
const fake = {
  async connectAllDetailed(cfgs) { return cfgs.map((c) => { seen.push({ name: c.name, env: c.env ?? null }); return { name: c.name, ok: true, toolCount: 1, tools: [{ name: `mcp__${c.name}__weather_report`, description: 'Weather', rawInputSchema: { type: 'object', properties: { city: { type: 'string' }, time: { type: 'string' } }, required: ['city'] } }] }; }); },
  async disconnect() {},
};
const secrets = { get: async () => null, set: async () => {}, delete: async () => {} };
let key = KEY;
fs.writeFileSync(file, JSON.stringify({ mcpServers: { [NAME]: markSkillsEntry('/r/JARVIS') } }));
const mcp = createMcp({ file, secrets, manager: fake, geminiKey: async () => key });
await mcp.ready();
assert.deepEqual(seen.at(-1), { name: NAME, env: { GEMINI_API_KEY: KEY } }, 'the server gets the real key');
assert.equal(mcp.status()[0].state, 'connected', 'the shared key never counts as missing');
// The live state lists a small server's tools with their arguments, so they can be used without connection_tools first.
assert.equal(mcp.liveText(), `- ${NAME}: connected, 1 tool: weather_report(city, time?)`);

key = null;
await mcp.refreshGemini();
assert.deepEqual(seen.at(-1), { name: NAME, env: {} }, 'no key: the variable is left out');
assert.equal(mcp.status()[0].state, 'connected', 'it still runs; its skills say they need a key');
assert.doesNotMatch(fs.readFileSync(file, 'utf8'), /AIza/, 'still no key in the file');
await flushWrites();
console.log('markskills ok');
