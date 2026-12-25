// The operator as a Live call's worker (agents.mjs): its own model, what it is told about the call, and what happens
// when its AI is out of credit or usage. Run: npm test -- worker
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createAgents } from '../../src/agents/agents.mjs';
import { checkLink, checkOpen, checkRead, checkWrite } from '../../src/safety/safety.mjs';

const home = fs.realpathSync.native(fs.mkdtempSync(path.join(os.tmpdir(), 'jarvis-worker-')));
const children = [], models = [], logs = [];
const fork = () => { const c = new EventEmitter(); Object.assign(c, { sent: [], connected: true, send(m) { c.sent.push(m); }, kill() { setImmediate(() => c.emit('close', null, 'SIGTERM')); } }); children.push(c); return c; };
let backup = null, words = 'Mail Anna about Friday';
const config = {
  model: async (o, more) => { models.push([o, more]); return { provider: models.length > 1 && backup ? 'gemini' : 'anthropic', model: 'm1', route: 'api' }; },
  creds: async () => ({}), allowActions: () => true, mode: () => 'background', userWords: () => words, image: () => null, open: async () => {}, reveal: async () => {},
  context: () => 'Already done in the call:\n- Outlook: clicked "New mail"',
  why: (a, e) => (/quota/.test(e) ? 'Claude is out of credit.' : null),
  takeOver: (a, e) => (/quota/.test(e) ? backup : null),
};
const mgr = createAgents({ fork, ui: () => {}, config, root: path.join(home, 'Jarvis'), userName: 'Ken', runner: '/x/agentrun.mjs', safety: { checkRead, checkWrite, checkOpen, checkLink }, home, now: () => 1, log: (k, d) => logs.push([k, d]) });
const until = async (ok, what) => { for (let i = 0; i < 200; i++) { if (ok()) return; await new Promise((r) => { setTimeout(r, 20); }); } assert.fail(what); };
const ends = (c, error) => { c.emit('message', { t: 'end', ok: false, error }); c.emit('close', 0, null); };
const job = { type: 'operator', title: 'Mail Anna', brief: 'Write the mail and leave it as a draft.' };

try {
  // Told what the call knows, on top of its brief; its folder keeps none of that. Its model is picked for its type.
  const a = await mgr.start(job), text = children[0].sent[0].content;
  assert.match(text, /^Ken's exact words[^]*Mail Anna about Friday[^]*leave it as a draft\.\n\nAlready done in the call:\n- Outlook: clicked "New mail"$/);
  assert.equal(models[0][1].type, 'operator');
  assert.ok(!fs.readFileSync(path.join(a.dir, '.agent.json'), 'utf8').includes('Already done in the call'));

  // Its AI is busy: its row says so instead of only turning, and then goes back to what it was doing.
  children[0].emit('message', { t: 'plan', text: 'Opening Outlook' }); children[0].emit('message', { t: 'retry', reason: 'provider_error', attempt: 1 });
  assert.match(mgr.get(a.id).step, /busy.*trying again/i); assert.deepEqual(logs.find(([k]) => k === 'agent_retry')[1], { id: a.id, provider: 'anthropic', reason: 'provider_error', attempt: 1 });
  children[0].emit('message', { t: 'going' }); assert.equal(mgr.get(a.id).step, 'Opening Outlook');

  // Out of credit with no backup switched on: it stops, and says why in plain words.
  ends(children[0], '429 insufficient quota for org-1234');
  await until(() => mgr.get(a.id).state === 'failed' && logs.some(([k]) => k === 'agent_end'), 'it ends');
  assert.equal(mgr.get(a.id).reason, 'Claude is out of credit.'); assert.equal(children.length, 1);
  assert.deepEqual(mgr.news().map((n) => [n.kind, n.reason]), [['failed', 'Claude is out of credit.']], 'the call hears it');

  // With one: the backup carries on in the same row, with their words from then, not the ones said since.
  backup = 'Gemini'; models.length = 0; models.push('x');
  const b = await mgr.start({ ...job, title: 'Again' });
  words = 'What is the weather?';
  ends(children[1], '429 insufficient quota');
  await until(() => children.length === 3, 'the backup starts');
  const next = children[2].sent[0];
  assert.equal(next.agent.id, b.id); assert.match(next.content, /Mail Anna about Friday/); assert.ok(!/weather/.test(next.content));
  assert.match(next.content, /leave it as a draft\./); assert.match(next.content, /look at the screen first/i); assert.match(next.content, /Already done in the call/);
  assert.equal(mgr.get(b.id).state, 'working'); assert.match(mgr.get(b.id).step, /Gemini/);
  assert.ok(!mgr.news().some((n) => n.id === b.id), 'no bad news while it carries on');
  // The backup fails too, and there's none left.
  backup = null; ends(children[2], '429 quota');
  await until(() => mgr.get(b.id).state === 'failed', 'and then it stops'); assert.equal(children.length, 3);

  // Any other failure is left as it was, and one that was stopped is never started again.
  backup = 'Gemini';
  const c = await mgr.start({ ...job, title: 'Third' }); mgr.stop(c.id); children[3].emit('message', { t: 'end', ok: false, error: 'quota' });
  await until(() => mgr.get(c.id).state === 'stopped', 'stopped'); assert.equal(children.length, 4);
  const d = await mgr.start({ ...job, title: 'Fourth' }); ends(children[4], 'The window closed');
  await until(() => mgr.get(d.id).state === 'failed', 'failed'); assert.equal(mgr.get(d.id).reason, 'The window closed'); assert.equal(children.length, 5);
  // Everything stopped while the backup was being prepared: it stays stopped.
  const e = await mgr.start({ ...job, title: 'Fifth' });
  const model = config.model; config.model = async (...x) => { mgr.stopWorking(); return model(...x); };
  ends(children[5], 'quota'); await until(() => mgr.get(e.id).state === 'stopped', 'Stop wins'); assert.equal(children.length, 6);
  config.model = model;

  // Another app's task: nothing of the call, and never carried on as if it were theirs.
  const o = await mgr.start({ ...job, title: 'Codex', outside: 'Codex', returns: 'answer' });
  assert.ok(!/Already done in the call/.test(children[6].sent[0].content));
  ends(children[6], 'quota'); await until(() => mgr.get(o.id).state === 'failed', 'it ends'); assert.equal(children.length, 7); assert.equal(mgr.get(o.id).outside, 'Codex');
  console.log('worker tests: passed');
} finally { mgr.stopAll(); fs.rmSync(home, { recursive: true, force: true }); }
