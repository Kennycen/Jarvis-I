// The built-in skills as tools: the mode decides (reading is always allowed), Private mode refuses what reaches outside,
// a dangerous one asks first, and problems come out as plain errors. With stand-in skills. Run: npm test -- skills/builtin
import assert from 'node:assert/strict';
import { z } from 'zod';
import { createSkillTools, skillNames } from '../../src/skills/builtin.mjs';
import { SKILLS } from '../../src/skills/builtin/index.mjs';
import { checkMode } from '../../src/safety/modes.mjs';
import { checkPrivate } from '../../src/safety/privateapp.mjs';
import { describe } from '../../src/core/activity.mjs';

// Every real one follows the contract.
assert.deepEqual([...skillNames()].sort(), ['calendar', 'computer_health', 'computer_settings', 'find_flights', 'make_file', 'news', 'research', 'send_message', 'weather', 'work_on_file', 'youtube']);
for (const s of SKILLS) {
  assert.match(s.name, /^[a-z_]+$/); assert.ok(s.description.length > 5 && s.description.length < 1500, s.name);
  assert.equal(typeof s.parameters.safeParse, 'function', s.name); assert.equal(typeof s.execute, 'function', s.name);
  assert.ok(['read', 'change', 'danger'].includes(s.risk) || typeof s.risk === 'function', s.name);
  if (s.risk !== 'read' && s.description !== 'Not available yet.') assert.ok(s.dryRun, `${s.name} says what a dry run would have done`);
}

const asked = [];
let yes = true;
const env = () => ({ userName: 'Sam', confirm: async (q) => { asked.push(q); return yes; } });
const skill = (o) => ({ name: 'x', description: 'x', parameters: z.object({}), risk: 'read', execute: async () => 'ok', ...o });
const one = (o) => createSkillTools(env, { skills: [skill(o)] })[0];
assert.equal(await one({}).execute({}, {}), 'ok');
assert.equal(await one({ execute: async () => '  ' }).execute({}, {}), 'Done.');
// Dangerous: a yes first, always asked when it says so; a no stops it.
let ran = 0;
const danger = { risk: 'danger', question: () => 'Restart the computer?', execute: async () => { ran++; return 'Restarting.'; } };
assert.equal(await one(danger).execute({}, {}), 'Restarting.'); assert.deepEqual(asked.at(-1), 'Restart the computer?');
yes = false;
await assert.rejects(one(danger).execute({}, {}), /Sam said no/); assert.equal(ran, 1);
yes = true;
await assert.rejects(one({ ...danger, question: undefined }).execute({}, {}), /no question/); assert.equal(ran, 1, 'a dangerous one that can\'t ask is never done');
await assert.rejects(one({ execute: () => new Promise(() => {}), timeoutMs: 20 }).execute({}, {}), /took too long/);
{ // When it takes too long, or they press Stop, the ability itself is told: it must not go on alone.
  let sig; const seen = createSkillTools((ctx) => { sig = ctx.signal; return env(); }, { skills: [skill({ execute: () => new Promise(() => {}), timeoutMs: 20 })] })[0];
  await assert.rejects(seen.execute({}, {}), /took too long/); assert.equal(sig.aborted, true);
  const ctl = new AbortController(); const p = seen.execute({}, { signal: ctl.signal }); ctl.abort(); assert.equal(sig.aborted, true); await assert.rejects(p);
}
{ const ctl = new AbortController(); ctl.abort(); await assert.rejects(one(danger).execute({}, { signal: ctl.signal }), /Stopped/); }

// The mode: reading works in Guide, acting doesn't, and a dry run says what it would have done.
const names = SKILLS.map((s) => s.name);
for (const s of SKILLS) if (s.risk === 'read') assert.equal(checkMode(s.name, {}, 'guide').level, 'safe', s.name);
for (const n of names) assert.equal(checkMode(n, {}, 'background').level, 'safe', n);
// Private mode: what reaches another app, or names the ones that are running, is refused. Files and the weather are not apps.
const only = { id: 'com.apple.Safari', name: 'Safari' };
for (const n of ['calendar', 'send_message', 'computer_settings', 'computer_health', 'youtube', 'find_flights']) assert.equal(checkPrivate(n, {}, only).level, 'block', n);
for (const n of ['weather', 'work_on_file', 'news', 'research', 'make_file']) assert.equal(checkPrivate(n, { action: 'convert' }, only).level, 'safe', n);
assert.equal(describe('no_such_tool'), null);
console.log('builtin skills ok');
