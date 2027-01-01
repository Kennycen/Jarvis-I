import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { test } from 'node:test';
import vm from 'node:vm';
import { FEATURES } from './features.ts';
import { GUIDES } from './links.ts';
import { FILES, REPO_URL, readRelease } from './release.ts';
import { bubbleSort } from './sort.ts';
import { systemFrom } from './system.ts';
import { VIDEO_ID } from './video.ts';

const repo = (path: string) => readFileSync(new URL(`../../../${path}`, import.meta.url), 'utf8');

const asset = (name: string, size = 67_197_916, base = REPO_URL) => ({ name, size, browser_download_url: `${base}/releases/download/v1.0.0/${name}` });

test('a release with both installers', () => {
  const r = readRelease({ tag_name: 'v1.0.0', assets: [asset(FILES.mac), asset(FILES.windows, 49_789_596), asset('SHA256SUMS')] });
  assert.deepEqual(r, { state: 'out', version: '1.0.0', files: {
    mac: { url: `${REPO_URL}/releases/download/v1.0.0/${FILES.mac}`, megabytes: 67 },
    windows: { url: `${REPO_URL}/releases/download/v1.0.0/${FILES.windows}`, megabytes: 50 },
  } });
});

test('one installer missing, or none', () => {
  const r = readRelease({ tag_name: 'v1.0.0', assets: [asset(FILES.mac)] });
  assert.ok(r.state === 'out' && r.files.mac && !r.files.windows);
  assert.deepEqual(readRelease({ tag_name: 'v1.0.0', assets: [asset('notes.txt')] }), { state: 'none' });
});

test('an odd answer or a link to another place is never offered as a download', () => {
  assert.deepEqual(readRelease(null), { state: 'unknown' });
  assert.deepEqual(readRelease({ message: 'rate limit' }), { state: 'unknown' });
  assert.deepEqual(readRelease({ tag_name: 'v1.0.0', assets: [asset(FILES.mac, 1, 'https://github.com/someone/else')] }), { state: 'none' });
});

test('which computer', () => {
  const mac = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15';
  assert.equal(systemFrom(mac), 'mac');
  assert.equal(systemFrom(mac, 5), null, 'an iPad');
  assert.equal(systemFrom('Mozilla/5.0 (Windows NT 10.0; Win64; x64)'), 'windows');
  assert.equal(systemFrom('Mozilla/5.0 (iPhone; CPU iPhone OS 26_0 like Mac OS X)'), null);
  assert.equal(systemFrom('Mozilla/5.0 (X11; Linux x86_64)'), null);
});

test('the build workflow makes files with these names', () => {
  const workflow = repo('.github/workflows/installers.yml');
  for (const name of Object.values(FILES)) assert.ok(workflow.includes(name), name);
});

test('the bubble sort in the demo ends in order, and every step says what the picture shows', () => {
  const steps = bubbleSort([5, 3, 8, 1, 6, 2]);
  assert.deepEqual(steps.at(-1)!.bars, [1, 2, 3, 5, 6, 8]);
  for (const s of steps) if (s.look) assert.ok(s.bars[s.look[0]] < s.bars[s.look[1]], s.say);
});

test('the list of features is the app’s own, and says which ones need a Mac', () => {
  const window: { JarvisFeatures?: { features(state: object): { id: string; items: { id: string }[] }[] } } = {};
  vm.runInNewContext(repo('apps/desktop/ui/panel/features.js'), { window });
  const both = { model: { id: 'x' }, mode: 'background', actions: true, snap: true, macros: {}, voice: { on: true, wake: true } };
  const ids = (state: object) => [...window.JarvisFeatures!.features(state)].flatMap((g) => [...g.items].map((x) => x.id));
  const mac = ids({ ...both, os: 'mac', camera: true, meetings: { on: false, lead: 10 }, private: {}, hidden: { apps: [] }, steadyPointer: false }), windows = ids({ ...both, os: 'win' });
  const ours = FEATURES.flatMap((g) => g.items);
  assert.deepEqual(ours.map((f) => f.id).sort(), [...mac].sort());
  assert.deepEqual(ours.filter((f) => f.mac).map((f) => f.id).sort(), mac.filter((id) => !windows.includes(id)).sort());
});

test('the orb has the colours of the app’s orb', async () => {
  const { PALETTE } = await import('./orb.js');
  const pal = JSON.parse(/pal: (\[\[.*?\]\])/.exec(repo('apps/desktop/ui/overlay/12-sidekick.js'))![1]) as number[][];
  assert.deepEqual(PALETTE, pal.map((c) => `#${c.map((v) => v.toString(16).padStart(2, '0')).join('')}`));
});

test('the README links to the same video', () => {
  assert.ok(repo('README.md').includes(`https://youtu.be/${VIDEO_ID}`));
});

test('the guides the page leads to are in the repo', () => {
  for (const path of ['docs/README.md', 'CONTRIBUTING.md', 'SECURITY.md', ...Object.values(GUIDES)]) assert.ok(existsSync(new URL(`../../../${path}`, import.meta.url)), path);
});

test('every AI on the page has its logo', () => {
  const logos = [...readFileSync(new URL('../app/page.tsx', import.meta.url), 'utf8').matchAll(/logo: '([\w-]+)'/g)].map((m) => m[1]);
  assert.equal(logos.length, 12);
  for (const name of logos) assert.ok(existsSync(new URL(`../public/logos/${name}.svg`, import.meta.url)), name);
});
