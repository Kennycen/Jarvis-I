// The macro desk: the tool the AI has, the last task, the offer, and what the page gets. Run: npm test -- macrodesk
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createMacroDesk } from '../../src/core/macrodesk.mjs';

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'jarvis-macrodesk-'));
let n = 0;
function make({ answer = 'Allow', ended = { end: 'done' }, offers = true } = {}) {
  const asked = [], played = [], s = { answer, ended, offers, changed: 0 };
  const desk = createMacroDesk({ file: path.join(dir, `m${++n}.json`), userName: 'Sam', ask: async (o) => { asked.push(o); return s.answer; }, play: async (m) => { played.push(m.name); return s.ended; }, offers: () => s.offers, changed: () => { s.changed++; } });
  const doTask = (words = 'open mail and go', tool = null) => {
    desk.begin(words); desk.did({ do: 'open', target: 'Mail' }); desk.did({ do: 'act', app: 'Mail', steps: [{ do: 'click_text', text: 'Go' }] });
    if (tool) desk.other(tool);
    return desk.end({ ok: true });
  };
  return { desk, asked, played, s, doTask, tool: (args) => desk.tool.execute(args, {}) };
}
const wait = () => new Promise((r) => setTimeout(r, 20));

{ // Saved by asking, run by name, listed, renamed, removed after a yes.
  const t = make();
  await assert.rejects(t.tool({ op: 'save', name: 'Mail' }), /nothing to save/i);
  t.doTask();
  assert.deepEqual(t.desk.state().last, { request: 'open mail and go', name: 'open mail and go', steps: ['open Mail', 'click “Go”'] });
  assert.match(await t.tool({ op: 'save', name: 'Mail' }), /Saved.*“Mail”.*run Mail/s);
  assert.equal(t.desk.state().last, null, 'saved: not offered again on the page');
  assert.match(await t.tool({ op: 'list' }), /Mail: open Mail, click “Go”/);
  assert.match(await t.tool({ op: 'run', name: 'mail' }), /ran/i);
  assert.deepEqual(t.played, ['Mail']);
  assert.equal(t.desk.state().list[0].runs, 1);
  await t.tool({ op: 'rename', name: 'mail', to: 'Post' });
  assert.equal(t.desk.match('run post').name, 'Post');
  t.s.answer = null;
  await assert.rejects(t.tool({ op: 'remove', name: 'post' }), /said no/);
  t.s.answer = 'Allow';
  await t.tool({ op: 'remove', name: 'post' });
  assert.equal(t.desk.state().list.length, 0);
  await assert.rejects(t.tool({ op: 'run', name: 'post' }), /no macro called/);
}
{ // How a run ended, for the AI: it carries on only when a step was missing.
  const t = make();
  t.doTask(); await t.tool({ op: 'save', name: 'Mail' });
  t.s.ended = { end: 'ai', note: 'Look at the screen.' };
  assert.match(await t.tool({ op: 'run', name: 'Mail' }), /Look at the screen/);
  t.s.ended = { end: 'stopped', declined: true, why: '' };
  await assert.rejects(t.tool({ op: 'run', name: 'Mail' }), /said no.*Don't try it another way/s);
  t.s.ended = { end: 'stopped', declined: false, why: 'Blocked for safety: no.' };
  await assert.rejects(t.tool({ op: 'run', name: 'Mail' }), /Blocked for safety/);
  t.s.ended = { end: 'told', why: 'Dry run is on.' };
  assert.equal(await t.tool({ op: 'run', name: 'Mail' }), 'Dry run is on.');
  assert.equal(t.desk.state().list[0].runs, 0, 'only a run that finished counts');
}
{ // "Do this and save it": the task that is still going on is the one meant.
  const t = make();
  t.doTask('the one before');
  t.desk.begin('open notes, save it as a macro'); t.desk.did({ do: 'open', target: 'Notes' });
  await t.tool({ op: 'save', name: 'Notes' });
  assert.deepEqual(t.desk.state().list[0].steps, ['open Notes']);
}
{ // One that can't be saved says why, and a chat in between doesn't lose the last task.
  const t = make();
  t.doTask('x', 'run_command');
  await assert.rejects(t.tool({ op: 'save', name: 'X' }), /files, commands/);
  assert.equal(t.desk.state().last, null);
  t.doTask();
  t.desk.begin('how are you?'); t.desk.end({ ok: true });
  assert.ok(t.desk.state().last);
}
{ // Talking after a task isn't doing it a second time.
  const t = make({ answer: 'Save' });
  t.doTask(); await t.desk.offer();
  for (let i = 0; i < 3; i++) { t.desk.begin('thanks'); t.desk.end({ ok: true }); await t.desk.offer(); }
  assert.equal(t.asked.length, 0);
}
{ // The offer: the second time, once, and not when it's switched off.
  const t = make({ answer: 'Save' });
  t.doTask(); await t.desk.offer(); assert.equal(t.asked.length, 0);
  t.doTask(); await t.desk.offer(); assert.equal(t.asked.length, 1);
  assert.match(t.asked[0].placeholder, /“open mail and go”/); assert.deepEqual(t.asked[0].choices, ['Save', 'No thanks']);
  assert.equal(t.desk.state().list.length, 1);
  const no = make({ answer: 'No thanks' });
  no.doTask(); await no.desk.offer(); no.doTask(); await no.desk.offer(); no.doTask(); await no.desk.offer();
  assert.equal(no.asked.length, 1, 'a no is remembered'); assert.equal(no.desk.state().list.length, 0);
  // No answer in time isn't a no for ever: it stays on the page, and isn't asked again until Jarvis restarts.
  const late = make({ answer: null });
  late.doTask(); await late.desk.offer(); late.doTask(); await late.desk.offer(); late.doTask(); await late.desk.offer();
  assert.equal(late.asked.length, 1);
  assert.ok(late.desk.state().last);
  const off = make({ offers: false });
  off.doTask(); await off.desk.offer(); off.doTask(); await off.desk.offer(); assert.equal(off.asked.length, 0);
}
{ // Save on the page keeps the task it shows, not the one going on now.
  const t = make();
  t.doTask();
  t.desk.begin('look up flights'); t.desk.did({ do: 'open', target: 'Safari' });
  await t.desk.saveShown();
  assert.deepEqual(t.desk.state().list.map((m) => m.name), ['open mail and go']);
  await assert.rejects(t.desk.saveShown(), /nothing to save/i);
}
{ // The offer goes away for a new request, and may come again later: that was no answer.
  const t = make({ answer: null }), ctl = new AbortController();
  t.doTask(); await t.desk.offer(); t.doTask(); ctl.abort(); await t.desk.offer(ctl.signal);
  t.s.answer = 'Save'; t.doTask(); await t.desk.offer();
  assert.equal(t.desk.state().list.length, 1);
}
await wait();
console.log('macrodesk ok');
