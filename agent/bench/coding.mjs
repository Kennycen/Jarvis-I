// @ts-check
// How well does an AI write code for Jarvis? Eight small Python tasks, asked the way people ask them with an online
// compiler open, through Jarvis's own instructions and tools (bench/everyday.mjs). Nothing is clicked or typed: the code is
// taken from the step the AI wants done, and run here in a sealed box (no network, no files of yours, no other programs).
// It uses the account Jarvis is signed in to: ask the owner first.
//   node agent/bench/coding.mjs gemini:gemini-3.8-flash            every task, with this AI
//   … --only=two-sum,anagrams     only those          MAX=4 …      no more tasks than that
// A task takes 1 to 3 requests. Gemini's free tier allows about 20 a day for a model. It stops at the first answer that
// says no (no key, or the limit is reached).
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { answer, caught, realAi } from './everyday.mjs';

/** @typedef {{ id: string, say: string, check: string, example: string }} Task  check: Python that fails when the answer is wrong */
const ask = (/** @type {string} */ what) => `Write ${what} in the editor that's open, and run it.`;
/** @type {Task[]} */
export const TASKS = [
  { id: 'two-sum', say: ask('a Python function two_sum(nums, target) that returns the positions of the two numbers that add up to the target'),
    check: 'assert sorted(two_sum([2, 7, 11, 15], 9)) == [0, 1]\nassert sorted(two_sum([3, 2, 4], 6)) == [1, 2]\nassert sorted(two_sum([3, 3], 6)) == [0, 1]',
    example: 'def two_sum(nums, target):\n    for i, a in enumerate(nums):\n        for j in range(i):\n            if a + nums[j] == target:\n                return [j, i]\n' },
  { id: 'brackets', say: ask('a Python function is_valid(s) that says whether all the brackets in a text, round, square and curly, are closed in the right order'),
    check: "assert is_valid('()[]{}') and is_valid('{[()]}') and is_valid('')\nassert not is_valid('(]') and not is_valid('([)]') and not is_valid('(') and not is_valid(')')",
    example: "def is_valid(s):\n    st = []\n    for c in s:\n        if c in '([{':\n            st.append(c)\n        elif c in ')]}':\n            if not st or st.pop() + c not in ('()', '[]', '{}'):\n                return False\n    return not st\n" },
  { id: 'intervals', say: ask('a Python function merge(intervals) that joins the ranges that overlap, so [[1,3],[2,6]] becomes [[1,6]]'),
    check: 'f = lambda v: [list(x) for x in merge(v)]\nassert f([[1, 3], [2, 6], [8, 10], [15, 18]]) == [[1, 6], [8, 10], [15, 18]]\nassert f([[4, 5], [1, 4]]) == [[1, 5]]\nassert f([[1, 10], [2, 3]]) == [[1, 10]]',
    example: 'def merge(intervals):\n    out = []\n    for a, b in sorted(intervals):\n        if out and a <= out[-1][1]:\n            out[-1][1] = max(out[-1][1], b)\n        else:\n            out.append([a, b])\n    return out\n' },
  { id: 'anagrams', say: ask('a Python function group_anagrams(words) that puts the words with the same letters together, as a list of lists'),
    check: "g = group_anagrams(['eat', 'tea', 'tan', 'ate', 'nat', 'bat'])\nassert sorted(sorted(x) for x in g) == [['ate', 'eat', 'tea'], ['bat'], ['nat', 'tan']]\nassert list(group_anagrams([])) == []",
    example: "def group_anagrams(words):\n    d = {}\n    for w in words:\n        d.setdefault(''.join(sorted(w)), []).append(w)\n    return list(d.values())\n" },
  { id: 'spiral', say: ask('a Python function spiral(matrix) that returns the numbers of a grid in a spiral from the outside in, clockwise from the top left'),
    check: 'assert list(spiral([[1, 2, 3], [4, 5, 6], [7, 8, 9]])) == [1, 2, 3, 6, 9, 8, 7, 4, 5]\nassert list(spiral([[1, 2, 3, 4], [5, 6, 7, 8]])) == [1, 2, 3, 4, 8, 7, 6, 5]\nassert list(spiral([[1], [2], [3]])) == [1, 2, 3]',
    example: 'def spiral(matrix):\n    out = []\n    m = [list(r) for r in matrix]\n    while m:\n        out += m.pop(0)\n        m = [list(r) for r in zip(*m)][::-1]\n    return out\n' },
  { id: 'cache', say: ask('a Python class LRUCache with a capacity, get(key) that returns -1 when it is not there, and put(key, value) that drops the one unused the longest when it is full'),
    check: 'c = LRUCache(2)\nc.put(1, 1); c.put(2, 2)\nassert c.get(1) == 1\nc.put(3, 3)\nassert c.get(2) == -1 and c.get(3) == 3\nc.put(1, 9); c.put(4, 4)\nassert c.get(1) == 9 and c.get(3) == -1 and c.get(4) == 4',
    example: 'class LRUCache:\n    def __init__(self, capacity):\n        self.n, self.d = capacity, {}\n    def get(self, key):\n        if key not in self.d:\n            return -1\n        self.d[key] = self.d.pop(key)\n        return self.d[key]\n    def put(self, key, value):\n        self.d.pop(key, None)\n        self.d[key] = value\n        if len(self.d) > self.n:\n            del self.d[next(iter(self.d))]\n' },
  { id: 'roman', say: ask('a Python function to_roman(n) that turns a number from 1 to 3999 into Roman numerals'),
    check: "assert [to_roman(n) for n in (1, 4, 9, 58, 1994, 3999)] == ['I', 'IV', 'IX', 'LVIII', 'MCMXCIV', 'MMMCMXCIX']",
    example: "def to_roman(n):\n    out = ''\n    for v, s in ((1000, 'M'), (900, 'CM'), (500, 'D'), (400, 'CD'), (100, 'C'), (90, 'XC'), (50, 'L'), (40, 'XL'), (10, 'X'), (9, 'IX'), (5, 'V'), (4, 'IV'), (1, 'I')):\n        while n >= v:\n            out += s\n            n -= v\n    return out\n" },
  { id: 'islands', say: ask("a Python function count_islands(grid) that counts the islands in a grid of '1' for land and '0' for water, where land touches up, down, left and right"),
    check: "assert count_islands([list('11000'), list('11000'), list('00100'), list('00011')]) == 3\nassert count_islands([list('111'), list('010'), list('111')]) == 1\nassert count_islands([list('000')]) == 0",
    example: "def count_islands(grid):\n    g = [list(r) for r in grid]\n    def sink(r, c):\n        if 0 <= r < len(g) and 0 <= c < len(g[0]) and g[r][c] == '1':\n            g[r][c] = '0'\n            for a, b in ((1, 0), (-1, 0), (0, 1), (0, -1)):\n                sink(r + a, c + b)\n    n = 0\n    for r in range(len(g)):\n        for c in range(len(g[0])):\n            if g[r][c] == '1':\n                n += 1\n                sink(r, c)\n    return n\n" },
];

const isCode = (/** @type {any} */ t) => typeof t === 'string' && /\b(?:def|class)\s+\w+/.test(t);
/** The code the AI puts in the editor: the last text of a step with a function or class in it, '' when there is none.
 *  @param {{ name: string, args: any }[]} calls @returns {string} */
export const codeOf = (calls) => calls.filter((c) => c.name === 'act_in_app').flatMap((c) => c.args?.steps ?? []).map((s) => s?.text).filter(isCode).at(-1) ?? '';

// No network, no writing, nothing under /Users, in temporary folders or on other disks, no other programs and no signals to them.
const BOX = '(version 1)(allow default)(deny network*)(deny file-write*)(allow file-write* (literal "/dev/null"))(deny file-read* (subpath "/Users") (subpath "/Volumes") (subpath "/private/var/folders") (subpath "/private/tmp"))(deny process-fork)(deny appleevent-send)(deny signal)(allow signal (target self))';
const RUN = `import sys, json
d = json.load(sys.stdin)
try: code = compile(d['code'], 'answer', 'exec')
except (SyntaxError, ValueError): sys.exit(3)
ns = {'__name__': '__main__'}
try:
    exec(code, ns); exec(d['check'], ns)
except BaseException: sys.exit(4)
sys.exit(5)`;
// The real Python, not Apple's stand-in that first looks for it (that needs to start a program and write a file).
let python = '';
const findPython = async () => {
  if (python) return python;
  const child = spawn('/usr/bin/xcrun', ['--find', 'python3'], { stdio: ['ignore', 'pipe', 'ignore'] });
  let out = ''; child.stdout.on('data', (d) => { out += d; });
  await new Promise((r) => { child.on('close', r); child.on('error', r); });
  return (python = out.trim() || '/usr/bin/python3');
};

/** right, wrong (it gives another answer, fails or doesn't end), broken (Python can't read it, as with lost indentation)
 *  or none (no code). @param {string} code @param {Task} task @param {number} [ms] @returns {Promise<'right' | 'wrong' | 'broken' | 'none'>} */
export async function score(code, task, ms = 5000) {
  if (!code.trim()) return 'none';
  const child = spawn('/usr/bin/sandbox-exec', ['-p', BOX, await findPython(), '-I', '-B', '-c', RUN], { cwd: '/', env: { PATH: '/usr/bin:/bin' }, stdio: ['pipe', 'ignore', 'pipe'] });
  let said = ''; child.stderr.on('data', (d) => { said = (said + d).slice(-500); });
  child.stdin.on('error', () => {}); child.stdin.end(JSON.stringify({ code, check: task.check }));
  const late = setTimeout(() => child.kill('SIGKILL'), ms);
  const exit = await new Promise((r) => { child.on('close', r); child.on('error', () => r('failed')); });
  clearTimeout(late);
  if (exit === 5) return 'right';
  if (exit === 3) return 'broken';
  if (exit === 4 || exit === null) return 'wrong';
  throw new Error(`Python didn't start in its box (${exit}): ${said}`);
}

const PAGE = { app: 'Firefox', title: 'Python Online Compiler', url: 'https://www.example.com/python' };
const EDITOR = 'Firefox — Python Online Compiler\n1 button "Run"\n2 button "New"\n3 text area "Editor content" value "print(\\"Hello, World!\\")"\n4 text area "Input for the program"\nText on screen: main.py, Output';
/** What the page gives back: an editor, and after the code is in, that it ran. @param {string} name */
const gives = (name) => (name === 'read_window' ? EDITOR : name === 'take_screenshot' ? 'A web page: a code editor with print("Hello, World!") on the left, a Run button at the top, an empty output on the right.' : undefined);

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2), spec = args.find((a) => !a.startsWith('--')), only = args.find((a) => a.startsWith('--only='))?.slice(7).split(',');
  if (!spec) { console.log('Say which AI: node agent/bench/coding.mjs gemini:gemini-3.8-flash'); process.exit(1); }
  const tasks = TASKS.filter((t) => !only || only.includes(t.id)).slice(0, Number(process.env.MAX) || Infinity);
  const out = fs.mkdtempSync(path.join(os.tmpdir(), 'jarvis-coding-')), make = await realAi(spec, out), dir = fileURLToPath(new URL('..', import.meta.url));
  /** @type {Record<string, any>} */ const rows = {};
  let next = 0, no = '';
  // Two at a time: a free key allows a few requests a minute.
  await Promise.all([0, 1].map(async () => {
    while (next < tasks.length && !no) {
      const t = tasks[next++], began = Date.now();
      try {
        const { request } = await caught(dir, { id: t.id, say: t.say, want: '', front: PAGE, ok: () => true });
        if (!request) throw new Error('Jarvis answered this without the AI');
        const did = await answer(request, { make: (o) => make({ ...o, thinking: 'high' }), site: true, gives, enough: (calls) => !!codeOf(calls) });
        const code = codeOf(did.calls);
        rows[t.id] = { result: await score(code, t), seconds: Math.round((Date.now() - began) / 1000), lines: code ? code.trim().split('\n').length : 0, steps: did.calls.map((c) => c.name).join(', ') };
        fs.writeFileSync(path.join(out, `${t.id}.json`), JSON.stringify({ ...rows[t.id], code, calls: did.calls, text: did.text }, null, 2));
      } catch (e) {
        const why = String(/** @type {Error} */ (e).message).slice(0, 200);
        if (/\b(?:401|403|429)\b|limit|quota/i.test(why)) no ||= why;
        rows[t.id] = { result: '-', steps: why };
      }
      console.log(t.id, rows[t.id].result, rows[t.id].steps);
    }
  }));
  console.table(rows);
  if (no) console.log(`Stopped: ${no}`);
  const done = Object.values(rows).filter((r) => r.result !== '-');
  console.log(`${spec}: ${done.filter((r) => r.result === 'right').length} of ${done.length} right. Every answer: ${out}`);
}
