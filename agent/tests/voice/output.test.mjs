// The panel's Output choice. Run: npm test
import assert from 'node:assert/strict';
import { createOutput, parseOutput } from '../../src/voice/output.mjs';

assert.deepEqual(parseOutput('output:text'), { mode: 'text' });
assert.deepEqual(parseOutput('output:gemini:Kore'), { mode: 'voice', tts: 'gemini', voice: 'Kore' });
assert.deepEqual(parseOutput('output:fish'), { mode: 'voice', tts: 'fish', voice: null });
assert.deepEqual(parseOutput('output:voicestudio:a642.d5_72'), { mode: 'voice', tts: 'voicestudio', voice: 'a642.d5_72' });
assert.deepEqual(parseOutput('output:live:Charon'), { mode: 'live', service: 'gemini', voice: 'Charon' });
assert.deepEqual(parseOutput('output:live-openai:cedar'), { mode: 'live', service: 'openai', voice: 'cedar' });
assert.deepEqual(parseOutput('output:openai:marin'), { mode: 'voice', tts: 'openai', voice: 'marin' });
assert.deepEqual(parseOutput('output:mac:Eddy (English (UK))'), { mode: 'voice', tts: 'mac', voice: 'Eddy (English (UK))' });
assert.equal(parseOutput('output:mac:-x'), null);
for (const bad of ['output:', 'output:other', 'output:live', 'output:gemini:../x', 'output:text:x', 'tts:gemini', '', undefined, `output:gemini:${'a'.repeat(101)}`]) assert.equal(parseOutput(bad), null, String(bad));
// Applying it. The services answer slowly, and people change their mind: only the latest choice counts.
const setup = ({ ready = true, keys = ['gemini', 'fish', 'voicestudio'] } = {}) => {
  const st = { replies: 'voice', tts: 'gemini', voice: 'Kore', said: 0, needs: [] };
  const wait = () => new Promise((r) => setTimeout(r, 5));
  const apply = createOutput({
    text: async () => { st.replies = 'text'; }, live: (v) => { st.live = v; }, call: () => ({ tts: 'openai', voice: 'cedar' }), loaded: async () => {},
    hasKey: (t) => keys.includes(t), needKey: (t) => st.needs.push(t), setVoice: (t, v) => { st.voice = v; },
    use: async (t) => { st.tts = t; await wait(); }, ready: async (t) => { await wait(); return t !== 'voicestudio' || ready; },
    on: () => { st.replies = 'voice'; st.said++; },
  });
  return { st, pick: (id) => apply(parseOutput(id)) };
};
let t = setup(); await t.pick('output:gemini:Puck');
assert.deepEqual([t.st.voice, t.st.replies, t.st.said], ['Puck', 'voice', 1], 'said once');
t = setup(); await Promise.all([t.pick('output:voicestudio'), t.pick('output:text')]);
assert.deepEqual([t.st.replies, t.st.said], ['text', 0], 'Text only while VoiceStudio is still being checked stays text');
t = setup({ ready: false }); await Promise.all([t.pick('output:voicestudio'), t.pick('output:voicestudio')]);
assert.equal(t.st.replies, 'voice', "VoiceStudio isn't running: replies stay as they were");
t = setup(); await Promise.all([t.pick('output:voicestudio:a1'), t.pick('output:fish')]);
assert.deepEqual([t.st.tts, t.st.said], ['fish', 1], 'two picks: the last one, said once');
t = setup({ keys: [] }); t.st.replies = 'text'; await t.pick('output:fish');
assert.deepEqual([t.st.needs, t.st.replies, t.st.tts], [['fish'], 'text', 'gemini'], 'no key: nothing changes');
// "Same as in calls": the voice of a call, whichever service that is with; without its key it's asked for.
assert.deepEqual(parseOutput('output:same'), { mode: 'same' });
t = setup({ keys: ['openai'] }); await t.pick('output:same'); assert.deepEqual([t.st.tts, t.st.voice, t.st.replies, t.st.said], ['openai', 'cedar', 'voice', 1]);
t = setup({ keys: ['gemini'] }); await t.pick('output:same'); assert.deepEqual(t.st.needs, ['openai']);
t = setup(); await t.pick('output:live:Puck'); assert.equal(t.st.live, 'Puck');
await t.pick('nonsense');
console.log('output tests: passed');
