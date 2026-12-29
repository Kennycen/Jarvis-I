// Runs the agent's tests (npm test): every *.test.mjs, each in its own process with its own home folder, so no test
// ever reads or migrates the real ~/.gg or ~/Jarvis. Several run at once; every failure is reported, not just the first.
//   npm test                 all of them
//   npm test -- safety mcp   only the files whose name contains one of these words
import { spawn } from 'node:child_process';
import { mkdtempSync, readdirSync, rmSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const dir = path.dirname(fileURLToPath(import.meta.url));
// Timing-sensitive (real child processes or a real browser against short deadlines): these get the machine to themselves, at the end.
const ALONE = new Set(['e2e-live.test.mjs', 'e2e-classic.test.mjs', 'phonelook.test.mjs']);
const words = process.argv.slice(2);
const files = readdirSync(dir, { recursive: true }).map(String)
  .filter((f) => f.endsWith('.test.mjs') && (!words.length || words.some((w) => f.includes(w)))).sort();
if (!files.length) { console.error(`No test file matches: ${words.join(', ')}`); process.exit(1); }

const failed = [];
function run(file) {
  return new Promise((resolve) => {
    const home = mkdtempSync(path.join(os.tmpdir(), 'jarvis-test-'));
    const started = Date.now();
    const child = spawn(process.execPath, [path.join(dir, file)], { stdio: ['ignore', 'pipe', 'pipe'], env: { ...process.env, HOME: home, USERPROFILE: home } });
    let out = '';
    child.stdout.on('data', (d) => { out += d; });
    child.stderr.on('data', (d) => { out += d; });
    child.on('error', (e) => { out += e.stack; });
    child.on('close', (code) => {
      rmSync(home, { recursive: true, force: true });
      const secs = ((Date.now() - started) / 1000).toFixed(1);
      if (code === 0) console.log(`ok    ${file} (${secs}s)`);
      else { failed.push(file); console.log(`FAIL  ${file} (${secs}s)\n${out.trimEnd()}\n`); }
      resolve();
    });
  });
}

const together = files.filter((f) => !ALONE.has(path.basename(f)));
const workers = Math.max(1, Math.min(6, os.availableParallelism() - 2));
await Promise.all(Array.from({ length: workers }, async () => { while (together.length) await run(together.shift()); }));
for (const f of files) if (ALONE.has(path.basename(f))) await run(f);

console.log(failed.length ? `\n${failed.length} of ${files.length} test files failed: ${failed.join(', ')}` : `\nAll ${files.length} test files passed.`);
process.exit(failed.length ? 1 : 0);
