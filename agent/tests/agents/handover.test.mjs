// A Live call and its worker (handover.mjs): two steps in an app are the call's, the rest goes to the worker; what the
// worker is told about the call; and who does what, in words. Run: npm test -- handover
import assert from 'node:assert/strict';
import { IN_CALL_STEPS, callContext, callWorker, changesApp, createHandover, stepWords, whoDoes } from '../../src/agents/handover.mjs';

// What counts as a step: changing something. Looking around, waiting and closing a menu don't.
for (const steps of [[{ do: 'click_text', text: 'Send' }], [{ do: 'fill', field: 'To', text: 'x' }], [{ do: 'scroll' }, { do: 'key', key: 'Return' }], [{ do: 'click_at', x: 1, y: 2 }]]) assert.equal(changesApp({ steps }), true, JSON.stringify(steps));
for (const steps of [[{ do: 'wait_for', text: 'Inbox' }], [{ do: 'scroll', direction: 'down' }], [{ do: 'wait', seconds: 1 }, { do: 'read_window' }], [{ do: 'key', key: 'Escape' }], [{ do: 'focus', id: 3 }], []]) assert.equal(changesApp({ steps }), false, JSON.stringify(steps));
assert.equal(changesApp(undefined), false);

// What was done, without what was typed.
assert.equal(stepWords({ target: 'Outlook', steps: [{ do: 'click_text', text: 'New mail' }, { do: 'fill', field: 'Password', text: 'hunter2' }, { do: 'wait' }, { do: 'type', text: 'secret words' }, { do: 'choose', field: 'Font', option: 'Arial' }, { do: 'key', key: 'cmd+s' }] }),
  'Outlook: clicked "New mail", filled in "Password", typed text, picked "Arial", pressed cmd+s');

assert.equal(stepWords({ target: 'Finder', steps: [{ do: 'click_text', text: 'Notes', how: 'double' }, { do: 'click', id: 4, how: 'right' }, { do: 'click_at', x: 1, y: 2, how: 'right' }] }), 'Finder: double-clicked "Notes", right-clicked a control, right-clicked a spot');
assert.equal(stepWords({ target: 'Mail', steps: [{ do: 'drag', text: 'Invoice', to: { text: 'Done' } }, { do: 'drag', x: 1, y: 2, to: { x: 3, y: 4 } }] }), 'Mail: dragged "Invoice", dragged something');
{
  let req = 1, call = true, worker = { name: 'Claude' }, busyWorker = false, fail = false;
  const ran = [], logs = [];
  const tools = ['act_in_app', 'send_agent', 'take_screenshot'].map((name) => ({ name, execute: async (a) => { if (fail) throw new Error('no such button'); ran.push([name, a]); return 'ok'; } }));
  const h = createHandover({ request: () => req, inCall: () => call, worker: () => worker, working: () => busyWorker, log: (k, d) => logs.push([k, d]) });
  h.wrap(tools);
  const [act, send, look] = tools.map((t) => t.execute);
  const click = (text) => act({ target: 'Outlook', steps: [{ do: 'click_text', text }] });
  const scroll = () => act({ target: 'Outlook', steps: [{ do: 'scroll' }] });
  assert.equal(IN_CALL_STEPS, 2);

  await click('New mail'); await scroll(); fail = true; await assert.rejects(click('Nope'), /no such button/); fail = false; await click('To');
  assert.deepEqual(h.done(), ['Outlook: clicked "New mail"', 'Outlook: clicked "To"'], 'only what worked and changed something');
  await assert.rejects(click('Send'), (e) => { assert.match(e.message, /send_agent with type operator/); assert.match(e.message, /Claude/); assert.match(e.message, /Nothing was done/); return true; });
  assert.equal(ran.length, 3, 'the third step never ran');
  assert.deepEqual(logs, [['handover', { steps: 2 }]], 'counts only in the log');
  await scroll(); await look({}); // looking goes on
  await send({}); assert.equal(ran.at(-1)[0], 'send_agent');

  // Their next words are a new request.
  req = 2; await click('A'); await click('B'); assert.equal(h.done().length, 2);
  // The hand-over didn't start: the call carries on by itself, as it did before there was a worker.
  fail = true; await assert.rejects(send({})); fail = false;
  await click('C'); await click('D');

  // It started and then broke down: the call finishes it, for this request only.
  req = 21; await click('A'); await click('B'); await assert.rejects(click('C'), /send_agent/); await send({}); h.failed(); await click('C'); await click('D');
  req = 22; await click('A'); await click('B'); await assert.rejects(click('C'), /send_agent/);

  // No worker (none connected, out of usage, or a mode that doesn't act): nothing changes.
  req = 3; worker = null; for (const t of ['A', 'B', 'C', 'D']) await click(t);
  // Typed requests, in a call or not, never stop here.
  req = 4; worker = { name: 'Claude' }; call = false; for (const t of ['A', 'B', 'C']) await click(t); assert.deepEqual(h.done(), []);

  // While the worker is on the screen the call keeps its hands off, but may look.
  req = 5; call = true; busyWorker = true;
  await assert.rejects(click('A'), /tell_agent/); await look({});
  call = false; await click('A');
}

// Who a call hands to: another AI, or a model picked for it. The same service's smaller model would have to start from
// nothing in the middle of a task the call was doing well (25 December: one step before the end, and then it hung).
{
  const claude = { provider: 'anthropic', model: 'c' }, gemini = { provider: 'gemini', model: 'g' };
  assert.equal(callWorker(claude, { talks: 'gemini' }), claude); assert.equal(callWorker(gemini, { talks: 'openai' }), gemini);
  assert.equal(callWorker(gemini, { talks: 'gemini' }), null, 'one AI does it all: the call itself');
  assert.equal(callWorker(gemini, { talks: 'gemini', picked: true }), gemini, 'they picked a model for working in apps');
  assert.equal(callWorker(null, { talks: 'gemini' }), null);
}

// What the worker is told besides its brief.
{
  const t = callContext({ name: 'Ken', talk: [{ who: 'user', text: 'Mail Anna about Friday.' }, { who: 'jarvis', text: 'What should it say?' }, { who: 'user', text: 'My password is hunter2secret' }], done: ['Outlook: clicked "New mail"'], facts: ['Works at Acme'] });
  assert.match(t, /Ken: Mail Anna about Friday\.\nJarvis: What should it say\?/); assert.ok(!t.includes('hunter2'), 'no passwords');
  assert.match(t, /Already done[^\n]*don't do[^\n]*again[^\n]*\n- Outlook: clicked "New mail"/); assert.match(t, /- Works at Acme/); assert.match(t, /background/);
  assert.equal(callContext({ name: 'Ken' }), '');
  const long = callContext({ name: 'Ken', talk: Array.from({ length: 40 }, (_, i) => ({ who: 'user', text: `${i} ${'x'.repeat(200)}` })) });
  assert.ok(long.length < 1800 && long.includes('39 ') && !long.includes('\nKen: 0 '), 'the latest, and not too much');
}

// Who does what, in one line for Home and the AI models page: one AI, or several that share the work.
assert.deepEqual(whoDoes({ talks: 'Gemini', works: 'Claude', types: 'Claude' }), { line: 'Gemini and Claude share the work.', tasks: true, worker: '' });
assert.equal(whoDoes({ talks: 'Gemini', works: 'Gemini', types: 'Gemini' }).line, 'Gemini does it all.');
assert.equal(whoDoes({ talks: '', works: 'Claude', types: 'Claude' }).line, 'Claude does it all.', 'Classic: nobody else talks');
assert.equal(whoDoes({ talks: 'Gemini', works: 'Claude', types: 'ChatGPT', worker: 'Claude Sonnet 5' }).line, 'Gemini, ChatGPT and Claude share the work.');
assert.equal(whoDoes({ talks: 'Gemini', works: 'Claude', types: 'Claude', worker: 'Claude Sonnet 5' }).worker, 'Claude Sonnet 5', 'another model does the tasks');
assert.deepEqual(whoDoes({ talks: 'Gemini', works: '', types: 'Claude' }), { line: 'Gemini and Claude share the work.', tasks: false, worker: '' }, 'a mode without tasks');
assert.equal(whoDoes({ talks: '', works: '', types: '' }).line, '');
console.log('handover tests: passed');
