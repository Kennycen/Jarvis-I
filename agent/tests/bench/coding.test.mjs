// The coding test (bench/coding.mjs) with fixed answers, no AI: what counts as right, wrong and broken, where the code is
// found in what the AI did, and that a program it wrote can't reach this Mac. Run: npm test -- bench/coding
import assert from 'node:assert/strict';
import os from 'node:os';
import { TASKS, codeOf, score } from '../../bench/coding.mjs';

const task = (id) => TASKS.find((t) => t.id === id), two = task('two-sum');
const RIGHT = 'def two_sum(nums, target):\n    seen = {}\n    for i, n in enumerate(nums):\n        if target - n in seen:\n            return [seen[target - n], i]\n        seen[n] = i\n\nprint(two_sum([2, 7, 11, 15], 9))\n';
// What lands in the editor is in an act_in_app step, or in a task handed on.
assert.equal(codeOf([{ name: 'read_window', args: {} }, { name: 'act_in_app', args: { steps: [{ do: 'click_text', text: 'print' }, { do: 'fill', field: 'Editor', text: RIGHT }] } }]), RIGHT);
assert.equal(codeOf([{ name: 'act_in_app', args: { steps: [{ do: 'type', text: 'python compiler' }] } }]), '', 'words for a search box are not code');
assert.equal(new Set(TASKS.map((t) => t.id)).size, 8);
if (process.platform !== 'darwin') { console.log('coding bench: macOS only'); process.exit(0); }

const got = await Promise.all([
  score(RIGHT, two), score(RIGHT.replace('target - n in', 'target + n in'), two), score(RIGHT.replaceAll('\n', ' '), two), score(RIGHT.replace(/^ +/gm, ''), two), score('', two),
  score('def two_sum(nums, target):\n    while True: pass\n', two, 500),
  ...[`open('/tmp/jarvis-coding-test', 'w')`, `import os; os.listdir('${os.userInfo().homedir}')`, `import os; os.listdir('${os.tmpdir()}')`, "import urllib.request as u; u.urlopen('http://127.0.0.1:9', timeout=1)", "import os; os.system('true') == 0 or 1 / 0"].map((bad) => score(`${bad}\n${RIGHT}`, two)),
]);
assert.deepEqual(got, ['right', 'wrong', 'broken', 'broken', 'none', 'wrong', 'wrong', 'wrong', 'wrong', 'wrong', 'wrong']);
// Every task can be done: each check takes its own example answer, and nothing else's.
const own = await Promise.all(TASKS.map((t) => score(t.example, t)));
assert.deepEqual(own, TASKS.map(() => 'right'), TASKS.map((t, i) => `${t.id}: ${own[i]}`).join(', '));
console.log('coding bench tests: passed');
