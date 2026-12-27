// Gemini gets the pictures its tools take (geminisees.mjs). The library sent the words "[image image/png]" instead, so in
// Classic and in background tasks Gemini never saw the screen. With the real library and a stand-in for Google.
// Run: npm test -- geminisees
import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import { Agent } from '@kenkaiiii/gg-agent';
import { providerRegistry } from '@kenkaiiii/gg-ai';
import { z } from 'zod';
import { paceGemini } from '../../src/models/geminipace.mjs';
import { forGemini } from '../../src/models/geminisees.mjs';

const PNG = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';
const picture = { type: 'image', mediaType: 'image/png', data: PNG };
const tool = (toolCallId, content) => ({ type: 'tool_result', toolCallId, content });

{ // The picture follows the tool's answer, and says which tool took it.
  const messages = [{ role: 'user', content: 'what is this?' },
    { role: 'assistant', content: [{ type: 'thinking', text: 'I should look.' }, { type: 'text', text: 'One moment.' }, { type: 'tool_call', id: 'a', name: 'take_screenshot', args: {} }, { type: 'tool_call', id: 'b', name: 'read_window', args: {} }] },
    { role: 'tool', content: [tool('a', [{ type: 'text', text: 'Screenshot of Notes.' }, picture]), tool('b', 'Buttons: Save')] }];
  const before = JSON.stringify(messages), out = forGemini(messages);
  assert.equal(JSON.stringify(messages), before, 'the conversation itself is left as it is');
  assert.deepEqual(out.map((m) => m.role), ['user', 'assistant', 'tool', 'user'], 'after all answers of that turn, not between them');
  assert.deepEqual(out[2].content.map((r) => r.content), ['Screenshot of Notes.\n(The picture is in the next message.)', 'Buttons: Save']);
  assert.deepEqual(out[3].content, [{ type: 'text', text: '(The picture from take_screenshot, sent by the app, not by the user.)' }, picture]);
  assert.deepEqual(out[1].content.map((p) => p.type), ['text', 'tool_call', 'tool_call'], 'its private thoughts are not given back as things it said');
}
{ // Only the newest three pictures go along: a long background task takes dozens, and a free key allows so much a minute.
  const shots = [1, 2, 3, 4, 5].flatMap((n) => [{ role: 'assistant', content: [{ type: 'tool_call', id: `s${n}`, name: 'take_screenshot', args: {} }] }, { role: 'tool', content: [tool(`s${n}`, [{ type: 'text', text: `Shot ${n}.` }, { ...picture, data: `P${n}` }])] }]);
  const out = forGemini([{ role: 'user', content: 'go' }, ...shots]);
  assert.deepEqual(out.flatMap((m) => (m.role === 'user' && Array.isArray(m.content) ? m.content : [])).filter((p) => p.type === 'image').map((p) => p.data), ['P3', 'P4', 'P5']);
  assert.equal(out[2].content[0].content, 'Shot 1.\n(An older picture, no longer shown. Look again if you need it.)');
}
{ // A turn of nothing but thoughts leaves no empty message behind: Google refuses the whole request for one.
  const out = forGemini([{ role: 'user', content: 'hi' }, { role: 'assistant', content: [{ type: 'thinking', text: 'Hm.' }] }, { role: 'user', content: 'still there?' }]);
  assert.deepEqual(out.map((m) => m.content), ['hi', 'still there?']);
}
{ // Nothing to do: the very same messages.
  const plain = [{ role: 'user', content: 'hi' }, { role: 'assistant', content: 'Hello.' }, { role: 'tool', content: [tool('x', 'ok')] }];
  assert.deepEqual(forGemini(plain), plain);
}

const asked = [];
const server = http.createServer((req, res) => {
  let body = ''; req.on('data', (d) => { body += d; }); req.on('end', () => {
    asked.push(JSON.parse(body));
    const parts = asked.length === 1 ? [{ functionCall: { name: 'take_screenshot', args: {} } }] : [{ text: 'A cat.' }];
    res.writeHead(200, { 'content-type': 'text/event-stream' });
    res.end(`data: ${JSON.stringify({ candidates: [{ content: { role: 'model', parts }, finishReason: 'STOP' }], usageMetadata: { promptTokenCount: 5, candidatesTokenCount: 2 } })}\n\n`);
  });
});
await new Promise((r) => { server.listen(0, '127.0.0.1', () => r(null)); });
paceGemini(providerRegistry, () => {});
try {
  const agent = new Agent({ provider: 'gemini', model: 'gemini-3.8-flash', apiKey: 'test', baseUrl: `http://127.0.0.1:${/** @type {any} */ (server.address()).port}`, system: 'x', maxTurns: 3,
    tools: [{ name: 'take_screenshot', description: 'd', parameters: z.object({}), execute: async () => ({ content: [{ type: 'text', text: 'Screenshot of Notes.' }, picture] }) }] });
  for await (const e of agent.prompt('what is on my screen?')) if (e.type === 'error') throw e.error;
  const sent = asked[1].contents, at = sent.findIndex((c) => c.parts.some((p) => p.functionResponse));
  assert.equal(sent[at + 1].role, 'user'); assert.deepEqual(sent[at + 1].parts.find((p) => p.inlineData)?.inlineData, { mimeType: 'image/png', data: PNG }, 'Google really gets the picture');
  assert.ok(!JSON.stringify(sent).includes('[image '));
} finally { server.close(); server.closeAllConnections?.(); }

// Background tasks run in a process of their own, with the same wiring.
for (const f of ['sidekick.mjs', 'agentrun.mjs']) assert.match(fs.readFileSync(new URL(`../../src/${f}`, import.meta.url), 'utf8'), /paceGemini\(providerRegistry,/, f);
console.log('geminisees tests: passed');
