// Mark LV's skills (the Python MCP server in <project>/skills) as one of Jarvis's connections, named mark-skills.
// scripts/setup.sh runs `node markskills.mjs register <project folder>` once; after that it shows on the Abilities
// page's Connections tab like any other. Its Gemini key is never written down: the entry holds GEMINI_FROM_JARVIS,
// which mcp.mjs swaps for the Gemini key Jarvis already keeps (the keychain) each time it connects.
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { DIR, flushWrites, readJson, writeJson } from '../memory/store.mjs';

export const NAME = 'mark-skills';
export const GEMINI_FROM_JARVIS = '@jarvis-gemini-key';

/** The connection entry for the project at root: the venv's Python in isolated mode (-I) running server.py. */
export function markSkillsEntry(root) {
  const dir = path.resolve(String(root), 'skills');
  return { command: path.join(dir, '.venv', 'bin', 'python'), args: ['-I', path.join(dir, 'server.py')], env: { GEMINI_API_KEY: GEMINI_FROM_JARVIS } };
}

const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

/** Adds or refreshes mark-skills in the saved list, leaving every other connection as it is (and it switched off, if it was). */
export async function register(root, { file = path.join(DIR, 'mcp.json') } = {}) {
  const j = readJson(file, { backup: true });
  const list = j && typeof j.mcpServers === 'object' && j.mcpServers ? j : { ...(j ?? {}), mcpServers: {} };
  const want = markSkillsEntry(root), had = list.mcpServers[NAME];
  if (had && same({ command: had.command, args: had.args, env: had.env }, want)) return 'same';
  list.mcpServers[NAME] = { ...want, enabled: had ? had.enabled !== false : true };
  await writeJson(file, list, { backup: true });
  await flushWrites();
  return had ? 'updated' : 'added';
}

// node markskills.mjs register <project folder>. The name check matters: bundled into dist/sidekick.mjs, import.meta.url
// is the app itself, which must not run this.
const self = fileURLToPath(import.meta.url);
if (path.basename(self) === 'markskills.mjs' && process.argv[1] && path.resolve(process.argv[1]) === self) {
  const [cmd, root] = process.argv.slice(2);
  if (cmd !== 'register' || !root) { console.error('usage: node markskills.mjs register <project folder>'); process.exit(2); }
  register(root).then((r) => console.log(`mark-skills: ${r}`), (e) => { console.error(`mark-skills: ${e.message}`); process.exit(1); });
}
