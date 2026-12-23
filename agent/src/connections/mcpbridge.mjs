// @ts-check
// `jarvis mcp`: another AI app (Claude Code, Codex, Cursor…) starts this and talks to it over stdin and stdout. It speaks the
// protocol (mcpserver.mjs) and passes each call to the running Jarvis (outside.mjs). It can start before Jarvis does.
// stdout is the protocol: everything else goes to stderr.
import { callOutside, socketFor, TOKEN } from './outside.mjs';
import { createMcpServer } from './mcpserver.mjs';
import { createSecrets } from '../safety/secrets.mjs';

console.log = console.info = (...a) => console.error(...a);
process.env.JARVIS_AGENT ??= 'mcp'; // like a background agent, it never moves old data (datadir.mjs reads this as it loads)
const { DATA_DIR } = await import('../platform/datadir.mjs');
const secrets = createSecrets({ hands: process.env.JARVIS_HANDS || '', dataDir: DATA_DIR });

const HOW = 'Open Jarvis, go to Abilities, then Connections, and switch on "Let other AI apps use Jarvis". Then try again.';
/** @type {string | null} */
let token = null;
/** @param {string} tool @param {object} args @param {{ client: string, signal: AbortSignal }} o @returns {Promise<import('./mcpserver.mjs').ToolAnswer>} */
async function call(tool, args, { client, signal }) {
  for (let fresh = false; ; fresh = true) {
    try {
      // Read again once: it is a new one each time the switch is turned on.
      if (!token || fresh) token = await secrets.get(TOKEN).catch(() => null);
      if (!token) return { text: `Jarvis isn't open to other apps. ${HOW}`, isError: true };
      return await callOutside({ socket: socketFor(DATA_DIR), token, client, tool, args, signal });
    } catch (/** @type {any} */ e) {
      if (e?.code === 'token' && !fresh) continue;
      return { text: e?.code === 'stopped' ? 'Stopped.' : `Jarvis isn't running, or isn't open to other apps. ${HOW}`, isError: true };
    }
  }
}

const server = createMcpServer({ version: process.env.JARVIS_VERSION || '0.0.0', call, send: (m) => { process.stdout.write(`${JSON.stringify(m)}\n`); } });
process.stdout.on('error', () => process.exit(0));
let buf = '';
process.stdin.setEncoding('utf8');
process.stdin.on('data', (d) => {
  buf += d;
  for (let i; (i = buf.indexOf('\n')) >= 0;) { const line = buf.slice(0, i).trim(); buf = buf.slice(i + 1); if (line) server.handle(line).catch((e) => console.error('mcp', e)); }
});
process.stdin.on('end', () => { server.close(); process.exit(0); });
