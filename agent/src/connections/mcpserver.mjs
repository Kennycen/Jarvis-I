// @ts-check
// The Model Context Protocol, the side that offers tools: what `jarvis mcp` speaks with Claude Code, Codex, Cursor and
// others over stdin and stdout (mcpbridge.mjs). Five tools and no library. What the tools do is in outside.mjs.
// There is no tool to change the mode or answer a question, on purpose: only the user does that.

const VERSIONS = ['2025-11-25', '2025-06-18', '2025-03-26', '2024-11-05', '2024-10-07'];
const object = (/** @type {Record<string, any>} */ properties, /** @type {string[]} */ required = []) => ({ type: 'object', properties, ...(required.length ? { required } : {}), additionalProperties: false });
const WAIT = { type: 'integer', minimum: 0, maximum: 50, description: 'How long to wait for it to finish or need the user, in seconds. Default 20.' };

export const TOOLS = [
  {
    name: 'observe', annotations: { readOnlyHint: true },
    description: "See the user's screen: a picture of the window in front, or of one app's window, and what Jarvis is doing now. Password fields are blacked out. If the user limits Jarvis to one app, only that app can be seen.",
    inputSchema: object({ app: { type: 'string', maxLength: 80, description: 'An app\'s name, such as "Safari". Leave it out for the window in front; "screen" for the whole screen.' } }),
  },
  {
    name: 'run_task', annotations: { readOnlyHint: false, destructiveHint: true },
    description: 'Have Jarvis do something in the apps on this computer: clicking, filling in fields, opening apps and pages, reading what is there. It works on its own from your words and sees none of your conversation, so say everything it needs. One task at a time. It asks the user before sending, deleting, paying or typing a password; only the user can answer, on their screen.',
    inputSchema: object({ task: { type: 'string', maxLength: 4000, description: 'The whole task: which app, what to do, and what to report back.' }, wait_seconds: WAIT }, ['task']),
  },
  {
    name: 'task_status', annotations: { readOnlyHint: true },
    description: 'How a task from run_task is going: working, waiting for the user, done (with the result), failed or stopped.',
    inputSchema: object({ task_id: { type: 'string', maxLength: 12 }, wait_seconds: WAIT }, ['task_id']),
  },
  {
    name: 'point', annotations: { readOnlyHint: true },
    description: "Point at something in the window in front, on the user's screen, by the exact words on it. Clicks nothing.",
    inputSchema: object({ text: { type: 'string', maxLength: 200, description: 'The words on the button, link or label.' }, note: { type: 'string', maxLength: 100, description: 'A few words shown next to it.' } }, ['text']),
  },
  {
    name: 'stop', annotations: { readOnlyHint: false },
    description: 'Stop a task you started with run_task. What it has done so far stays done.',
    inputSchema: object({ task_id: { type: 'string', maxLength: 12 } }, ['task_id']),
  },
];

/** @typedef {{ text: string, image?: { mediaType: string, data: string }, isError?: boolean }} ToolAnswer */

/** send: one message to the other app. call: does the work of a tool; it answers problems as { isError }, it doesn't throw them.
 *  @param {{ version: string, send: (m: object) => void, call: (tool: string, args: Record<string, any>, o: { client: string, signal: AbortSignal }) => Promise<ToolAnswer> }} deps */
export function createMcpServer({ version, send, call }) {
  let client = '';
  /** @type {Map<unknown, AbortController>} */
  const running = new Map();
  const fail = (/** @type {unknown} */ id, /** @type {number} */ code, /** @type {string} */ message) => send({ jsonrpc: '2.0', id: id ?? null, error: { code, message } });

  /** @param {any} m */
  async function one(m) {
    if (!m || typeof m !== 'object' || Array.isArray(m) || typeof m.method !== 'string') {
      if (m?.result === undefined && m?.error === undefined) fail(m?.id, -32600, 'Not a request.');
      return;
    }
    const { id, method, params = {} } = m;
    if (id === undefined || id === null) { if (method === 'notifications/cancelled') running.get(params?.requestId)?.abort(); return; }
    const reply = (/** @type {object} */ result) => send({ jsonrpc: '2.0', id, result });
    if (method === 'initialize') {
      client = String(params?.clientInfo?.name ?? '');
      return reply({
        protocolVersion: VERSIONS.includes(params?.protocolVersion) ? params.protocolVersion : VERSIONS[0], capabilities: { tools: {} }, serverInfo: { name: 'jarvis', title: 'Jarvis', version },
        instructions: 'Jarvis sees and works the apps on this computer for the user. Look with observe before and after a task. The user can stop everything, chooses the mode, and answers every question Jarvis asks; none of that can be done from here.',
      });
    }
    if (method === 'ping') return reply({});
    if (method === 'tools/list') return reply({ tools: TOOLS });
    if (method !== 'tools/call') return fail(id, -32601, `Jarvis doesn't have ${method}.`);
    if (!TOOLS.some((t) => t.name === params?.name)) return fail(id, -32602, `There's no tool called ${params?.name}.`);
    const ctl = new AbortController();
    running.set(id, ctl);
    /** @type {ToolAnswer} */
    let r;
    try { r = await call(params.name, params.arguments ?? {}, { client, signal: ctl.signal }); }
    catch (/** @type {any} */ e) { r = { text: String(e?.message ?? e), isError: true }; }
    finally { running.delete(id); }
    if (ctl.signal.aborted) return;
    reply({ content: [{ type: 'text', text: r.text }, ...(r.image ? [{ type: 'image', data: r.image.data, mimeType: r.image.mediaType }] : [])], ...(r.isError ? { isError: true } : {}) });
  }

  return {
    /** One line from the other app. @param {string} line */
    async handle(line) {
      let m;
      try { m = JSON.parse(line); } catch { return fail(null, -32700, 'That was not JSON.'); }
      if (Array.isArray(m) && m.length) await Promise.all(m.map(one)); else await one(m);
    },
    /** The other app is gone. */
    close() { for (const c of running.values()) c.abort(); },
  };
}
